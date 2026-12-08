import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { RowDataPacket } from 'mysql2/promise';
import { env } from '../config/env.js';
import { queryRows } from '../db/pool.js';
import { decryptAES256, encryptAES256 } from '../security/crypto.js';

export async function healthRoutes(app: FastifyInstance): Promise<void> {
  const instanceId = randomUUID();
  app.get('/api/v1/health', async () => {
    let dbOk = false;
    let dbVersion = 'unknown';
    try {
      const rows = await queryRows<RowDataPacket>(`SELECT VERSION() AS ver`);
      dbVersion = String(rows[0]?.ver ?? 'unknown');
      dbOk = true;
    } catch {
      dbOk = false;
    }

    let aesOk = false;
    try {
      const probe = 'aes-probe';
      aesOk = decryptAES256(encryptAES256(probe)) === probe;
    } catch {
      aesOk = false;
    }

    let pythonAiOk = false;
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 1500);
      const res = await fetch(`${env.PYTHON_AI_URL}/health`, { signal: ctrl.signal });
      clearTimeout(t);
      pythonAiOk = res.ok && (await res.json() as { service?: string }).service === 'python-ai-analytics';
    } catch {
      pythonAiOk = false;
    }

    return {
      status: dbOk && aesOk ? 'ok' : 'degraded',
      service: 'multi-school-erp',
      instanceId,
      version: '3.7.0',
      database: { connected: dbOk, engine: 'XAMPP MariaDB', version: dbVersion },
      security: { aes256Gcm: aesOk, rbac: true, jwt: true },
      pythonAi: { connected: pythonAiOk, url: env.PYTHON_AI_URL },
      timestamp: new Date().toISOString(),
    };
  });
}
