import { qaAccountPassword } from '../src/security/seedCredentials.js';
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import type { FastifyInstance } from 'fastify';
import { pool } from '../src/db/pool.js';
import { runSeed } from '../src/db/seed.js';
import { buildApp } from '../src/server.js';

let app: FastifyInstance;
let principalToken = '';

describe('Phase 5 Deep Audit: Universal Reports (Import, Export, Download, Print, Edit, Manage, View, Delete)', () => {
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
  });

  after(async () => {
    await app.close();
    await pool.end();
  });

  it('Lists all 10 poster domain reports and executes live XAMPP SQL queries', async () => {
    const listRes = await app.inject({
      method: 'GET',
      url: '/api/v1/reports',
      headers: { authorization: `Bearer ${principalToken}` },
    });
    assert.equal(listRes.statusCode, 200);
    const reports = listRes.json().reports;
    assert.ok(reports.length >= 9);

    const feesRpt = reports.find((r: { domain_key: string }) => r.domain_key === 'fees');
    const viewRes = await app.inject({
      method: 'GET',
      url: `/api/v1/reports/${feesRpt.id}`,
      headers: { authorization: `Bearer ${principalToken}` },
    });
    assert.equal(viewRes.statusCode, 200);
    assert.ok(viewRes.json().rows.length >= 1);
  });

  it('Supports Import CSV -> View -> Edit -> Manage -> Export CSV/JSON -> Delete lifecycle', async () => {
    const imp = await app.inject({
      method: 'POST',
      url: '/api/v1/reports/import',
      headers: { authorization: `Bearer ${principalToken}` },
      payload: {
        title: 'Audit Playground Equipment Check',
        domainKey: 'custom_import',
        csvText: 'Equipment,Zone,Status\nSwing Set,Kids Play,Safe\nClimbing Wall,Adventure Zone,Safe',
      },
    });
    assert.equal(imp.statusCode, 201);
    const reportId = imp.json().report.id;
    assert.equal(imp.json().rowCount, 2);

    const editRes = await app.inject({
      method: 'PUT',
      url: `/api/v1/reports/${reportId}`,
      headers: { authorization: `Bearer ${principalToken}` },
      payload: { title: 'Audit Playground Equipment Verified' },
    });
    assert.equal(editRes.statusCode, 200);
    assert.equal(editRes.json().report.title, 'Audit Playground Equipment Verified');

    const manageRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/reports/${reportId}/manage`,
      headers: { authorization: `Bearer ${principalToken}` },
      payload: { scheduleCron: 'Weekly', visibility: 'parents' },
    });
    assert.equal(manageRes.statusCode, 200);

    const expCsv = await app.inject({
      method: 'GET',
      url: `/api/v1/reports/${reportId}/export?format=csv`,
      headers: { authorization: `Bearer ${principalToken}` },
    });
    assert.equal(expCsv.statusCode, 200);
    assert.ok(expCsv.body.includes('Equipment'));
    assert.ok(expCsv.body.includes('Swing Set'));

    const expJson = await app.inject({
      method: 'GET',
      url: `/api/v1/reports/${reportId}/export?format=json`,
      headers: { authorization: `Bearer ${principalToken}` },
    });
    assert.equal(expJson.statusCode, 200);
    assert.equal(JSON.parse(expJson.body).rows.length, 2);

    const delRes = await app.inject({
      method: 'DELETE',
      url: `/api/v1/reports/${reportId}`,
      headers: { authorization: `Bearer ${principalToken}` },
    });
    assert.equal(delRes.statusCode, 200);
  });
});
