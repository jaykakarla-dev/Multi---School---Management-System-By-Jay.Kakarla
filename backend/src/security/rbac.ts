import type { FastifyReply, FastifyRequest } from 'fastify';
import type { RowDataPacket } from 'mysql2/promise';
import { queryRows } from '../db/pool.js';
import { verifyAccessToken } from './jwt.js';

export type PermissionAction =
  | 'create'
  | 'view'
  | 'edit'
  | 'manage'
  | 'delete'
  | 'import'
  | 'export'
  | 'print';

export interface PermissionMatrix {
  create: boolean;
  view: boolean;
  edit: boolean;
  manage: boolean;
  delete: boolean;
  import: boolean;
  export: boolean;
  print: boolean;
}

/** A null school scope is reserved for a platform administrator in a global workspace. */
export function dashboardSchoolId(auth: AuthContext): number | null {
  if (auth.userType === 'super_admin' && auth.activeWorkspace) return auth.activeWorkspace.schoolId;
  return auth.schoolId ?? 0;
}

export interface AuthWorkspaceBinding {
  workspaceId: number;
  workspaceSlug: string;
  workspaceName: string;
  category: string;
  icon: string;
  schoolId: number | null;
  schoolName: string | null;
  roleId: number;
  roleSlug: string;
  roleName: string;
  isDefault: boolean;
  permissions: Record<string, PermissionMatrix>;
}

export interface AuthContext {
  userId: number;
  email: string;
  fullName: string;
  phone?:string | null;
  userType: string;
  schoolId: number | null;
  activeWorkspaceId: number | null;
  activeWorkspace: AuthWorkspaceBinding | null;
  workspaces: AuthWorkspaceBinding[];
  preferredLanguage: string;
  rtlMode: boolean;
  websiteGrantsCount?: number;
}

declare module 'fastify' {
  interface FastifyRequest {
    auth?: AuthContext;
  }
}

interface UserRow extends RowDataPacket {
  id: number;
  school_id: number | null;
  user_type: string;
  full_name: string;
  phone:string | null;
  email: string;
  preferred_language: string;
  rtl_mode: number;
  status: string;
}

interface WorkspaceAssignmentRow extends RowDataPacket {
  workspace_id: number;
  workspace_slug: string;
  workspace_name: string;
  category: string;
  icon: string;
  school_id: number | null;
  school_name: string | null;
  role_id: number;
  role_slug: string;
  role_name: string;
  is_default: number;
}

interface RolePermRow extends RowDataPacket {
  role_id: number;
  module_key: string;
  can_create: number;
  can_view: number;
  can_edit: number;
  can_manage: number;
  can_delete: number;
  can_import: number;
  can_export: number;
  can_print: number;
}

export async function loadUserAuthContext(userId: number, requestedWorkspaceId?: number | null): Promise<AuthContext | null> {
  const users = await queryRows<UserRow>(
    `SELECT id, school_id, user_type, full_name, email, phone, preferred_language, rtl_mode, status
     FROM users WHERE id = ? LIMIT 1`,
    [userId]
  );
  const user = users[0];
  if (!user || user.status !== 'active') return null;

  const assignments = await queryRows<WorkspaceAssignmentRow>(
    `SELECT uw.workspace_id, w.slug AS workspace_slug, w.name AS workspace_name,
            w.category, w.icon, uw.school_id, s.name AS school_name,
            uw.role_id, r.slug AS role_slug, r.name AS role_name, uw.is_default
     FROM user_workspaces uw
     JOIN workspaces w ON w.id = uw.workspace_id
     JOIN roles r ON r.id = uw.role_id
     LEFT JOIN schools s ON s.id = uw.school_id
     WHERE uw.user_id = ? AND uw.status = 'active' AND w.is_active = 1
     ORDER BY uw.is_default DESC, w.sort_order ASC, w.id ASC`,
    [user.id]
  );

  const roleIds = Array.from(new Set(assignments.map((a) => a.role_id)));
  const permsByRole = new Map<number, Record<string, PermissionMatrix>>();

  if (roleIds.length > 0) {
    const placeholders = roleIds.map(() => '?').join(',');
    const permRows = await queryRows<RolePermRow>(
      `SELECT role_id, module_key, can_create, can_view, can_edit, can_manage,
              can_delete, can_import, can_export, can_print
       FROM role_permissions WHERE role_id IN (${placeholders})`,
      roleIds
    );
    for (const row of permRows) {
      const map = permsByRole.get(row.role_id) ?? {};
      map[row.module_key] = {
        create: row.can_create === 1,
        view: row.can_view === 1,
        edit: row.can_edit === 1,
        manage: row.can_manage === 1,
        delete: row.can_delete === 1,
        import: row.can_import === 1,
        export: row.can_export === 1,
        print: row.can_print === 1,
      };
      permsByRole.set(row.role_id, map);
    }
  }

  const workspaces: AuthWorkspaceBinding[] = assignments.map((a) => ({
    workspaceId: a.workspace_id,
    workspaceSlug: a.workspace_slug,
    workspaceName: a.workspace_name,
    category: a.category,
    icon: a.icon,
    schoolId: a.school_id,
    schoolName: a.school_name,
    roleId: a.role_id,
    roleSlug: a.role_slug,
    roleName: a.role_name,
    isDefault: a.is_default === 1,
    permissions: permsByRole.get(a.role_id) ?? {},
  }));

  const activeWorkspace =
    workspaces.find((w) => w.workspaceId === requestedWorkspaceId) ??
    workspaces.find((w) => w.isDefault) ??
    workspaces[0] ??
    null;

  let websiteGrantsCount = 0;
  try {
    const grantRows = await queryRows<RowDataPacket>(
      `SELECT COUNT(*) AS cnt FROM website_customer_permissions WHERE user_id = ? AND can_view = 1`,
      [user.id]
    );
    websiteGrantsCount = Number(grantRows[0]?.cnt ?? 0);
  } catch {
    websiteGrantsCount = 0;
  }

  return {
    userId: user.id,
    email: user.email,
    fullName: user.full_name,
    phone: user.phone,
    userType: user.user_type,
    schoolId: activeWorkspace?.schoolId ?? user.school_id,
    activeWorkspaceId: activeWorkspace?.workspaceId ?? null,
    activeWorkspace,
    workspaces,
    preferredLanguage: user.preferred_language,
    rtlMode: user.rtl_mode === 1,
    websiteGrantsCount,
  };
}

