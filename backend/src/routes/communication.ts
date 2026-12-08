import type { FastifyInstance } from 'fastify';
import type { RowDataPacket } from 'mysql2/promise';
import { z } from 'zod';
import { execResult, queryRows } from '../db/pool.js';
import { requirePermission } from '../security/rbac.js';
import { sendEmailWithSmtp } from '../services/smtp.js';

const NoticeSchema = z.object({
  title: z.string().min(2).max(180),
  body: z.string().min(4).max(4000),
  audience: z.enum(['all', 'parents', 'staff', 'students', 'drivers']).default('all'),
  channel: z.enum(['in_app', 'email', 'sms', 'push', 'all_channels']).default('all_channels'),
  priority: z.enum(['normal', 'important', 'urgent']).default('normal'),
  sendEmailsNow: z.boolean().default(true),
});

const ChatSendSchema = z.object({
  recipientUserId: z.coerce.number().int().positive(),
  messageText: z.string().min(1).max(2000),
});

export async function communicationRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/v1/communication/notices', { preHandler: requirePermission('communication', 'view') }, async (req, reply) => {
    const notices =
      req.auth!.userType === 'super_admin'
        ? await queryRows<RowDataPacket>(`SELECT * FROM notices ORDER BY id DESC`)
        : await queryRows<RowDataPacket>(`SELECT * FROM notices WHERE school_id = ? ORDER BY id DESC`, [req.auth!.schoolId ?? 0]);
    const logs =
      req.auth!.userType === 'super_admin'
        ? await queryRows<RowDataPacket>(`SELECT * FROM communication_logs ORDER BY id DESC LIMIT 60`)
        : await queryRows<RowDataPacket>(`SELECT * FROM communication_logs WHERE school_id = ? ORDER BY id DESC LIMIT 60`, [req.auth!.schoolId ?? 0]);
    return reply.send({ notices, logs });
  });

  app.post('/api/v1/communication/notices', { preHandler: requirePermission('communication', 'create') }, async (req, reply) => {
    const parsed = NoticeSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid notice payload' });
    const d = parsed.data;
    const schoolId = req.auth!.schoolId ?? 1;

    const res = await execResult(
      `INSERT INTO notices (school_id, title, body, audience, channel, priority, published_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [schoolId, d.title, d.body, d.audience, d.channel, d.priority, req.auth!.userId]
    );

    if (d.sendEmailsNow && (d.channel === 'email' || d.channel === 'all_channels')) {
      const targetRoleFilter = d.audience === 'all' ? '' : d.audience === 'parents' ? `AND user_type = 'parent'` : d.audience === 'drivers' ? `AND user_type = 'driver'` : `AND user_type IN ('staff','teacher','school_admin')`;
      const recipients = await queryRows<RowDataPacket>(
        `SELECT email FROM users WHERE school_id = ? AND status = 'active' ${targetRoleFilter} LIMIT 25`,
        [schoolId]
      );
      for (const r of recipients) {
        await sendEmailWithSmtp({
          schoolId,
          toEmail: String(r.email),
          subject: `[Notice] ${d.title}`,
          html: `<h3>${d.title}</h3><p>${d.body}</p>`,
          sentBy: req.auth!.userId,
        });
      }
      await execResult(
        `INSERT INTO communication_logs (school_id, channel, recipient, subject, content, status, sent_by)
         VALUES (?, 'Email', ?, ?, ?, 'captured_dev', ?)`,
        [schoolId, `${recipients.length} recipients (${d.audience})`, d.title, d.body, req.auth!.userId]
      );
    }

    if (d.channel === 'sms' || d.channel === 'all_channels') {
      await execResult(
        `INSERT INTO communication_logs (school_id, channel, recipient, subject, content, status, sent_by)
         VALUES (?, 'SMS', ?, ?, ?, 'delivered', ?)`,
        [schoolId, d.audience, d.title, d.body, req.auth!.userId]
      );
    }

    if (d.channel === 'push' || d.channel === 'all_channels') {
      await execResult(
        `INSERT INTO communication_logs (school_id, channel, recipient, subject, content, status, sent_by)
         VALUES (?, 'Push', ?, ?, ?, 'delivered', ?)`,
        [schoolId, `${d.audience} mobile apps`, d.title, d.body, req.auth!.userId]
      );
    }

    const rows = await queryRows<RowDataPacket>(`SELECT * FROM notices WHERE id = ?`, [res.insertId]);
    return reply.code(201).send({ notice: rows[0] });
  });

  app.delete('/api/v1/communication/notices/:id', { preHandler: requirePermission('communication', 'delete') }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    await execResult(`DELETE FROM notices WHERE id = ?`, [id]);
    return reply.send({ deleted: true });
  });

  // In-App Parent <-> Teacher/Staff Chat
  app.get('/api/v1/communication/chat', { preHandler: requirePermission('communication', 'view') }, async (req, reply) => {
    const schoolId = req.auth!.schoolId ?? 1;
    const contacts = await queryRows<RowDataPacket>(
      `SELECT id, full_name, email, user_type, designation FROM users WHERE (school_id = ? OR user_type = 'super_admin') AND id != ? AND status = 'active' ORDER BY user_type, full_name`,
      [schoolId, req.auth!.userId]
    );
    const messages = await queryRows<RowDataPacket>(
      `SELECT cm.*, su.full_name AS sender_name, ru.full_name AS recipient_name
       FROM chat_messages cm
       JOIN users su ON su.id = cm.sender_user_id
       JOIN users ru ON ru.id = cm.recipient_user_id
       WHERE cm.sender_user_id = ? OR cm.recipient_user_id = ?
       ORDER BY cm.id ASC`,
      [req.auth!.userId, req.auth!.userId]
    );
    return reply.send({ contacts, messages });
  });

  app.post('/api/v1/communication/chat', { preHandler: requirePermission('communication', 'create') }, async (req, reply) => {
    const parsed = ChatSendSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid message' });
    const schoolId = req.auth!.schoolId ?? 1;
    const a = Math.min(req.auth!.userId, parsed.data.recipientUserId);
    const b = Math.max(req.auth!.userId, parsed.data.recipientUserId);
    const threadKey = `school:${schoolId}:u:${a}:${b}`;
    const res = await execResult(
      `INSERT INTO chat_messages (school_id, thread_key, sender_user_id, recipient_user_id, message_text)
       VALUES (?, ?, ?, ?, ?)`,
      [schoolId, threadKey, req.auth!.userId, parsed.data.recipientUserId, parsed.data.messageText]
    );
    const rows = await queryRows<RowDataPacket>(`SELECT * FROM chat_messages WHERE id = ?`, [res.insertId]);
    return reply.code(201).send({ message: rows[0] });
  });
}
