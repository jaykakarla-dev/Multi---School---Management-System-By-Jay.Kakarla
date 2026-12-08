import { qaAccountPassword } from '../src/security/seedCredentials.js';
import sharp from 'sharp';
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import type { RowDataPacket } from 'mysql2/promise';
import type { FastifyInstance } from 'fastify';
import { pool } from '../src/db/pool.js';
import { runSeed } from '../src/db/seed.js';
import { decryptAES256, encryptAES256, hashPassword, verifyPassword } from '../src/security/crypto.js';
import { buildApp } from '../src/server.js';

let app: FastifyInstance;
let superToken = '';
let superRefresh = '';
let parentToken = '';
let principalToken = '';

describe('Phase 1 Deep Audit: Crypto, XAMPP MySQL, Auth, Multi-Workspace RBAC, SMTP, Backups, Devices', () => {
  before(async () => {
    await runSeed();
    app = await buildApp();
    await app.ready();
  });

  after(async () => {
    await app.close();
    await pool.end();
  });

  it('AES-256-GCM encryption/decryption works and detects tampering', () => {
    const secret = 'AADHAAR-9988-7766-5544';
    const enc1 = encryptAES256(secret);
    const enc2 = encryptAES256(secret);
    assert.notEqual(enc1, enc2);
    assert.equal(decryptAES256(enc1), secret);
    assert.equal(decryptAES256(enc2), secret);

    const tampered = `${enc1.slice(0, -2)}AA`;
    assert.throws(() => decryptAES256(tampered));
  });

  it('Scrypt password hashing verifies valid passwords and rejects wrong passwords', async () => {
    const hash = await hashPassword('StrongPass@123');
    assert.equal(await verifyPassword('StrongPass@123', hash), true);
    assert.equal(await verifyPassword('WrongPass@123', hash), false);
  });

  it('Health endpoint confirms XAMPP MariaDB and AES-256 status', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/health' });
    assert.equal(res.statusCode, 200);
    const body = res.json();
    assert.equal(body.database.connected, true);
    assert.equal(body.security.aes256Gcm, true);
  });

  it('Super Admin, School Principal, and Parent logins succeed and reject wrong password', async () => {
    const badRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'superadmin@multischoolerp.local', password: 'WrongPassword123' },
    });
    assert.equal(badRes.statusCode, 401);

    const superRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'superadmin@multischoolerp.local', password: qaAccountPassword('superadmin@multischoolerp.local') },
    });
    assert.equal(superRes.statusCode, 200);
    const superData = superRes.json();
    superToken = superData.accessToken;
    superRefresh = superData.refreshToken;
    assert.equal(superData.user.userType, 'super_admin');
    assert.ok(superData.user.workspaces.length >= 5);

    const principalRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'principal@horizon.local', password: qaAccountPassword('principal@horizon.local') },
    });
    assert.equal(principalRes.statusCode, 200);
    principalToken = principalRes.json().accessToken;

    const parentRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'parent@horizon.local', password: qaAccountPassword('parent@horizon.local') },
    });
    assert.equal(parentRes.statusCode, 200);
    parentToken = parentRes.json().accessToken;
  });

  it('uploads, replaces and removes a profile portrait for the signed-in account', async () => {
    const headers = { authorization: 'Bearer ' + principalToken };
    const url = '/api/v1/auth/profile/photo';
    const get = async () => (await app.inject({ method: 'GET', url, headers })).json().photo;
    const original = await get();
    const upload = async (image: Buffer) => {
      const form = new FormData();
      form.append('photo', new Blob([new Uint8Array(image)], {type:'image/png'}), 'portrait.png');
      const request = new Request('http://localhost/photo', {method:'PUT', body:form});
      return app.inject({ method:'PUT', url, headers:{...headers, 'content-type':request.headers.get('content-type')!},
        payload:Buffer.from(await request.arrayBuffer()) });
    };
    const principal = (await app.inject({method:'GET', url:'/api/v1/auth/me', headers})).json().user;
    try {
      let previous = '';
      for (const color of ['#116849','#bd3745']) {
        const image = await sharp({create:{width:20,height:32,channels:3,background:color}}).png().toBuffer();
        const saved = await upload(image);
        assert.equal(saved.statusCode, 200);
        const data = await get();
        assert.equal(data, saved.json().photo);
        assert.notEqual(data, previous);
        const meta = await sharp(Buffer.from(data.split(',')[1], 'base64')).metadata();
        assert.deepEqual([meta.width, meta.height, meta.format], [240, 240, 'jpeg']);
        previous = data;
      }
      assert.equal((await app.inject({method:'DELETE', url, headers})).statusCode, 200);
      assert.equal(await get(), null);
    } finally {
      if (original) await pool.execute('INSERT INTO profile_photos(user_id,image_bytes) VALUES(?,?) ON DUPLICATE KEY UPDATE image_bytes=VALUES(image_bytes)', [principal.userId, Buffer.from(original.split(',')[1], 'base64')]);
      else await pool.execute('DELETE FROM profile_photos WHERE user_id=?',[principal.userId]);
    }
  });

  it('uses the current school for dashboard totals and preserves the global workspace', async () => {
    const headers = (token: string) => ({ authorization: 'Bearer ' + token });
    const get = async (token: string, url: string) => {
      const res = await app.inject({ method: 'GET', url, headers: headers(token) });
      assert.equal(res.statusCode, 200);
      return res.json();
    };
    const principal = (await get(principalToken, '/api/v1/auth/me')).user;
    const school = principal.schoolId;
    const admin = (await get(superToken, '/api/v1/auth/me')).user;
    const workspace = admin.workspaces.find((w: {schoolId: number | null}) => w.schoolId === school);
    assert.ok(workspace);
    const switched = await app.inject({method: 'POST', url: '/api/v1/auth/switch-workspace', headers: headers(superToken), payload: {workspaceId: workspace.workspaceId}});
    assert.equal(switched.statusCode, 200);
    const schoolToken = switched.json().accessToken;
    const [counts] = await pool.query<RowDataPacket[]>(
      `SELECT (SELECT COUNT(*) FROM workspaces WHERE school_id=? AND is_active=1) AS activeCount,
              (SELECT COALESCE(SUM(amount),0) FROM saas_invoices WHERE school_id=? AND status='paid') AS paid`, [school, school]);
    for (const token of [principalToken, schoolToken]) {
      const overview = await get(token, '/api/v1/admin/overview');
      assert.equal(overview.schoolsCount, 1);
      assert.equal(overview.workspacesCount, Number(counts[0].activeCount));
      assert.equal(overview.saasRevenuePaid, Number(counts[0].paid));
      assert.equal((await get(token, '/api/v1/dashboard/advanced')).kpis.schoolsCount, 1);
    }
    assert.ok((await get(superToken, '/api/v1/admin/overview')).schoolsCount > 1);
    for (const url of ['/api/v1/admin/overview', '/api/v1/dashboard/advanced', '/api/v1/admin/saas']) {
      assert.equal((await app.inject({method: 'GET', url, headers: headers(parentToken)})).statusCode, 403);
    }
    for (const url of ['/api/v1/admin/saas', '/api/v1/admin/backups']) {
      assert.equal((await app.inject({method: 'GET', url, headers: headers(principalToken)})).statusCode, 403);
    }
  });

  it('applies application distribution permissions to the installer file itself',async()=>{
    const [prior]=await pool.query<RowDataPacket[]>("SELECT restricted FROM artifact_access WHERE artifact='driver-gps'");
    const headers={authorization:'Bearer '+superToken};
    try{
      const saved=await app.inject({method:'PUT',url:'/api/v1/admin/download-policy',headers,payload:{artifact:'driver-gps',restricted:true}});
      assert.equal(saved.statusCode,200);
      const url='/api/v1/downloads/apk/driver-gps';
      assert.equal((await app.inject({method:'GET',url})).statusCode,401);
      assert.equal((await app.inject({method:'GET',url,headers:{authorization:'Bearer '+parentToken}})).statusCode,403);
      assert.equal((await app.inject({method:'GET',url,headers})).rawPayload.subarray(0,2).toString(),'PK');
    }finally{
      if(prior.length)await pool.execute("UPDATE artifact_access SET restricted=? WHERE artifact='driver-gps'",[prior[0].restricted]);
      else await pool.execute("DELETE FROM artifact_access WHERE artifact='driver-gps'");
    }
  });

  it('issues a school device key for the Windows agent and revokes it',async()=>{
    const suffix=Date.now().toString(36),code='QA-'+suffix,headers={authorization:'Bearer '+superToken};
    const [created]=await pool.execute('INSERT INTO schools(code,name,slug) VALUES(?,?,?)',[code,'Agent test school',code.toLowerCase()]);
    const schoolId=(created as {insertId:number}).insertId;
    try{
      await pool.execute(`INSERT INTO device_registry(school_id,device_type,device_code,serial_or_imei,name,vendor,protocol,ip_or_route,location_or_vehicle)
        VALUES(?,'biometric',?,?,'QA terminal','QA','local','local','QA')`,[schoolId,code,code]);
      const issued=await app.inject({method:'POST',url:'/api/v1/admin/agent-keys',headers,payload:{schoolId}});
      assert.equal(issued.statusCode,201);
      const key=issued.json().key;
      const send=()=>app.inject({method:'POST',url:'/api/v1/biometric/agent-sync',headers:{'x-device-key':key},
        payload:{deviceCode:code,serialNumber:code,punches:[{biometricUid:'QA-1',punchTime:'2026-12-08 09:00:00'}]}});
      assert.equal((await send()).statusCode,201);
      const list=await app.inject({method:'GET',url:'/api/v1/admin/agent-keys',headers});
      assert.ok(list.json().schools.includes(schoolId));assert.equal(list.payload.includes(key),false);
      const revoked=await app.inject({method:'DELETE',url:'/api/v1/admin/agent-keys/'+schoolId,headers});
      assert.equal(revoked.statusCode,200);assert.equal((await send()).statusCode,404);
    }finally{await pool.execute('DELETE FROM schools WHERE id=?',[schoolId]);}
  });

  it('RBAC strictly blocks Parent and Principal from Super Admin endpoints', async () => {
    const parentAttempt = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/schools',
      headers: { authorization: `Bearer ${parentToken}` },
      payload: {
        code: 'ROGUE',
        name: 'Rogue School',
        slug: 'rogue-school',
        email: 'r@rogue.edu',
        phone: '+91-9999999999',
      },
    });
    assert.equal(parentAttempt.statusCode, 403);

    const principalAttempt = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/schools',
      headers: { authorization: `Bearer ${principalToken}` },
      payload: {
        code: 'ROGUE2',
        name: 'Rogue School 2',
        slug: 'rogue-school-2',
        email: 'r2@rogue.edu',
        phone: '+91-9999999999',
      },
    });
    assert.equal(principalAttempt.statusCode, 403);

    const parentUsersAttempt = await app.inject({
      method: 'GET',
      url: '/api/v1/users',
      headers: { authorization: `Bearer ${parentToken}` },
    });
    assert.equal(parentUsersAttempt.statusCode, 403);
  });

  it('Super Admin can CRUD Schools, Workspaces, Roles, and Multi-Workspace User Assignments', async () => {
    const createSchool = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/schools',
      headers: { authorization: `Bearer ${superToken}` },
      payload: {
        code: 'AUDIT01',
        name: 'Audit Test Academy',
        slug: 'audit-test-academy',
        email: 'audit@academy.edu',
        phone: '+91-98111-22334',
        status: 'active',
        maxStudents: 1200,
      },
    });
    assert.equal(createSchool.statusCode, 201);
    const schoolId = createSchool.json().school.id;

    const createWs = await app.inject({
      method: 'POST',
      url: '/api/v1/workspaces',
      headers: { authorization: `Bearer ${superToken}` },
      payload: {
        schoolId,
        slug: 'audit_ws',
        name: 'Audit Finance Workspace',
        category: 'finance',
      },
    });
    assert.equal(createWs.statusCode, 201);
    const wsId = createWs.json().workspace.id;

    const createRole = await app.inject({
      method: 'POST',
      url: '/api/v1/roles',
      headers: { authorization: `Bearer ${superToken}` },
      payload: {
        schoolId,
        workspaceId: wsId,
        slug: 'audit_bursar',
        name: 'Audit Bursar',
        permissions: [
          { moduleKey: 'fees', create: true, view: true, edit: true, manage: true, delete: false, import: true, export: true, print: true },
          { moduleKey: 'reports', create: false, view: true, edit: false, manage: false, delete: false, import: false, export: true, print: true },
        ],
      },
    });
    assert.equal(createRole.statusCode, 201);
    const roleId = createRole.json().role.id;

    const createUser = await app.inject({
      method: 'POST',
      url: '/api/v1/users',
      headers: { authorization: `Bearer ${superToken}` },
      payload: {
        schoolId,
        userType: 'staff',
        fullName: 'Audit Staff Member',
        email: `audit.staff.${Date.now()}@academy.edu`,
        password: 'StaffUser@2026!',
        govId: 'PAN-AUDIT-9999',
        workspaceAssignments: [{ workspaceId: wsId, roleId, schoolId, isDefault: true }],
      },
    });
    assert.equal(createUser.statusCode, 201);
    const userId = createUser.json().user.id;

    const viewUser = await app.inject({
      method: 'GET',
      url: `/api/v1/users/${userId}`,
      headers: { authorization: `Bearer ${superToken}` },
    });
    assert.equal(viewUser.statusCode, 200);
    assert.equal(viewUser.json().user.govId, 'PAN-AUDIT-9999');

    await app.inject({ method: 'DELETE', url: `/api/v1/users/${userId}`, headers: { authorization: `Bearer ${superToken}` } });
    await app.inject({ method: 'DELETE', url: `/api/v1/roles/${roleId}`, headers: { authorization: `Bearer ${superToken}` } });
    await app.inject({ method: 'DELETE', url: `/api/v1/workspaces/${wsId}`, headers: { authorization: `Bearer ${superToken}` } });
    const delSchool = await app.inject({ method: 'DELETE', url: `/api/v1/admin/schools/${schoolId}`, headers: { authorization: `Bearer ${superToken}` } });
    assert.equal(delSchool.statusCode, 200);
  });

  it('Email SMTP configuration & test dispatch log to email_outbox safely', async () => {
    const getSmtp = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/smtp',
      headers: { authorization: `Bearer ${superToken}` },
    });
    assert.equal(getSmtp.statusCode, 200);
    assert.ok(getSmtp.json().smtp.host);

    const sendTest = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/smtp/test',
      headers: { authorization: `Bearer ${superToken}` },
      payload: {
        toEmail: 'parent@horizon.local',
        subject: 'Phase 1 Audit SMTP Test',
        message: 'Testing SMTP outbox delivery.',
      },
    });
    assert.equal(sendTest.statusCode, 200);
    assert.ok(['sent', 'captured_dev'].includes(sendTest.json().status));
  });

  it('Encrypted AES-256 Backup creation, verification, and cleanup work cleanly', async () => {
    const createBackup = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/backups',
      headers: { authorization: `Bearer ${superToken}` },
      payload: { label: 'phase1_audit' },
    });
    assert.equal(createBackup.statusCode, 201);
    const backupId = createBackup.json().backup.id;

    const verify = await app.inject({
      method: 'GET',
      url: `/api/v1/admin/backups/${backupId}/verify`,
      headers: { authorization: `Bearer ${superToken}` },
    });
    assert.equal(verify.statusCode, 200);
    assert.equal(verify.json().valid, true);
    assert.ok(verify.json().tablesCount >= 10);

    const del = await app.inject({
      method: 'DELETE',
      url: `/api/v1/admin/backups/${backupId}`,
      headers: { authorization: `Bearer ${superToken}` },
    });
    assert.equal(del.statusCode, 200);
  });

  it('Device Registry syncs with codebase config/devices.json', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/devices',
      headers: { authorization: `Bearer ${superToken}` },
    });
    assert.equal(res.statusCode, 200);
    assert.ok(res.json().devices.length >= 4);
    assert.ok(res.json().codebaseConfig.biometricDevices.length >= 2);
  });

  it('Shows unpaid and expiring subscriptions only to the responsible administrators', async () => {
    const suffix = Date.now().toString(36);
    const headers = {authorization: 'Bearer ' + superToken};
    const future = '2099-12-31';
    const create = await app.inject({method:'POST',url:'/api/v1/admin/schools',headers,payload:{
      code:'B'+suffix,name:'Billing QA '+suffix,slug:'billing-'+suffix,email:'billing@example.test',phone:'12345678',subscriptionEndsOn:future}});
    assert.equal(create.statusCode,201);
    const id = create.json().school.id;
    try {
      await pool.execute("UPDATE schools SET subscription_ends_on=CURDATE()-INTERVAL 1 DAY WHERE id=?",[id]);
      for (const status of ['paid','pending','cancelled']) {
        await pool.execute("INSERT INTO saas_invoices (school_id,invoice_number,amount,currency,status,due_date) VALUES (?,?,10,'INR',?,CURDATE()-INTERVAL 1 DAY)",[id,suffix+status,status]);
      }
      const endpoint='/api/v1/admin/subscription-alerts';
      const alerts = async (token:string) => app.inject({url:endpoint,headers:{authorization:'Bearer '+token}});
      const platform = await alerts(superToken);
      assert.equal(platform.statusCode,200);
      const forSchool = (res:typeof platform) => res.json().alerts.filter((a:{schoolId:number})=>a.schoolId===id);
      assert.deepEqual(forSchool(platform).map((a:{title:string})=>a.title).sort(),['Invoice overdue','Subscription expired']);
      assert.equal(forSchool(await alerts(principalToken)).length,0);
      assert.equal((await alerts(parentToken)).statusCode,403);
      await pool.execute("UPDATE schools SET subscription_ends_on=CURDATE()+INTERVAL 15 DAY WHERE id=?",[id]);
      await pool.execute("UPDATE saas_invoices SET due_date=CURDATE()+INTERVAL 6 DAY WHERE school_id=?",[id]);
      assert.deepEqual(forSchool(await alerts(superToken)).map((a:{title:string})=>a.title).sort(),['Invoice due','Subscription renewal due']);
      await pool.execute("UPDATE saas_invoices SET due_date=CURDATE()+INTERVAL 8 DAY WHERE school_id=?",[id]);
      const clear = await app.inject({method:'PUT',url:'/api/v1/admin/schools/'+id,headers,payload:{subscriptionEndsOn:null}});
      assert.equal(clear.statusCode,200);
      assert.deepEqual(forSchool(await alerts(superToken)),[]);
    } finally {
      await pool.execute('DELETE FROM saas_invoices WHERE school_id=?',[id]);
      await pool.execute('DELETE FROM schools WHERE id=?',[id]);
    }
  });

  it('Refresh token rotation works and revokes old token', async () => {
    const refreshRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/refresh',
      payload: { refreshToken: superRefresh },
    });
    assert.equal(refreshRes.statusCode, 200);
    assert.ok(refreshRes.json().accessToken);

    const replayRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/refresh',
      payload: { refreshToken: superRefresh },
    });
    assert.equal(replayRes.statusCode, 401);
  });
});
