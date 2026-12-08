import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { RowDataPacket } from 'mysql2/promise';
import { z } from 'zod';
import sharp from 'sharp';
import { env } from '../config/env.js';
import { execResult, queryRows } from '../db/pool.js';
import { sha256Hex, verifyPassword } from '../security/crypto.js';
import { signAccessToken, signRefreshToken, verifyRefreshToken } from '../security/jwt.js';
import {
  checkBruteForceLockout,
  clearSecurityAttempts,
  computeBindingSignature,
  computeLicenseHmac,
  isValidSixteenDigitFormat,
  normalizeSixteenDigitKey,
  recordFailedSecurityAttempt,
  timingSafeHexEqual,
} from '../security/licensing.js';
import { authenticateRequest, loadUserAuthContext } from '../security/rbac.js';
import { decryptLoginEnvelope, issueAuthPublicChallenge, verifyAndConsumeNonce } from '../security/transportCrypto.js';
import { recordAudit } from '../services/audit.js';

interface UserLoginRow extends RowDataPacket {
  id: number;
  school_id: number | null;
  user_type: string;
  full_name: string;
  email: string;
  password_hash: string;
  status: string;
}

interface RefreshTokenRow extends RowDataPacket {
  id: number;
  user_id: number;
  expires_at: string;
  revoked_at: string | null;
}

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  workspaceId: z.number().int().positive().optional(),
  schoolId: z.number().int().positive().optional(),
  licenseKey: z.string().optional(),
});

const EncryptedLoginSchema = z.object({
  encryptedCredentials: z.string().min(32),
  workspaceId: z.number().int().positive().optional(),
  schoolId: z.number().int().positive().optional(),
});

const DEMO_ACCOUNTS = [
  { role: 'Super Admin', email: 'superadmin@multischoolerp.local', workspace: 'Super Admin Control' },
  { role: 'School Principal', email: 'principal@horizon.local', workspace: 'School Admin HQ' },
  { role: 'Senior Teacher', email: 'rohan.teacher@horizon.local', workspace: 'Academics & Exams' },
  { role: 'Finance Officer', email: 'finance@horizon.local', workspace: 'Finance & Online Fees' },
  { role: 'Parent Guardian', email: 'parent@horizon.local', workspace: 'Parent & Student Portal' },
  { role: 'Bus Driver (GPS)', email: 'driver@horizon.local', workspace: 'Driver Live GPS Portal' },
] as const;

const DEMO_EMAILS = new Set<string>(DEMO_ACCOUNTS.map((a) => a.email));

const RefreshSchema = z.object({
  refreshToken: z.string().min(20),
});

const SwitchWorkspaceSchema = z.object({
  workspaceId: z.number().int().positive(),
});

const UpdateProfileSchema = z.object({
  fullName: z.string().min(2).max(160).optional(),
  phone: z.string().max(40).optional(),
  preferredLanguage: z.string().min(2).max(16).optional(),
  rtlMode: z.boolean().optional(),
});

