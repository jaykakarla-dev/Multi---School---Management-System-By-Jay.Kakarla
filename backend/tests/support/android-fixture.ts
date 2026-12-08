import { buildApp } from '../../src/server.js';
import { env } from '../../src/config/env.js';
import { queryRows, pool } from '../../src/db/pool.js';
import type { RowDataPacket } from 'mysql2/promise';

if (process.env.NODE_ENV !== 'test' || !/^multi_school_qa_[a-z0-9_]+$/.test(env.DB_NAME)) {
  throw new Error('Use an isolated QA database for emulator telemetry');
}
const app = await buildApp();
app.get('/qa-fixture', async () => {
  const rows = await queryRows<RowDataPacket>('SELECT id AS latestId, latitude, longitude, eta_minutes AS eta FROM gps_telemetry ORDER BY id DESC LIMIT 1');
  return { isolated: true, latestId: 0, ...rows[0] };
});
await app.listen({ host: '127.0.0.1', port: 4108 });
async function finish() { await app.close(); await pool.end(); }
process.once('SIGINT', () => void finish());
const timeout = setTimeout(() => void finish(), 10 * 60 * 1000);
timeout.unref();
