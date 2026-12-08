import { qaAccountPassword } from '../src/security/seedCredentials.js';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import type { FastifyInstance } from 'fastify';
import { pool } from '../src/db/pool.js';
import { buildApp } from '../src/server.js';

let app: FastifyInstance;
let superToken = '';
let principalToken = '';

describe('Phase 12 Security Audit: RSA-OAEP Login, 16-Digit User Keys, Developer Key Gate, Anti-Brute-Force & Installer', () => {
  before(async () => {
    app = await buildApp();
    await app.ready();

    const sRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'superadmin@multischoolerp.local', password: qaAccountPassword('superadmin@multischoolerp.local') },
    });
    superToken = sRes.json().accessToken;

    const pRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'principal@horizon.local', password: qaAccountPassword('principal@horizon.local') },
    });
    principalToken = pRes.json().accessToken;
  });

  after(async () => {
    await app.inject({
      method: 'POST',
      url: '/api/v1/admin/security-attempts/unlock',
      headers: { authorization: `Bearer ${superToken}` },
      payload: {},
    });
    await app.close();
    await pool.end();
  });

  it('RSA-OAEP-256 encrypted login works end-to-end and blocks replay of single-use nonce', async () => {
    const pkRes = await app.inject({ method: 'GET', url: '/api/v1/auth/public-key' });
    assert.equal(pkRes.statusCode, 200);
    const { spkiBase64, nonce, algorithm } = pkRes.json();
    assert.equal(algorithm, 'RSA-OAEP-256');

    const spkiKey = crypto.createPublicKey({
      key: Buffer.from(spkiBase64, 'base64'),
      format: 'der',
      type: 'spki',
    });
    const encryptedCredentials = crypto
      .publicEncrypt(
        { key: spkiKey, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' },
        Buffer.from(
          JSON.stringify({ email: 'superadmin@multischoolerp.local', password: qaAccountPassword('superadmin@multischoolerp.local'), nonce }),
          'utf8'
        )
      )
      .toString('base64');

    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/encrypted-login',
      payload: { encryptedCredentials },
    });
    assert.equal(loginRes.statusCode, 200);
    assert.equal(loginRes.json().security.transportEncrypted, true);

    // Replay attack must fail cleanly
    const replayRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/encrypted-login',
      payload: { encryptedCredentials },
    });
    assert.equal(replayRes.statusCode, 401);
  });

  it('One-click Demo Login works in dev without leaking passwords and marks demoPreviewMode', async () => {
    const demoDir = await app.inject({ method: 'GET', url: '/api/v1/auth/demo-accounts' });
    assert.equal(demoDir.statusCode, 200);
    assert.equal('passwordHint' in demoDir.json().accounts[0], false, 'Demo directory must not leak plaintext passwords');

    const demoLogin = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/demo-login',
      payload: { email: 'parent@horizon.local' },
    });
    assert.equal(demoLogin.statusCode, 200);
    assert.equal(demoLogin.json().security.demoPreviewMode, true);
  });

  it('Enforces brute-force lockout after 5 wrong attempts on Developer Key & Login and allows Super Admin unlock', async () => {
    const targetEmail = 'bruteforce-test@example.edu';
    for (let i = 1; i <= 5; i++) {
      const attempt = await app.inject({
        method: 'POST',
        url: '/api/v1/install/verify-developer-key',
        payload: { developerKey: `DEV-WRONG-0000-0000-000${i}`, boundEmail: targetEmail },
      });
      if (i < 5) {
        assert.equal(attempt.statusCode, 403);
      } else {
        assert.equal(attempt.statusCode, 429, '5th consecutive wrong attempt must trigger 429 lockout');
      }
    }

    const blocked = await app.inject({
      method: 'POST',
      url: '/api/v1/install/verify-developer-key',
      payload: { developerKey: 'DEV-WRONG-9999-9999-9999', boundEmail: targetEmail },
    });
    assert.equal(blocked.statusCode, 429);

    const unlock = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/security-attempts/unlock',
      headers: { authorization: `Bearer ${superToken}` },
      payload: {},
    });
    assert.equal(unlock.statusCode, 200);
  });

  it('Generates user-matched 16-digit key & encrypted Developer Key and gates full installation', async () => {
    // Non-super-admin cannot access key vault
    const denied = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/license-keys',
      headers: { authorization: `Bearer ${principalToken}` },
    });
    assert.equal(denied.statusCode, 403);

    // Find principal user id
    const vaultBefore = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/license-keys',
      headers: { authorization: `Bearer ${superToken}` },
    });
    assert.equal(vaultBefore.statusCode, 200);
    const principalUser = vaultBefore.json().users.find((u: { email: string }) => u.email === 'principal@horizon.local');
    assert.ok(principalUser);

    // Generate 16-digit customer key bound strictly to principal@horizon.local
    const createKey = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/license-keys',
      headers: { authorization: `Bearer ${superToken}` },
      payload: {
        userId: principalUser.id,
        keyLabel: 'Phase 12 Verification Key',
        installScope: 'full_install',
        maxActivations: 3,
      },
    });
    assert.equal(createKey.statusCode, 201);
    const { id: licenseKeyId, plaintextKeyOnce: licKey } = createKey.json();
    assert.match(licKey, /^\d{4}-\d{4}-\d{4}-\d{4}$/, 'Customer key must be 16 digits formatted XXXX-XXXX-XXXX-XXXX');

    // Reveal AES-256-GCM encrypted key cleanly
    const revealRes = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/license-keys/${licenseKeyId}/reveal`,
      headers: { authorization: `Bearer ${superToken}` },
      payload: {},
    });
    assert.equal(revealRes.statusCode, 200);
    assert.equal(revealRes.json().decryptedKey, licKey);

    // Using Principal's 16-digit key for Parent email MUST FAIL (strict user match!)
    const wrongUserMatch = await app.inject({
      method: 'POST',
      url: '/api/v1/install/verify-license',
      payload: { boundEmail: 'parent@horizon.local', licenseKey: licKey },
    });
    assert.equal(wrongUserMatch.statusCode, 403);

    // Correct user match succeeds
    const goodMatch = await app.inject({
      method: 'POST',
      url: '/api/v1/install/verify-license',
      payload: { boundEmail: 'principal@horizon.local', licenseKey: licKey },
    });
    assert.equal(goodMatch.statusCode, 200);
    assert.equal(goodMatch.json().verified, true);

    // Create & reveal active Developer Key
    const devCreate = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/developer-keys',
      headers: { authorization: `Bearer ${superToken}` },
      payload: { keyName: 'Phase 12 Test Developer Key', revokePrevious: false },
    });
    assert.equal(devCreate.statusCode, 201);
    const devKey = devCreate.json().plaintextDeveloperKeyOnce;
    const devKeyId = devCreate.json().id;

    // Bypass attempt without valid install token / wrong developer key MUST fail
    const badInstall = await app.inject({
      method: 'POST',
      url: '/api/v1/install/complete',
      payload: {
        organizationName: 'Bypass School',
        schoolCode: 'BYPASS',
        officialEmail: 'bypass@school.edu',
        phone: '+91-9800000000',
        adminName: 'Rogue Installer',
        boundEmail: 'principal@horizon.local',
        licenseKey: licKey,
        developerKey: 'DEV-FAKE-0000-0000-0000',
        installAuthToken: 'forged.token.value.123456',
      },
    });
    assert.equal(badInstall.statusCode, 403);

    // Valid Developer Key verification issues signed installAuthToken
    const devVerify = await app.inject({
      method: 'POST',
      url: '/api/v1/install/verify-developer-key',
      payload: { developerKey: devKey, boundEmail: 'principal@horizon.local', licenseKeyId },
    });
    assert.equal(devVerify.statusCode, 200);
    const { installAuthToken } = devVerify.json();
    assert.ok(installAuthToken);

    // Complete licensed installation cleanly
    const finishInstall = await app.inject({
      method: 'POST',
      url: '/api/v1/install/complete',
      payload: {
        organizationName: 'Horizon International Academy',
        schoolCode: 'HORIZON',
        officialEmail: 'admissions@horizonacademy.edu',
        phone: '+91-98200-11223',
        websiteTemplate: 'edukids',
        adminName: 'Dr. Meera Deshmukh',
        boundEmail: 'principal@horizon.local',
        licenseKey: licKey,
        developerKey: devKey,
        installAuthToken,
      },
    });
    assert.equal(finishInstall.statusCode, 201);
    assert.equal(finishInstall.json().installMode, 'installed_licensed');
    assert.equal(finishInstall.json().verifiedSeal, true);

    const guideHeaders={authorization:`Bearer ${principalToken}`};
    const guidePath='/api/v1/workspace-pages/students';
    const savedGuide=await app.inject({method:'PUT',url:guidePath,headers:guideHeaders,payload:{title:'School admissions',instructions:'Review each admission with the school office.'}});
    assert.equal(savedGuide.statusCode,200,savedGuide.body);
    const guide=await app.inject({method:'GET',url:guidePath,headers:guideHeaders});
    assert.equal(guide.json().page.title,'School admissions');
    assert.equal(guide.json().editable,true);

    // Public status confirms sealed installation & still leaks zero keys
    const statusRes = await app.inject({ method: 'GET', url: '/api/v1/install/status' });
    assert.equal(statusRes.statusCode, 200);
    assert.equal(statusRes.json().installMode, 'installed_licensed');
    assert.equal(statusRes.json().sealValid, true);
    assert.equal(JSON.stringify(statusRes.json()).includes(licKey), false);
    assert.equal(JSON.stringify(statusRes.json()).includes(devKey), false);

    // Clean up test keys and reset install state to demo_preview for clean UI showcase
    await app.inject({
      method: 'POST',
      url: '/api/v1/admin/installation/reset-demo',
      headers: { authorization: `Bearer ${superToken}` },
      payload: {},
    });
    const demoGuide=await app.inject({method:'GET',url:guidePath,headers:guideHeaders});
    assert.equal(demoGuide.json().editable,false);
    await app.inject({
      method: 'DELETE',
      url: `/api/v1/admin/license-keys/${licenseKeyId}`,
      headers: { authorization: `Bearer ${superToken}` },
    });
    await app.inject({
      method: 'DELETE',
      url: `/api/v1/admin/developer-keys/${devKeyId}`,
      headers: { authorization: `Bearer ${superToken}` },
    });
  });

  it('Automatically generates & saves AES-256 key on User Creation, exposed to Super Admin only', async () => {
    const uniqueEmail = `autokey.${Date.now()}@horizon.local`;
    const createdUser = await app.inject({
      method: 'POST',
      url: '/api/v1/users',
      headers: { authorization: `Bearer ${superToken}` },
      payload: {
        schoolId: 1,
        userType: 'staff',
        fullName: 'Auto Key Test Staff',
        email: uniqueEmail,
        password: 'StaffAuto@2026!',
      },
    });
    assert.equal(createdUser.statusCode, 201);
    const createdBody = createdUser.json();
    const newUid = createdBody.user.id;
    assert.ok(createdBody.adminLicenseKey?.id, 'Super Admin must receive auto-provisioned license key metadata');

    // Admin sees user's auto-saved encrypted key on User Detail
    const adminView = await app.inject({
      method: 'GET',
      url: `/api/v1/users/${newUid}`,
      headers: { authorization: `Bearer ${superToken}` },
    });
    assert.equal(adminView.statusCode, 200);
    assert.ok(adminView.json().user.adminLicenseKeys.length >= 1);
    assert.ok(String(adminView.json().user.adminLicenseKeys[0].encrypted_preview).startsWith('v1:'));

    // Non-Super-Admin (School Principal) MUST NOT receive adminLicenseKeys
    const nonAdminView = await app.inject({
      method: 'GET',
      url: `/api/v1/users/${newUid}`,
      headers: { authorization: `Bearer ${principalToken}` },
    });
    assert.equal(nonAdminView.statusCode, 200);
    assert.equal(nonAdminView.json().user.adminLicenseKeys.length, 0);

    // Cleanup user + auto-generated key
    await app.inject({
      method: 'DELETE',
      url: `/api/v1/admin/license-keys/${createdBody.adminLicenseKey.id}`,
      headers: { authorization: `Bearer ${superToken}` },
    });
    await app.inject({
      method: 'DELETE',
      url: `/api/v1/users/${newUid}`,
      headers: { authorization: `Bearer ${superToken}` },
    });
  });
});
