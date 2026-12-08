import {sha256Hex} from '../security/crypto.js';
import type { FastifyInstance } from 'fastify';
import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { z } from 'zod';
import { env } from '../config/env.js';
import { execResult, queryRows, withTransaction } from '../db/pool.js';
import { requirePermission } from '../security/rbac.js';
import { recordAudit } from '../services/audit.js';

const AgentSyncSchema = z.object({
  deviceCode: z.string().min(2).max(64),
  serialNumber: z.string().min(2).max(100),
  syncedMode: z.enum(['adms_push', 'exe_agent', 'offline_replay']).default('exe_agent'),
  punches: z
    .array(
      z.object({
        biometricUid: z.string().min(1).max(48),
        punchTime: z.string().min(8).max(32),
        verifyMode: z.string().default('Fingerprint'),
        punchState: z.string().default('Check-In'),
      })
    )
    .min(1),
});

const AttendanceMarkSchema = z.object({
  personType: z.enum(['student', 'staff']).default('student'),
  personId: z.coerce.number().int().positive(),
  personName: z.string().min(2).max(160),
  attendanceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  status: z.enum(['present', 'absent', 'late', 'half_day', 'excused']).default('present'),
  remarks: z.string().max(255).optional().nullable(),
});

async function resolvePersonByBiometricUid(schoolId: number, uid: string, conn?: PoolConnection): Promise<{ type: 'student' | 'staff'; id: number; name: string } | null> {
  const lookup = async (sql:string) => conn ? (await conn.execute<RowDataPacket[]>(sql,[schoolId,uid]))[0] : queryRows<RowDataPacket>(sql,[schoolId,uid]);
  const stu = await lookup("SELECT id,full_name FROM students WHERE school_id=? AND biometric_uid=? LIMIT 1");
  if (stu[0]) return {type:'student',id:stu[0].id,name:stu[0].full_name};
  const emp = await lookup("SELECT id,full_name FROM hr_employees WHERE school_id=? AND biometric_uid=? LIMIT 1");
  if (emp[0]) return {type:'staff',id:emp[0].id,name:emp[0].full_name};
  return null;
}

