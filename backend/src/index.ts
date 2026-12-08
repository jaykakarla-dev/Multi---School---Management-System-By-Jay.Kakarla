import { env } from './config/env.js';
import type { RowDataPacket } from 'mysql2/promise';
import { pool } from './db/pool.js';
import { ensureCoreSchema } from './db/schema.js';
import { runSeed } from './db/seed.js';
import { buildApp } from './server.js';

async function start(): Promise<void> {
  await ensureCoreSchema();
  // The installer state is created at the end of the first seed. Subsequent
  // launches must preserve school settings, edited websites and assignments.
  const conn = await pool.getConnection();
  try {
    const lockName = 'school-erp:init:' + env.DB_NAME;
    const [lock] = await conn.query<RowDataPacket[]>('SELECT GET_LOCK(?, 60) AS acquired', [lockName]);
    if (!lock[0]?.acquired) throw new Error('Another ERP initialization is in progress');
    try {
      const [installed] = await conn.query<RowDataPacket[]>('SELECT id FROM installation_state LIMIT 1');
      if (!installed.length) await runSeed();
    } finally {
      await conn.query('SELECT RELEASE_LOCK(?)', [lockName]);
    }
  } finally {
    conn.release();
  }
  const app = await buildApp();
  await app.listen({ port: env.PORT, host: '0.0.0.0' });
  console.log(`Multi-School ERP Backend running on http://localhost:${env.PORT}`);
}

start().catch((err) => {
  console.error('Failed to start backend:', err);
  process.exit(1);
});