async function authenticateCredentialsAndIssueTokens(params: {
  req: FastifyRequest;
  reply: FastifyReply;
  email: string;
  password: string;
  workspaceId?: number;
  schoolId?: number;
  licenseKey?: string;
  transportEncrypted: boolean;
}) {
  const { req, reply, email, password, workspaceId, licenseKey, transportEncrypted } = params;
  const cleanEmail = email.trim().toLowerCase();

  const lock = await checkBruteForceLockout(req.ip, cleanEmail, 'login');
  if (lock.locked) {
    return reply
      .header('Retry-After', String(lock.retryAfterSeconds))
      .code(429)
      .send({
        error: `Account temporarily locked due to brute-force attempts. Retry in ${lock.retryAfterSeconds}s.`,
        retryAfterSeconds: lock.retryAfterSeconds,
      });
  }

  const rows = await queryRows<UserLoginRow>(
    `SELECT id, school_id, user_type, full_name, email, password_hash, status
     FROM users WHERE email = ? LIMIT 1`,
    [cleanEmail]
  );
  const user = rows[0];
  if (!user || !(await verifyPassword(password, user.password_hash))) {
    const failState = await recordFailedSecurityAttempt(req.ip, cleanEmail, 'login');
    await recordAudit({
      action: 'LOGIN_FAILED',
      moduleKey: 'security',
      entityType: 'user',
      summary: `Failed login attempt for ${cleanEmail} (${failState.failedCount}/5)`,
      ipAddress: req.ip,
    });
    if (failState.locked) {
      return reply
        .header('Retry-After', String(failState.retryAfterSeconds))
        .code(429)
        .send({
          error: `Too many failed attempts. Locked for ${failState.retryAfterSeconds}s.`,
          retryAfterSeconds: failState.retryAfterSeconds,
        });
    }
    return reply.code(401).send({
      error: 'Invalid email or password',
      remainingAttempts: Math.max(0, 5 - failState.failedCount),
    });
  }

  if (user.status !== 'active') {
    return reply.code(403).send({ error: `Account is currently ${user.status}` });
  }

  let licenseVerified = false;
  if (licenseKey && licenseKey.trim()) {
    const digits = normalizeSixteenDigitKey(licenseKey);
    if (!isValidSixteenDigitFormat(digits)) {
      await recordFailedSecurityAttempt(req.ip, cleanEmail, 'login');
      return reply.code(403).send({ error: 'Invalid 16-digit key format' });
    }
    const hmac = computeLicenseHmac(digits, cleanEmail);
    const kRows = await queryRows<RowDataPacket & { id: number; school_id: number | null; key_hash: string; binding_signature: string; status: string }>(
      `SELECT id, school_id, key_hash, binding_signature, status FROM license_keys WHERE key_hmac = ? LIMIT 1`,
      [hmac]
    );
    const kRow = kRows[0];
    if (
      !kRow ||
      kRow.status === 'revoked' ||
      kRow.status === 'expired' ||
      !(await verifyPassword(digits, kRow.key_hash)) ||
      !timingSafeHexEqual(computeBindingSignature(digits, cleanEmail, kRow.school_id), kRow.binding_signature)
    ) {
      await recordFailedSecurityAttempt(req.ip, cleanEmail, 'login');
      return reply.code(403).send({ error: '16-digit key does not match this user account or is inactive' });
    }
    licenseVerified = true;
  }

  await clearSecurityAttempts(req.ip, cleanEmail, 'login');

  let authCtx = await loadUserAuthContext(user.id, workspaceId ?? null);
  if (params.schoolId && authCtx?.activeWorkspace?.schoolId !== params.schoolId) {
    const assigned = authCtx?.workspaces.find(w=>w.schoolId === params.schoolId && (!workspaceId || w.workspaceId === workspaceId));
    if (!assigned) return reply.code(403).send({error:'This account has no workspace at this school.'});
    authCtx = await loadUserAuthContext(user.id,assigned.workspaceId);
    if(authCtx?.activeWorkspace?.schoolId !== params.schoolId) return reply.code(403).send({error:'School workspace unavailable'});
  }
  if (!authCtx) {
    return reply.code(403).send({ error: 'No active workspaces assigned to this account' });
  }

  const accessToken = signAccessToken({
    sub: authCtx.userId,
    email: authCtx.email,
    userType: authCtx.userType,
    schoolId: authCtx.schoolId,
    workspaceId: authCtx.activeWorkspaceId,
  });
  const refreshToken = signRefreshToken(authCtx.userId);
  const refreshHash = sha256Hex(refreshToken);

  await execResult(
    `INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
     VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 14 DAY))`,
    [authCtx.userId, refreshHash]
  );
  await execResult(`UPDATE users SET last_login_at = NOW() WHERE id = ?`, [authCtx.userId]);

  await recordAudit({
    schoolId: authCtx.schoolId,
    workspaceId: authCtx.activeWorkspaceId,
    userId: authCtx.userId,
    action: transportEncrypted ? 'LOGIN_ENCRYPTED_SUCCESS' : 'LOGIN_SUCCESS',
    moduleKey: 'security',
    entityType: 'user',
    entityId: authCtx.userId,
    summary: `${authCtx.fullName} signed in (${authCtx.userType})${licenseVerified ? ' [16-Digit Key Matched]' : ''}`,
    ipAddress: req.ip,
  });

  return reply.send({
    accessToken,
    refreshToken,
    user: authCtx,
    security: {
      transportEncrypted,
      licenseVerified,
    },
  });
}