export async function biometricRoutes(app: FastifyInstance): Promise<void> {
  // ZKTeco ADMS Handshake (GET /iclock/cdata)
  app.get('/iclock/cdata', async (req, reply) => {
    const q = req.query as { SN?: string };
    if (q.SN) {
      await execResult(`UPDATE device_registry SET last_seen_at = NOW(), status = 'online' WHERE serial_or_imei = ?`, [q.SN]);
    }
    return reply.type('text/plain').send(`GET OPTION FROM: ${q.SN ?? 'UNKNOWN'}\nStamp=9999\nOpStamp=9999\nErrorDelay=30\nDelay=10\nTransInterval=1\nRealtime=1\n`);
  });

  // ZKTeco ADMS Attendance Push (POST /iclock/cdata)
  app.post('/iclock/cdata', async (req, reply) => {
    const q = req.query as { SN?: string; table?: string };
    const sn = q.SN ?? 'UNKNOWN';
    const devRows = await queryRows<RowDataPacket>(`SELECT school_id, device_code FROM device_registry WHERE serial_or_imei = ? LIMIT 1`, [sn]);
    const schoolId = Number(devRows[0]?.school_id ?? 1);
    const deviceCode = String(devRows[0]?.device_code ?? `ZK-${sn.slice(-6)}`);

    const rawBody = typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? '');
    const lines = rawBody.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    let processed = 0;

    for (const line of lines) {
      const parts = line.split('\t');
      const uid = parts[0]?.trim();
      const punchTime = parts[1]?.trim() || new Date().toISOString().slice(0, 19).replace('T', ' ');
      if (!uid) continue;

      const person = await resolvePersonByBiometricUid(schoolId, uid);
      await execResult(
        `INSERT INTO biometric_logs (school_id, device_code, serial_number, biometric_uid, person_name, punch_time, verify_mode, punch_state, raw_payload, synced_mode)
         VALUES (?, ?, ?, ?, ?, ?, 'Fingerprint/ADMS', 'Check-In', ?, 'adms_push')`,
        [schoolId, deviceCode, sn, uid, person?.name ?? `UID ${uid}`, punchTime, line.slice(0, 250)]
      );

      if (person) {
        const datePart = punchTime.slice(0, 10);
        const timePart = punchTime.slice(11, 19) || '08:00:00';
        await execResult(
          `INSERT INTO attendance_records (school_id, person_type, person_id, person_name, attendance_date, status, source, device_code, check_in_time)
           VALUES (?, ?, ?, ?, ?, 'present', 'biometric_adms', ?, ?)
           ON DUPLICATE KEY UPDATE check_out_time = VALUES(check_in_time), source = 'biometric_adms', device_code = VALUES(device_code)`,
          [schoolId, person.type, person.id, person.name, datePart, deviceCode, timePart]
        );
      }
      processed += 1;
    }

    await execResult(`UPDATE device_registry SET last_seen_at = NOW(), status = 'online' WHERE serial_or_imei = ?`, [sn]);
    return reply.type('text/plain').send(`OK: ${processed}`);
  });

  // Biometric Agent Windows .EXE Batch Sync Endpoint
  app.post('/api/v1/biometric/agent-sync', async (req, reply) => {
    const keyHeader = req.headers['x-device-key'];
    const hasAuth = Boolean(req.headers.authorization);
    const legacyKey = !!env.DEVICE_INGEST_KEY && keyHeader === env.DEVICE_INGEST_KEY;
    const provisionedKey = typeof keyHeader === 'string' && /^agent_[A-Za-z0-9_-]{43}$/.test(keyHeader) ? keyHeader : null;
    if (!hasAuth && !legacyKey && !provisionedKey) {
      return reply.code(401).send({ error: 'Invalid device ingest key or authorization token' });
    }

    if (hasAuth) {
      await requirePermission('attendance','create')(req,reply);
      if (reply.sent) return;
    }
    const parsed = AgentSyncSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid biometric sync payload', details: parsed.error.flatten() });
    const d = parsed.data;

    const applied = await withTransaction(async conn => {
      const [devices] = await conn.execute<RowDataPacket[]>("SELECT school_id FROM device_registry WHERE device_code=? AND serial_or_imei=? AND device_type='biometric' AND enabled=1 FOR UPDATE",[d.deviceCode,d.serialNumber]);
      if (!devices[0] || (req.auth && req.auth.userType !== 'super_admin' && devices[0].school_id !== req.auth.schoolId)) return null;
      const schoolId=Number(devices[0].school_id);
      if (!hasAuth && !legacyKey) {
        const [keys] = await conn.execute<RowDataPacket[]>('SELECT school_id FROM agent_school_keys WHERE school_id=? AND key_hash=? LOCK IN SHARE MODE',[schoolId,sha256Hex(provisionedKey!)]);
        if (!keys.length) return null;
      }
      let synced = 0;
      for (const p of d.punches) {
        const [duplicates]=await conn.execute<RowDataPacket[]>("SELECT id FROM biometric_logs WHERE school_id=? AND device_code=? AND biometric_uid=? AND punch_time=? AND punch_state=? LIMIT 1",[schoolId,d.deviceCode,p.biometricUid,p.punchTime,p.punchState]);
        if (duplicates.length) continue;
        const person = await resolvePersonByBiometricUid(schoolId, p.biometricUid,conn);
        await conn.execute(
          `INSERT INTO biometric_logs (school_id, device_code, serial_number, biometric_uid, person_name, punch_time, verify_mode, punch_state, synced_mode)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [schoolId, d.deviceCode, d.serialNumber, p.biometricUid, person?.name ?? `UID ${p.biometricUid}`, p.punchTime, p.verifyMode, p.punchState, d.syncedMode]
        );

        if (person) {
          const datePart = p.punchTime.slice(0, 10);
          const timePart = p.punchTime.slice(11, 19) || '08:05:00';
          await conn.execute(
            `INSERT INTO attendance_records (school_id, person_type, person_id, person_name, attendance_date, status, source, device_code, check_in_time)
             VALUES (?, ?, ?, ?, ?, 'present', 'biometric_adms', ?, ?)
             ON DUPLICATE KEY UPDATE check_out_time = VALUES(check_in_time), device_code = VALUES(device_code)`,
            [schoolId, person.type, person.id, person.name, datePart, d.deviceCode, timePart]
          );
        }
        synced += 1;
      }

      await conn.execute(`UPDATE device_registry SET last_seen_at = NOW(), status = 'online' WHERE device_code = ?`, [d.deviceCode]);
      return {schoolId,synced};
    });
    if(!applied) return reply.code(404).send({error:'Enabled school terminal unavailable'});
    const {schoolId,synced}=applied;
    await recordAudit({
      schoolId,
      action: 'BIOMETRIC_AGENT_SYNC',
      moduleKey: 'attendance',
      entityType: 'device',
      entityId: d.deviceCode,
      summary: `Synced ${synced} biometric punches via ${d.syncedMode} from ${d.deviceCode}`,
      ipAddress: req.ip,
    });

    return reply.code(201).send({ synced:d.punches.length, inserted:synced, duplicates:d.punches.length-synced, deviceCode:d.deviceCode, mode:d.syncedMode });
  });

  // Attendance Records & Biometric Logs CRUD
  app.get('/api/v1/attendance', { preHandler: requirePermission('attendance', 'view') }, async (req, reply) => {
    const records =
      req.auth!.userType === 'super_admin'
        ? await queryRows<RowDataPacket>(`SELECT * FROM attendance_records ORDER BY attendance_date DESC, id DESC LIMIT 200`)
        : await queryRows<RowDataPacket>(`SELECT * FROM attendance_records WHERE school_id = ? ORDER BY attendance_date DESC, id DESC LIMIT 200`, [req.auth!.schoolId ?? 0]);

    const logs =
      req.auth!.userType === 'super_admin'
        ? await queryRows<RowDataPacket>(`SELECT * FROM biometric_logs ORDER BY id DESC LIMIT 100`)
        : await queryRows<RowDataPacket>(`SELECT * FROM biometric_logs WHERE school_id = ? ORDER BY id DESC LIMIT 100`, [req.auth!.schoolId ?? 0]);

    return reply.send({ records, biometricLogs: logs });
  });

  app.post('/api/v1/attendance', { preHandler: requirePermission('attendance', 'create') }, async (req, reply) => {
    const parsed = AttendanceMarkSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid attendance payload' });
    const d = parsed.data;
    const schoolId = req.auth!.schoolId ?? 1;
    await execResult(
      `INSERT INTO attendance_records (school_id, person_type, person_id, person_name, attendance_date, status, source, check_in_time, remarks)
       VALUES (?, ?, ?, ?, ?, ?, 'manual', CURTIME(), ?)
       ON DUPLICATE KEY UPDATE status = VALUES(status), remarks = VALUES(remarks)`,
      [schoolId, d.personType, d.personId, d.personName, d.attendanceDate, d.status, d.remarks ?? null]
    );
    return reply.code(201).send({ success: true });
  });

  app.delete('/api/v1/attendance/:id', { preHandler: requirePermission('attendance', 'delete') }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    await execResult(`DELETE FROM attendance_records WHERE id = ?`, [id]);
    return reply.send({ deleted: true });
  });
}