export async function authenticateRequest(req: FastifyRequest, reply: FastifyReply): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    await reply.code(401).send({ error: 'Authentication required' });
    return;
  }

  const token = authHeader.slice(7).trim();
  try {
    const decoded = verifyAccessToken(token);
    const headerWorkspaceRaw = req.headers['x-workspace-id'];
    const headerWorkspaceId =
      typeof headerWorkspaceRaw === 'string' && /^\d+$/.test(headerWorkspaceRaw)
        ? Number(headerWorkspaceRaw)
        : decoded.workspaceId;

    const ctx = await loadUserAuthContext(decoded.sub, headerWorkspaceId);
    if (!ctx) {
      await reply.code(401).send({ error: 'Account inactive or not found' });
      return;
    }

    if (
      headerWorkspaceId &&
      ctx.userType !== 'super_admin' &&
      !ctx.workspaces.some((w) => w.workspaceId === headerWorkspaceId)
    ) {
      await reply.code(403).send({ error: 'Forbidden: workspace access not granted' });
      return;
    }

    req.auth = ctx;
  } catch {
    await reply.code(401).send({ error: 'Invalid or expired access token' });
  }
}

export function hasModulePermission(
  auth: AuthContext,
  moduleKey: string,
  action: PermissionAction
): boolean {
  if (auth.userType === 'super_admin') {
    return true;
  }
  const activePerms = auth.activeWorkspace?.permissions[moduleKey];
  if (activePerms?.[action]) return true;

  // Allow checking wildcard '*' inside active workspace role
  const wildcard = auth.activeWorkspace?.permissions['*'];
  if (wildcard?.[action]) return true;

  return false;
}

export function requirePermission(moduleKey: string, action: PermissionAction) {
  return async (req: FastifyRequest, reply: FastifyReply): Promise<void> => {
    if (!req.auth) {
      await authenticateRequest(req, reply);
      if (reply.sent || !req.auth) return;
    }
    if (!hasModulePermission(req.auth, moduleKey, action)) {
      await reply.code(403).send({
        error: `Forbidden: missing '${action}' permission on '${moduleKey}' in active workspace`,
      });
    }
  };
}

export async function requireDashboardAdmin(req: FastifyRequest, reply: FastifyReply): Promise<void> {
  if (!req.auth) await authenticateRequest(req, reply);
  if (reply.sent || !req.auth) return;
  if (!['school_admin', 'super_admin'].includes(req.auth.userType)) {
    await reply.code(403).send({ error: 'Administrator dashboard access required' });
  }
}

export function requireSuperAdmin() {
  return async (req: FastifyRequest, reply: FastifyReply): Promise<void> => {
    if (!req.auth) {
      await authenticateRequest(req, reply);
      if (reply.sent || !req.auth) return;
    }
    if (req.auth.userType !== 'super_admin') {
      await reply.code(403).send({ error: 'Forbidden: Super Admin privileges required' });
    }
  };
}
