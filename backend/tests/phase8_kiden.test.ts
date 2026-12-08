import { qaAccountPassword } from '../src/security/seedCredentials.js';
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import type { FastifyInstance } from 'fastify';
import { pool } from '../src/db/pool.js';
import { buildApp } from '../src/server.js';

let app: FastifyInstance;
let superToken = '';

describe('Phase 8 Audit: Advanced BI Dashboard & School Contact/Showcase Endpoints', () => {
  before(async () => {
    app = await buildApp();
    await app.ready();
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'superadmin@multischoolerp.local', password: qaAccountPassword('superadmin@multischoolerp.local') },
    });
    superToken = res.json().accessToken;
  });

  after(async () => {
    await app.close();
    await pool.end();
  });

  it('Public school showcase and contact inquiry persist to XAMPP MariaDB', async () => {
    const showRes = await app.inject({ method: 'GET', url: '/api/v1/public/school-showcase' });
    assert.equal(showRes.statusCode, 200);
    assert.ok(showRes.json().schools.length >= 2);
    assert.ok(showRes.json().news.length >= 1);

    const contactRes = await app.inject({
      method: 'POST',
      url: '/api/v1/public/contact',
      payload: {
        fullName: 'Meera Parent',
        email: 'meera.parent@example.edu',
        phone: '+91-98200-11122',
        subject: 'Kindergarten Play Group Visit',
        message: 'Would like to book a morning tour of the LKG classrooms and play park.',
      },
    });
    assert.equal(contactRes.statusCode, 201);
    assert.ok(contactRes.json().ticketNo.startsWith('CNT-'));
  });

  it('Advanced Executive BI Dashboard returns live KPIs, charts, biometric & GPS streams', async () => {
    const dashRes = await app.inject({
      method: 'GET',
      url: '/api/v1/dashboard/advanced',
      headers: { authorization: `Bearer ${superToken}` },
    });
    assert.equal(dashRes.statusCode, 200);
    const body = dashRes.json();
    assert.ok(body.kpis.studentsTotal >= 1);
    assert.ok(Array.isArray(body.monthlyTrend));
    assert.ok(body.monthlyTrend.length === 6);
    assert.ok(Array.isArray(body.classDistribution));
    assert.ok(Array.isArray(body.liveVehicles));
  });

  it('Parent submits Leave Letter & School approves + Transport Route Detail & GPS return live data', async () => {
    const parentLogin = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'parent@horizon.local', password: qaAccountPassword('parent@horizon.local') },
    });
    assert.equal(parentLogin.statusCode, 200);
    const parentToken = parentLogin.json().accessToken;

    const childRes = await app.inject({
      method: 'GET',
      url: '/api/v1/students',
      headers: { authorization: `Bearer ${parentToken}` },
    });
    assert.equal(childRes.statusCode, 200);
    const stuId = childRes.json().students[0]?.id;
    assert.ok(stuId);

    const createLeave = await app.inject({
      method: 'POST',
      url: '/api/v1/student-leaves',
      headers: { authorization: `Bearer ${parentToken}` },
      payload: {
        studentId: stuId,
        leaveType: 'Sick',
        startDate: '2026-12-14',
        endDate: '2026-12-15',
        reason: 'Seasonal fever rest',
        letterBody: 'Dear Principal, please grant 2 days medical rest leave.',
      },
    });
    assert.equal(createLeave.statusCode, 201);
    const leaveId = createLeave.json().leave.id;

    const approveRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/student-leaves/${leaveId}/manage`,
      headers: { authorization: `Bearer ${superToken}` },
      payload: { status: 'approved', schoolRemarks: 'Get well soon — approved by office.' },
    });
    assert.equal(approveRes.statusCode, 200);

    await app.inject({
      method: 'DELETE',
      url: `/api/v1/student-leaves/${leaveId}`,
      headers: { authorization: `Bearer ${superToken}` },
    });

    const routeRes = await app.inject({
      method: 'GET',
      url: '/api/v1/transport/routes/1',
      headers: { authorization: `Bearer ${parentToken}` },
    });
    assert.equal(routeRes.statusCode, 200);
    assert.ok(Array.isArray(routeRes.json().route.stops));
  });
});
