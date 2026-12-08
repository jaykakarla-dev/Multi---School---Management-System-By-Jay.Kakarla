import fs from 'node:fs';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import type { RowDataPacket } from 'mysql2/promise';
import { z } from 'zod';
import { execResult, queryRows } from '../db/pool.js';
import { authenticateRequest, requireDashboardAdmin, dashboardSchoolId, requirePermission, requireSuperAdmin } from '../security/rbac.js';
import { recordAudit } from '../services/audit.js';
import { createEncryptedDatabaseBackup, getBackupsDir, verifyEncryptedBackupFile } from '../services/backup.js';
import { getEffectiveSmtpConfig, sendEmailWithSmtp, upsertSmtpConfig } from '../services/smtp.js';

const SchoolSchema = z.object({
  code: z.string().min(2).max(32),
  name: z.string().min(2).max(180),
  slug: z.string().min(2).max(120),
  domain: z.string().max(180).optional().nullable(),
  email: z.string().email(),
  phone: z.string().min(5).max(40),
  address: z.string().max(500).optional().nullable(),
  subscriptionEndsOn: z.string().date().nullable().optional(),
  subscriptionPlanId: z.number().int().positive().optional().nullable(),
  status: z.enum(['active', 'trial', 'suspended', 'archived']).default('active'),
  themeColor: z.string().max(20).default('#1E3A8A'),
  language: z.string().max(16).default('en'),
  rtlEnabled: z.boolean().default(false),
  maxStudents: z.coerce.number().int().min(10).max(100000).default(2500),
});

const PlanSchema = z.object({
  code: z.string().min(2).max(40),
  name: z.string().min(2).max(120),
  priceMonthly: z.coerce.number().min(0),
  priceYearly: z.coerce.number().min(0),
  maxStudents: z.coerce.number().int().min(1),
  maxStaff: z.coerce.number().int().min(1),
  features: z.array(z.string()).default([]),
  isActive: z.boolean().default(true),
});

const InvoiceSchema = z.object({
  schoolId: z.coerce.number().int().positive(),
  planId: z.coerce.number().int().positive().nullable().optional(),
  invoiceNumber: z.string().min(3).max(64),
  amount: z.coerce.number().min(0),
  currency: z.string().max(10).default('INR'),
  status: z.enum(['paid', 'pending', 'overdue', 'cancelled']).default('pending'),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  notes: z.string().max(255).optional().nullable(),
});

const SmtpSchema = z.object({
  schoolId: z.number().int().positive().nullable().optional(),
  host: z.string().min(2).max(180),
  port: z.coerce.number().int().min(1).max(65535),
  secure: z.boolean().default(false),
  username: z.string().max(180).default(''),
  password: z.string().max(255).optional(),
  fromName: z.string().min(2).max(160),
  fromEmail: z.string().email(),
  useDevOutbox: z.boolean().default(true),
  isActive: z.boolean().default(true),
});

const TestEmailSchema = z.object({
  schoolId: z.number().int().positive().nullable().optional(),
  toEmail: z.string().email(),
  subject: z.string().min(2).max(200).default('Multi-School ERP SMTP Verification'),
  message: z.string().min(2).max(2000).default('SMTP configuration verified cleanly from Multi-School ERP Admin Panel.'),
});

