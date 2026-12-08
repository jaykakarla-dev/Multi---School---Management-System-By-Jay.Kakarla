import nodemailer from 'nodemailer';
import type { RowDataPacket } from 'mysql2/promise';
import { execResult, queryRows } from '../db/pool.js';
import { decryptAES256, encryptAES256 } from '../security/crypto.js';

export interface SmtpConfigRecord extends RowDataPacket {
  id: number;
  school_id: number | null;
  host: string;
  port: number;
  secure: number;
  username: string;
  password_enc: string;
  from_name: string;
  from_email: string;
  use_dev_outbox: number;
  is_active: number;
  last_tested_at: string | null;
  last_test_status: string | null;
  updated_at: string;
}

export interface SmtpUpsertInput {
  schoolId: number | null;
  host: string;
  port: number;
  secure: boolean;
  username: string;
  password?: string;
  fromName: string;
  fromEmail: string;
  useDevOutbox: boolean;
  isActive: boolean;
}

export async function getEffectiveSmtpConfig(schoolId: number | null): Promise<SmtpConfigRecord | null> {
  if (schoolId !== null) {
    const schoolRows = await queryRows<SmtpConfigRecord>(
      `SELECT * FROM smtp_configs WHERE school_id = ? LIMIT 1`,
      [schoolId]
    );
    if (schoolRows[0]) return schoolRows[0];
  }
  const globalRows = await queryRows<SmtpConfigRecord>(
    `SELECT * FROM smtp_configs WHERE school_id IS NULL LIMIT 1`
  );
  return globalRows[0] ?? null;
}

export async function upsertSmtpConfig(input: SmtpUpsertInput): Promise<SmtpConfigRecord> {
  const existing = await queryRows<SmtpConfigRecord>(
    input.schoolId === null
      ? `SELECT * FROM smtp_configs WHERE school_id IS NULL LIMIT 1`
      : `SELECT * FROM smtp_configs WHERE school_id = ? LIMIT 1`,
    input.schoolId === null ? [] : [input.schoolId]
  );

  const existingRow = existing[0];
  const passwordEnc = input.password
    ? encryptAES256(input.password)
    : existingRow
      ? existingRow.password_enc
      : encryptAES256('');

  if (existingRow) {
    await execResult(
      `UPDATE smtp_configs
       SET host = ?, port = ?, secure = ?, username = ?, password_enc = ?,
           from_name = ?, from_email = ?, use_dev_outbox = ?, is_active = ?
       WHERE id = ?`,
      [
        input.host,
        input.port,
        input.secure ? 1 : 0,
        input.username,
        passwordEnc,
        input.fromName,
        input.fromEmail,
        input.useDevOutbox ? 1 : 0,
        input.isActive ? 1 : 0,
        existingRow.id,
      ]
    );
  } else {
    await execResult(
      `INSERT INTO smtp_configs
       (school_id, host, port, secure, username, password_enc, from_name, from_email, use_dev_outbox, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        input.schoolId,
        input.host,
        input.port,
        input.secure ? 1 : 0,
        input.username,
        passwordEnc,
        input.fromName,
        input.fromEmail,
        input.useDevOutbox ? 1 : 0,
        input.isActive ? 1 : 0,
      ]
    );
  }

  const saved = await getEffectiveSmtpConfig(input.schoolId);
  if (!saved) throw new Error('Failed to load saved SMTP configuration');
  return saved;
}

export async function sendEmailWithSmtp(params: {
  schoolId: number | null;
  toEmail: string;
  subject: string;
  html: string;
  text?: string;
  sentBy?: number | null;
}): Promise<{ outboxId: number; status: 'sent' | 'captured_dev' | 'failed'; transportMode: string; message: string }> {
  const cfg = await getEffectiveSmtpConfig(params.schoolId);

  if (!cfg || cfg.use_dev_outbox === 1 || !cfg.is_active) {
    const res = await execResult(
      `INSERT INTO email_outbox (school_id, to_email, subject, body_html, body_text, status, transport_mode, sent_by)
       VALUES (?, ?, ?, ?, ?, 'captured_dev', 'dev_outbox', ?)`,
      [
        params.schoolId,
        params.toEmail,
        params.subject,
        params.html,
        params.text ?? params.html.replace(/<[^>]+>/g, ''),
        params.sentBy ?? null,
      ]
    );
    return {
      outboxId: res.insertId,
      status: 'captured_dev',
      transportMode: 'dev_outbox',
      message: 'Captured in ERP Email Outbox (Dev/Sandbox SMTP mode active)',
    };
  }

  let decryptedPass = '';
  try {
    decryptedPass = cfg.password_enc ? decryptAES256(cfg.password_enc) : '';
  } catch {
    decryptedPass = '';
  }

  const transporter = nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure === 1,
    auth: cfg.username
      ? {
          user: cfg.username,
          pass: decryptedPass,
        }
      : undefined,
    connectionTimeout: 8000,
    greetingTimeout: 8000,
  });

  try {
    await transporter.sendMail({
      from: `"${cfg.from_name}" <${cfg.from_email}>`,
      to: params.toEmail,
      subject: params.subject,
      html: params.html,
      text: params.text ?? params.html.replace(/<[^>]+>/g, ''),
    });

    const res = await execResult(
      `INSERT INTO email_outbox (school_id, to_email, subject, body_html, body_text, status, transport_mode, sent_by)
       VALUES (?, ?, ?, ?, ?, 'sent', 'smtp', ?)`,
      [
        params.schoolId,
        params.toEmail,
        params.subject,
        params.html,
        params.text ?? '',
        params.sentBy ?? null,
      ]
    );

    await execResult(
      `UPDATE smtp_configs SET last_tested_at = NOW(), last_test_status = 'OK: Mail sent' WHERE id = ?`,
      [cfg.id]
    );

    return {
      outboxId: res.insertId,
      status: 'sent',
      transportMode: 'smtp',
      message: 'Email delivered via SMTP server',
    };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'SMTP delivery failed';
    const res = await execResult(
      `INSERT INTO email_outbox (school_id, to_email, subject, body_html, body_text, status, transport_mode, error_message, sent_by)
       VALUES (?, ?, ?, ?, ?, 'failed', 'smtp', ?, ?)`,
      [
        params.schoolId,
        params.toEmail,
        params.subject,
        params.html,
        params.text ?? '',
        errMsg,
        params.sentBy ?? null,
      ]
    );

    await execResult(
      `UPDATE smtp_configs SET last_tested_at = NOW(), last_test_status = ? WHERE id = ?`,
      [`ERROR: ${errMsg.slice(0, 220)}`, cfg.id]
    );

    return {
      outboxId: res.insertId,
      status: 'failed',
      transportMode: 'smtp',
      message: errMsg,
    };
  }
}
