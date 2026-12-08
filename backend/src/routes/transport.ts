import type { FastifyInstance } from 'fastify';
import type { RowDataPacket } from 'mysql2/promise';
import { z } from 'zod';
import { env } from '../config/env.js';
import { execResult, queryRows } from '../db/pool.js';
import { authenticateRequest, requirePermission } from '../security/rbac.js';

const RouteSchema = z.object({
  routeCode: z.string().min(2).max(48),
  routeName: z.string().min(2).max(140),
  stops: z.array(z.string()).min(2),
  vehicleNumber: z.string().min(2).max(64),
  driverUserId: z.number().int().positive().nullable().optional(),
  driverName: z.string().min(2).max(140),
  driverPhone: z.string().min(5).max(40),
  gpsDeviceCode: z.string().max(64).optional().nullable(),
});

const GpsIngestSchema = z.object({
  deviceCode: z.string().min(2).max(64),
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
  speedKmh: z.coerce.number().min(0).max(200).default(0),
  headingDeg: z.coerce.number().int().min(0).max(360).default(0),
  tripStatus: z.enum(['en_route', 'stopped', 'idle', 'sos_alert']).default('en_route'),
  nextStop: z.string().max(140).optional().nullable(),
  etaMinutes: z.coerce.number().int().min(0).max(300).nullable().optional(),
});

