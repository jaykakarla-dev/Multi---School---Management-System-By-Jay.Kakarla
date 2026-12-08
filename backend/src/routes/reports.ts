import { isFamily, schoolScope, studentScope } from '../security/recordScope.js';
import { parseCsv } from '../services/csv.js';
import type { FastifyInstance } from 'fastify';
import type { RowDataPacket } from 'mysql2/promise';
import { z } from 'zod';
import { randomUUID } from 'node:crypto';
import type { AuthContext } from '../security/rbac.js';
import { execResult, queryRows } from '../db/pool.js';
import { requirePermission } from '../security/rbac.js';
import { recordAudit } from '../services/audit.js';

const ReportSchema = z.object({
  title: z.string().min(2).max(180),
  domainKey: z.string().min(2).max(64),
  description: z.string().max(255).optional().nullable(),
  scheduleCron: z.string().max(64).default('Manual'),
  visibility: z.enum(['school', 'super_admin', 'workspace_only', 'parents']).default('school'),
  columns: z.array(z.string()).optional(),
  customRows: z.array(z.record(z.string(), z.unknown())).optional(),
});

const ImportCsvSchema = z.object({
  title: z.string().min(2).max(180),
  domainKey: z.string().default('custom_import'),
  description: z.string().max(255).optional(),
  csvText: z.string().min(3),
});

function reportScope(auth: AuthContext) {
  const scope = schoolScope(auth);
  if (auth.userType === 'super_admin') return { sql: scope.sql, values: scope.params };
  if (isFamily(auth)) return {
    sql: scope.sql + " AND visibility = 'parents' AND (custom_rows_json IS NOT NULL OR domain_key IN ('students','fees','exams'))",
    values: scope.params,
  };
  return {
    sql: scope.sql + " AND (visibility IN ('school','parents') OR (visibility='workspace_only' AND (workspace_id=? OR (workspace_id IS NULL AND created_by=?))))",
    values: [...scope.params, auth.activeWorkspaceId ?? 0, auth.userId],
  };
}

function csvCell(value:unknown) {
  let text=String(value ?? '');
  if(typeof value==='string' && /^[\s\uFEFF]*[=+@-]/.test(text))text="'"+text;
  return '"'+text.replaceAll('"','""')+'"';
}

