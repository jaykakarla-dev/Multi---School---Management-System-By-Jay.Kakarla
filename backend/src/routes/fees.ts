import { isFamily, studentScope } from '../security/recordScope.js';
import {randomUUID} from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { RowDataPacket } from 'mysql2/promise';
import { z } from 'zod';
import { execResult, queryRows, withTransaction } from '../db/pool.js';
import { requirePermission } from '../security/rbac.js';
import { recordAudit } from '../services/audit.js';
import { sendEmailWithSmtp } from '../services/smtp.js';

const StructureSchema = z.object({
  code: z.string().min(2).max(48),
  title: z.string().min(2).max(140),
  className: z.string().min(1).max(40),
  frequency: z.enum(['monthly', 'quarterly', 'annual', 'one_time']).default('quarterly'),
  amount: z.coerce.number().positive(),
  lateFeePerDay: z.coerce.number().min(0).default(25),
});

const InvoiceSchema = z.object({
  studentId: z.coerce.number().int().positive(),
  feeStructureId: z.coerce.number().int().positive().nullable().optional(),
  title: z.string().min(2).max(160),
  amountDue: z.coerce.number().positive(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

const OnlinePaySchema = z.object({
  amount: z.coerce.number().positive(),
  paymentMethod: z.enum(['UPI', 'Card', 'Wallet', 'NetBanking', 'Cash', 'BankTransfer']).default('UPI'),
  payerReference: z.string().min(2).max(120).default('parent@upi'),
});

async function demoCheckoutEnabled(): Promise<boolean> {
  if (process.env.NODE_ENV === 'production') return false;
  const rows = await queryRows<RowDataPacket>('SELECT install_mode FROM installation_state ORDER BY id LIMIT 1');
  return rows[0]?.install_mode === 'demo_preview';
}

export async function feeRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/v1/fees/structures', { preHandler: requirePermission('fees', 'view') }, async (req, reply) => {
    const rows =
      req.auth!.userType === 'super_admin'
        ? await queryRows<RowDataPacket>(`SELECT * FROM fee_structures ORDER BY id DESC`)
        : await queryRows<RowDataPacket>(`SELECT * FROM fee_structures WHERE school_id = ? ORDER BY id DESC`, [req.auth!.schoolId ?? 0]);
    return reply.send({ structures: rows });
  });

  app.post('/api/v1/fees/structures', { preHandler: requirePermission('fees', 'create') }, async (req, reply) => {
    if (isFamily(req.auth!)) return reply.code(403).send({ error: 'School billing access required' });
    const parsed = StructureSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid structure', details: parsed.error.flatten() });
    const d = parsed.data;
    const schoolId = req.auth!.schoolId ?? 1;
    const res = await execResult(
      `INSERT INTO fee_structures (school_id, code, title, class_name, frequency, amount, late_fee_per_day)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [schoolId, d.code.toUpperCase(), d.title, d.className, d.frequency, d.amount, d.lateFeePerDay]
    );
    const rows = await queryRows<RowDataPacket>(`SELECT * FROM fee_structures WHERE id = ?`, [res.insertId]);
    return reply.code(201).send({ structure: rows[0] });
  });

  app.get('/api/v1/fees/invoices', { preHandler: requirePermission('fees', 'view') }, async (req, reply) => {
    const scope = studentScope(req.auth!);
    const invoices = await queryRows<RowDataPacket>(
      `SELECT fi.*, st.full_name AS student_name, st.admission_no, st.class_name, st.section, st.parent_email
       FROM fee_invoices fi
       JOIN students st ON st.id = fi.student_id
       WHERE fi.school_id = st.school_id ${scope.sql}
       ORDER BY fi.id DESC`,
      scope.params
    );
    return reply.send({ invoices, demoCheckout: await demoCheckoutEnabled() });
  });

  app.get('/api/v1/fees/invoices/:id', { preHandler: requirePermission('fees', 'view') }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const scope = studentScope(req.auth!);
    const rows = await queryRows<RowDataPacket>(
      `SELECT fi.*, st.full_name AS student_name, st.admission_no, st.class_name, st.parent_name, st.parent_email, st.parent_user_id
       FROM fee_invoices fi JOIN students st ON st.id = fi.student_id AND st.school_id = fi.school_id WHERE fi.id = ? ${scope.sql} LIMIT 1`,
      [id, ...scope.params]
    );
    const inv = rows[0];
    if (!inv) return reply.code(404).send({ error: 'Invoice not found' });
    const payments = await queryRows<RowDataPacket>(`SELECT * FROM fee_payments WHERE invoice_id = ? ORDER BY id DESC`, [id]);
    return reply.send({ invoice: inv, payments });
  });

  app.post('/api/v1/fees/invoices', { preHandler: requirePermission('fees', 'create') }, async (req, reply) => {
    if (isFamily(req.auth!)) return reply.code(403).send({ error: 'School billing access required' });
    const parsed = InvoiceSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid invoice payload', details: parsed.error.flatten() });
    const d = parsed.data;
    const stuRows = await queryRows<RowDataPacket>(`SELECT id, school_id FROM students WHERE id = ? LIMIT 1`, [d.studentId]);
    if (!stuRows[0]) return reply.code(404).send({ error: 'Student not found' });
    const schoolId = Number(stuRows[0].school_id);
    if (req.auth!.userType !== 'super_admin' && schoolId !== req.auth!.schoolId) {
      return reply.code(403).send({ error: 'Forbidden' });
    }
    if (d.feeStructureId != null) {
      const structures = await queryRows<RowDataPacket>('SELECT id FROM fee_structures WHERE id=? AND school_id=?', [d.feeStructureId, schoolId]);
      if (!structures.length) return reply.code(400).send({ error: 'Select a fee structure from this school' });
    }
    const invoiceNo = `INV-${schoolId}-${randomUUID()}`;
    const res = await execResult(
      `INSERT INTO fee_invoices (school_id, student_id, fee_structure_id, invoice_no, title, amount_due, due_date, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'unpaid')`,
      [schoolId, d.studentId, d.feeStructureId ?? null, invoiceNo, d.title, d.amountDue, d.dueDate]
    );
    const rows = await queryRows<RowDataPacket>(`SELECT * FROM fee_invoices WHERE id = ?`, [res.insertId]);
    return reply.code(201).send({ invoice: rows[0] });
  });

  app.put('/api/v1/fees/invoices/:id', { preHandler: requirePermission('fees', 'edit') }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const parsed = z
      .object({
        title: z.string().min(2).max(160).optional(),
        amountDue: z.coerce.number().positive().optional(),
        dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        status: z.enum(['unpaid', 'partial', 'paid', 'overdue', 'waived']).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid update' });
    const existing = await queryRows<RowDataPacket>(`SELECT school_id FROM fee_invoices WHERE id = ?`, [id]);
    if (!existing[0]) return reply.code(404).send({ error: 'Invoice not found' });
    if (req.auth!.userType !== 'super_admin' && existing[0].school_id !== req.auth!.schoolId) {
      return reply.code(403).send({ error: 'Forbidden' });
    }
    const d = parsed.data;
    await execResult(
      `UPDATE fee_invoices SET
         title = COALESCE(?, title),
         amount_due = COALESCE(?, amount_due),
         due_date = COALESCE(?, due_date),
         status = COALESCE(?, status)
       WHERE id = ?`,
      [d.title ?? null, d.amountDue ?? null, d.dueDate ?? null, d.status ?? null, id]
    );
    const rows = await queryRows<RowDataPacket>(`SELECT * FROM fee_invoices WHERE id = ?`, [id]);
    return reply.send({ invoice: rows[0] });
  });

  // Online Fee Collection Checkout (UPI / Card / Wallet / NetBanking)
  app.post('/api/v1/fees/invoices/:id/pay', { preHandler: requirePermission('fees', 'create') }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const parsed = OnlinePaySchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid payment payload', details: parsed.error.flatten() });

    if (!await demoCheckoutEnabled()) return reply.code(503).send({ error: 'Online payment processing is unavailable. Contact the school billing office.' });
    const scope = studentScope(req.auth!);
    const payment = parsed.data;
    const result = await withTransaction(async conn => {
      const [rows] = await conn.execute<RowDataPacket[]>(
        `SELECT fi.*, st.parent_user_id, st.parent_email FROM fee_invoices fi
         JOIN students st ON st.id=fi.student_id AND st.school_id=fi.school_id WHERE fi.id=? ${scope.sql} FOR UPDATE`, [id, ...scope.params]
      );
      const inv=rows[0],auth=req.auth!;
      if(!inv) return {status:404,error:'Invoice not found'} as const;
      if (inv.status === 'waived') return {status:409,error:'This invoice was waived'} as const;
      const payAmt=Math.min(payment.amount,Number(inv.amount_due)-Number(inv.amount_paid));
      if(payAmt<=0) return {status:400,error:'Invoice is already fully paid'} as const;
      const receiptNo='RCPT-'+inv.school_id+'-'+randomUUID();
      const gatewayRef=payment.paymentMethod.toUpperCase()+'-GW-'+randomUUID();
      const [saved]=await conn.execute(
        `INSERT INTO fee_payments (school_id, invoice_id, student_id, receipt_no, amount, payment_method, gateway_ref, payer_reference, status, paid_by_user_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'success', ?)`,
        [inv.school_id,id,inv.student_id,receiptNo,payAmt,payment.paymentMethod,gatewayRef,payment.payerReference,auth.userId]
      );
      const total=Number(inv.amount_paid)+payAmt;
      await conn.execute('UPDATE fee_invoices SET amount_paid=?, status=? WHERE id=?',[total,total>=Number(inv.amount_due)?'paid':'partial',id]);
      return {inv,payAmt,receiptNo,gatewayRef,paymentId:(saved as {insertId:number}).insertId} as const;
    });
    if(result.error)return reply.code(result.status!).send({error:result.error});
    const {inv,payAmt,receiptNo,gatewayRef,paymentId}=result;

    await recordAudit({
      schoolId: Number(inv.school_id),
      userId: req.auth!.userId,
      action: 'ONLINE_FEE_PAYMENT',
      moduleKey: 'fees',
      entityType: 'fee_payment',
      entityId: paymentId,
      summary: `Collected ₹${payAmt} via ${parsed.data.paymentMethod} for ${inv.invoice_no} (${receiptNo})`,
      ipAddress: req.ip,
    });

    const pRows = await queryRows<RowDataPacket>(`SELECT * FROM fee_payments WHERE id = ?`, [paymentId]);
    return reply.code(201).send({ payment: pRows[0], receiptNo, gatewayRef });
  });

  // Send Automated Fee Reminder via SMTP
  app.post('/api/v1/fees/invoices/:id/remind', { preHandler: requirePermission('fees', 'manage') }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const scope = studentScope(req.auth!);
    const rows = await queryRows<RowDataPacket>(
      `SELECT fi.*, st.full_name AS student_name, st.parent_email
       FROM fee_invoices fi JOIN students st ON st.id = fi.student_id AND st.school_id = fi.school_id WHERE fi.id = ? ${scope.sql} LIMIT 1`,
      [id, ...scope.params]
    );
    const inv = rows[0];
    if (!inv) return reply.code(404).send({ error: 'Invoice not found' });
    const balance = Number(inv.amount_due) - Number(inv.amount_paid);

    const mailRes = await sendEmailWithSmtp({
      schoolId: Number(inv.school_id),
      toEmail: String(inv.parent_email),
      subject: `Fee Reminder: ${inv.invoice_no} (${inv.student_name})`,
      html: `<p>Dear Parent,</p><p>Invoice <strong>${inv.invoice_no}</strong> (${String(inv.title).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')}) has an outstanding balance of <strong>₹${balance.toFixed(2)}</strong> due on ${inv.due_date}.</p><p>Open the parent panel to review your invoice or contact the school billing office.</p>`,
      sentBy: req.auth!.userId,
    });

    await execResult(`UPDATE fee_invoices SET reminder_count = reminder_count + 1, last_reminded_at = NOW() WHERE id = ?`, [id]);
    await execResult(
      `INSERT INTO communication_logs (school_id, channel, recipient, subject, content, status, sent_by)
       VALUES (?, 'Email', ?, ?, ?, ?, ?)`,
      [inv.school_id, inv.parent_email, `Fee Reminder: ${inv.invoice_no}`, `Balance ₹${balance.toFixed(2)}`, mailRes.status === 'sent' ? 'delivered' : mailRes.status, req.auth!.userId]
    );
    return reply.send({ reminded: true, emailStatus: mailRes.status });
  });

  app.delete('/api/v1/fees/invoices/:id', { preHandler: requirePermission('fees', 'delete') }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const existing = await queryRows<RowDataPacket>(`SELECT school_id FROM fee_invoices WHERE id = ?`, [id]);
    if (!existing[0]) return reply.code(404).send({ error: 'Invoice not found' });
    if (req.auth!.userType !== 'super_admin' && existing[0].school_id !== req.auth!.schoolId) {
      return reply.code(403).send({ error: 'Forbidden' });
    }
    const deleted=await execResult(`DELETE FROM fee_invoices WHERE id=? AND amount_paid=0 AND status<>'paid'
      AND NOT EXISTS (SELECT 1 FROM fee_payments WHERE invoice_id=?)`,[id,id]);
    if(!deleted.affectedRows)return reply.code(409).send({error:'An invoice with payment activity must be retained.'});
    return reply.send({ deleted: true });
  });
}