export async function transportRoutes(app: FastifyInstance): Promise<void> {
  async function validDriver(id:number|null|undefined, schoolId:number) {
    if (!id) return true;
    return (await queryRows<RowDataPacket>("SELECT id FROM users WHERE id=? AND school_id=? AND user_type='driver' AND status='active'",[id,schoolId])).length > 0;
  }
  app.get('/api/v1/transport/drivers', {preHandler:requirePermission('gps','view')},async(req,reply)=>{
    if (!['super_admin','school_admin'].includes(req.auth!.userType) && !req.auth!.activeWorkspace?.permissions.gps?.edit && !req.auth!.activeWorkspace?.permissions.gps?.create) return reply.code(403).send({error:'Route assignment access required'});
    const schoolId=req.auth!.schoolId;
    return {drivers:await queryRows<RowDataPacket>("SELECT id,full_name,school_id FROM users WHERE user_type='driver' AND status='active' AND (? IS NULL OR school_id=?) ORDER BY full_name",[schoolId,schoolId])};
  });
  app.get('/api/v1/transport/routes', { preHandler: requirePermission('gps', 'view') }, async (req, reply) => {
    const routes =
      req.auth!.userType === 'driver' ? await queryRows<RowDataPacket>("SELECT * FROM transport_routes WHERE school_id=? AND driver_user_id=? AND status IN ('active','in_transit')",[req.auth!.schoolId,req.auth!.userId]) :
      req.auth!.userType === 'super_admin'
        ? await queryRows<RowDataPacket>(`SELECT * FROM transport_routes ORDER BY id ASC`)
        : await queryRows<RowDataPacket>(`SELECT * FROM transport_routes WHERE school_id = ? ORDER BY id ASC`, [req.auth!.schoolId ?? 0]);
    return reply.send({
      routes: routes.map((r) => ({ ...r, stops: JSON.parse(String(r.stops_json || '[]')) })),
    });
  });

  app.post('/api/v1/transport/routes', { preHandler: requirePermission('gps', 'create') }, async (req, reply) => {
    const parsed = RouteSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid route payload' });
    const d = parsed.data;
    const schoolId = req.auth!.schoolId ?? 1;
    if (!await validDriver(d.driverUserId,schoolId)) return reply.code(400).send({error:'Choose a driver from this school'});
    const res = await execResult(
      `INSERT INTO transport_routes (school_id, route_code, route_name, stops_json, vehicle_number, driver_user_id, driver_name, driver_phone, gps_device_code, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')`,
      [schoolId, d.routeCode.toUpperCase(), d.routeName, JSON.stringify(d.stops), d.vehicleNumber, d.driverUserId ?? null, d.driverName, d.driverPhone, d.gpsDeviceCode ?? null]
    );
    const rows = await queryRows<RowDataPacket>(`SELECT * FROM transport_routes WHERE id = ?`, [res.insertId]);
    return reply.code(201).send({ route: rows[0] });
  });

  app.delete('/api/v1/transport/routes/:id', { preHandler: requirePermission('gps', 'delete') }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const removed = await execResult("DELETE FROM transport_routes WHERE id=? AND (?='super_admin' OR school_id=?)",[id,req.auth!.userType,req.auth!.schoolId]);
    if (!removed.affectedRows) return reply.code(404).send({error:'Route unavailable'});
    return reply.send({ deleted: true });
  });

  app.get('/api/v1/transport/routes/:id', { preHandler: requirePermission('gps', 'view') }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const rows = await queryRows<RowDataPacket>(`SELECT * FROM transport_routes WHERE id = ? LIMIT 1`, [id]);
    const route = rows[0];
    if (!route) return reply.code(404).send({ error: 'Transport route not found' });
    if (req.auth!.userType !== 'super_admin' && route.school_id !== req.auth!.schoolId) {
      return reply.code(403).send({ error: 'Forbidden' });
    }
    if (req.auth!.userType==='driver' && route.driver_user_id!==req.auth!.userId)return reply.code(403).send({error:'Route not assigned to this driver'});
    const telemetry = route.gps_device_code
      ? await queryRows<RowDataPacket>(
          `SELECT * FROM gps_telemetry WHERE device_code = ? AND school_id = ? ORDER BY id DESC LIMIT 20`,
          [route.gps_device_code,route.school_id]
        )
      : [];
    return reply.send({
      route: { ...route, stops: JSON.parse(String(route.stops_json || '[]')) },
      latestGps: telemetry[0] ?? null,
      telemetryHistory: telemetry,
    });
  });

  app.put('/api/v1/transport/routes/:id', { preHandler: requirePermission('gps', 'edit') }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const [route]=await queryRows<RowDataPacket>("SELECT school_id FROM transport_routes WHERE id=? AND (?='super_admin' OR school_id=?)",[id,req.auth!.userType,req.auth!.schoolId]);
    if (!route) return reply.code(404).send({error:'Route unavailable'});
    const parsed = RouteSchema.partial().safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid route update' });
    const d = parsed.data;
    if (!await validDriver(d.driverUserId,route.school_id)) return reply.code(400).send({error:'Choose a driver from this school'});
    await execResult(
      `UPDATE transport_routes SET
         driver_user_id = IF(?,?,driver_user_id),
         route_name = COALESCE(?, route_name),
         stops_json = COALESCE(?, stops_json),
         vehicle_number = COALESCE(?, vehicle_number),
         driver_name = COALESCE(?, driver_name),
         driver_phone = COALESCE(?, driver_phone),
         gps_device_code = COALESCE(?, gps_device_code)
       WHERE id = ?`,
      [
        d.driverUserId !== undefined, d.driverUserId ?? null,
        d.routeName ?? null,
        d.stops ? JSON.stringify(d.stops) : null,
        d.vehicleNumber ?? null,
        d.driverName ?? null,
        d.driverPhone ?? null,
        d.gpsDeviceCode !== undefined ? d.gpsDeviceCode : null,
        id,
      ]
    );
    const updated = await queryRows<RowDataPacket>(`SELECT * FROM transport_routes WHERE id = ?`, [id]);
    return reply.send({ route: updated[0] ? { ...updated[0], stops: JSON.parse(String(updated[0].stops_json || '[]')) } : null });
  });

  // Live GPS Telemetry Feed (Latest position per device)
  app.get('/api/v1/gps/live', { preHandler: requirePermission('gps', 'view') }, async (req, reply) => {
    const schoolId = req.auth!.schoolId ?? 1;
    const filter = req.auth!.userType === 'super_admin' ? '' : 'WHERE g1.school_id = ?';
    const params = req.auth!.userType === 'super_admin' ? [] : [schoolId];

    const positions = await queryRows<RowDataPacket>(
      `SELECT g1.*, r.route_name, r.route_code
       FROM gps_telemetry g1
       INNER JOIN (
         SELECT school_id,device_code, MAX(id) AS max_id FROM gps_telemetry GROUP BY school_id,device_code
       ) latest ON latest.max_id = g1.id
       LEFT JOIN transport_routes r ON r.id = g1.route_id AND r.school_id = g1.school_id
       ${filter}
       ORDER BY g1.device_code ASC`,
      params
    );
    return reply.send({ vehicles: positions });
  });

  // Live GPS Ingest (Driver Android App JWT OR Hardware GPS Device Key)
  app.post('/api/v1/gps/ingest', async (req, reply) => {
    const keyHeader = req.headers['x-device-key'];
    const authHeader = req.headers.authorization;
    if (!authHeader && keyHeader !== env.DEVICE_INGEST_KEY) {
      return reply.code(401).send({ error: 'GPS ingest requires Bearer token or X-Device-Key' });
    }
    if (authHeader && !req.auth) {
      await authenticateRequest(req, reply);
      if (reply.sent) return;
    }

    const parsed = GpsIngestSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid GPS payload', details: parsed.error.flatten() });
    const d = parsed.data;

    const routeRows = await queryRows<RowDataPacket>(
      `SELECT id, school_id, vehicle_number, driver_name,driver_user_id FROM transport_routes WHERE gps_device_code = ? AND (? IS NULL OR school_id=?) AND (? IS NULL OR driver_user_id=?) LIMIT 1`,
      [d.deviceCode,req.auth?.schoolId ?? null,req.auth?.schoolId ?? null,req.auth?.userType === 'driver' ? req.auth.userId : null,req.auth?.userType === 'driver' ? req.auth.userId : null]
    );
    const devRows = await queryRows<RowDataPacket>(
      `SELECT school_id, location_or_vehicle FROM device_registry WHERE device_code = ? LIMIT 1`,
      [d.deviceCode]
    );

    if (req.auth && (!['driver','super_admin','school_admin'].includes(req.auth.userType) || !routeRows[0])) return reply.code(403).send({error:'This account cannot send GPS for this device'});
    if (!routeRows[0] && !devRows[0]) return reply.code(404).send({error:'Unknown GPS device'});
    const schoolId = Number(routeRows[0]?.school_id ?? devRows[0]?.school_id ?? req.auth?.schoolId ?? 1);
    const vehicleNumber = String(routeRows[0]?.vehicle_number ?? devRows[0]?.location_or_vehicle ?? d.deviceCode);
    const driverName = String(routeRows[0]?.driver_name ?? req.auth?.fullName ?? 'Assigned Driver');

    const res = await execResult(
      `INSERT INTO gps_telemetry (school_id, route_id, device_code, vehicle_number, driver_name, latitude, longitude, speed_kmh, heading_deg, trip_status, next_stop, eta_minutes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [schoolId, routeRows[0]?.id ?? null, d.deviceCode, vehicleNumber, driverName, d.latitude, d.longitude, d.speedKmh, d.headingDeg, d.tripStatus, d.nextStop ?? null, d.etaMinutes ?? null]
    );
    await execResult(`UPDATE device_registry SET last_seen_at = NOW(), status = 'online' WHERE device_code = ?`, [d.deviceCode]);

    return reply.code(201).send({ id: res.insertId, deviceCode: d.deviceCode, tripStatus: d.tripStatus });
  });

  // Simulate one GPS movement tick for QA/Demo
  app.post('/api/v1/gps/simulate-tick', { preHandler: requirePermission('gps', 'manage') }, async (req, reply) => {
    if(env.NODE_ENV!=='test')return reply.code(403).send({error:'GPS simulation is available only in the test environment.'});
    const scope=req.auth!.schoolId;
    const rows = await queryRows<RowDataPacket>(
      `SELECT g1.* FROM gps_telemetry g1 INNER JOIN (SELECT school_id,device_code, MAX(id) AS max_id FROM gps_telemetry GROUP BY school_id,device_code) latest ON latest.max_id=g1.id WHERE (? IS NULL OR g1.school_id=?)`,[scope,scope]
    );
    for (const r of rows) {
      const nextLat = Number(r.latitude) + (Math.random() - 0.45) * 0.0025;
      const nextLng = Number(r.longitude) + (Math.random() - 0.45) * 0.0025;
      const speed = Math.round(25 + Math.random() * 22);
      const eta = Math.max(1, Number(r.eta_minutes) - 1 || 10);
      await execResult(
        `INSERT INTO gps_telemetry (school_id, route_id, device_code, vehicle_number, driver_name, latitude, longitude, speed_kmh, heading_deg, trip_status, next_stop, eta_minutes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'en_route', ?, ?)`,
        [r.school_id, r.route_id, r.device_code, r.vehicle_number, r.driver_name, nextLat.toFixed(6), nextLng.toFixed(6), speed, (Number(r.heading_deg) + 12) % 360, r.next_stop, eta]
      );
    }
    return reply.send({ updated: rows.length });
  });
}