async function executeDomainReport(domainKey: string, schoolId: number, auth: AuthContext): Promise<{ columns: string[]; rows: Record<string, unknown>[] }> {
  const filter = 'WHERE school_id = ?';
  const params = [schoolId];
  const scope = studentScope(auth);
  const studentParams = [schoolId, ...scope.params];

  switch (domainKey) {
    case 'students': {
      const rows = await queryRows<RowDataPacket>(
        `SELECT admission_no, full_name, class_name, section, roll_no, lifecycle_stage, parent_name, parent_phone FROM students st WHERE st.school_id=? ${scope.sql} ORDER BY id DESC`,
        studentParams
      );
      return { columns: ['admission_no', 'full_name', 'class_name', 'section', 'roll_no', 'lifecycle_stage', 'parent_name', 'parent_phone'], rows };
    }
    case 'fees': {
      const rows = await queryRows<RowDataPacket>(
        `SELECT fi.invoice_no, st.full_name AS student_name, fi.title, fi.amount_due, fi.amount_paid, fi.status, fi.due_date
         FROM fee_invoices fi JOIN students st ON st.id = fi.student_id AND st.school_id=fi.school_id WHERE fi.school_id=? ${scope.sql} ORDER BY fi.id DESC`,
        studentParams
      );
      return { columns: ['invoice_no', 'student_name', 'title', 'amount_due', 'amount_paid', 'status', 'due_date'], rows };
    }
    case 'exams': {
      const rows = await queryRows<RowDataPacket>(
        `SELECT e.exam_code, e.title, e.subject_name, st.full_name AS student_name, em.marks_obtained, e.max_marks, em.grade
         FROM exam_marks em JOIN exams e ON e.id = em.exam_id JOIN students st ON st.id = em.student_id AND st.school_id=em.school_id AND e.school_id=em.school_id WHERE em.school_id=? ${scope.sql} ORDER BY em.id DESC`,
        studentParams
      );
      return { columns: ['exam_code', 'title', 'subject_name', 'student_name', 'marks_obtained', 'max_marks', 'grade'], rows };
    }
    case 'attendance': {
      const rows = await queryRows<RowDataPacket>(
        `SELECT person_type, person_name, attendance_date, status, source, device_code, check_in_time FROM attendance_records ${filter} ORDER BY id DESC`,
        params
      );
      return { columns: ['person_type', 'person_name', 'attendance_date', 'status', 'source', 'device_code', 'check_in_time'], rows };
    }
    case 'gps': {
      const rows = await queryRows<RowDataPacket>(
        `SELECT device_code, vehicle_number, driver_name, latitude, longitude, speed_kmh, trip_status, next_stop, eta_minutes FROM gps_telemetry ${filter} ORDER BY id DESC LIMIT 100`,
        params
      );
      return { columns: ['device_code', 'vehicle_number', 'driver_name', 'latitude', 'longitude', 'speed_kmh', 'trip_status', 'next_stop', 'eta_minutes'], rows };
    }
    case 'hr': {
      const rows = await queryRows<RowDataPacket>(
        `SELECT e.emp_code, e.full_name, e.department, p.pay_month, p.gross_salary, p.deductions, p.net_salary, p.status
         FROM hr_payroll p JOIN hr_employees e ON e.id = p.employee_id WHERE p.school_id=? ORDER BY p.id DESC`,
        params
      );
      return { columns: ['emp_code', 'full_name', 'department', 'pay_month', 'gross_salary', 'deductions', 'net_salary', 'status'], rows };
    }
    case 'inventory': {
      const rows = await queryRows<RowDataPacket>(
        `SELECT item_code, barcode, name, category, quantity, unit_cost, location, condition_status FROM inventory_items ${filter} ORDER BY id DESC`,
        params
      );
      return { columns: ['item_code', 'barcode', 'name', 'category', 'quantity', 'unit_cost', 'location', 'condition_status'], rows };
    }
    case 'library': {
      const rows = await queryRows<RowDataPacket>(
        `SELECT isbn, title, author, category, total_copies, available_copies, shelf_location FROM library_books ${filter} ORDER BY id DESC`,
        params
      );
      return { columns: ['isbn', 'title', 'author', 'category', 'total_copies', 'available_copies', 'shelf_location'], rows };
    }
    case 'communication': {
      const rows = await queryRows<RowDataPacket>(
        `SELECT channel, recipient, subject, status, created_at FROM communication_logs ${filter} ORDER BY id DESC LIMIT 100`,
        params
      );
      return { columns: ['channel', 'recipient', 'subject', 'status', 'created_at'], rows };
    }
    case 'security': {
      const rows = await queryRows<RowDataPacket>(
        `SELECT action, module_key, entity_type, summary, ip_address, created_at FROM audit_logs ${filter} ORDER BY id DESC LIMIT 100`,
        params
      );
      return { columns: ['action', 'module_key', 'entity_type', 'summary', 'ip_address', 'created_at'], rows };
    }
    default:
      return { columns: [], rows: [] };
  }
}