async function demoLoginAvailable(): Promise<boolean> {
  if (env.NODE_ENV === 'production') return false;
  const [installation] = await queryRows<RowDataPacket>('SELECT install_mode FROM installation_state ORDER BY id LIMIT 1');
  return installation?.install_mode === 'demo_preview';
}

export async function authRoutes(app: FastifyInstance): Promise<void> {
  // Asymmetric RSA-OAEP-256 Challenge & Public Key for Encrypted Browser Login
  app.get('/api/v1/auth/public-key', async () => {
    return issueAuthPublicChallenge();
  });

  // Encrypted Login Endpoint (RSA-OAEP-256 + Single-Use HMAC Anti-Replay Nonce)
  app.post('/api/v1/auth/encrypted-login', async (req, reply) => {
    const parsed = EncryptedLoginSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid encrypted login payload' });
    }
    let payload: { email: string; password: string; nonce: string; licenseKey?: string };
    try {
      payload = decryptLoginEnvelope(parsed.data.encryptedCredentials);
    } catch {
      return reply.code(400).send({ error: 'Failed to decrypt RSA-OAEP credential payload' });
    }
    if (!payload.nonce || !verifyAndConsumeNonce(payload.nonce)) {
      return reply.code(401).send({ error: 'Security challenge nonce expired or already used' });
    }
    return authenticateCredentialsAndIssueTokens({
      req,
      reply,
      email: payload.email,
      password: payload.password,
      workspaceId: parsed.data.workspaceId,
      licenseKey: payload.licenseKey,
      schoolId: parsed.data.schoolId,
      transportEncrypted: true,
    });
  });

  // Standard API Login (also protected by MariaDB Brute-Force Lockout & optional 16-Digit Key check)
  app.post('/api/v1/auth/login', async (req, reply) => {
    const parsed = LoginSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid login payload', details: parsed.error.flatten() });
    }
    const { email, password, workspaceId, licenseKey } = parsed.data;
    return authenticateCredentialsAndIssueTokens({
      req,
      reply,
      email,
      password,
      workspaceId,
      licenseKey,
      schoolId: parsed.data.schoolId,
      transportEncrypted: false,
    });
  });

  app.post('/api/v1/auth/refresh', async (req, reply) => {
    const parsed = RefreshSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid refresh token request' });
    }
    try {
      const decoded = verifyRefreshToken(parsed.data.refreshToken);
      const tokenHash = sha256Hex(parsed.data.refreshToken);
      const rows = await queryRows<RefreshTokenRow>(
        `SELECT id, user_id, expires_at, revoked_at FROM refresh_tokens
         WHERE token_hash = ? AND user_id = ? LIMIT 1`,
        [tokenHash, decoded.sub]
      );
      const row = rows[0];
      if (!row || row.revoked_at || new Date(row.expires_at).getTime() < Date.now()) {
        return reply.code(401).send({ error: 'Refresh token revoked or expired' });
      }

      const requested = Number(req.headers['x-workspace-id']);
      const authCtx = await loadUserAuthContext(decoded.sub, Number.isInteger(requested) && requested > 0 ? requested : undefined);
      if (!authCtx) {
        return reply.code(401).send({ error: 'Account unavailable' });
      }

      await execResult(`UPDATE refresh_tokens SET revoked_at = NOW() WHERE id = ?`, [row.id]);
      const newAccess = signAccessToken({
        sub: authCtx.userId,
        email: authCtx.email,
        userType: authCtx.userType,
        schoolId: authCtx.schoolId,
        workspaceId: authCtx.activeWorkspaceId,
      });
      const newRefresh = signRefreshToken(authCtx.userId);
      await execResult(
        `INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
         VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 14 DAY))`,
        [authCtx.userId, sha256Hex(newRefresh)]
      );

      return reply.send({ accessToken: newAccess, refreshToken: newRefresh, user: authCtx });
    } catch {
      return reply.code(401).send({ error: 'Invalid refresh token' });
    }
  });

  app.post('/api/v1/auth/logout', { preHandler: authenticateRequest }, async (req, reply) => {
    const body = req.body as { refreshToken?: string } | undefined;
    if (body?.refreshToken) {
      await execResult(
        `UPDATE refresh_tokens SET revoked_at = NOW() WHERE token_hash = ? AND user_id = ?`,
        [sha256Hex(body.refreshToken), req.auth!.userId]
      );
    }
    await recordAudit({
      schoolId: req.auth!.schoolId,
      workspaceId: req.auth!.activeWorkspaceId,
      userId: req.auth!.userId,
      action: 'LOGOUT',
      moduleKey: 'security',
      entityType: 'user',
      entityId: req.auth!.userId,
      summary: `${req.auth!.fullName} signed out`,
      ipAddress: req.ip,
    });
    return reply.send({ success: true });
  });

  app.get('/api/v1/auth/me', { preHandler: authenticateRequest }, async (req, reply) => {
    return reply.send({ user: req.auth });
  });

  app.post('/api/v1/auth/switch-workspace', { preHandler: authenticateRequest }, async (req, reply) => {
    const parsed = SwitchWorkspaceSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid workspaceId' });
    }
    const targetId = parsed.data.workspaceId;
    const allowed = req.auth!.workspaces.some((w) => w.workspaceId === targetId);
    if (!allowed && req.auth!.userType !== 'super_admin') {
      return reply.code(403).send({ error: 'Workspace access denied for this user' });
    }

    const updated = await loadUserAuthContext(req.auth!.userId, targetId);
    if (!updated) {
      return reply.code(404).send({ error: 'Workspace not found' });
    }

    const accessToken = signAccessToken({
      sub: updated.userId,
      email: updated.email,
      userType: updated.userType,
      schoolId: updated.schoolId,
      workspaceId: updated.activeWorkspaceId,
    });

    await recordAudit({
      schoolId: updated.schoolId,
      workspaceId: updated.activeWorkspaceId,
      userId: updated.userId,
      action: 'SWITCH_WORKSPACE',
      moduleKey: 'workspaces',
      entityType: 'workspace',
      entityId: targetId,
      summary: `Switched active workspace to ${updated.activeWorkspace?.workspaceName ?? targetId}`,
      ipAddress: req.ip,
    });

    return reply.send({ accessToken, user: updated });
  });

  app.get('/api/v1/auth/profile/photo', {preHandler: authenticateRequest}, async (req, reply) => {
    const [photo] = await queryRows<RowDataPacket>('SELECT image_bytes FROM profile_photos WHERE user_id=?',[req.auth!.userId]);
    return reply.header('Cache-Control','no-store').send({photo:photo ? 'data:image/jpeg;base64,' + photo.image_bytes.toString('base64') : null});
  });
  app.put('/api/v1/auth/profile/photo', {preHandler: authenticateRequest}, async (req,reply) => {
    if (!req.isMultipart()) return reply.code(400).send({error:'Choose a photo to upload.'});
    const file = await req.file({limits:{files:1,fileSize:4*1024*1024}});
    if (!file) return reply.code(400).send({error:'Choose a photo to upload.'});
    const input = await file.toBuffer();
    let image: Buffer;
    try {
      const decoder = sharp(input,{limitInputPixels:20000000,failOn:'error'});
      const metadata = await decoder.metadata();
      if (!['png','jpeg','webp'].includes(metadata.format ?? '')) throw new Error();
      image = await decoder.rotate().resize(240,240,{fit:'cover'}).flatten({background:'#ffffff'}).jpeg({quality:85}).toBuffer();
    } catch { return reply.code(400).send({error:'Choose a readable JPEG, PNG or WebP photo under 20 megapixels.'}); }
    await execResult('INSERT INTO profile_photos(user_id,image_bytes) VALUES(?,?) ON DUPLICATE KEY UPDATE image_bytes=VALUES(image_bytes)',[req.auth!.userId,image]);
    return reply.header('Cache-Control','no-store').send({photo:'data:image/jpeg;base64,' + image.toString('base64')});
  });
  app.delete('/api/v1/auth/profile/photo', {preHandler: authenticateRequest}, async(req,reply)=>{
    await execResult('DELETE FROM profile_photos WHERE user_id=?',[req.auth!.userId]);
    return reply.send({photo:null});
  });

  app.patch('/api/v1/auth/profile', { preHandler: authenticateRequest }, async (req, reply) => {
    const parsed = UpdateProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid profile update', details: parsed.error.flatten() });
    }
    const { fullName, phone, preferredLanguage, rtlMode } = parsed.data;
    const sets: string[] = [];
    const params: unknown[] = [];

    if (fullName !== undefined) {
      sets.push('full_name = ?');
      params.push(fullName);
    }
    if (phone !== undefined) {
      sets.push('phone = ?');
      params.push(phone);
    }
    if (preferredLanguage !== undefined) {
      sets.push('preferred_language = ?');
      params.push(preferredLanguage);
    }
    if (rtlMode !== undefined) {
      sets.push('rtl_mode = ?');
      params.push(rtlMode ? 1 : 0);
    }

    if (sets.length > 0) {
      params.push(req.auth!.userId);
      await execResult(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`, params);
    }

    const refreshed = await loadUserAuthContext(req.auth!.userId, req.auth!.activeWorkspaceId);
    return reply.send({ user: refreshed });
  });

  // Explicit Demo Accounts & Encrypted One-Click Demo Login (blocked in production)
  app.get('/api/v1/auth/demo-accounts', async (_req, reply) => {
    if (!await demoLoginAvailable()) {
      return reply.code(404).send({ error: 'Not available in production' });
    }
    return reply.send({
      accounts: DEMO_ACCOUNTS.map((a) => ({
        ...a,
        encryptedMode: true,
      })),
    });
  });

  app.post('/api/v1/auth/demo-login', async (req, reply) => {
    if (!await demoLoginAvailable()) {
      return reply.code(404).send({ error: 'Demo login is disabled in production' });
    }
    const body = req.body as { email?: string; nonce?: string };
    const cleanEmail = (body?.email ?? '').trim().toLowerCase();
    if (!DEMO_EMAILS.has(cleanEmail)) {
      return reply.code(403).send({ error: 'Account is not in the sandboxed demo directory' });
    }
    if (body?.nonce && !verifyAndConsumeNonce(body.nonce)) {
      return reply.code(401).send({ error: 'Demo challenge nonce invalid or expired' });
    }

    const rows = await queryRows<UserLoginRow>(
      `SELECT id, school_id, user_type, full_name, email, status FROM users WHERE email = ? LIMIT 1`,
      [cleanEmail]
    );
    const user = rows[0];
    if (!user || user.status !== 'active') {
      return reply.code(404).send({ error: 'Demo user account not found or inactive' });
    }
    const authCtx = await loadUserAuthContext(user.id, null);
    if (!authCtx) {
      return reply.code(403).send({ error: 'No active workspaces for demo account' });
    }
    const accessToken = signAccessToken({
      sub: authCtx.userId,
      email: authCtx.email,
      userType: authCtx.userType,
      schoolId: authCtx.schoolId,
      workspaceId: authCtx.activeWorkspaceId,
    });
    const refreshToken = signRefreshToken(authCtx.userId);
    await execResult(
      `INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 14 DAY))`,
      [authCtx.userId, sha256Hex(refreshToken)]
    );
    await recordAudit({
      schoolId: authCtx.schoolId,
      workspaceId: authCtx.activeWorkspaceId,
      userId: authCtx.userId,
      action: 'DEMO_LOGIN_PREVIEW',
      moduleKey: 'security',
      entityType: 'user',
      entityId: authCtx.userId,
      summary: `Demo preview session started for ${authCtx.email}`,
      ipAddress: req.ip,
    });
    return reply.send({
      accessToken,
      refreshToken,
      user: authCtx,
      security: { demoPreviewMode: true, transportEncrypted: Boolean(body?.nonce) },
    });
  });
}
