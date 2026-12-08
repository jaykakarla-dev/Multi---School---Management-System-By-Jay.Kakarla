import crypto from 'node:crypto';
import type { RowDataPacket } from 'mysql2/promise';
import { env } from '../config/env.js';
import { execResult, queryRows } from '../db/pool.js';
import { recordAudit } from '../services/audit.js';
import { encryptAES256, hashPassword, verifyPassword } from './crypto.js';

export type SecurityAttemptKind = 'login' | 'license_verify' | 'developer_key' | 'install';

const MAX_ATTEMPTS = 5;

export function normalizeSixteenDigitKey(input: string): string {
  return input.replace(/[\s-]+/g, '').trim();
}

export function isValidSixteenDigitFormat(digits: string): boolean {
  return /^\d{16}$/.test(digits);
}

export function formatSixteenDigitKey(digits: string): string {
  const clean = normalizeSixteenDigitKey(digits);
  if (clean.length !== 16) return digits;
  return `${clean.slice(0, 4)}-${clean.slice(4, 8)}-${clean.slice(8, 12)}-${clean.slice(12, 16)}`;
}

export function maskSixteenDigitKey(digits: string): string {
  const clean = normalizeSixteenDigitKey(digits);
  return `${clean.slice(0, 4)}-••••-••••-${clean.slice(12, 16)}`;
}

export function generateSixteenDigitLicenseKey(): { digits: string; formatted: string; masked: string } {
  let digits = '';
  for (let i = 0; i < 16; i++) {
    digits += String(crypto.randomInt(0, 10));
  }
  return {
    digits,
    formatted: formatSixteenDigitKey(digits),
    masked: maskSixteenDigitKey(digits),
  };
}

export function normalizeDeveloperKey(input: string): string {
  return input.trim().toUpperCase().replace(/\s+/g, '');
}

export function generateDeveloperKey(): { rawKey: string; masked: string } {
  const seg = () => crypto.randomBytes(2).toString('hex').toUpperCase();
  const a = seg();
  const b = seg();
  const c = seg();
  const d = seg();
  const rawKey = `DEV-${a}-${b}-${c}-${d}`;
  return {
    rawKey,
    masked: `DEV-${a}-••••-••••-${d}`,
  };
}

export function computeLicenseHmac(digits: string, boundEmail: string): string {
  const canonical = `${normalizeSixteenDigitKey(digits)}|${boundEmail.trim().toLowerCase()}`;
  return crypto.createHmac('sha256', env.AES_256_KEY).update(canonical).digest('hex');
}

export function computeBindingSignature(digits: string, boundEmail: string, schoolId: number | null): string {
  const canonical = `${normalizeSixteenDigitKey(digits)}|${boundEmail.trim().toLowerCase()}|${schoolId ?? 0}`;
  return crypto.createHmac('sha512', env.JWT_SECRET).update(canonical).digest('hex');
}

export function computeDeveloperKeyHmac(devKey: string): string {
  const normalized = normalizeDeveloperKey(devKey);
  return crypto.createHmac('sha512', `${env.AES_256_KEY}:${env.JWT_SECRET}`).update(normalized).digest('hex');
}

export function computeInstallSeal(params: {
  installMode: string;
  installedByEmail: string;
  licenseKeyId: number | null;
  developerKeyId: number | null;
  organizationName: string;
}): string {
  const payload = [
    params.installMode,
    params.installedByEmail.trim().toLowerCase(),
    String(params.licenseKeyId ?? 0),
    String(params.developerKeyId ?? 0),
    params.organizationName.trim(),
  ].join('|');
  return crypto.createHmac('sha512', `${env.AES_256_KEY}|${env.JWT_SECRET}`).update(payload).digest('hex');
}

