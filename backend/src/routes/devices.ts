import type { FastifyInstance } from 'fastify';
import type { RowDataPacket } from 'mysql2/promise';
import { z } from 'zod';
import { loadDevicesConfig, saveDevicesConfig } from '../config/devices.js';
import { execResult, queryRows } from '../db/pool.js';
import { requirePermission } from '../security/rbac.js';
import { recordAudit } from '../services/audit.js';

const DeviceUpsertSchema = z.object({
  schoolId: z.number().int().positive().optional(),
  deviceType: z.enum(['biometric', 'gps']),
  deviceCode: z.string().min(2).max(64),
  serialOrImei: z.string().min(2).max(100),
  name: z.string().min(2).max(140),
  vendor: z.string().min(2).max(80).default('ZKTeco'),
  protocol: z.string().min(2).max(40).default('ADMS'),
  ipOrRoute: z.string().min(2).max(120),
  port: z.coerce.number().int().min(0).max(65535).default(4370),
  locationOrVehicle: z.string().min(2).max(140),
  syncIntervalSec: z.coerce.number().int().min(2).max(3600).default(30),
  offlineBuffer: z.boolean().default(true),
  enabled: z.boolean().default(true),
  syncToConfigFile: z.boolean().default(true),
});

async function syncDbDevicesToConfigFile(): Promise<void> {
  const rows = await queryRows<RowDataPacket>(
    `SELECT d.*, s.code AS school_code FROM device_registry d JOIN schools s ON s.id = d.school_id ORDER BY d.id ASC`
  );
  const biometricDevices = rows
    .filter((r) => r.device_type === 'biometric')
    .map((r) => ({
      deviceCode: String(r.device_code),
      serialNumber: String(r.serial_or_imei),
      name: String(r.name),
      vendor: String(r.vendor),
      protocol: String(r.protocol),
      ipAddress: String(r.ip_or_route),
      port: Number(r.port || 4370),
      schoolCode: String(r.school_code),
      location: String(r.location_or_vehicle),
      autoSyncSeconds: Number(r.sync_interval_sec || 30),
      offlineBufferEnabled: r.offline_buffer === 1,
      enabled: r.enabled === 1,
    }));

  const gpsDevices = rows
    .filter((r) => r.device_type === 'gps')
    .map((r) => ({
      deviceCode: String(r.device_code),
      imei: String(r.serial_or_imei),
      name: String(r.name),
      vendor: String(r.vendor),
      protocol: String(r.protocol),
      vehicleNumber: String(r.location_or_vehicle),
      schoolCode: String(r.school_code),
      routeCode: String(r.ip_or_route),
      pingIntervalSeconds: Number(r.sync_interval_sec || 5),
      enabled: r.enabled === 1,
    }));

  saveDevicesConfig({ biometricDevices, gpsDevices });
}

