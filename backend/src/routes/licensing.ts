import { decryptLoginEnvelope,issueAuthPublicChallenge } from '../security/transportCrypto.js';
import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { RowDataPacket, ResultSetHeader } from 'mysql2/promise';
import { z } from 'zod';
import { env } from '../config/env.js';
import { execResult, queryRows, withTransaction } from '../db/pool.js';
import { ensureSecurityLicensingSchema } from '../db/schema_security_licensing.js';
import { decryptAES256, encryptAES256, hashPassword, verifyPassword, sha256Hex } from '../security/crypto.js';
import {
  checkBruteForceLockout,
  clearSecurityAttempts,
  computeBindingSignature,
  computeDeveloperKeyHmac,
  computeInstallSeal,
  computeLicenseHmac,
  ensureInitialDeveloperKeyAndInstallState,
  generateDeveloperKey,
  generateSixteenDigitLicenseKey,
  isValidSixteenDigitFormat,
  normalizeDeveloperKey,
  normalizeSixteenDigitKey,
  recordFailedSecurityAttempt,
  timingSafeHexEqual,
  verifyDeveloperKeySecret,
} from '../security/licensing.js';
import { authenticateRequest, requireSuperAdmin } from '../security/rbac.js';
import { recordAudit } from '../services/audit.js';

interface LicenseKeyRow extends RowDataPacket {
  id: number;
  user_id: number | null;
  school_id: number | null;
  bound_email: string;
  key_label: string;
  masked_key: string;
  key_hmac: string;
  key_hash: string;
  encrypted_key: string;
  binding_signature: string;
  install_scope: 'demo_preview' | 'full_install';
  status: 'active' | 'used' | 'revoked' | 'expired';
  max_activations: number;
  activation_count: number;
  expires_at: string | null;
  last_verified_at: string | null;
  notes: string | null;
  created_at: string;
  user_name?: string | null;
  school_name?: string | null;
}

interface DeveloperKeyRow extends RowDataPacket {
  id: number;
  key_name: string;
  masked_key: string;
  key_hmac: string;
  key_hash: string;
  encrypted_key: string;
  status: 'active' | 'revoked';
  last_verified_at: string | null;
  created_at: string;
}

interface InstallStateRow extends RowDataPacket {
  id: number;
  install_mode: 'demo_preview' | 'installed_licensed';
  school_id: number | null;
  installed_by_email: string | null;
  organization_name: string | null;
  domain_host: string | null;
  license_key_id: number | null;
  developer_key_id: number | null;
  config_encrypted: string | null;
  integrity_seal: string | null;
  installed_at: string | null;
}

const CreateLicenseSchema = z.object({
  userId: z.coerce.number().int().positive().nullable().optional(),
  schoolId: z.coerce.number().int().positive().nullable().optional(),
  boundEmail: z.string().email().optional(),
  keyLabel: z.string().min(2).max(120).default('Enterprise Install Key'),
  installScope: z.enum(['demo_preview', 'full_install']).default('full_install'),
  maxActivations: z.coerce.number().int().min(1).max(500).default(5),
  expiresAt: z.string().optional().nullable(),
  notes: z.string().max(255).optional().nullable(),
});

const UpdateLicenseStatusSchema = z.object({
  status: z.enum(['active', 'used', 'revoked', 'expired']).optional(),
  maxActivations: z.coerce.number().int().min(1).max(500).optional(),
  notes: z.string().max(255).optional().nullable(),
});

const CreateDeveloperKeySchema = z.object({
  keyName: z.string().min(2).max(120).default('Developer Master Key'),
  revokePrevious: z.boolean().default(false),
});

const VerifyLicenseStepSchema = z.object({
  boundEmail: z.string().email(),
  licenseKey: z.string().min(16).max(32),
});

const VerifyDeveloperKeyStepSchema = z.object({
  developerKey: z.string().min(10).max(80),
  boundEmail: z.string().email().optional(),
  licenseKeyId: z.coerce.number().int().positive().optional(),
});

const CompleteInstallSchema = z.object({
  organizationName: z.string().min(2).max(180),
  schoolCode: z.string().trim().min(2).max(32).regex(/^[a-zA-Z0-9_-]+$/),
  officialEmail: z.string().email(),
  phone: z.string().min(5).max(40),
  domainHost: z.string().max(180).optional().default(''),
  websiteTemplate: z.enum(['edukids', 'discovery-house', 'little-minds', 'kiden']).default('edukids'),
  adminName: z.string().min(2).max(160),
  boundEmail: z.string().email(),
  licenseKey: z.string().min(16).max(32),
  developerKey: z.string().min(10).max(80),
  installAuthToken: z.string().min(20),
});