export function timingSafeHexEqual(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

interface AttemptRow extends RowDataPacket {
  id: number;
  failed_count: number;
  locked_until: string | null;
}

export async function checkBruteForceLockout(
  ipAddress: string,
  targetIdentifier: string,
  attemptKind: SecurityAttemptKind
): Promise<{ locked: boolean; retryAfterSeconds: number; failedCount: number }> {
  const rows = await queryRows<AttemptRow>(
    `SELECT id, failed_count, locked_until FROM auth_security_attempts
     WHERE ip_address = ? AND target_identifier = ? AND attempt_kind = ?
     LIMIT 1`,
    [ipAddress || 'unknown', targetIdentifier.trim().toLowerCase() || 'global', attemptKind]
  );
  const row = rows[0];
  if (!row || !row.locked_until) {
    return { locked: false, retryAfterSeconds: 0, failedCount: row?.failed_count ?? 0 };
  }
  const lockedMs = new Date(row.locked_until).getTime();
  const remaining = Math.ceil((lockedMs - Date.now()) / 1000);
  if (remaining > 0) {
    return { locked: true, retryAfterSeconds: remaining, failedCount: row.failed_count };
  }
  return { locked: false, retryAfterSeconds: 0, failedCount: row.failed_count };
}

export async function recordFailedSecurityAttempt(
  ipAddress: string,
  targetIdentifier: string,
  attemptKind: SecurityAttemptKind
): Promise<{ locked: boolean; retryAfterSeconds: number; failedCount: number }> {
  const cleanIp = ipAddress || 'unknown';
  const cleanTarget = targetIdentifier.trim().toLowerCase() || 'global';

  const rows = await queryRows<AttemptRow>(
    `SELECT id, failed_count, locked_until FROM auth_security_attempts
     WHERE ip_address = ? AND target_identifier = ? AND attempt_kind = ?
     LIMIT 1`,
    [cleanIp, cleanTarget, attemptKind]
  );

  const nextCount = (rows[0]?.failed_count ?? 0) + 1;
  let lockSeconds = 0;
  let lockedUntil: Date | null = null;

  if (nextCount >= MAX_ATTEMPTS) {
    lockSeconds = Math.min(1800, 60 * 2 ** (nextCount - MAX_ATTEMPTS));
    lockedUntil = new Date(Date.now() + lockSeconds * 1000);
  }

  if (rows[0]) {
    await execResult(
      `UPDATE auth_security_attempts SET failed_count = ?, locked_until = ? WHERE id = ?`,
      [nextCount, lockedUntil, rows[0].id]
    );
  } else {
    await execResult(
      `INSERT INTO auth_security_attempts (ip_address, target_identifier, attempt_kind, failed_count, locked_until)
       VALUES (?, ?, ?, ?, ?)`,
      [cleanIp, cleanTarget, attemptKind, nextCount, lockedUntil]
    );
  }

  if (lockSeconds > 0) {
    await recordAudit({
      action: 'SECURITY_BRUTEFORCE_LOCKOUT',
      moduleKey: 'security',
      entityType: attemptKind,
      entityId: cleanTarget,
      summary: `Brute-force protection locked ${attemptKind} for ${cleanTarget} from ${cleanIp} (${nextCount} failures)`,
      ipAddress: cleanIp,
    });
  }

  return { locked: lockSeconds > 0, retryAfterSeconds: lockSeconds, failedCount: nextCount };
}

export async function clearSecurityAttempts(
  ipAddress: string,
  targetIdentifier: string,
  attemptKind: SecurityAttemptKind
): Promise<void> {
  await execResult(
    `DELETE FROM auth_security_attempts WHERE ip_address = ? AND target_identifier = ? AND attempt_kind = ?`,
    [ipAddress || 'unknown', targetIdentifier.trim().toLowerCase() || 'global', attemptKind]
  );
}

/**
 * Generates and stores a new encrypted Master Developer Key if none exist yet.
 * Uses env.DEVELOPER_MASTER_KEY when provided explicitly, otherwise CSPRNG.
 */
export async function ensureInitialDeveloperKeyAndInstallState(): Promise<void> {
  const existingDev = await queryRows<RowDataPacket>(`SELECT id FROM developer_keys WHERE status = 'active' LIMIT 1`);
  if (!existingDev[0]) {
    const rawKey = env.DEVELOPER_MASTER_KEY
      ? normalizeDeveloperKey(env.DEVELOPER_MASTER_KEY)
      : generateDeveloperKey().rawKey;
    const masked =
      rawKey.startsWith('DEV-') && rawKey.length >= 16
        ? `${rawKey.slice(0, 8)}-••••-••••-${rawKey.slice(-4)}`
        : `${rawKey.slice(0, 4)}••••••••${rawKey.slice(-4)}`;
    const keyHmac = computeDeveloperKeyHmac(rawKey);
    const keyHash = await hashPassword(rawKey);
    const encryptedKey = encryptAES256(rawKey);

    await execResult(
      `INSERT INTO developer_keys (key_name, masked_key, key_hmac, key_hash, encrypted_key, status)
       VALUES ('Primary Platform Developer Key', ?, ?, ?, ?, 'active')`,
      [masked, keyHmac, keyHash, encryptedKey]
    );
  }

  const inst = await queryRows<RowDataPacket>(`SELECT id FROM installation_state LIMIT 1`);
  if (!inst[0]) {
    await execResult(
      `INSERT INTO installation_state (install_mode, organization_name) VALUES ('demo_preview', 'Multi-School ERP Demo Environment')`
    );
  }

  // Auto-save an encrypted 16-digit license key per active user (visible to Super Admin only)
  const activeUsers = await queryRows<RowDataPacket & { id: number; school_id: number | null; email: string; full_name: string }>(
    `SELECT id, school_id, email, full_name FROM users WHERE status = 'active' ORDER BY id ASC`
  );
  for (const u of activeUsers) {
    await ensureUserEncryptedLicenseKey({
      userId: Number(u.id),
      schoolId: u.school_id ? Number(u.school_id) : null,
      boundEmail: String(u.email),
      keyLabel: `Auto-Provisioned Key (${u.full_name})`,
      installScope: 'full_install',
      maxActivations: 5,
    });
  }
}

export async function ensureUserEncryptedLicenseKey(params: {
  userId: number | null;
  schoolId: number | null;
  boundEmail: string;
  createdByUserId?: number | null;
  keyLabel?: string;
  installScope?: 'full_install' | 'demo_preview';
  maxActivations?: number;
}): Promise<{ id: number; maskedKey: string; created: boolean }> {
  const cleanEmail = params.boundEmail.trim().toLowerCase();
  const existing = await queryRows<RowDataPacket & { id: number; masked_key: string }>(
    `SELECT id, masked_key FROM license_keys WHERE (user_id = ? OR bound_email = ?) AND status IN ('active','used') ORDER BY id DESC LIMIT 1`,
    [params.userId ?? -1, cleanEmail]
  );
  if (existing[0]) {
    return { id: Number(existing[0].id), maskedKey: String(existing[0].masked_key), created: false };
  }

  const gen = generateSixteenDigitLicenseKey();
  const keyHmac = computeLicenseHmac(gen.digits, cleanEmail);
  const keyHash = await hashPassword(gen.digits);
  const encryptedKey = encryptAES256(gen.formatted);
  const bindingSig = computeBindingSignature(gen.digits, cleanEmail, params.schoolId);

  const res = await execResult(
    `INSERT INTO license_keys
       (user_id, school_id, bound_email, key_label, masked_key, key_hmac, key_hash, encrypted_key, binding_signature, install_scope, status, max_activations, created_by_user_id, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, 'Auto-generated and AES-256 encrypted for user')`,
    [
      params.userId,
      params.schoolId,
      cleanEmail,
      params.keyLabel ?? 'Auto-Provisioned 16-Digit Key',
      gen.masked,
      keyHmac,
      keyHash,
      encryptedKey,
      bindingSig,
      params.installScope ?? 'full_install',
      params.maxActivations ?? 5,
      params.createdByUserId ?? null,
    ]
  );

  await recordAudit({
    schoolId: params.schoolId,
    userId: params.createdByUserId ?? params.userId,
    action: 'LICENSE_KEY_AUTO_PROVISIONED',
    moduleKey: 'security',
    entityType: 'license_keys',
    entityId: String(res.insertId),
    summary: `Auto-generated AES-256 encrypted 16-digit key ${gen.masked} matched to ${cleanEmail}`,
  });

  return { id: res.insertId, maskedKey: gen.masked, created: true };
}

export async function verifyDeveloperKeySecret(candidateKey: string): Promise<{ valid: boolean; keyId: number | null; masked: string | null }> {
  const normalized = normalizeDeveloperKey(candidateKey);
  if (!normalized || normalized.length < 12) {
    return { valid: false, keyId: null, masked: null };
  }
  const candidateHmac = computeDeveloperKeyHmac(normalized);
  const rows = await queryRows<RowDataPacket & { id: number; masked_key: string; key_hmac: string; key_hash: string }>(
    `SELECT id, masked_key, key_hmac, key_hash FROM developer_keys WHERE status = 'active'`
  );
  for (const row of rows) {
    if (timingSafeHexEqual(candidateHmac, row.key_hmac) && (await verifyPassword(normalized, row.key_hash))) {
      await execResult(`UPDATE developer_keys SET last_verified_at = NOW() WHERE id = ?`, [row.id]);
      return { valid: true, keyId: Number(row.id), masked: row.masked_key };
    }
  }
  return { valid: false, keyId: null, masked: null };
}