export async function deviceRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/v1/devices', { preHandler: requirePermission('devices', 'view') }, async (req, reply) => {
    const q = req.query as { type?: string };
    const clauses: string[] = [];
    const params: unknown[] = [];

    if (req.auth!.userType !== 'super_admin') {
      clauses.push('d.school_id = ?');
      params.push(req.auth!.schoolId ?? 0);
    }
    if (q.type === 'biometric' || q.type === 'gps') {
      clauses.push('d.device_type = ?');
      params.push(q.type);
    }
    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const devices = await queryRows<RowDataPacket>(
      `SELECT d.*, s.code AS school_code, s.name AS school_name
       FROM device_registry d JOIN schools s ON s.id = d.school_id
       ${whereSql}
       ORDER BY d.id ASC`,
      params
    );
    return reply.send({ devices, codebaseConfig: loadDevicesConfig() });
  });

  app.post('/api/v1/devices', { preHandler: requirePermission('devices', 'create') }, async (req, reply) => {
    const parsed = DeviceUpsertSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid device payload', details: parsed.error.flatten() });
    const d = parsed.data;
    const schoolId = req.auth!.userType === 'super_admin' ? (d.schoolId ?? req.auth!.schoolId ?? 1) : (req.auth!.schoolId ?? 1);

    try {
      const res = await execResult(
        `INSERT INTO device_registry
         (school_id, device_type, device_code, serial_or_imei, name, vendor, protocol, ip_or_route, port, location_or_vehicle, sync_interval_sec, offline_buffer, enabled, status, last_seen_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'online', NOW())`,
        [
          schoolId,
          d.deviceType,
          d.deviceCode,
          d.serialOrImei,
          d.name,
          d.vendor,
          d.protocol,
          d.ipOrRoute,
          d.port,
          d.locationOrVehicle,
          d.syncIntervalSec,
          d.offlineBuffer ? 1 : 0,
          d.enabled ? 1 : 0,
        ]
      );
      if (d.syncToConfigFile) {
        await syncDbDevicesToConfigFile();
      }
      await recordAudit({
        schoolId,
        userId: req.auth!.userId,
        action: 'REGISTER_DEVICE',
        moduleKey: 'devices',
        entityType: 'device',
        entityId: res.insertId,
        summary: `Registered ${d.deviceType} device ${d.deviceCode} (${d.serialOrImei})`,
        ipAddress: req.ip,
      });
      const rows = await queryRows<RowDataPacket>(`SELECT * FROM device_registry WHERE id = ?`, [res.insertId]);
      return reply.code(201).send({ device: rows[0] });
    } catch (err) {
      return reply.code(409).send({ error: err instanceof Error ? err.message : 'Device code already exists' });
    }
  });

  app.put('/api/v1/devices/:id', { preHandler: requirePermission('devices', 'edit') }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const parsed = DeviceUpsertSchema.partial().safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid device update' });

    const existing = await queryRows<RowDataPacket>(`SELECT * FROM device_registry WHERE id = ? LIMIT 1`, [id]);
    if (!existing[0]) return reply.code(404).send({ error: 'Device not found' });
    if (req.auth!.userType !== 'super_admin' && existing[0].school_id !== req.auth!.schoolId) {
      return reply.code(403).send({ error: 'Forbidden' });
    }

    const d = parsed.data;
    await execResult(
      `UPDATE device_registry SET
         name = COALESCE(?, name),
         serial_or_imei = COALESCE(?, serial_or_imei),
         vendor = COALESCE(?, vendor),
         protocol = COALESCE(?, protocol),
         ip_or_route = COALESCE(?, ip_or_route),
         port = COALESCE(?, port),
         location_or_vehicle = COALESCE(?, location_or_vehicle),
         sync_interval_sec = COALESCE(?, sync_interval_sec),
         offline_buffer = COALESCE(?, offline_buffer),
         enabled = COALESCE(?, enabled)
       WHERE id = ?`,
      [
        d.name ?? null,
        d.serialOrImei ?? null,
        d.vendor ?? null,
        d.protocol ?? null,
        d.ipOrRoute ?? null,
        d.port ?? null,
        d.locationOrVehicle ?? null,
        d.syncIntervalSec ?? null,
        d.offlineBuffer !== undefined ? (d.offlineBuffer ? 1 : 0) : null,
        d.enabled !== undefined ? (d.enabled ? 1 : 0) : null,
        id,
      ]
    );
    await syncDbDevicesToConfigFile();
    const rows = await queryRows<RowDataPacket>(`SELECT * FROM device_registry WHERE id = ?`, [id]);
    return reply.send({ device: rows[0] });
  });

  app.post('/api/v1/devices/sync-from-codebase', { preHandler: requirePermission('devices', 'manage') }, async (req, reply) => {
    const cfg = loadDevicesConfig();
    const schoolRows = await queryRows<RowDataPacket>(`SELECT id, code FROM schools`);
    const codeToId = new Map<string, number>(schoolRows.map((s) => [String(s.code), Number(s.id)]));

    for (const bio of cfg.biometricDevices) {
      const sid = codeToId.get(bio.schoolCode) ?? req.auth!.schoolId ?? 1;
      await execResult(
        `INSERT INTO device_registry
         (school_id, device_type, device_code, serial_or_imei, name, vendor, protocol, ip_or_route, port, location_or_vehicle, sync_interval_sec, offline_buffer, enabled, status, last_seen_at)
         VALUES (?, 'biometric', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'online', NOW())
         ON DUPLICATE KEY UPDATE name = VALUES(name), serial_or_imei = VALUES(serial_or_imei), ip_or_route = VALUES(ip_or_route), port = VALUES(port), location_or_vehicle = VALUES(location_or_vehicle), enabled = VALUES(enabled)`,
        [sid, bio.deviceCode, bio.serialNumber, bio.name, bio.vendor, bio.protocol, bio.ipAddress, bio.port, bio.location, bio.autoSyncSeconds, bio.offlineBufferEnabled ? 1 : 0, bio.enabled ? 1 : 0]
      );
    }

    for (const gps of cfg.gpsDevices) {
      const sid = codeToId.get(gps.schoolCode) ?? req.auth!.schoolId ?? 1;
      await execResult(
        `INSERT INTO device_registry
         (school_id, device_type, device_code, serial_or_imei, name, vendor, protocol, ip_or_route, port, location_or_vehicle, sync_interval_sec, offline_buffer, enabled, status, last_seen_at)
         VALUES (?, 'gps', ?, ?, ?, ?, ?, ?, 0, ?, ?, 1, ?, 'online', NOW())
         ON DUPLICATE KEY UPDATE name = VALUES(name), serial_or_imei = VALUES(serial_or_imei), ip_or_route = VALUES(ip_or_route), location_or_vehicle = VALUES(location_or_vehicle), enabled = VALUES(enabled)`,
        [sid, gps.deviceCode, gps.imei, gps.name, gps.vendor, gps.protocol, gps.routeCode, gps.vehicleNumber, gps.pingIntervalSeconds, gps.enabled ? 1 : 0]
      );
    }

    return reply.send({ syncedBiometric: cfg.biometricDevices.length, syncedGps: cfg.gpsDevices.length });
  });

  app.delete('/api/v1/devices/:id', { preHandler: requirePermission('devices', 'delete') }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const existing = await queryRows<RowDataPacket>(`SELECT * FROM device_registry WHERE id = ? LIMIT 1`, [id]);
    if (!existing[0]) return reply.code(404).send({ error: 'Device not found' });
    if (req.auth!.userType !== 'super_admin' && existing[0].school_id !== req.auth!.schoolId) {
      return reply.code(403).send({ error: 'Forbidden' });
    }
    await execResult(`DELETE FROM device_registry WHERE id = ?`, [id]);
    await syncDbDevicesToConfigFile();
    return reply.send({ deleted: true });
  });
}
