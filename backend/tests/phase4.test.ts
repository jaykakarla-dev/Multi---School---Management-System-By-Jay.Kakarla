import { qaAccountPassword } from '../src/security/seedCredentials.js';
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import type { FastifyInstance } from 'fastify';
import { env } from '../src/config/env.js';
import { pool } from '../src/db/pool.js';
import { runSeed } from '../src/db/seed.js';
import { buildApp } from '../src/server.js';

let app: FastifyInstance;
let principalToken = '';
let driverToken = '';

describe('Phase 4 Deep Audit: ZKTeco ADMS, Live GPS, HR Payroll, Inventory Barcode, Library, Hostel, LMS & Python AI', () => {
  before(async () => {
    await runSeed();
    app = await buildApp();
    await app.ready();

    const pRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'principal@horizon.local', password: qaAccountPassword('principal@horizon.local') },
    });
    principalToken = pRes.json().accessToken;

    const dRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'driver@horizon.local', password: qaAccountPassword('driver@horizon.local') },
    });
    driverToken = dRes.json().accessToken;
  });

  after(async () => {
    await app.close();
    await pool.end();
  });

  it('ZKTeco ADMS /iclock/cdata handshake & ATTLOG push sync biometric attendance', async () => {
    const handshake = await app.inject({
      method: 'GET',
      url: '/iclock/cdata?SN=DEMO-TERMINAL-1',
    });
    assert.equal(handshake.statusCode, 200);
    assert.ok(handshake.body.includes('GET OPTION FROM: DEMO-TERMINAL-1'));

    const pushRes = await app.inject({
      method: 'POST',
      url: '/iclock/cdata?SN=DEMO-TERMINAL-1&table=ATTLOG',
      headers: { 'content-type': 'text/plain' },
      payload: '101\t2026-12-06 08:14:22\t0\t1\t0\t0\n',
    });
    assert.equal(pushRes.statusCode, 200);
    assert.equal(pushRes.body, 'OK: 1');

    // Also test Windows Biometric Agent batch sync endpoint
    const agentSync = await app.inject({
      method: 'POST',
      url: '/api/v1/biometric/agent-sync',
      headers: { 'x-device-key': env.DEVICE_INGEST_KEY },
      payload: {
        deviceCode: 'ZK-GATE-MAIN-01',
        serialNumber: 'DEMO-TERMINAL-1',
        syncedMode: 'exe_agent',
        punches: [{ biometricUid: '101', punchTime: '2026-12-06 08:15:00', verifyMode: 'Fingerprint' }],
      },
    });
    assert.equal(agentSync.statusCode, 201);
    assert.equal(agentSync.json().synced, 1);
    const retry = await app.inject({method:'POST',url:'/api/v1/biometric/agent-sync',headers:{'x-device-key':env.DEVICE_INGEST_KEY},payload:{
      deviceCode:'ZK-GATE-MAIN-01',serialNumber:'DEMO-TERMINAL-1',syncedMode:'offline_replay',punches:[{biometricUid:'101',punchTime:'2026-12-06 08:15:00',verifyMode:'Fingerprint'}]}});
    assert.equal(retry.statusCode,201);
    assert.equal(retry.json().duplicates,1);
    assert.equal(retry.json().inserted,0);
  });

  it('Driver JWT and Hardware GPS Key can ingest Live GPS coordinates', async () => {
    const gpsIngest = await app.inject({
      method: 'POST',
      url: '/api/v1/gps/ingest',
      headers: { authorization: `Bearer ${driverToken}` },
      payload: {
        deviceCode: 'GPS-BUS-01',
        latitude: 18.566512,
        longitude: 73.778211,
        speedKmh: 42.5,
        headingDeg: 120,
        tripStatus: 'en_route',
        nextStop: 'Aundh Chowk',
        etaMinutes: 4,
      },
    });
    assert.equal(gpsIngest.statusCode, 201);

    const liveRes = await app.inject({
      method: 'GET',
      url: '/api/v1/gps/live',
      headers: { authorization: `Bearer ${principalToken}` },
    });
    assert.equal(liveRes.statusCode, 200);
    assert.ok(liveRes.json().vehicles.length >= 2);
  });

  it('HR Payroll run, Inventory, Library issue/return, Hostel & LMS work end-to-end', async () => {
    const payrollRes = await app.inject({
      method: 'POST',
      url: '/api/v1/hr/payroll/run',
      headers: { authorization: `Bearer ${principalToken}` },
      payload: { payMonth: '2026-12' },
    });
    assert.equal(payrollRes.statusCode, 200);
    assert.ok(payrollRes.json().processed >= 2);

    const invRes = await app.inject({
      method: 'GET',
      url: '/api/v1/inventory',
      headers: { authorization: `Bearer ${principalToken}` },
    });
    assert.equal(invRes.statusCode, 200);
    assert.ok(invRes.json().items.length >= 3);

    const libRes = await app.inject({
      method: 'GET',
      url: '/api/v1/library',
      headers: { authorization: `Bearer ${principalToken}` },
    });
    assert.equal(libRes.statusCode, 200);
    const firstBookId = libRes.json().books[0].id;

    const issueRes = await app.inject({
      method: 'POST',
      url: '/api/v1/library/issue',
      headers: { authorization: `Bearer ${principalToken}` },
      payload: {
        bookId: firstBookId,
        borrowerName: 'Ananya Sharma',
        borrowerRef: 'HIA-2026-101',
        dueDate: '2026-12-20',
      },
    });
    assert.equal(issueRes.statusCode, 201);
    const issueId = issueRes.json().id;

    const retRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/library/issues/${issueId}/return`,
      headers: { authorization: `Bearer ${principalToken}` },
    });
    assert.equal(retRes.statusCode, 200);

    const hostelRes = await app.inject({
      method: 'GET',
      url: '/api/v1/hostel',
      headers: { authorization: `Bearer ${principalToken}` },
    });
    assert.equal(hostelRes.statusCode, 200);
    assert.ok(hostelRes.json().rooms.length >= 2);

    const lmsRes = await app.inject({
      method: 'GET',
      url: '/api/v1/lms/materials',
      headers: { authorization: `Bearer ${principalToken}` },
    });
    assert.equal(lmsRes.statusCode, 200);
    assert.ok(lmsRes.json().materials.length >= 3);
  });

  it('AI Assistant queries live XAMPP MySQL metrics via Python FastAPI engine', async () => {
    const aiRes = await app.inject({
      method: 'POST',
      url: '/api/v1/ai/ask',
      headers: { authorization: `Bearer ${principalToken}` },
      payload: { prompt: 'Summarize our live fee collection and attendance' },
    });
    assert.equal(aiRes.statusCode, 200);
    assert.ok(aiRes.json().answer.length > 15);
    assert.ok(aiRes.json().metrics.studentsCount >= 1);
  });
});