export async function adminRoutes(app: FastifyInstance): Promise<void> {
  // Public Showcase Endpoint for Demo School Website
  app.get('/api/v1/public/schools', async () => {
    const schools = await queryRows<RowDataPacket>(
      `SELECT s.id, s.code, s.name, s.slug, s.domain, s.email, s.phone, s.address,
              s.theme_color, s.language, s.rtl_enabled, s.status, p.name AS plan_name
       FROM schools s
       LEFT JOIN subscription_plans p ON p.id = s.subscription_plan_id
       WHERE s.status IN ('active', 'trial')
       ORDER BY s.id ASC`
    );
    return { schools };
  });

  app.get('/api/v1/admin/subscription-alerts', { preHandler: authenticateRequest }, async (req, reply) => {
    const {userType,schoolId,activeWorkspace} = req.auth!;
    if (!['super_admin','school_admin'].includes(userType)) return reply.code(403).send({error:'School administrator access required'});
    const tenant = userType === 'super_admin' ? activeWorkspace?.schoolId ?? null : schoolId ?? 0;
    const alerts = await queryRows<RowDataPacket>(
      `SELECT CONCAT('invoice-',i.id) AS id,s.id AS schoolId, s.name AS school, i.invoice_number AS reference,
          IF(i.due_date < CURDATE() OR i.status='overdue','Invoice overdue','Invoice due') AS title,
          DATE_FORMAT(i.due_date,'%Y-%m-%d') AS dueDate
       FROM saas_invoices i JOIN schools s ON s.id=i.school_id
       WHERE i.status IN ('pending','overdue') AND (i.due_date <= CURDATE() + INTERVAL 7 DAY OR i.status='overdue') AND (? IS NULL OR s.id=?)
       UNION ALL
       SELECT CONCAT('subscription-',s.id),s.id,s.name,'', IF(s.subscription_ends_on < CURDATE(),'Subscription expired','Subscription renewal due'),
          DATE_FORMAT(s.subscription_ends_on,'%Y-%m-%d')
       FROM schools s WHERE s.status <> 'archived' AND s.subscription_ends_on <= CURDATE() + INTERVAL 30 DAY AND (? IS NULL OR s.id=?)
       ORDER BY dueDate, id`, [tenant,tenant,tenant,tenant]);
    return { alerts };
  });

  app.get('/api/v1/admin/saas', {preHandler: requireSuperAdmin()}, async () => {
    const [campuses,billing,renewals] = await Promise.all([
      queryRows<RowDataPacket>('SELECT status, COUNT(*) AS count FROM schools GROUP BY status'),
      queryRows<RowDataPacket>(`SELECT currency, status, SUM(amount) AS amount, COUNT(*) AS count
        FROM saas_invoices GROUP BY currency,status ORDER BY currency,status`),
      queryRows<RowDataPacket>(`SELECT id,name,DATE_FORMAT(subscription_ends_on,'%Y-%m-%d') AS dueDate FROM schools
        WHERE status <> 'archived' AND subscription_ends_on <= CURDATE() + INTERVAL 30 DAY ORDER BY subscription_ends_on,name`),
    ]);
    return {campuses,billing,renewals};
  });
  // Super Admin Platform Overview Stats
  app.get('/api/v1/admin/overview', { preHandler: requireDashboardAdmin }, async (req, reply) => {
    const schoolId = dashboardSchoolId(req.auth!);
    const params = schoolId === null ? [] : [schoolId];
    const schoolFilter = schoolId === null ? '' : 'WHERE school_id = ?';
    const schoolCondition = schoolId === null ? '' : 'AND school_id = ?';

    const [schoolsCount] = await queryRows<RowDataPacket>(`SELECT COUNT(*) AS cnt FROM schools ${schoolId === null ? '' : 'WHERE id = ?'}`, params);
    const [usersCount] = await queryRows<RowDataPacket>(`SELECT COUNT(*) AS cnt FROM users ${schoolFilter}`, params);
    const [wsCount] = await queryRows<RowDataPacket>(`SELECT COUNT(*) AS cnt FROM workspaces WHERE is_active = 1 ${schoolCondition}`, params);
    const [rolesCount] = await queryRows<RowDataPacket>(`SELECT COUNT(*) AS cnt FROM roles ${schoolFilter}`, params);
    const [devicesOnline] = await queryRows<RowDataPacket>(`SELECT COUNT(*) AS cnt FROM device_registry WHERE enabled = 1 ${schoolCondition}`, params);
    const [backupsCount] = await queryRows<RowDataPacket>(`SELECT COUNT(*) AS cnt FROM system_backups ${schoolFilter}`, params);
    const [outboxCount] = await queryRows<RowDataPacket>(`SELECT COUNT(*) AS cnt FROM email_outbox ${schoolFilter}`, params);
    const [saasRevenue] = await queryRows<RowDataPacket>(
      `SELECT COALESCE(SUM(CASE WHEN status = 'paid' THEN amount ELSE 0 END), 0) AS paid,
              COALESCE(SUM(CASE WHEN status IN ('pending','overdue') THEN amount ELSE 0 END), 0) AS pending
       FROM saas_invoices ${schoolFilter}`, params
    );

    return reply.send({
      schoolsCount: Number(schoolsCount?.cnt ?? 0),
      usersCount: Number(usersCount?.cnt ?? 0),
      workspacesCount: Number(wsCount?.cnt ?? 0),
      rolesCount: Number(rolesCount?.cnt ?? 0),
      devicesOnline: Number(devicesOnline?.cnt ?? 0),
      backupsCount: Number(backupsCount?.cnt ?? 0),
      emailsLogged: Number(outboxCount?.cnt ?? 0),
      saasRevenuePaid: Number(saasRevenue?.paid ?? 0),
      saasRevenuePending: Number(saasRevenue?.pending ?? 0),
    });
  });

  // --- SCHOOLS CRUD (Create, View, Edit, Manage, Delete) ---
  app.get('/api/v1/admin/schools', { preHandler: authenticateRequest }, async (req, reply) => {
    if (req.auth!.userType === 'super_admin') {
      const rows = await queryRows<RowDataPacket>(
        `SELECT s.*, p.name AS plan_name,
                (SELECT COUNT(*) FROM users u WHERE u.school_id = s.id) AS users_count,
                (SELECT COUNT(*) FROM workspaces w WHERE w.school_id = s.id) AS workspaces_count
         FROM schools s
         LEFT JOIN subscription_plans p ON p.id = s.subscription_plan_id
         ORDER BY s.id ASC`
      );
      return reply.send({ schools: rows });
    }
    const rows = await queryRows<RowDataPacket>(
      `SELECT s.*, p.name AS plan_name
       FROM schools s LEFT JOIN subscription_plans p ON p.id = s.subscription_plan_id
       WHERE s.id = ?`,
      [req.auth!.schoolId ?? 0]
    );
    return reply.send({ schools: rows });
  });

  app.get('/api/v1/admin/schools/:id', { preHandler: authenticateRequest }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    if (req.auth!.userType !== 'super_admin' && req.auth!.schoolId !== id) {
      return reply.code(403).send({ error: 'Forbidden: cross-tenant school access denied' });
    }
    const rows = await queryRows<RowDataPacket>(
      `SELECT s.*, p.name AS plan_name FROM schools s
       LEFT JOIN subscription_plans p ON p.id = s.subscription_plan_id
       WHERE s.id = ? LIMIT 1`,
      [id]
    );
    if (!rows[0]) return reply.code(404).send({ error: 'School not found' });
    const workspaces = await queryRows<RowDataPacket>(`SELECT * FROM workspaces WHERE school_id = ?`, [id]);
    const invoices = await queryRows<RowDataPacket>(`SELECT * FROM saas_invoices WHERE school_id = ? ORDER BY id DESC`, [id]);
    return reply.send({ school: rows[0], workspaces, invoices });
  });

  app.post('/api/v1/admin/schools', { preHandler: requireSuperAdmin() }, async (req, reply) => {
    const parsed = SchoolSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid school payload', details: parsed.error.flatten() });
    }
    const d = parsed.data;
    try {
      const res = await execResult(
        `INSERT INTO schools (code, name, slug, domain, email, phone, address, subscription_plan_id, subscription_ends_on, status, theme_color, language, rtl_enabled, max_students)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [d.code.toUpperCase(), d.name, d.slug.toLowerCase(), d.domain ?? null, d.email, d.phone, d.address ?? null, d.subscriptionPlanId ?? null, d.subscriptionEndsOn ?? null, d.status, d.themeColor, d.language, d.rtlEnabled ? 1 : 0, d.maxStudents]
      );
      await recordAudit({
        schoolId: res.insertId,
        userId: req.auth!.userId,
        action: 'CREATE_SCHOOL',
        moduleKey: 'schools',
        entityType: 'school',
        entityId: res.insertId,
        summary: `Created school ${d.name} (${d.code})`,
        ipAddress: req.ip,
      });
      const rows = await queryRows<RowDataPacket>(`SELECT * FROM schools WHERE id = ?`, [res.insertId]);
      return reply.code(201).send({ school: rows[0] });
    } catch (err) {
      return reply.code(409).send({ error: err instanceof Error ? err.message : 'Duplicate school code or slug' });
    }
  });

  app.put('/api/v1/admin/schools/:id', { preHandler: requireSuperAdmin() }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const parsed = SchoolSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid update payload', details: parsed.error.flatten() });
    }
    const d = parsed.data;
    await execResult(
      `UPDATE schools SET
         name = COALESCE(?, name),
         domain = COALESCE(?, domain),
         email = COALESCE(?, email),
         phone = COALESCE(?, phone),
         address = COALESCE(?, address),
         subscription_ends_on = IF(?, ?, subscription_ends_on),
         subscription_plan_id = COALESCE(?, subscription_plan_id),
         status = COALESCE(?, status),
         theme_color = COALESCE(?, theme_color),
         language = COALESCE(?, language),
         rtl_enabled = COALESCE(?, rtl_enabled),
         max_students = COALESCE(?, max_students)
       WHERE id = ?`,
      [
        d.name ?? null,
        d.domain ?? null,
        d.email ?? null,
        d.phone ?? null,
        d.address ?? null,
        d.subscriptionEndsOn !== undefined, d.subscriptionEndsOn ?? null,
        d.subscriptionPlanId ?? null,
        d.status ?? null,
        d.themeColor ?? null,
        d.language ?? null,
        d.rtlEnabled !== undefined ? (d.rtlEnabled ? 1 : 0) : null,
        d.maxStudents ?? null,
        id,
      ]
    );
    await recordAudit({
      schoolId: id,
      userId: req.auth!.userId,
      action: 'UPDATE_SCHOOL',
      moduleKey: 'schools',
      entityType: 'school',
      entityId: id,
      summary: `Updated school #${id}`,
      ipAddress: req.ip,
    });
    const rows = await queryRows<RowDataPacket>(`SELECT * FROM schools WHERE id = ?`, [id]);
    if (!rows[0]) return reply.code(404).send({ error: 'School not found' });
    return reply.send({ school: rows[0] });
  });

  app.patch('/api/v1/admin/schools/:id/manage', { preHandler: requireSuperAdmin() }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const body = z.object({ status: z.enum(['active', 'trial', 'suspended', 'archived']) }).safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: 'Invalid status' });
    await execResult(`UPDATE schools SET status = ? WHERE id = ?`, [body.data.status, id]);
    await recordAudit({
      schoolId: id,
      userId: req.auth!.userId,
      action: 'MANAGE_SCHOOL_STATUS',
      moduleKey: 'schools',
      entityType: 'school',
      entityId: id,
      summary: `Set school #${id} status to ${body.data.status}`,
      ipAddress: req.ip,
    });
    return reply.send({ success: true, status: body.data.status });
  });

  app.delete('/api/v1/admin/schools/:id', { preHandler: requireSuperAdmin() }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const res = await execResult(`DELETE FROM schools WHERE id = ?`, [id]);
    if (res.affectedRows === 0) return reply.code(404).send({ error: 'School not found' });
    await recordAudit({
      userId: req.auth!.userId,
      action: 'DELETE_SCHOOL',
      moduleKey: 'schools',
      entityType: 'school',
      entityId: id,
      summary: `Deleted school #${id}`,
      ipAddress: req.ip,
    });
    return reply.send({ deleted: true });
  });

  // --- SUBSCRIPTION PLANS & SAAS INVOICES ---
  app.get('/api/v1/admin/plans', { preHandler: requirePermission('subscriptions', 'view') }, async (_req, reply) => {
    const plans = await queryRows<RowDataPacket>(`SELECT * FROM subscription_plans ORDER BY price_monthly ASC`);
    return reply.send({ plans });
  });

  app.post('/api/v1/admin/plans', { preHandler: requireSuperAdmin() }, async (req, reply) => {
    const parsed = PlanSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid plan', details: parsed.error.flatten() });
    const d = parsed.data;
    const res = await execResult(
      `INSERT INTO subscription_plans (code, name, price_monthly, price_yearly, max_students, max_staff, features_json, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [d.code.toUpperCase(), d.name, d.priceMonthly, d.priceYearly, d.maxStudents, d.maxStaff, JSON.stringify(d.features), d.isActive ? 1 : 0]
    );
    const rows = await queryRows<RowDataPacket>(`SELECT * FROM subscription_plans WHERE id = ?`, [res.insertId]);
    return reply.code(201).send({ plan: rows[0] });
  });

  app.put('/api/v1/admin/plans/:id', { preHandler: requireSuperAdmin() }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const parsed = PlanSchema.partial().safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid plan update' });
    const d = parsed.data;
    await execResult(
      `UPDATE subscription_plans SET
         name = COALESCE(?, name),
         price_monthly = COALESCE(?, price_monthly),
         price_yearly = COALESCE(?, price_yearly),
         max_students = COALESCE(?, max_students),
         max_staff = COALESCE(?, max_staff),
         features_json = COALESCE(?, features_json),
         is_active = COALESCE(?, is_active)
       WHERE id = ?`,
      [
        d.name ?? null,
        d.priceMonthly ?? null,
        d.priceYearly ?? null,
        d.maxStudents ?? null,
        d.maxStaff ?? null,
        d.features ? JSON.stringify(d.features) : null,
        d.isActive !== undefined ? (d.isActive ? 1 : 0) : null,
        id,
      ]
    );
    const rows = await queryRows<RowDataPacket>(`SELECT * FROM subscription_plans WHERE id = ?`, [id]);
    return reply.send({ plan: rows[0] });
  });

  app.delete('/api/v1/admin/plans/:id', { preHandler: requireSuperAdmin() }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    await execResult(`DELETE FROM subscription_plans WHERE id = ?`, [id]);
    return reply.send({ deleted: true });
  });

  app.get('/api/v1/admin/saas-invoices', { preHandler: requirePermission('subscriptions', 'view') }, async (req, reply) => {
    const schoolId=dashboardSchoolId(req.auth!);
    const invoices = await queryRows<RowDataPacket>(
      `SELECT i.*, s.name AS school_name, p.name AS plan_name
       FROM saas_invoices i
       JOIN schools s ON s.id = i.school_id
       LEFT JOIN subscription_plans p ON p.id = i.plan_id
       ${schoolId===null ? '':'WHERE i.school_id = ?'} ORDER BY i.id DESC`,schoolId===null?[]:[schoolId]
    );
    return reply.send({ invoices });
  });

  app.post('/api/v1/admin/saas-invoices', { preHandler: requireSuperAdmin() }, async (req, reply) => {
    const parsed = InvoiceSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid invoice payload', details: parsed.error.flatten() });
    const d = parsed.data;
    const res = await execResult(
      `INSERT INTO saas_invoices (school_id, plan_id, invoice_number, amount, currency, status, due_date, paid_at, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [d.schoolId, d.planId ?? null, d.invoiceNumber, d.amount, d.currency, d.status, d.dueDate, d.status === 'paid' ? new Date() : null, d.notes ?? null]
    );
    const rows = await queryRows<RowDataPacket>(`SELECT * FROM saas_invoices WHERE id = ?`, [res.insertId]);
    return reply.code(201).send({ invoice: rows[0] });
  });

  app.patch('/api/v1/admin/saas-invoices/:id/manage', { preHandler: requireSuperAdmin() }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const parsed = z.object({ status: z.enum(['paid', 'pending', 'overdue', 'cancelled']) }).safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid status' });
    await execResult(
      `UPDATE saas_invoices SET status = ?, paid_at = CASE WHEN ? = 'paid' THEN NOW() ELSE paid_at END WHERE id = ?`,
      [parsed.data.status, parsed.data.status, id]
    );
    return reply.send({ success: true });
  });

  // --- EMAIL SMTP CONFIGURATION & TEST ---
  app.get('/api/v1/admin/smtp', { preHandler: requirePermission('smtp', 'view') }, async (req, reply) => {
    const qSchool = (req.query as { schoolId?: string }).schoolId;
    const schoolId = req.auth!.userType === 'super_admin' && qSchool ? Number(qSchool) : req.auth!.schoolId;
    const cfg = await getEffectiveSmtpConfig(schoolId ?? null);
    if (!cfg) return reply.send({ smtp: null });
    return reply.send({
      smtp: {
        id: cfg.id,
        schoolId: cfg.school_id,
        host: cfg.host,
        port: cfg.port,
        secure: cfg.secure === 1,
        username: cfg.username,
        hasPassword: Boolean(cfg.password_enc),
        fromName: cfg.from_name,
        fromEmail: cfg.from_email,
        useDevOutbox: cfg.use_dev_outbox === 1,
        isActive: cfg.is_active === 1,
        lastTestedAt: cfg.last_tested_at,
        lastTestStatus: cfg.last_test_status,
      },
    });
  });

  app.put('/api/v1/admin/smtp', { preHandler: requirePermission('smtp', 'manage') }, async (req, reply) => {
    const parsed = SmtpSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid SMTP payload', details: parsed.error.flatten() });
    const targetSchoolId = req.auth!.userType === 'super_admin' ? (parsed.data.schoolId ?? null) : req.auth!.schoolId;

    const saved = await upsertSmtpConfig({
      schoolId: targetSchoolId,
      host: parsed.data.host,
      port: parsed.data.port,
      secure: parsed.data.secure,
      username: parsed.data.username,
      password: parsed.data.password,
      fromName: parsed.data.fromName,
      fromEmail: parsed.data.fromEmail,
      useDevOutbox: parsed.data.useDevOutbox,
      isActive: parsed.data.isActive,
    });

    await recordAudit({
      schoolId: targetSchoolId,
      userId: req.auth!.userId,
      action: 'UPDATE_SMTP',
      moduleKey: 'smtp',
      entityType: 'smtp_config',
      entityId: saved.id,
      summary: `Updated SMTP settings (${saved.host}:${saved.port}, devOutbox=${saved.use_dev_outbox === 1})`,
      ipAddress: req.ip,
    });

    return reply.send({
      smtp: {
        id: saved.id,
        schoolId: saved.school_id,
        host: saved.host,
        port: saved.port,
        secure: saved.secure === 1,
        username: saved.username,
        hasPassword: Boolean(saved.password_enc),
        fromName: saved.from_name,
        fromEmail: saved.from_email,
        useDevOutbox: saved.use_dev_outbox === 1,
        isActive: saved.is_active === 1,
        lastTestStatus: saved.last_test_status,
      },
    });
  });

  app.post('/api/v1/admin/smtp/test', { preHandler: requirePermission('smtp', 'manage') }, async (req, reply) => {
    const parsed = TestEmailSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid test email payload', details: parsed.error.flatten() });
    const targetSchoolId = req.auth!.userType === 'super_admin' ? (parsed.data.schoolId ?? null) : req.auth!.schoolId;

    const result = await sendEmailWithSmtp({
      schoolId: targetSchoolId,
      toEmail: parsed.data.toEmail,
      subject: parsed.data.subject,
      html: `<div style="font-family:Inter,Arial,sans-serif;padding:20px;border:1px solid #e2e8f0;border-radius:12px;">
               <h2 style="color:#1e3a8a;margin-top:0;">Multi-School ERP SMTP Test</h2>
               <p>${parsed.data.message}</p>
               <p style="font-size:12px;color:#64748b;">Sent at ${new Date().toISOString()}</p>
             </div>`,
      text: parsed.data.message,
      sentBy: req.auth!.userId,
    });

    await recordAudit({
      schoolId: targetSchoolId,
      userId: req.auth!.userId,
      action: 'TEST_SMTP',
      moduleKey: 'smtp',
      entityType: 'email_outbox',
      entityId: result.outboxId,
      summary: `SMTP test email to ${parsed.data.toEmail} (${result.status})`,
      ipAddress: req.ip,
    });

    return reply.send(result);
  });

  app.get('/api/v1/admin/smtp/outbox', { preHandler: requirePermission('smtp', 'view') }, async (req, reply) => {
    const rows =
      req.auth!.userType === 'super_admin'
        ? await queryRows<RowDataPacket>(`SELECT * FROM email_outbox ORDER BY id DESC LIMIT 100`)
        : await queryRows<RowDataPacket>(`SELECT * FROM email_outbox WHERE school_id = ? ORDER BY id DESC LIMIT 100`, [req.auth!.schoolId ?? 0]);
    return reply.send({ emails: rows });
  });

  // --- SECURITY, AUDIT LOGS & BACKUPS ---
  app.get('/api/v1/admin/audit-logs', { preHandler: requirePermission('security', 'view') }, async (req, reply) => {
    const rows =
      req.auth!.userType === 'super_admin'
        ? await queryRows<RowDataPacket>(
            `SELECT a.*, u.full_name AS user_name, u.email AS user_email
             FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id
             ORDER BY a.id DESC LIMIT 200`
          )
        : await queryRows<RowDataPacket>(
            `SELECT a.*, u.full_name AS user_name, u.email AS user_email
             FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id
             WHERE a.school_id = ?
             ORDER BY a.id DESC LIMIT 200`,
            [req.auth!.schoolId ?? 0]
          );
    return reply.send({ logs: rows });
  });

  app.get('/api/v1/admin/backups', { preHandler: requireSuperAdmin() }, async (_req, reply) => {
    const backups = await queryRows<RowDataPacket>(`SELECT * FROM system_backups ORDER BY id DESC LIMIT 50`);
    return reply.send({ backups });
  });

  app.post('/api/v1/admin/backups', { preHandler: requireSuperAdmin() }, async (req, reply) => {
    const body = (req.body as { label?: string } | undefined) ?? {};
    const backup = await createEncryptedDatabaseBackup({
      schoolId: null,
      createdBy: req.auth!.userId,
      label: body.label ?? 'admin',
    });
    await recordAudit({
      schoolId: req.auth!.schoolId,
      userId: req.auth!.userId,
      action: 'CREATE_BACKUP',
      moduleKey: 'backups',
      entityType: 'system_backup',
      entityId: backup.id,
      summary: `Created encrypted AES-256 backup ${backup.backupName} (${backup.tablesCount} tables)`,
      ipAddress: req.ip,
    });
    return reply.code(201).send({ backup });
  });

  app.get('/api/v1/admin/backups/:id/verify', { preHandler: requireSuperAdmin() }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const rows = await queryRows<RowDataPacket>(`SELECT * FROM system_backups WHERE id = ? LIMIT 1`, [id]);
    const b = rows[0];
    if (!b) return reply.code(404).send({ error: 'Backup not found' });
    const verification = verifyEncryptedBackupFile(String(b.file_path));
    return reply.send({ id, backupName: b.backup_name, ...verification });
  });

  app.get('/api/v1/admin/backups/:id/download', { preHandler: requireSuperAdmin() }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const rows = await queryRows<RowDataPacket>(`SELECT * FROM system_backups WHERE id = ? LIMIT 1`, [id]);
    const b = rows[0];
    if (!b) return reply.code(404).send({ error: 'Backup not found' });
    const backupsDir = getBackupsDir();
    const resolved = path.resolve(String(b.file_path));
    if (!resolved.startsWith(backupsDir) || !fs.existsSync(resolved)) {
      return reply.code(404).send({ error: 'Backup file missing' });
    }
    const content = fs.readFileSync(resolved, 'utf8');
    reply.header('Content-Disposition', `attachment; filename="${String(b.backup_name)}"`);
    reply.header('Content-Type', 'application/json');
    return reply.send(content);
  });

  app.delete('/api/v1/admin/backups/:id', { preHandler: requireSuperAdmin() }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const rows = await queryRows<RowDataPacket>(`SELECT * FROM system_backups WHERE id = ? LIMIT 1`, [id]);
    const b = rows[0];
    if (!b) return reply.code(404).send({ error: 'Backup not found' });
    const resolved = path.resolve(String(b.file_path));
    if (resolved.startsWith(getBackupsDir()) && fs.existsSync(resolved)) {
      fs.unlinkSync(resolved);
    }
    await execResult(`DELETE FROM system_backups WHERE id = ?`, [id]);
    return reply.send({ deleted: true });
  });
}
