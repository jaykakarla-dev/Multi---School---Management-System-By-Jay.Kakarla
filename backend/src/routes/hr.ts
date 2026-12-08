import type { FastifyInstance } from 'fastify';
import type { RowDataPacket } from 'mysql2/promise';
import { z } from 'zod';
import { execResult, queryRows } from '../db/pool.js';
import { requirePermission } from '../security/rbac.js';

const EmployeeSchema = z.object({
  empCode: z.string().min(2).max(48),
  fullName: z.string().min(2).max(160),
  department: z.string().min(2).max(120),
  designation: z.string().min(2).max(120),
  biometricUid: z.string().max(48).optional().nullable(),
  basicSalary: z.coerce.number().min(0),
  allowances: z.coerce.number().min(0).default(0),
  deductions: z.coerce.number().min(0).default(0),
  joiningDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

const LeaveSchema = z.object({
  employeeId: z.coerce.number().int().positive(),
  leaveType: z.enum(['Casual', 'Sick', 'Earned', 'Maternity', 'Duty']).default('Casual'),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  reason: z.string().min(3).max(255),
});

export async function hrRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/v1/hr/overview', { preHandler: requirePermission('hr', 'view') }, async (req, reply) => {
    const schoolId = req.auth!.schoolId ?? 1;
    const isSuper = req.auth!.userType === 'super_admin';
    const employees = isSuper
      ? await queryRows<RowDataPacket>(`SELECT * FROM hr_employees ORDER BY id DESC`)
      : await queryRows<RowDataPacket>(`SELECT * FROM hr_employees WHERE school_id = ? ORDER BY id DESC`, [schoolId]);
    const leaves = isSuper
      ? await queryRows<RowDataPacket>(`SELECT l.*, e.full_name AS employee_name, e.emp_code FROM hr_leaves l JOIN hr_employees e ON e.id = l.employee_id ORDER BY l.id DESC`)
      : await queryRows<RowDataPacket>(`SELECT l.*, e.full_name AS employee_name, e.emp_code FROM hr_leaves l JOIN hr_employees e ON e.id = l.employee_id WHERE l.school_id = ? ORDER BY l.id DESC`, [schoolId]);
    const payroll = isSuper
      ? await queryRows<RowDataPacket>(`SELECT p.*, e.full_name AS employee_name, e.emp_code, e.department FROM hr_payroll p JOIN hr_employees e ON e.id = p.employee_id ORDER BY p.id DESC`)
      : await queryRows<RowDataPacket>(`SELECT p.*, e.full_name AS employee_name, e.emp_code, e.department FROM hr_payroll p JOIN hr_employees e ON e.id = p.employee_id WHERE p.school_id = ? ORDER BY p.id DESC`, [schoolId]);

    return reply.send({ employees, leaves, payroll });
  });

  app.post('/api/v1/hr/employees', { preHandler: requirePermission('hr', 'create') }, async (req, reply) => {
    const parsed = EmployeeSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid employee payload' });
    const d = parsed.data;
    const schoolId = req.auth!.schoolId ?? 1;
    const res = await execResult(
      `INSERT INTO hr_employees (school_id, emp_code, full_name, department, designation, biometric_uid, basic_salary, allowances, deductions, joining_date)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [schoolId, d.empCode.toUpperCase(), d.fullName, d.department, d.designation, d.biometricUid ?? null, d.basicSalary, d.allowances, d.deductions, d.joiningDate]
    );
    const rows = await queryRows<RowDataPacket>(`SELECT * FROM hr_employees WHERE id = ?`, [res.insertId]);
    return reply.code(201).send({ employee: rows[0] });
  });

  app.post('/api/v1/hr/leaves', { preHandler: requirePermission('hr', 'create') }, async (req, reply) => {
    const parsed = LeaveSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid leave payload' });
    const d = parsed.data;
    const emp = await queryRows<RowDataPacket>(`SELECT school_id FROM hr_employees WHERE id = ? LIMIT 1`, [d.employeeId]);
    if (!emp[0]) return reply.code(404).send({ error: 'Employee not found' });
    const res = await execResult(
      `INSERT INTO hr_leaves (school_id, employee_id, leave_type, start_date, end_date, reason, status)
       VALUES (?, ?, ?, ?, ?, ?, 'pending')`,
      [emp[0].school_id, d.employeeId, d.leaveType, d.startDate, d.endDate, d.reason]
    );
    return reply.code(201).send({ id: res.insertId });
  });

  app.patch('/api/v1/hr/leaves/:id/manage', { preHandler: requirePermission('hr', 'manage') }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const parsed = z.object({ status: z.enum(['approved', 'rejected', 'pending']) }).safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid status' });
    await execResult(`UPDATE hr_leaves SET status = ?, reviewed_by = ? WHERE id = ?`, [parsed.data.status, req.auth!.userId, id]);
    return reply.send({ success: true });
  });

  app.post('/api/v1/hr/payroll/run', { preHandler: requirePermission('hr', 'manage') }, async (req, reply) => {
    const parsed = z.object({ payMonth: z.string().regex(/^\d{4}-\d{2}$/) }).safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid payMonth (YYYY-MM)' });
    const schoolId = req.auth!.schoolId ?? 1;
    const emps = await queryRows<RowDataPacket>(`SELECT * FROM hr_employees WHERE school_id = ? AND status = 'active'`, [schoolId]);

    for (const e of emps) {
      const gross = Number(e.basic_salary) + Number(e.allowances);
      const ded = Number(e.deductions);
      const net = Math.max(0, gross - ded);
      await execResult(
        `INSERT INTO hr_payroll (school_id, employee_id, pay_month, gross_salary, deductions, net_salary, status, paid_at)
         VALUES (?, ?, ?, ?, ?, ?, 'paid', NOW())
         ON DUPLICATE KEY UPDATE gross_salary = VALUES(gross_salary), deductions = VALUES(deductions), net_salary = VALUES(net_salary)`,
        [schoolId, e.id, parsed.data.payMonth, gross, ded, net]
      );
    }
    return reply.send({ processed: emps.length, payMonth: parsed.data.payMonth });
  });

  app.delete('/api/v1/hr/employees/:id', { preHandler: requirePermission('hr', 'delete') }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    await execResult(`DELETE FROM hr_employees WHERE id = ?`, [id]);
    return reply.send({ deleted: true });
  });
}
