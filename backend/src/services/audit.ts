import { execResult } from '../db/pool.js';

export interface AuditInput {
  schoolId?: number | null;
  workspaceId?: number | null;
  userId?: number | null;
  action: string;
  moduleKey: string;
  entityType?: string | null;
  entityId?: string | number | null;
  summary: string;
  metadata?: unknown;
  ipAddress?: string | null;
}

export async function recordAudit(input: AuditInput): Promise<void> {
  try {
    await execResult(
      `INSERT INTO audit_logs
       (school_id, workspace_id, user_id, action, module_key, entity_type, entity_id, summary, metadata_json, ip_address)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        input.schoolId ?? null,
        input.workspaceId ?? null,
        input.userId ?? null,
        input.action,
        input.moduleKey,
        input.entityType ?? null,
        input.entityId != null ? String(input.entityId) : null,
        input.summary.slice(0, 255),
        input.metadata !== undefined ? JSON.stringify(input.metadata) : null,
        input.ipAddress ?? null,
      ]
    );
  } catch (err) {
    // Audit write errors should never crash primary business flow, but should be visible in server logs.
    console.error('[AUDIT_ERROR]', err);
  }
}
