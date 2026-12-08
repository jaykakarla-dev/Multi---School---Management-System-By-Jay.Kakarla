import type { FastifyInstance } from 'fastify';
import type { RowDataPacket } from 'mysql2/promise';
import { z } from 'zod';
import { execResult, queryRows, withTransaction } from '../db/pool.js';
import { ALL_MODULE_KEYS } from '../db/seed.js';
import { decryptAES256, encryptAES256, hashPassword } from '../security/crypto.js';
import { ensureUserEncryptedLicenseKey } from '../security/licensing.js';
import { authenticateRequest, hasModulePermission, requirePermission, type AuthContext, type PermissionAction } from '../security/rbac.js';
import { recordAudit } from '../services/audit.js';

const WorkspaceSchema = z.object({
  schoolId: z.number().int().positive().nullable().optional(),
  slug: z.string().min(2).max(64).regex(/^[a-z0-9_-]+$/),
  name: z.string().min(2).max(140),
  category: z.enum(['platform', 'academic', 'finance', 'operations', 'communication', 'portal']).default('operations'),
  icon: z.string().max(64).default('LayoutGrid'),
  description: z.string().max(255).optional().nullable(),
  sortOrder: z.coerce.number().int().default(50),
  isActive: z.boolean().default(true),
});

const PermissionRuleSchema = z.object({
  moduleKey: z.string().min(1).max(64),
  create: z.boolean().default(false),
  view: z.boolean().default(false),
  edit: z.boolean().default(false),
  manage: z.boolean().default(false),
  delete: z.boolean().default(false),
  import: z.boolean().default(false),
  export: z.boolean().default(false),
  print: z.boolean().default(false),
});

const RoleSchema = z.object({
  schoolId: z.number().int().positive().nullable().optional(),
  workspaceId: z.number().int().positive().nullable().optional(),
  slug: z.string().min(2).max(64).regex(/^[a-z0-9_-]+$/),
  name: z.string().min(2).max(120),
  description: z.string().max(255).optional().nullable(),
  permissions: z.array(PermissionRuleSchema).default([]),
});

const UserCreateSchema = z.object({
  schoolId: z.number().int().positive().nullable().optional(),
  userType: z.enum(['super_admin', 'school_admin', 'staff', 'teacher', 'parent', 'student', 'driver']),
  fullName: z.string().min(2).max(160),
  email: z.string().email(),
  phone: z.string().max(40).optional().nullable(),
  password: z.string().min(6).max(128),
  department: z.string().max(120).optional().nullable(),
  designation: z.string().max(120).optional().nullable(),
  preferredLanguage: z.string().max(16).default('en'),
  rtlMode: z.boolean().default(false),
  govId: z.string().max(100).optional(),
  emergencyContact: z.string().max(100).optional(),
  workspaceAssignments: z
    .array(
      z.object({
        workspaceId: z.number().int().positive(),
        roleId: z.number().int().positive(),
        schoolId: z.number().int().positive().nullable().optional(),
        isDefault: z.boolean().default(false),
      })
    )
    .default([]),
});

const UserUpdateSchema = z.object({
  schoolId: z.number().int().positive().nullable().optional(),
  fullName: z.string().min(2).max(160).optional(),
  phone: z.string().max(40).nullable().optional(),
  userType: z.enum(['super_admin', 'school_admin', 'staff', 'teacher', 'parent', 'student', 'driver']).optional(),
  department: z.string().max(120).nullable().optional(),
  designation: z.string().max(120).nullable().optional(),
  preferredLanguage: z.string().max(16).optional(),
  rtlMode: z.boolean().optional(),
  status: z.enum(['active', 'inactive', 'suspended']).optional(),
  password: z.string().min(6).max(128).optional(),
  govId: z.string().max(100).optional(),
  emergencyContact: z.string().max(100).optional(),
});

const AssignWorkspacesSchema = z.object({
  assignments: z
    .array(
      z.object({
        workspaceId: z.number().int().positive(),
        roleId: z.number().int().positive(),
        schoolId: z.number().int().positive().nullable().optional(),
        isDefault: z.boolean().default(false),
      })
    )
    .min(1),
});

