import fs from 'node:fs';
import path from 'node:path';
import type { RowDataPacket } from 'mysql2/promise';
import { PROJECT_ROOT } from '../config/env.js';
import { execResult, queryRows } from '../db/pool.js';
import { decryptAES256, encryptAES256 } from '../security/crypto.js';

export function getBackupsDir(): string {
  const dir = path.resolve(PROJECT_ROOT, 'backups');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export async function createEncryptedDatabaseBackup(params: {
  schoolId: number | null;
  createdBy: number | null;
  label?: string;
}): Promise<{ id: number; backupName: string; sizeBytes: number; tablesCount: number; filePath: string }> {
  const tableRows = await queryRows<RowDataPacket>(`SHOW TABLES`);
  const tableNames = tableRows
    .map((r) => Object.values(r)[0] as string)
    .filter((name) => name !== 'refresh_tokens');

  const dump: Record<string, unknown[]> = {};
  for (const table of tableNames) {
    // Table names come directly from SHOW TABLES, quoted with backticks safely.
    const safeName = table.replace(/[^a-zA-Z0-9_]/g, '');
    const rows = await queryRows<RowDataPacket>(`SELECT * FROM \`${safeName}\``);
    dump[safeName] = rows;
  }

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const safeLabel = (params.label ?? 'manual').replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename = `backup_${safeLabel}_${stamp}.enc.json`;
  const filePath = path.resolve(getBackupsDir(), filename);

  const payload = JSON.stringify({
    version: '3.7.0',
    createdAt: new Date().toISOString(),
    schoolId: params.schoolId,
    tables: dump,
  });

  const encryptedEnvelope = JSON.stringify({
    alg: 'AES-256-GCM',
    ciphertext: encryptAES256(payload),
  });

  fs.writeFileSync(filePath, encryptedEnvelope, 'utf8');
  const sizeBytes = fs.statSync(filePath).size;

  const res = await execResult(
    `INSERT INTO system_backups (school_id, backup_name, file_path, size_bytes, encrypted, tables_count, status, created_by)
     VALUES (?, ?, ?, ?, 1, ?, 'completed', ?)`,
    [params.schoolId, filename, filePath, sizeBytes, tableNames.length, params.createdBy]
  );

  return {
    id: res.insertId,
    backupName: filename,
    sizeBytes,
    tablesCount: tableNames.length,
    filePath,
  };
}

export function verifyEncryptedBackupFile(filePath: string): { valid: boolean; tablesCount: number; createdAt: string } {
  const backupsDir = getBackupsDir();
  const resolved = path.resolve(filePath);
  if (!resolved.startsWith(backupsDir)) {
    throw new Error('Invalid backup path');
  }
  const raw = JSON.parse(fs.readFileSync(resolved, 'utf8')) as { alg: string; ciphertext: string };
  const decrypted = decryptAES256(raw.ciphertext);
  const parsed = JSON.parse(decrypted) as { createdAt: string; tables: Record<string, unknown[]> };
  return {
    valid: true,
    tablesCount: Object.keys(parsed.tables).length,
    createdAt: parsed.createdAt,
  };
}
