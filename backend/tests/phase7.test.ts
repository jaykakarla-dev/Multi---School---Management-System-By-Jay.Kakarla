import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import type { FastifyInstance } from 'fastify';
import { pool } from '../src/db/pool.js';
import { buildApp } from '../src/server.js';

let app: FastifyInstance;

describe('Phase 7 Deep Audit: Windows Biometric Agent .EXE & Java Android APK Downloads', () => {
  before(async () => {
    app = await buildApp();
    await app.ready();
  });

  after(async () => {
    await app.close();
    await pool.end();
  });

  it('Serves compiled Windows Biometric Agent .EXE binary', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/downloads/biometric-agent.exe',
    });
    assert.equal(res.statusCode, 200);
    assert.ok(res.rawPayload.length > 50_000, 'Expected real compiled PE32+ executable > 50KB');
    assert.equal(res.rawPayload.subarray(0, 2).toString('ascii'), 'MZ');
  });

  it('Serves all 3 compiled Native Java Android APKs (Parent/Student, Staff/Admin, Driver Live GPS)', async () => {
    for (const slug of ['parent-student', 'staff-admin', 'driver-gps']) {
      const res = await app.inject({
        method: 'GET',
        url: `/api/v1/downloads/apk/${slug}`,
      });
      assert.equal(res.statusCode, 200, `Missing compiled APK for ${slug}`);
      assert.ok(res.rawPayload.length > 500_000, `Expected real compiled APK > 500KB for ${slug}`);
      // APK files are ZIP containers starting with 'PK'
      assert.equal(res.rawPayload.subarray(0, 2).toString('ascii'), 'PK');
    }
  });
});