const grantActions: PermissionAction[] = ['view','create','edit','manage','delete','import','export','print'];
function canDelegate(auth:AuthContext, rules:z.infer<typeof PermissionRuleSchema>[]){
  return rules.every(rule=>grantActions.every(action=>!rule[action] || hasModulePermission(auth,rule.moduleKey,action)));
}
async function validWorkspaceScope(workspaceId:number|null|undefined,schoolId:number|null){
  if(workspaceId==null)return true;
  const [workspace]=await queryRows<RowDataPacket>('SELECT id FROM workspaces WHERE id=? AND school_id <=> ?',[workspaceId,schoolId]);
  return Boolean(workspace);
}
async function permittedAssignments(auth:AuthContext, assignments:{workspaceId:number;roleId:number;schoolId?:number|null}[], schoolId:number|null){
  for(const assignment of assignments){
    const tenant=auth.userType==='super_admin' ? assignment.schoolId ?? schoolId : schoolId;
    const [binding]=await queryRows<RowDataPacket>(
      `SELECT r.id FROM workspaces w JOIN roles r ON r.id=?
       WHERE w.id=? AND w.school_id <=> ? AND (r.school_id <=> w.school_id OR r.school_id IS NULL)
         AND (r.workspace_id IS NULL OR r.workspace_id=w.id) AND w.is_active=1`,
      [assignment.roleId,assignment.workspaceId,tenant]);
    if(!binding)return false;
    if(auth.userType!=='super_admin'){
      const rules=await queryRows<RowDataPacket>('SELECT * FROM role_permissions WHERE role_id=?',[assignment.roleId]);
      if(rules.some(rule=>grantActions.some(action=>rule['can_'+action] && !hasModulePermission(auth,rule.module_key,action))))return false;
    }
  }
  return true;
}