function signInstallAuthToken(payload: {
  licenseKeyId: number;
  developerKeyId: number;
  boundEmail: string;
}): string {
  const body = Buffer.from(
    JSON.stringify({
      ...payload,
      boundEmail: payload.boundEmail.trim().toLowerCase(),
      exp: Date.now() + 20 * 60 * 1000,
    }),
    'utf8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha512', env.JWT_SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verifyInstallAuthToken(token: string): {
  licenseKeyId: number;
  developerKeyId: number;
  boundEmail: string;
} | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;
  const expectedSig = crypto.createHmac('sha512', env.JWT_SECRET).update(body).digest('base64url');
  if (!timingSafeHexEqual(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as {
      licenseKeyId: number;
      developerKeyId: number;
      boundEmail: string;
      exp: number;
    };
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

async function validateBoundLicenseKey(
  rawKey: string,
  boundEmail: string
): Promise<{ ok: boolean; reason?: string; row?: LicenseKeyRow }> {
  const digits = normalizeSixteenDigitKey(rawKey);
  if (!isValidSixteenDigitFormat(digits)) {
    return { ok: false, reason: 'License key must contain exactly 16 digits' };
  }
  const cleanEmail = boundEmail.trim().toLowerCase();
  const candidateHmac = computeLicenseHmac(digits, cleanEmail);

  const rows = await queryRows<LicenseKeyRow>(
    `SELECT lk.*, u.full_name AS user_name, s.name AS school_name
     FROM license_keys lk
     LEFT JOIN users u ON u.id = lk.user_id
     LEFT JOIN schools s ON s.id = lk.school_id
     WHERE lk.key_hmac = ? LIMIT 1`,
    [candidateHmac]
  );

  const row = rows[0];
  if (!row) {
    return { ok: false, reason: '16-digit key does not match this user email or does not exist' };
  }
  if (row.bound_email.trim().toLowerCase() !== cleanEmail) {
    return { ok: false, reason: 'License key is bound to another user account' };
  }
  if (row.status === 'revoked' || row.status === 'expired') {
    return { ok: false, reason: `License key is ${row.status}` };
  }
  if (row.expires_at && new Date(row.expires_at).getTime() < Date.now()) {
    return { ok: false, reason: 'License key has expired' };
  }
  if (row.activation_count >= row.max_activations) {
    return { ok: false, reason: 'Maximum activations reached for this key' };
  }

  const hashValid = await verifyPassword(digits, row.key_hash);
  const expectedSig = computeBindingSignature(digits, cleanEmail, row.school_id);
  const sigValid = timingSafeHexEqual(expectedSig, row.binding_signature);

  if (!hashValid || !sigValid) {
    return { ok: false, reason: 'Cryptographic binding verification failed' };
  }

  return { ok: true, row };
}

export async function licensingRoutes(app: FastifyInstance): Promise<void> {
  await ensureSecurityLicensingSchema();
  await ensureInitialDeveloperKeyAndInstallState();

  // The cryptographic configuration is fixed for a server process.
  const probe=crypto.randomUUID();
  const readiness=await Promise.allSettled([
    Promise.resolve().then(()=>decryptAES256(encryptAES256(probe))===probe),
    hashPassword(probe).then(hash=>verifyPassword(probe,hash)),
    Promise.resolve().then(()=>{
      const {spkiBase64}=issueAuthPublicChallenge();
      const key=crypto.createPublicKey({key:Buffer.from(spkiBase64,'base64'),format:'der',type:'spki'});
      const encrypted=crypto.publicEncrypt({key,oaepHash:'sha256'},Buffer.from(JSON.stringify({nonce:probe})));
      return decryptLoginEnvelope(encrypted.toString('base64')).nonce===probe;
    })
  ]);
  const [cipherReady,kdfReady,transportReady]=readiness.map(r=>r.status==='fulfilled' && r.value===true);

  const pageKey=z.string().regex(/^[a-z][a-z0-9-]{0,48}$/);
  const pageFields=z.object({title:z.string().trim().min(1).max(96),instructions:z.string().trim().max(1500)});
  async function editableSchool(schoolId:number){
    const [record]=await queryRows<RowDataPacket>(`SELECT i.* FROM school_installations i
      JOIN license_keys k ON k.id=i.license_key_id AND (k.school_id=i.school_id OR k.school_id IS NULL) AND k.bound_email=i.installed_by_email
      JOIN developer_keys d ON d.id=i.developer_key_id AND d.status='active'
      WHERE i.school_id=? AND k.install_scope='full_install' AND k.status IN ('used','active') AND k.activation_count>0
      AND (k.expires_at IS NULL OR k.expires_at>NOW())`,[schoolId]);
    return !!record && timingSafeHexEqual(computeInstallSeal({installMode:'installed_licensed',installedByEmail:record.installed_by_email,
        licenseKeyId:record.license_key_id,developerKeyId:record.developer_key_id,organizationName:record.organization_name}),record.integrity_seal);
  }
  app.get('/api/v1/workspace-pages/:page',{preHandler:authenticateRequest},async(req,reply)=>{
    const auth=req.auth!, school=auth.activeWorkspace?.schoolId;
    const page=pageKey.safeParse((req.params as {page:string}).page);
    if(!page.success)return reply.code(400).send({error:'Invalid workspace page'});
    if(!school)return {page:null,editable:false};
    const [saved]=await queryRows<RowDataPacket>('SELECT setting_value FROM system_settings WHERE school_id=? AND setting_key=?',[school,'workspace-page:'+page.data]);
    const manager=['super_admin','school_admin'].includes(auth.userType);
    return {page:saved ? JSON.parse(saved.setting_value) : null,editable:manager && await editableSchool(school)};
  });
  app.put('/api/v1/workspace-pages/:page',{preHandler:authenticateRequest},async(req,reply)=>{
    const auth=req.auth!, school=auth.activeWorkspace?.schoolId;
    if(!school || !['super_admin','school_admin'].includes(auth.userType) || !await editableSchool(school))
      return reply.code(403).send({error:'An active licensed school and a school administrator are required.'});
    const page=pageKey.safeParse((req.params as {page:string}).page),body=pageFields.safeParse(req.body);
    if(!page.success || !body.success)return reply.code(400).send({error:'Enter a title up to 96 characters and instructions up to 1,500 characters.'});
    await execResult(`INSERT INTO system_settings(school_id,setting_key,setting_value,updated_by) VALUES(?,?,?,?)
      ON DUPLICATE KEY UPDATE setting_value=VALUES(setting_value),updated_by=VALUES(updated_by)`,[school,'workspace-page:'+page.data,JSON.stringify(body.data),auth.userId]);
    return {page:body.data,editable:true};
  });

  // PUBLIC SAFE INSTALLATION STATUS (Never leaks plaintext keys or secrets)
  app.get('/api/v1/install/status', async () => {
    const instRows = await queryRows<InstallStateRow>(`SELECT * FROM installation_state ORDER BY id ASC LIMIT 1`);
    const inst = instRows[0];

    const devRows = await queryRows<RowDataPacket>(
      `SELECT COUNT(*) AS cnt, MAX(masked_key) AS masked_preview FROM developer_keys WHERE status = 'active'`
    );
    const devActive = Number(devRows[0]?.cnt ?? 0) > 0;

    let sealValid = false;
    if (inst && inst.install_mode === 'installed_licensed' && inst.integrity_seal && inst.installed_by_email && inst.organization_name) {
      const expected = computeInstallSeal({
        installMode: inst.install_mode,
        installedByEmail: inst.installed_by_email,
        licenseKeyId: inst.license_key_id,
        developerKeyId: inst.developer_key_id,
        organizationName: inst.organization_name,
      });
      sealValid = timingSafeHexEqual(expected, inst.integrity_seal);
    }

    const guardReady=await checkBruteForceLockout('127.0.0.1','installer-readiness','login').then(()=>true,()=>false);
    let dbVersion = 'MariaDB Connected';
    let dbOk = true;
    try {
      const [ver] = await queryRows<RowDataPacket & { v: string }>(`SELECT VERSION() AS v`);
      if (ver?.v) dbVersion = ver.v;
    } catch {
      dbOk = false;
    }

    return {
      installMode: inst?.install_mode ?? 'demo_preview',
      organizationName: inst?.organization_name ?? 'Multi-School ERP Demo Environment',
      domainHost: inst?.domain_host ?? '127.0.0.1:5173',
      installedByEmail: inst?.installed_by_email ?? null,
      installedAt: inst?.installed_at ?? null,
      sealValid,
      developerKeyPresent: devActive,
      checks: {
        databaseConnected: dbOk,
        databaseVersion: dbVersion,
        aes256GcmReady: cipherReady,
        scryptKdfReady: kdfReady,
        rsaOaepLoginReady: transportReady,
        bruteForceGuardActive: guardReady,
        developerKeyPresent: devActive,
      },
    };
  });

  // INSTALLER STEP 2: DATABASE & SERVICES PREFLIGHT TEST
  app.post('/api/v1/install/test-db', async (_req, reply) => {
    const tables = await queryRows<RowDataPacket & { cnt: number }>(
      `SELECT COUNT(*) AS cnt FROM information_schema.tables WHERE table_schema = ?`,
      [env.DB_NAME]
    );
    const [ver] = await queryRows<RowDataPacket & { v: string }>(`SELECT VERSION() AS v`);
    return reply.send({
      connected: true,
      databaseName: env.DB_NAME,
      serverVersion: ver?.v ?? 'MariaDB',
      tablesCount: Number(tables[0]?.cnt ?? 0),
    });
  });

  // INSTALLER STEP 4: VERIFY USER-BOUND 16-DIGIT LICENSE KEY (Brute-force protected)
  app.post('/api/v1/install/verify-license', async (req, reply) => {
    const parsed = VerifyLicenseStepSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Enter a valid email and 16-digit key', details: parsed.error.flatten() });
    }
    const cleanEmail = parsed.data.boundEmail.trim().toLowerCase();
    const lock = await checkBruteForceLockout(req.ip, cleanEmail, 'license_verify');
    if (lock.locked) {
      return reply
        .header('Retry-After', String(lock.retryAfterSeconds))
        .code(429)
        .send({ error: `Too many failed key attempts. Locked for ${lock.retryAfterSeconds}s.`, retryAfterSeconds: lock.retryAfterSeconds });
    }

    const check = await validateBoundLicenseKey(parsed.data.licenseKey, cleanEmail);
    if (!check.ok || !check.row) {
      const failState = await recordFailedSecurityAttempt(req.ip, cleanEmail, 'license_verify');
      if (failState.locked) {
        return reply
          .header('Retry-After', String(failState.retryAfterSeconds))
          .code(429)
          .send({ error: `Brute-force threshold reached. Locked for ${failState.retryAfterSeconds}s.`, retryAfterSeconds: failState.retryAfterSeconds });
      }
      return reply.code(403).send({
        error: check.reason ?? 'Invalid 16-digit key',
        remainingAttempts: Math.max(0, 5 - failState.failedCount),
      });
    }

    await clearSecurityAttempts(req.ip, cleanEmail, 'license_verify');
    await execResult(`UPDATE license_keys SET last_verified_at = NOW() WHERE id = ?`, [check.row.id]);
    await recordAudit({
      schoolId: check.row.school_id,
      userId: check.row.user_id,
      action: 'LICENSE_KEY_VERIFIED',
      moduleKey: 'security',
      entityType: 'license_keys',
      entityId: String(check.row.id),
      summary: `Verified user-matched 16-digit license key ${check.row.masked_key} for ${cleanEmail}`,
      ipAddress: req.ip,
    });

    return reply.send({
      verified: true,
      licenseKeyId: check.row.id,
      boundEmail: cleanEmail,
      userName: check.row.user_name ?? cleanEmail,
      schoolId: check.row.school_id,
      schoolName: check.row.school_name ?? 'Multi-School Organization',
      maskedKey: check.row.masked_key,
      installScope: check.row.install_scope,
    });
  });

  // INSTALLER STEP 5: VERIFY ENCRYPTED DEVELOPER KEY (Brute-force protected + issues signed install token)
  app.post('/api/v1/install/verify-developer-key', async (req, reply) => {
    const parsed = VerifyDeveloperKeyStepSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Developer Key format invalid', details: parsed.error.flatten() });
    }

    const targetId = parsed.data.boundEmail?.trim().toLowerCase() ?? 'developer_key_gate';
    const lock = await checkBruteForceLockout(req.ip, targetId, 'developer_key');
    if (lock.locked) {
      return reply
        .header('Retry-After', String(lock.retryAfterSeconds))
        .code(429)
        .send({ error: `Too many invalid Developer Key attempts. Locked for ${lock.retryAfterSeconds}s.`, retryAfterSeconds: lock.retryAfterSeconds });
    }

    const devCheck = await verifyDeveloperKeySecret(parsed.data.developerKey);
    if (!devCheck.valid || !devCheck.keyId) {
      const failState = await recordFailedSecurityAttempt(req.ip, targetId, 'developer_key');
      await recordAudit({
        action: 'DEVELOPER_KEY_FAILED',
        moduleKey: 'security',
        entityType: 'developer_keys',
        summary: `Rejected invalid Developer Key attempt from ${req.ip}`,
        ipAddress: req.ip,
      });
      if (failState.locked) {
        return reply
          .header('Retry-After', String(failState.retryAfterSeconds))
          .code(429)
          .send({ error: `Brute-force guard locked Developer Key verification for ${failState.retryAfterSeconds}s.`, retryAfterSeconds: failState.retryAfterSeconds });
      }
      return reply.code(403).send({
        error: 'Invalid Developer Key. Installation requires the authentic encrypted Developer Key.',
        remainingAttempts: Math.max(0, 5 - failState.failedCount),
      });
    }

    await clearSecurityAttempts(req.ip, targetId, 'developer_key');
    const installAuthToken =
      parsed.data.boundEmail && parsed.data.licenseKeyId
        ? signInstallAuthToken({
            licenseKeyId: parsed.data.licenseKeyId,
            developerKeyId: devCheck.keyId,
            boundEmail: parsed.data.boundEmail,
          })
        : null;

    await recordAudit({
      action: 'DEVELOPER_KEY_VERIFIED',
      moduleKey: 'security',
      entityType: 'developer_keys',
      entityId: String(devCheck.keyId),
      summary: `Verified Developer Key ${devCheck.masked} from ${req.ip}`,
      ipAddress: req.ip,
    });

    return reply.send({
      verified: true,
      developerKeyId: devCheck.keyId,
      maskedKey: devCheck.masked,
      installAuthToken,
    });
  });

  // INSTALLER STEP 6: COMPLETE FULL INSTALLATION (Strictly blocked unless BOTH matched 16-Digit Key AND Developer Key verify!)
  app.post('/api/v1/install/complete', async (req, reply) => {
    const parsed = CompleteInstallSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Incomplete installation payload', details: parsed.error.flatten() });
    }
    const d = parsed.data;
    const cleanEmail = d.boundEmail.trim().toLowerCase();

    const lock = await checkBruteForceLockout(req.ip, cleanEmail, 'install');
    if (lock.locked) {
      return reply
        .header('Retry-After', String(lock.retryAfterSeconds))
        .code(429)
        .send({ error: `Installation gate locked due to brute-force attempts (${lock.retryAfterSeconds}s).` });
    }

    const tokenData = verifyInstallAuthToken(d.installAuthToken);
    const licCheck = await validateBoundLicenseKey(d.licenseKey, cleanEmail);
    const devCheck = await verifyDeveloperKeySecret(d.developerKey);

    if (
      !tokenData ||
      !licCheck.ok ||
      !licCheck.row ||
      licCheck.row.install_scope !== 'full_install' ||
      !devCheck.valid ||
      !devCheck.keyId ||
      tokenData.licenseKeyId !== licCheck.row.id ||
      tokenData.developerKeyId !== devCheck.keyId ||
      tokenData.boundEmail !== cleanEmail
    ) {
      await recordFailedSecurityAttempt(req.ip, cleanEmail, 'install');
      return reply.code(403).send({
        error: 'Installation denied: valid matched 16-Digit Customer Key and Developer Key required. Demo users can only preview.',
      });
    }

    await clearSecurityAttempts(req.ip, cleanEmail, 'install');

    const schoolSlug = d.schoolCode.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-');
    const cleanCode = d.schoolCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');

    const license=licCheck.row;
    const developerId=devCheck.keyId;
    const encryptedConfig = encryptAES256(
      JSON.stringify({
        organizationName: d.organizationName,
        schoolCode: cleanCode,
        officialEmail: d.officialEmail,
        phone: d.phone,
        domainHost: d.domainHost,
        websiteTemplate: d.websiteTemplate,
        adminName: d.adminName,
        boundEmail: cleanEmail,
        installedAt: new Date().toISOString(),
      })
    );
    const seal = computeInstallSeal({
      installMode: 'installed_licensed',
      installedByEmail: cleanEmail,
      licenseKeyId: license.id,
      developerKeyId: devCheck.keyId,
      organizationName: d.organizationName.trim(),
    });

    const schoolId=await withTransaction(async conn=>{
      const [keys]=await conn.query<RowDataPacket[]>(`SELECT id, school_id, user_id, activation_count,max_activations FROM license_keys
        WHERE id=? AND status IN ('active','used') AND install_scope='full_install' AND (expires_at IS NULL OR expires_at>NOW()) FOR UPDATE`,[license.id]);
      const key=keys[0];
      if(!key || key.activation_count>=key.max_activations) return null;
      const [developers]=await conn.query<RowDataPacket[]>("SELECT id FROM developer_keys WHERE id=? AND status='active' FOR UPDATE",[developerId]);
      if(!developers.length)return null;
      const [schools]=await conn.query<RowDataPacket[]>("SELECT id FROM schools WHERE code=?",[cleanCode]);
      let target=schools[0]?.id;
      if(key.school_id!=null && key.school_id!==target)return null;
      if(!target){
        const [created]=await conn.execute<ResultSetHeader>(`INSERT INTO schools(code,name,slug,domain,email,phone,status,theme_color,max_students)
          VALUES(?,?,?,?,?,?,'active','#116849',2500)`,[cleanCode,d.organizationName.trim(),schoolSlug,d.domainHost || null,d.officialEmail.trim().toLowerCase(),d.phone.trim()]);
        target=created.insertId;
      }
      await conn.execute(`UPDATE license_keys SET status=IF(activation_count+1>=max_activations,'used',status),
        activation_count=activation_count+1,last_verified_at=NOW() WHERE id=?`,[license.id]);
      await conn.execute(`INSERT INTO school_installations(school_id,license_key_id,developer_key_id,installed_by_email,organization_name,integrity_seal,installed_at)
        VALUES(?,?,?,?,?,?,NOW()) ON DUPLICATE KEY UPDATE license_key_id=VALUES(license_key_id),developer_key_id=VALUES(developer_key_id),
        installed_by_email=VALUES(installed_by_email),organization_name=VALUES(organization_name),integrity_seal=VALUES(integrity_seal),installed_at=NOW()`,
        [target,license.id,developerId,cleanEmail,d.organizationName.trim(),seal]);
      await conn.execute(`UPDATE installation_state SET install_mode='installed_licensed',school_id=?,installed_by_email=?,organization_name=?,
          domain_host=?,license_key_id=?,developer_key_id=?,config_encrypted=?,integrity_seal=?,installed_at=NOW() ORDER BY id ASC LIMIT 1`,
        [target,cleanEmail,d.organizationName.trim(),d.domainHost || null,license.id,developerId,encryptedConfig,seal]);
      return Number(target);
    });
    if(!schoolId) return reply.code(403).send({error:'License and developer approval must be current and valid for the selected school.'});
    await recordAudit({
      schoolId,
      userId: licCheck.row.user_id,
      action: 'INSTALL_COMPLETED',
      moduleKey: 'security',
      entityType: 'installation_state',
      entityId: String(schoolId),
      summary: `Completed licensed installation "${d.organizationName}" using 16-digit key ${licCheck.row.masked_key} & Developer Key ${devCheck.masked}`,
      ipAddress: req.ip,
    });

    return reply.code(201).send({
      installed: true,
      installMode: 'installed_licensed',
      schoolId,
      organizationName: d.organizationName.trim(),
      maskedLicenseKey: licCheck.row.masked_key,
      maskedDeveloperKey: devCheck.masked,
      verifiedSeal: true,
    });
  });

  // =========================================================================
  // SUPER ADMIN KEY VAULT & ANTI-BRUTE-FORCE MANAGEMENT
  // =========================================================================

  app.get('/api/v1/admin/agent-keys',{preHandler:requireSuperAdmin()},async(_req,reply)=>{
    const rows=await queryRows<RowDataPacket>('SELECT school_id FROM agent_school_keys');
    return reply.header('Cache-Control','no-store').send({schools:rows.map(r=>r.school_id)});
  });
  app.post('/api/v1/admin/agent-keys',{preHandler:requireSuperAdmin()},async(req,reply)=>{
    const input=z.object({schoolId:z.number().int().positive()}).safeParse(req.body);
    if(!input.success)return reply.code(400).send({error:'Choose a school.'});
    const {schoolId}=input.data;
    const key='agent_'+crypto.randomBytes(32).toString('base64url');
    const result=await execResult('INSERT IGNORE INTO agent_school_keys(school_id,key_hash) SELECT id,? FROM schools WHERE id=?',[sha256Hex(key),schoolId]);
    if(!result.affectedRows)return reply.code(409).send({error:'Choose an existing school without an active agent key.'});
    await recordAudit({schoolId,userId:req.auth!.userId,action:'ISSUE_AGENT_KEY',moduleKey:'devices',entityType:'school',entityId:schoolId,summary:'Issued biometric agent credential'});
    return reply.header('Cache-Control','no-store').code(201).send({key});
  });
  app.delete('/api/v1/admin/agent-keys/:schoolId',{preHandler:requireSuperAdmin()},async(req,reply)=>{
    const input=z.object({schoolId:z.coerce.number().int().positive()}).safeParse(req.params);
    if(!input.success)return reply.code(400).send({error:'Invalid school.'});
    const {schoolId}=input.data;
    await execResult('DELETE FROM agent_school_keys WHERE school_id=?',[schoolId]);
    await recordAudit({schoolId,userId:req.auth!.userId,action:'REVOKE_AGENT_KEY',moduleKey:'devices',entityType:'school',entityId:schoolId,summary:'Revoked biometric agent credential'});
    return {revoked:true};
  });

  app.get('/api/v1/admin/license-keys', { preHandler: requireSuperAdmin() }, async () => {
    const keys = await queryRows<LicenseKeyRow>(
      `SELECT lk.id, lk.user_id, lk.school_id, lk.bound_email, lk.key_label, lk.masked_key,
              CONCAT(SUBSTRING(lk.encrypted_key, 1, 28), '...') AS encrypted_preview,
              lk.install_scope, lk.status, lk.max_activations, lk.activation_count,
              lk.expires_at, lk.last_verified_at, lk.notes, lk.created_at,
              u.full_name AS user_name, s.name AS school_name
       FROM license_keys lk
       LEFT JOIN users u ON u.id = lk.user_id
       LEFT JOIN schools s ON s.id = lk.school_id
       ORDER BY lk.id DESC`
    );

    const developerKeys = await queryRows<DeveloperKeyRow>(
      `SELECT id, key_name, masked_key, status, last_verified_at, created_at FROM developer_keys ORDER BY CASE WHEN status = 'active' THEN 0 ELSE 1 END ASC, id DESC`
    );

    const users = await queryRows<RowDataPacket>(
      `SELECT id, school_id, full_name, email, user_type FROM users ORDER BY id ASC`
    );
    const schools = await queryRows<RowDataPacket>(`SELECT id, code, name FROM schools ORDER BY id ASC`);
    const lockouts = await queryRows<RowDataPacket>(
      `SELECT * FROM auth_security_attempts ORDER BY last_attempt_at DESC LIMIT 100`
    );
    const inst = await queryRows<InstallStateRow>(`SELECT id, install_mode, school_id, installed_by_email, organization_name, domain_host, installed_at, integrity_seal, license_key_id, developer_key_id FROM installation_state ORDER BY id ASC LIMIT 1`);

    return { keys, developerKeys, users, schools, lockouts, installation: inst[0] ?? null };
  });

  app.post('/api/v1/admin/license-keys', { preHandler: requireSuperAdmin() }, async (req, reply) => {
    const parsed = CreateLicenseSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid license key parameters', details: parsed.error.flatten() });
    }
    const d = parsed.data;

    let userId: number | null = d.userId ?? null;
    let schoolId: number | null = d.schoolId ?? null;
    let boundEmail = d.boundEmail?.trim().toLowerCase() ?? '';

    if (userId) {
      const uRows = await queryRows<RowDataPacket & { id: number; email: string; school_id: number | null }>(
        `SELECT id, email, school_id FROM users WHERE id = ? LIMIT 1`,
        [userId]
      );
      if (!uRows[0]) return reply.code(404).send({ error: 'Selected user not found' });
      boundEmail = uRows[0].email.trim().toLowerCase();
      if (!schoolId && uRows[0].school_id) schoolId = Number(uRows[0].school_id);
    }

    if (!boundEmail) {
      return reply.code(400).send({ error: 'A customer user or bound email must be provided to match the 16-digit key' });
    }

    const gen = generateSixteenDigitLicenseKey();
    const keyHmac = computeLicenseHmac(gen.digits, boundEmail);
    const keyHash = await hashPassword(gen.digits);
    const encryptedKey = encryptAES256(gen.formatted);
    const bindingSig = computeBindingSignature(gen.digits, boundEmail, schoolId);

    const res = await execResult(
      `INSERT INTO license_keys
         (user_id, school_id, bound_email, key_label, masked_key, key_hmac, key_hash, encrypted_key, binding_signature, install_scope, status, max_activations, expires_at, created_by_user_id, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?)`,
      [
        userId,
        schoolId,
        boundEmail,
        d.keyLabel,
        gen.masked,
        keyHmac,
        keyHash,
        encryptedKey,
        bindingSig,
        d.installScope,
        d.maxActivations,
        d.expiresAt || null,
        req.auth!.userId,
        d.notes || null,
      ]
    );

    await recordAudit({
      schoolId,
      userId: req.auth!.userId,
      action: 'LICENSE_KEY_GENERATED',
      moduleKey: 'security',
      entityType: 'license_keys',
      entityId: String(res.insertId),
      summary: `Generated encrypted 16-digit key ${gen.masked} matched to ${boundEmail}`,
      ipAddress: req.ip,
    });

    return reply.code(201).send({
      id: res.insertId,
      maskedKey: gen.masked,
      boundEmail,
      plaintextKeyOnce: gen.formatted,
    });
  });

  app.post('/api/v1/admin/license-keys/:id/reveal', { preHandler: requireSuperAdmin() }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const rows = await queryRows<LicenseKeyRow>(`SELECT * FROM license_keys WHERE id = ? LIMIT 1`, [id]);
    if (!rows[0]) return reply.code(404).send({ error: 'License key not found' });

    const decrypted = decryptAES256(rows[0].encrypted_key);
    await recordAudit({
      schoolId: rows[0].school_id,
      userId: req.auth!.userId,
      action: 'SECURITY_REVEAL_LICENSE_KEY',
      moduleKey: 'security',
      entityType: 'license_keys',
      entityId: String(id),
      summary: `Super Admin decrypted & viewed 16-digit key ${rows[0].masked_key} (${rows[0].bound_email})`,
      ipAddress: req.ip,
    });

    return reply.send({ id, decryptedKey: decrypted, boundEmail: rows[0].bound_email, maskedKey: rows[0].masked_key });
  });

  app.patch('/api/v1/admin/license-keys/:id', { preHandler: requireSuperAdmin() }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const parsed = UpdateLicenseStatusSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid update payload' });
    const d = parsed.data;
    const rows = await queryRows<LicenseKeyRow>(`SELECT * FROM license_keys WHERE id = ? LIMIT 1`, [id]);
    if (!rows[0]) return reply.code(404).send({ error: 'License key not found' });

    await execResult(
      `UPDATE license_keys SET status = ?, max_activations = ?, notes = ? WHERE id = ?`,
      [d.status ?? rows[0].status, d.maxActivations ?? rows[0].max_activations, d.notes !== undefined ? d.notes : rows[0].notes, id]
    );
    await recordAudit({
      userId: req.auth!.userId,
      action: 'LICENSE_KEY_UPDATED',
      moduleKey: 'security',
      entityType: 'license_keys',
      entityId: String(id),
      summary: `Updated license key ${rows[0].masked_key} -> ${d.status ?? rows[0].status}`,
      ipAddress: req.ip,
    });
    return reply.send({ updated: true });
  });

  app.delete('/api/v1/admin/license-keys/:id', { preHandler: requireSuperAdmin() }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    await execResult(`DELETE FROM license_keys WHERE id = ?`, [id]);
    await recordAudit({
      userId: req.auth!.userId,
      action: 'LICENSE_KEY_DELETED',
      moduleKey: 'security',
      entityType: 'license_keys',
      entityId: String(id),
      summary: `Deleted license key #${id}`,
      ipAddress: req.ip,
    });
    return reply.send({ deleted: true });
  });

  app.post('/api/v1/admin/developer-keys', { preHandler: requireSuperAdmin() }, async (req, reply) => {
    const parsed = CreateDeveloperKeySchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid developer key input' });
    const d = parsed.data;

    if (d.revokePrevious) {
      await execResult(`UPDATE developer_keys SET status = 'revoked' WHERE status = 'active'`);
    }

    const gen = generateDeveloperKey();
    const keyHmac = computeDeveloperKeyHmac(gen.rawKey);
    const keyHash = await hashPassword(gen.rawKey);
    const encryptedKey = encryptAES256(gen.rawKey);

    const ins = await execResult(
      `INSERT INTO developer_keys (key_name, masked_key, key_hmac, key_hash, encrypted_key, status, created_by_user_id)
       VALUES (?, ?, ?, ?, ?, 'active', ?)`,
      [d.keyName, gen.masked, keyHmac, keyHash, encryptedKey, req.auth!.userId]
    );

    await recordAudit({
      userId: req.auth!.userId,
      action: 'DEVELOPER_KEY_GENERATED',
      moduleKey: 'security',
      entityType: 'developer_keys',
      entityId: String(ins.insertId),
      summary: `Generated new encrypted Developer Key ${gen.masked}`,
      ipAddress: req.ip,
    });

    return reply.code(201).send({
      id: ins.insertId,
      keyName: d.keyName,
      maskedKey: gen.masked,
      plaintextDeveloperKeyOnce: gen.rawKey,
    });
  });

  app.post('/api/v1/admin/developer-keys/:id/reveal', { preHandler: requireSuperAdmin() }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const rows = await queryRows<DeveloperKeyRow>(`SELECT * FROM developer_keys WHERE id = ? LIMIT 1`, [id]);
    if (!rows[0]) return reply.code(404).send({ error: 'Developer key not found' });

    const decrypted = decryptAES256(rows[0].encrypted_key);
    await recordAudit({
      userId: req.auth!.userId,
      action: 'SECURITY_REVEAL_DEVELOPER_KEY',
      moduleKey: 'security',
      entityType: 'developer_keys',
      entityId: String(id),
      summary: `Super Admin decrypted active Developer Key ${rows[0].masked_key}`,
      ipAddress: req.ip,
    });

    return reply.send({ id, developerKey: decrypted, maskedKey: rows[0].masked_key });
  });

  app.patch('/api/v1/admin/developer-keys/:id', { preHandler: requireSuperAdmin() }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const body = req.body as { status?: 'active' | 'revoked' };
    if (body.status !== 'active' && body.status !== 'revoked') {
      return reply.code(400).send({ error: 'status must be active or revoked' });
    }
    await execResult(`UPDATE developer_keys SET status = ? WHERE id = ?`, [body.status, id]);
    return reply.send({ updated: true });
  });

  app.delete('/api/v1/admin/developer-keys/:id', { preHandler: requireSuperAdmin() }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    await execResult(`DELETE FROM developer_keys WHERE id = ?`, [id]);
    return reply.send({ deleted: true });
  });

  app.post('/api/v1/admin/security-attempts/unlock', { preHandler: requireSuperAdmin() }, async (req, reply) => {
    const body = req.body as { id?: number };
    if (body.id) {
      await execResult(`DELETE FROM auth_security_attempts WHERE id = ?`, [Number(body.id)]);
    } else {
      await execResult(`DELETE FROM auth_security_attempts`);
    }
    return reply.send({ unlocked: true });
  });

  app.post('/api/v1/admin/installation/reset-demo', { preHandler: requireSuperAdmin() }, async (req, reply) => {
    await withTransaction(async conn=>{
      await conn.execute('DELETE receipts FROM school_installations receipts JOIN installation_state current_install ON current_install.school_id=receipts.school_id WHERE current_install.install_mode=\'installed_licensed\'');
      await conn.execute(
      `UPDATE installation_state SET install_mode = 'demo_preview', organization_name = 'Multi-School ERP Demo Environment', installed_by_email = NULL, license_key_id = NULL, developer_key_id = NULL, integrity_seal = NULL, installed_at = NULL, config_encrypted=NULL,school_id=NULL,domain_host=NULL`
      );
    });
    await recordAudit({
      userId: req.auth!.userId,
      action: 'INSTALL_RESET_DEMO',
      moduleKey: 'security',
      entityType: 'installation_state',
      summary: 'Super Admin reset installation gate back to Demo Preview mode',
      ipAddress: req.ip,
    });
    return reply.send({ reset: true, installMode: 'demo_preview' });
  });
}