export async function reportRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/v1/reports', { preHandler: requirePermission('reports', 'view') }, async (req, reply) => {
    const scope = reportScope(req.auth!);
    const reports = await queryRows<RowDataPacket>(`SELECT id,school_id,report_code,title,domain_key,description,schedule_cron,visibility,is_system,created_by,created_at,updated_at
      FROM custom_reports WHERE 1=1 ${scope.sql} ORDER BY id ASC`, scope.values);
    return reply.send({ reports });
  });

  app.get('/api/v1/reports/:id', { preHandler: requirePermission('reports', 'view') }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const scope=reportScope(req.auth!);
    const rows = await queryRows<RowDataPacket>(`SELECT * FROM custom_reports WHERE id = ?${scope.sql} LIMIT 1`, [id,...scope.values]);
    const report = rows[0];
    if (!report) return reply.code(404).send({ error: 'Report not found' });


    let dataset: { columns: string[]; rows: Record<string, unknown>[] };
    if (report.custom_rows_json) {
      const customRows = JSON.parse(String(report.custom_rows_json)) as Record<string, unknown>[];
      const columns = report.columns_json
        ? (JSON.parse(String(report.columns_json)) as string[])
        : customRows[0]
          ? Object.keys(customRows[0])
          : [];
      dataset = { columns, rows: customRows };
    } else {
      dataset = await executeDomainReport(String(report.domain_key), Number(report.school_id), req.auth!);
    }

    return reply.send({
      report,
      columns: dataset.columns,
      rows: dataset.rows,
      rowCount: dataset.rows.length,
    });
  });

  app.post('/api/v1/reports', { preHandler: requirePermission('reports', 'create') }, async (req, reply) => {
    const parsed = ReportSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid report payload', details: parsed.error.flatten() });
    if (parsed.data.visibility === 'super_admin' && req.auth!.userType !== 'super_admin') return reply.code(403).send({ error: 'Platform administrator required' });
    const d = parsed.data;
    const schoolId = req.auth!.schoolId ?? 1;
    const code = `RPT-USR-${randomUUID().slice(0,18)}`;
    const res = await execResult(
      `INSERT INTO custom_reports (school_id, report_code, title, domain_key, description, schedule_cron, visibility, workspace_id, columns_json, custom_rows_json, is_system, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
      [
        schoolId,
        code,
        d.title,
        d.domainKey,
        d.description ?? null,
        d.scheduleCron,
        d.visibility,
        req.auth!.activeWorkspaceId,
        d.columns ? JSON.stringify(d.columns) : null,
        d.customRows ? JSON.stringify(d.customRows) : null,
        req.auth!.userId,
      ]
    );
    const rows = await queryRows<RowDataPacket>(`SELECT * FROM custom_reports WHERE id = ?`, [res.insertId]);
    return reply.code(201).send({ report: rows[0] });
  });

  app.post('/api/v1/reports/import', { preHandler: requirePermission('reports', 'import') }, async (req, reply) => {
    const parsed = ImportCsvSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid CSV import payload' });
    let imported:ReturnType<typeof parseCsv>;
    try { imported=parseCsv(parsed.data.csvText); } catch(err) { return reply.code(400).send({error:err instanceof Error ? err.message : 'Invalid CSV'}); }
    const {columns,rows}=imported;
    if (columns.length === 0) return reply.code(400).send({ error: 'No CSV columns detected' });

    const schoolId = req.auth!.schoolId ?? 1;
    const code = `RPT-IMP-${randomUUID().slice(0,18)}`;
    const res = await execResult(
      `INSERT INTO custom_reports (school_id, report_code, title, domain_key, description, visibility, columns_json, custom_rows_json, is_system, created_by)
       VALUES (?, ?, ?, ?, ?, 'school', ?, ?, 0, ?)`,
      [schoolId, code, parsed.data.title, parsed.data.domainKey, parsed.data.description ?? 'Imported CSV Dataset', JSON.stringify(columns), JSON.stringify(rows), req.auth!.userId]
    );
    await recordAudit({
      schoolId,
      userId: req.auth!.userId,
      action: 'IMPORT_REPORT',
      moduleKey: 'reports',
      entityType: 'report',
      entityId: res.insertId,
      summary: `Imported CSV report ${parsed.data.title} (${rows.length} rows)`,
      ipAddress: req.ip,
    });
    const created = await queryRows<RowDataPacket>(`SELECT * FROM custom_reports WHERE id = ?`, [res.insertId]);
    return reply.code(201).send({ report: created[0], rowCount: rows.length });
  });

  app.put('/api/v1/reports/:id', { preHandler: requirePermission('reports', 'edit') }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const parsed = ReportSchema.partial().safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid report update' });
    if (parsed.data.visibility === 'super_admin' && req.auth!.userType !== 'super_admin') return reply.code(403).send({ error: 'Platform administrator required' });
    const d = parsed.data;
    const scope=reportScope(req.auth!);
    const result=await execResult(
      `UPDATE custom_reports SET
         title = COALESCE(?, title),
         domain_key = COALESCE(?, domain_key),
         description = COALESCE(?, description),
         schedule_cron = COALESCE(?, schedule_cron),
         workspace_id = CASE WHEN ? = 'workspace_only' THEN ? ELSE workspace_id END, visibility = COALESCE(?, visibility)
       WHERE id = ?${scope.sql}`,
      [d.title ?? null, d.domainKey ?? null, d.description ?? null, d.scheduleCron ?? null, d.visibility ?? null, req.auth!.activeWorkspaceId, d.visibility ?? null, id,...scope.values]
    );
    if(!result.affectedRows)return reply.code(404).send({error:"Report unavailable"});
    const rows = await queryRows<RowDataPacket>(`SELECT * FROM custom_reports WHERE id = ?${scope.sql}`, [id,...scope.values]);
    return reply.send({ report: rows[0] });
  });

  app.patch('/api/v1/reports/:id/manage', { preHandler: requirePermission('reports', 'manage') }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const parsed = z
      .object({
        scheduleCron: z.string().max(64).optional(),
        visibility: z.enum(['school', 'super_admin', 'workspace_only', 'parents']).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid manage update' });
    if (parsed.data.visibility === 'super_admin' && req.auth!.userType !== 'super_admin') return reply.code(403).send({ error: 'Platform administrator required' });
    const scope=reportScope(req.auth!);
    const result=await execResult(
      `UPDATE custom_reports SET schedule_cron = COALESCE(?, schedule_cron), workspace_id = CASE WHEN ? = 'workspace_only' THEN ? ELSE workspace_id END, visibility = COALESCE(?, visibility) WHERE id = ?${scope.sql}`,
      [parsed.data.scheduleCron ?? null, parsed.data.visibility ?? null, req.auth!.activeWorkspaceId, parsed.data.visibility ?? null, id,...scope.values]
    );
    if(!result.affectedRows)return reply.code(404).send({error:"Report unavailable"});
    return reply.send({ success: true });
  });

  app.get('/api/v1/reports/:id/export', { preHandler: requirePermission('reports', 'export') }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const format = (req.query as { format?: string }).format === 'json' ? 'json' : 'csv';
    const scope=reportScope(req.auth!);
    const rows = await queryRows<RowDataPacket>(`SELECT * FROM custom_reports WHERE id = ?${scope.sql} LIMIT 1`, [id,...scope.values]);
    const report = rows[0];
    if (!report) return reply.code(404).send({ error: 'Report not found' });

    let dataset: { columns: string[]; rows: Record<string, unknown>[] };
    if (report.custom_rows_json) {
      const customRows = JSON.parse(String(report.custom_rows_json)) as Record<string, unknown>[];
      const columns = report.columns_json ? (JSON.parse(String(report.columns_json)) as string[]) : customRows[0] ? Object.keys(customRows[0]) : [];
      dataset = { columns, rows: customRows };
    } else {
      dataset = await executeDomainReport(String(report.domain_key), Number(report.school_id), req.auth!);
    }

    if (format === 'json') {
      const fname = `${String(report.report_code).toLowerCase()}.json`;
      reply.header('Content-Disposition', `attachment; filename="${fname}"`);
      reply.header('Content-Type', 'application/json');
      return reply.send(JSON.stringify({ report: report.title, columns: dataset.columns, rows: dataset.rows }, null, 2));
    }

    const csvContent = [dataset.columns.map(csvCell).join(','),
      ...dataset.rows.map(row=>dataset.columns.map(column=>csvCell(row[column])).join(','))].join('\r\n');

    const fname = `${String(report.report_code).toLowerCase()}.csv`;
    reply.header('Content-Disposition', `attachment; filename="${fname}"`);
    reply.header('Content-Type', 'text/csv; charset=utf-8');
    return reply.send(csvContent);
  });

  app.delete('/api/v1/reports/:id', { preHandler: requirePermission('reports', 'delete') }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const scope=reportScope(req.auth!);
    const result=await execResult(`DELETE FROM custom_reports WHERE id = ?${scope.sql}`,[id,...scope.values]);
    if(!result.affectedRows)return reply.code(404).send({error:"Report unavailable"});
    return reply.send({ deleted: true });
  });
}