export async function workspaceRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/v1/modules/catalog', { preHandler: authenticateRequest }, async () => {
    return { moduleKeys: ALL_MODULE_KEYS };
  });

  // --- WORKSPACES CRUD ---
  app.get('/api/v1/workspaces', { preHandler: requirePermission('workspaces', 'view') }, async (req, reply) => {
    const rows =
      req.auth!.userType === 'super_admin'
        ? await queryRows<RowDataPacket>(
            `SELECT w.*, s.name AS school_name,
                    (SELECT COUNT(*) FROM user_workspaces uw WHERE uw.workspace_id = w.id AND uw.status = 'active') AS members_count
             FROM workspaces w LEFT JOIN schools s ON s.id = w.school_id
             ORDER BY w.sort_order ASC, w.id ASC`
          )
        : await queryRows<RowDataPacket>(
            `SELECT w.*, s.name AS school_name,
                    (SELECT COUNT(*) FROM user_workspaces uw WHERE uw.workspace_id = w.id AND uw.status = 'active') AS members_count
             FROM workspaces w LEFT JOIN schools s ON s.id = w.school_id
             WHERE w.school_id = ?
             ORDER BY w.sort_order ASC, w.id ASC`,
            [req.auth!.schoolId ?? 0]
          );
    return reply.send({ workspaces: rows });
  });

  app.get('/api/v1/workspaces/:id', { preHandler: requirePermission('workspaces', 'view') }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const rows = await queryRows<RowDataPacket>(`SELECT * FROM workspaces WHERE id = ? LIMIT 1`, [id]);
    const ws = rows[0];
    if (!ws) return reply.code(404).send({ error: 'Workspace not found' });
    if (req.auth!.userType !== 'super_admin' && ws.school_id !== req.auth!.schoolId) {
      return reply.code(403).send({ error: 'Cross-school workspace access denied' });
    }
    const members = await queryRows<RowDataPacket>(
      `SELECT uw.id AS binding_id, u.id AS user_id, u.full_name, u.email, u.user_type, r.id AS role_id, r.name AS role_name, uw.is_default
       FROM user_workspaces uw
       JOIN users u ON u.id = uw.user_id
       JOIN roles r ON r.id = uw.role_id
       WHERE uw.workspace_id = ? AND uw.status = 'active'`,
      [id]
    );
    return reply.send({ workspace: ws, members });
  });

  app.post('/api/v1/workspaces', { preHandler: requirePermission('workspaces', 'create') }, async (req, reply) => {
    const parsed = WorkspaceSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid workspace payload', details: parsed.error.flatten() });
    const d = parsed.data;
    const schoolId = req.auth!.userType === 'super_admin' ? (d.schoolId ?? req.auth!.schoolId) : req.auth!.schoolId;
    try {
      const res = await execResult(
        `INSERT INTO workspaces (school_id, slug, name, category, icon, description, sort_order, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [schoolId ?? null, d.slug, d.name, d.category, d.icon, d.description ?? null, d.sortOrder, d.isActive ? 1 : 0]
      );
      await recordAudit({
        schoolId: schoolId ?? null,
        userId: req.auth!.userId,
        action: 'CREATE_WORKSPACE',
        moduleKey: 'workspaces',
        entityType: 'workspace',
        entityId: res.insertId,
        summary: `Created workspace ${d.name}`,
        ipAddress: req.ip,
      });
      const rows = await queryRows<RowDataPacket>(`SELECT * FROM workspaces WHERE id = ?`, [res.insertId]);
      return reply.code(201).send({ workspace: rows[0] });
    } catch (err) {
      return reply.code(409).send({ error: err instanceof Error ? err.message : 'Workspace already exists' });
    }
  });

  app.put('/api/v1/workspaces/:id', { preHandler: requirePermission('workspaces', 'edit') }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const parsed = WorkspaceSchema.partial().safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid update' });
    const existing = await queryRows<RowDataPacket>(`SELECT * FROM workspaces WHERE id = ? LIMIT 1`, [id]);
    if (!existing[0]) return reply.code(404).send({ error: 'Workspace not found' });
    if (req.auth!.userType !== 'super_admin' && existing[0].school_id !== req.auth!.schoolId) {
      return reply.code(403).send({ error: 'Forbidden' });
    }
    const d = parsed.data;
    const nextSchoolId =
      req.auth!.userType === 'super_admin' && d.schoolId !== undefined
        ? d.schoolId
        : undefined;
    await execResult(
      `UPDATE workspaces SET
         school_id = ${nextSchoolId !== undefined ? '?' : 'school_id'},
         name = COALESCE(?, name),
         category = COALESCE(?, category),
         icon = COALESCE(?, icon),
         description = COALESCE(?, description),
         sort_order = COALESCE(?, sort_order),
         is_active = COALESCE(?, is_active)
       WHERE id = ?`,
      [
        ...(nextSchoolId !== undefined ? [nextSchoolId] : []),
        d.name ?? null,
        d.category ?? null,
        d.icon ?? null,
        d.description ?? null,
        d.sortOrder ?? null,
        d.isActive !== undefined ? (d.isActive ? 1 : 0) : null,
        id,
      ]
    );
    const rows = await queryRows<RowDataPacket>(`SELECT * FROM workspaces WHERE id = ?`, [id]);
    return reply.send({ workspace: rows[0] });
  });

  app.patch('/api/v1/workspaces/:id/manage', { preHandler: requirePermission('workspaces', 'manage') }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const body = z.object({ isActive: z.boolean() }).safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: 'Invalid manage payload' });
    const existing = await queryRows<RowDataPacket>(`SELECT * FROM workspaces WHERE id = ? LIMIT 1`, [id]);
    if (!existing[0]) return reply.code(404).send({ error: 'Workspace not found' });
    if (req.auth!.userType !== 'super_admin' && existing[0].school_id !== req.auth!.schoolId) {
      return reply.code(403).send({ error: 'Forbidden' });
    }
    await execResult(`UPDATE workspaces SET is_active = ? WHERE id = ?`, [body.data.isActive ? 1 : 0, id]);
    return reply.send({ success: true, isActive: body.data.isActive });
  });

  app.delete('/api/v1/workspaces/:id', { preHandler: requirePermission('workspaces', 'delete') }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const existing = await queryRows<RowDataPacket>(`SELECT * FROM workspaces WHERE id = ? LIMIT 1`, [id]);
    if (!existing[0]) return reply.code(404).send({ error: 'Workspace not found' });
    if (req.auth!.userType !== 'super_admin' && existing[0].school_id !== req.auth!.schoolId) {
      return reply.code(403).send({ error: 'Forbidden' });
    }
    await execResult(`DELETE FROM workspaces WHERE id = ?`, [id]);
    return reply.send({ deleted: true });
  });

  // --- ROLES & GRANULAR PERMISSIONS ---
  app.get('/api/v1/roles', { preHandler: requirePermission('roles', 'view') }, async (req, reply) => {
    const roles =
      req.auth!.userType === 'super_admin'
        ? await queryRows<RowDataPacket>(
            `SELECT r.*, s.name AS school_name, w.name AS workspace_name
             FROM roles r
             LEFT JOIN schools s ON s.id = r.school_id
             LEFT JOIN workspaces w ON w.id = r.workspace_id
             ORDER BY r.id ASC`
          )
        : await queryRows<RowDataPacket>(
            `SELECT r.*, s.name AS school_name, w.name AS workspace_name
             FROM roles r
             LEFT JOIN schools s ON s.id = r.school_id
             LEFT JOIN workspaces w ON w.id = r.workspace_id
             WHERE r.school_id = ?
             ORDER BY r.id ASC`,
            [req.auth!.schoolId ?? 0]
          );

    const roleIds = roles.map((r) => Number(r.id));
    let perms: RowDataPacket[] = [];
    if (roleIds.length > 0) {
      const ph = roleIds.map(() => '?').join(',');
      perms = await queryRows<RowDataPacket>(`SELECT * FROM role_permissions WHERE role_id IN (${ph})`, roleIds);
    }

    const permsMap = new Map<number, RowDataPacket[]>();
    for (const p of perms) {
      const rid = Number(p.role_id);
      const arr = permsMap.get(rid) ?? [];
      arr.push(p);
      permsMap.set(rid, arr);
    }

    return reply.send({
      roles: roles.map((r) => ({ ...r, permissions: permsMap.get(Number(r.id)) ?? [] })),
    });
  });

  app.post('/api/v1/roles', { preHandler: requirePermission('roles', 'create') }, async (req, reply) => {
    const parsed = RoleSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid role payload', details: parsed.error.flatten() });
    const d = parsed.data;
    const schoolId = req.auth!.userType === 'super_admin' ? (d.schoolId === undefined ? req.auth!.schoolId : d.schoolId) : req.auth!.schoolId;

    if(!await validWorkspaceScope(d.workspaceId,schoolId ?? null))return reply.code(400).send({error:'Select a workspace belonging to this school.'});
    if(!canDelegate(req.auth!,d.permissions))return reply.code(403).send({error:'You may grant only actions you hold in this workspace.'});
    const roleId = await withTransaction(async (conn) => {
      const [res] = await conn.execute(
        `INSERT INTO roles (school_id, workspace_id, slug, name, description, is_system) VALUES (?, ?, ?, ?, ?, 0)`,
        [schoolId ?? null, d.workspaceId ?? null, d.slug, d.name, d.description ?? null]
      );
      const insertedId = (res as { insertId: number }).insertId;
      for (const p of d.permissions) {
        await conn.execute(
          `INSERT INTO role_permissions
           (role_id, module_key, can_create, can_view, can_edit, can_manage, can_delete, can_import, can_export, can_print)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            insertedId,
            p.moduleKey,
            p.create ? 1 : 0,
            p.view ? 1 : 0,
            p.edit ? 1 : 0,
            p.manage ? 1 : 0,
            p.delete ? 1 : 0,
            p.import ? 1 : 0,
            p.export ? 1 : 0,
            p.print ? 1 : 0,
          ]
        );
      }
      return insertedId;
    });

    await recordAudit({
      schoolId: schoolId ?? null,
      userId: req.auth!.userId,
      action: 'CREATE_ROLE',
      moduleKey: 'roles',
      entityType: 'role',
      entityId: roleId,
      summary: `Created role ${d.name} (${d.permissions.length} permission rules)`,
      ipAddress: req.ip,
    });

    const rows = await queryRows<RowDataPacket>(`SELECT * FROM roles WHERE id = ?`, [roleId]);
    const perms = await queryRows<RowDataPacket>(`SELECT * FROM role_permissions WHERE role_id = ?`, [roleId]);
    return reply.code(201).send({ role: { ...rows[0], permissions: perms } });
  });

  app.put('/api/v1/roles/:id', { preHandler: requirePermission('roles', 'edit') }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const parsed = RoleSchema.partial().safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid role update' });

    const existing = await queryRows<RowDataPacket>(`SELECT * FROM roles WHERE id = ? LIMIT 1`, [id]);
    if (!existing[0]) return reply.code(404).send({ error: 'Role not found' });
    if (req.auth!.userType !== 'super_admin' && existing[0].school_id !== req.auth!.schoolId) {
      return reply.code(403).send({ error: 'Forbidden' });
    }

    const d = parsed.data;
    if(d.permissions && !canDelegate(req.auth!,d.permissions))return reply.code(403).send({error:'You may grant only actions you hold in this workspace.'});
    const nextRoleSchoolId =
      req.auth!.userType === 'super_admin' && d.schoolId !== undefined
        ? d.schoolId
        : undefined;
    const scopedWorkspace=d.workspaceId===undefined?existing[0].workspace_id:d.workspaceId;
    if(!await validWorkspaceScope(scopedWorkspace,nextRoleSchoolId===undefined?existing[0].school_id:nextRoleSchoolId))return reply.code(400).send({error:"Choose a workspace belonging to this school."});
    await withTransaction(async (conn) => {
      await conn.execute(
        `UPDATE roles SET
           ${nextRoleSchoolId !== undefined ? 'school_id = ?,' : ''}
           name = COALESCE(?, name),
           description = COALESCE(?, description),
           workspace_id = ?
         WHERE id = ?`,
        [
          ...(nextRoleSchoolId !== undefined ? [nextRoleSchoolId] : []),
          d.name ?? null,
          d.description ?? null,
          scopedWorkspace,
          id,
        ]
      );
      if (d.permissions) {
        await conn.execute(`DELETE FROM role_permissions WHERE role_id = ?`, [id]);
        for (const p of d.permissions) {
          await conn.execute(
            `INSERT INTO role_permissions
             (role_id, module_key, can_create, can_view, can_edit, can_manage, can_delete, can_import, can_export, can_print)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              id,
              p.moduleKey,
              p.create ? 1 : 0,
              p.view ? 1 : 0,
              p.edit ? 1 : 0,
              p.manage ? 1 : 0,
              p.delete ? 1 : 0,
              p.import ? 1 : 0,
              p.export ? 1 : 0,
              p.print ? 1 : 0,
            ]
          );
        }
      }
    });

    const rows = await queryRows<RowDataPacket>(`SELECT * FROM roles WHERE id = ?`, [id]);
    const perms = await queryRows<RowDataPacket>(`SELECT * FROM role_permissions WHERE role_id = ?`, [id]);
    return reply.send({ role: { ...rows[0], permissions: perms } });
  });

  app.delete('/api/v1/roles/:id', { preHandler: requirePermission('roles', 'delete') }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const existing = await queryRows<RowDataPacket>(`SELECT * FROM roles WHERE id = ? LIMIT 1`, [id]);
    if (!existing[0]) return reply.code(404).send({ error: 'Role not found' });
    if (existing[0].is_system === 1) {
      return reply.code(400).send({ error: 'System baseline roles cannot be deleted' });
    }
    if (req.auth!.userType !== 'super_admin' && existing[0].school_id !== req.auth!.schoolId) {
      return reply.code(403).send({ error: 'Forbidden' });
    }
    await execResult(`DELETE FROM roles WHERE id = ?`, [id]);
    return reply.send({ deleted: true });
  });

  // --- USERS, EMPLOYEES & PARENTS CRUD + WORKSPACE ASSIGNMENTS ---
  app.get('/api/v1/users', { preHandler: requirePermission('users', 'view') }, async (req, reply) => {
    const q = req.query as { userType?: string; search?: string };
    const clauses: string[] = [];
    const params: unknown[] = [];

    if (req.auth!.userType !== 'super_admin') {
      clauses.push('u.school_id = ?');
      params.push(req.auth!.schoolId ?? 0);
    }
    if (q.userType) {
      clauses.push('u.user_type = ?');
      params.push(q.userType);
    }
    if (q.search) {
      clauses.push('(u.full_name LIKE ? OR u.email LIKE ?)');
      params.push(`%${q.search}%`, `%${q.search}%`);
    }

    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const users = await queryRows<RowDataPacket>(
      `SELECT u.id, u.school_id, s.name AS school_name, u.user_type, u.full_name, u.email, u.phone,
              u.department, u.designation, u.preferred_language, u.rtl_mode, u.status, u.last_login_at, u.created_at
       FROM users u
       LEFT JOIN schools s ON s.id = u.school_id
       ${whereSql}
       ORDER BY u.id ASC`,
      params
    );

    const userIds = users.map((u) => Number(u.id));
    const bindingsMap = new Map<number, RowDataPacket[]>();
    if (userIds.length > 0) {
      const ph = userIds.map(() => '?').join(',');
      const bindings = await queryRows<RowDataPacket>(
        `SELECT uw.user_id, uw.workspace_id, w.name AS workspace_name, w.slug AS workspace_slug,
                uw.role_id, r.name AS role_name, uw.school_id, uw.is_default
         FROM user_workspaces uw
         JOIN workspaces w ON w.id = uw.workspace_id
         JOIN roles r ON r.id = uw.role_id
         WHERE uw.user_id IN (${ph}) AND uw.status = 'active'`,
        userIds
      );
      for (const b of bindings) {
        const uid = Number(b.user_id);
        const list = bindingsMap.get(uid) ?? [];
        list.push(b);
        bindingsMap.set(uid, list);
      }
    }

    return reply.send({
      users: users.map((u) => ({
        ...u,
        workspaces: bindingsMap.get(Number(u.id)) ?? [],
      })),
    });
  });

  app.get('/api/v1/users/:id', { preHandler: requirePermission('users', 'view') }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const rows = await queryRows<RowDataPacket>(
      `SELECT u.*, s.name AS school_name FROM users u LEFT JOIN schools s ON s.id = u.school_id WHERE u.id = ? LIMIT 1`,
      [id]
    );
    const u = rows[0];
    if (!u) return reply.code(404).send({ error: 'User not found' });
    if (req.auth!.userType !== 'super_admin' && u.school_id !== req.auth!.schoolId) {
      return reply.code(403).send({ error: 'Cross-school user access denied' });
    }

    let govId: string | null = null;
    let emergencyContact: string | null = null;
    try {
      if (u.gov_id_enc) govId = decryptAES256(String(u.gov_id_enc));
    } catch {
      govId = null;
    }
    try {
      if (u.emergency_contact_enc) emergencyContact = decryptAES256(String(u.emergency_contact_enc));
    } catch {
      emergencyContact = null;
    }

    const workspaces = await queryRows<RowDataPacket>(
      `SELECT uw.*, w.name AS workspace_name, w.slug AS workspace_slug, r.name AS role_name
       FROM user_workspaces uw
       JOIN workspaces w ON w.id = uw.workspace_id
       JOIN roles r ON r.id = uw.role_id
       WHERE uw.user_id = ?`,
      [id]
    );

    const adminLicenseKeys =
      req.auth!.userType === 'super_admin'
        ? await queryRows<RowDataPacket>(
            `SELECT id, masked_key, bound_email, install_scope, status, activation_count, max_activations,
                    CONCAT(SUBSTRING(encrypted_key, 1, 28), '...') AS encrypted_preview, created_at
             FROM license_keys
             WHERE user_id = ? OR bound_email = ?
             ORDER BY id DESC`,
            [id, String(u.email).toLowerCase()]
          )
        : [];

    const { password_hash: _ph, gov_id_enc: _gi, emergency_contact_enc: _ec, ...safeUser } = u;
    return reply.send({
      user: {
        ...safeUser,
        govId,
        emergencyContact,
        workspaces,
        adminLicenseKeys,
      },
    });
  });

  app.post('/api/v1/users', { preHandler: requirePermission('users', 'create') }, async (req, reply) => {
    const parsed = UserCreateSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid user payload', details: parsed.error.flatten() });
    const d = parsed.data;
    if (d.userType === 'super_admin' && req.auth!.userType !== 'super_admin') {
      return reply.code(403).send({ error: 'Only Super Admin can create Super Admin accounts' });
    }

    const schoolId = req.auth!.userType === 'super_admin' ? (d.schoolId ?? req.auth!.schoolId) : req.auth!.schoolId;
    if(!await permittedAssignments(req.auth!,d.workspaceAssignments,schoolId ?? null))return reply.code(403).send({error:'Workspace or role assignment unavailable for this school and administrator.'});
    const passwordHash = await hashPassword(d.password);

    try {
      const userId = await withTransaction(async (conn) => {
        const [res] = await conn.execute(
          `INSERT INTO users
           (school_id, user_type, full_name, email, phone, password_hash, department, designation,
            preferred_language, rtl_mode, status, gov_id_enc, emergency_contact_enc)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`,
          [
            schoolId ?? null,
            d.userType,
            d.fullName,
            d.email.trim().toLowerCase(),
            d.phone ?? null,
            passwordHash,
            d.department ?? null,
            d.designation ?? null,
            d.preferredLanguage,
            d.rtlMode ? 1 : 0,
            d.govId ? encryptAES256(d.govId) : null,
            d.emergencyContact ? encryptAES256(d.emergencyContact) : null,
          ]
        );
        const uid = (res as { insertId: number }).insertId;

        for (const a of d.workspaceAssignments) {
          const targetSchoolId = req.auth!.userType === 'super_admin' ? (a.schoolId ?? schoolId ?? null) : req.auth!.schoolId;
          await conn.execute(
            `INSERT INTO user_workspaces (user_id, school_id, workspace_id, role_id, is_default, status, assigned_by)
             VALUES (?, ?, ?, ?, ?, 'active', ?)`,
            [uid, targetSchoolId, a.workspaceId, a.roleId, a.isDefault ? 1 : 0, req.auth!.userId]
          );
        }
        return uid;
      });

      const autoKey = await ensureUserEncryptedLicenseKey({
        userId,
        schoolId: schoolId ?? null,
        boundEmail: d.email,
        createdByUserId: req.auth!.userId,
        keyLabel: `Auto Key (${d.fullName})`,
        installScope: 'full_install',
        maxActivations: 5,
      });

      await recordAudit({
        schoolId: schoolId ?? null,
        userId: req.auth!.userId,
        action: 'CREATE_USER',
        moduleKey: 'users',
        entityType: 'user',
        entityId: userId,
        summary: `Created ${d.userType} account for ${d.fullName} (${d.email})`,
        ipAddress: req.ip,
      });

      const rows = await queryRows<RowDataPacket>(
        `SELECT id, school_id, user_type, full_name, email, phone, department, designation, status FROM users WHERE id = ?`,
        [userId]
      );
      return reply.code(201).send({
        user: rows[0],
        ...(req.auth!.userType === 'super_admin'
          ? { adminLicenseKey: { id: autoKey.id, maskedKey: autoKey.maskedKey } }
          : {}),
      });
    } catch (err) {
      return reply.code(409).send({ error: err instanceof Error ? err.message : 'Email already exists' });
    }
  });

  app.put('/api/v1/users/:id', { preHandler: requirePermission('users', 'edit') }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const parsed = UserUpdateSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid user update', details: parsed.error.flatten() });

    const existing = await queryRows<RowDataPacket>(`SELECT * FROM users WHERE id = ? LIMIT 1`, [id]);
    if (!existing[0]) return reply.code(404).send({ error: 'User not found' });
    if (req.auth!.userType !== 'super_admin' && existing[0].school_id !== req.auth!.schoolId) {
      return reply.code(403).send({ error: 'Forbidden' });
    }

    const d = parsed.data;
    if(req.auth!.userType!=='super_admin' && (d.userType==='super_admin' || existing[0].user_type==='super_admin'))return reply.code(403).send({error:'Platform administrator required.'});
    const passwordHash = d.password ? await hashPassword(d.password) : null;
    const nextUserSchoolId =
      req.auth!.userType === 'super_admin' && d.schoolId !== undefined
        ? d.schoolId
        : undefined;

    await execResult(
      `UPDATE users SET
         ${nextUserSchoolId !== undefined ? 'school_id = ?,' : ''}
         full_name = COALESCE(?, full_name),
         phone = COALESCE(?, phone),
         user_type = COALESCE(?, user_type),
         department = COALESCE(?, department),
         designation = COALESCE(?, designation),
         preferred_language = COALESCE(?, preferred_language),
         rtl_mode = COALESCE(?, rtl_mode),
         status = COALESCE(?, status),
         password_hash = COALESCE(?, password_hash),
         gov_id_enc = COALESCE(?, gov_id_enc),
         emergency_contact_enc = COALESCE(?, emergency_contact_enc)
       WHERE id = ?`,
      [
        ...(nextUserSchoolId !== undefined ? [nextUserSchoolId] : []),
        d.fullName ?? null,
        d.phone !== undefined ? d.phone : null,
        d.userType ?? null,
        d.department !== undefined ? d.department : null,
        d.designation !== undefined ? d.designation : null,
        d.preferredLanguage ?? null,
        d.rtlMode !== undefined ? (d.rtlMode ? 1 : 0) : null,
        d.status ?? null,
        passwordHash,
        d.govId ? encryptAES256(d.govId) : null,
        d.emergencyContact ? encryptAES256(d.emergencyContact) : null,
        id,
      ]
    );

    const rows = await queryRows<RowDataPacket>(
      `SELECT id, school_id, user_type, full_name, email, phone, department, designation, preferred_language, rtl_mode, status
       FROM users WHERE id = ?`,
      [id]
    );
    return reply.send({ user: rows[0] });
  });

  app.patch('/api/v1/users/:id/workspaces', { preHandler: requirePermission('users', 'manage') }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const parsed = AssignWorkspacesSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid workspace assignment payload', details: parsed.error.flatten() });

    const existing = await queryRows<RowDataPacket>(`SELECT * FROM users WHERE id = ? LIMIT 1`, [id]);
    if (!existing[0]) return reply.code(404).send({ error: 'User not found' });
    if (req.auth!.userType !== 'super_admin' && existing[0].school_id !== req.auth!.schoolId) {
      return reply.code(403).send({ error: 'Forbidden' });
    }

    if(!await permittedAssignments(req.auth!,parsed.data.assignments,existing[0].school_id))return reply.code(403).send({error:'Workspace or role assignment unavailable for this school and administrator.'});
    await withTransaction(async (conn) => {
      await conn.execute(`DELETE FROM user_workspaces WHERE user_id = ?`, [id]);
      for (const a of parsed.data.assignments) {
        const targetSchoolId = req.auth!.userType === 'super_admin' ? (a.schoolId ?? existing[0]!.school_id ?? null) : req.auth!.schoolId;
        await conn.execute(
          `INSERT INTO user_workspaces (user_id, school_id, workspace_id, role_id, is_default, status, assigned_by)
           VALUES (?, ?, ?, ?, ?, 'active', ?)`,
          [id, targetSchoolId, a.workspaceId, a.roleId, a.isDefault ? 1 : 0, req.auth!.userId]
        );
      }
    });

    await recordAudit({
      schoolId: existing[0].school_id,
      userId: req.auth!.userId,
      action: 'ASSIGN_USER_WORKSPACES',
      moduleKey: 'users',
      entityType: 'user',
      entityId: id,
      summary: `Updated ${parsed.data.assignments.length} workspace permissions for user #${id}`,
      ipAddress: req.ip,
    });

    return reply.send({ success: true });
  });

  app.delete('/api/v1/users/:id', { preHandler: requirePermission('users', 'delete') }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    if (id === req.auth!.userId) {
      return reply.code(400).send({ error: 'Cannot delete your own active account' });
    }
    const existing = await queryRows<RowDataPacket>(`SELECT * FROM users WHERE id = ? LIMIT 1`, [id]);
    if (!existing[0]) return reply.code(404).send({ error: 'User not found' });
    if (req.auth!.userType !== 'super_admin' && existing[0].school_id !== req.auth!.schoolId) {
      return reply.code(403).send({ error: 'Forbidden' });
    }
    await execResult(`DELETE FROM users WHERE id = ?`, [id]);
    return reply.send({ deleted: true });
  });
}
