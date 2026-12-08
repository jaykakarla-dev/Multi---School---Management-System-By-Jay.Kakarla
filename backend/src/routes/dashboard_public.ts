import type { FastifyInstance } from 'fastify';
import type { RowDataPacket } from 'mysql2/promise';
import { z } from 'zod';
import { execResult, pool, queryRows } from '../db/pool.js';
import { authenticateRequest, requireDashboardAdmin, dashboardSchoolId } from '../security/rbac.js';
import { sendEmailWithSmtp } from '../services/smtp.js';

const ContactSchema = z.object({
  schoolId: z.coerce.number().int().positive().optional(),
  fullName: z.string().min(2).max(160),
  email: z.string().email(),
  phone: z.string().max(40).optional().default(''),
  subject: z.string().min(2).max(180),
  message: z.string().min(5).max(3000),
});

export async function ensureContactSchema(): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS contact_inquiries (
      id INT AUTO_INCREMENT PRIMARY KEY,
      school_id INT NOT NULL,
      ticket_no VARCHAR(48) NOT NULL UNIQUE,
      full_name VARCHAR(160) NOT NULL,
      email VARCHAR(180) NOT NULL,
      phone VARCHAR(40) NOT NULL,
      subject VARCHAR(180) NOT NULL,
      message TEXT NOT NULL,
      status ENUM('new','in_progress','resolved') NOT NULL DEFAULT 'new',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT fk_ci_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
}

export async function dashboardPublicRoutes(app: FastifyInstance): Promise<void> {
  await ensureContactSchema();

  // Public News, Classes & Teachers feed for Demo School external website
  app.get('/api/v1/public/school-showcase', async () => {
    const schools = await queryRows<RowDataPacket>(
      `SELECT id, code, name, slug, email, phone, address, theme_color FROM schools WHERE status IN ('active','trial') ORDER BY id ASC`
    );
    const notices = await queryRows<RowDataPacket>(
      `SELECT id, school_id, title, body, priority, created_at FROM notices WHERE audience IN ('all','parents') ORDER BY id DESC LIMIT 8`
    );
    return { schools, news: notices };
  });

  // Public Contact Form submission -> XAMPP MariaDB + SMTP confirmation
  app.post('/api/v1/public/contact', async (req, reply) => {
    const parsed = ContactSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid contact inquiry', details: parsed.error.flatten() });
    }
    const d = parsed.data;
    const schoolRows = await queryRows<RowDataPacket>(`SELECT id, email FROM schools WHERE code = 'HORIZON' LIMIT 1`);
    const schoolId = d.schoolId ?? Number(schoolRows[0]?.id ?? 1);
    const ticketNo = `CNT-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 8999)}`;

    const res = await execResult(
      `INSERT INTO contact_inquiries (school_id, ticket_no, full_name, email, phone, subject, message)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [schoolId, ticketNo, d.fullName, d.email, d.phone, d.subject, d.message]
    );

    await sendEmailWithSmtp({
      schoolId,
      toEmail: d.email,
      subject: `[${ticketNo}] We received your message: ${d.subject}`,
      html: `<p>Dear ${d.fullName},</p><p>Thank you for contacting our school admissions & helpdesk team. Your reference ticket is <strong>${ticketNo}</strong>.</p>`,
    });

    return reply.code(201).send({ id: res.insertId, ticketNo, status: 'new' });
  });

  app.get('/api/v1/contact-inquiries', { preHandler: authenticateRequest }, async (req, reply) => {
    const rows =
      req.auth!.userType === 'super_admin'
        ? await queryRows<RowDataPacket>(`SELECT * FROM contact_inquiries ORDER BY id DESC LIMIT 100`)
        : await queryRows<RowDataPacket>(`SELECT * FROM contact_inquiries WHERE school_id = ? ORDER BY id DESC LIMIT 100`, [req.auth!.schoolId ?? 0]);
    return reply.send({ inquiries: rows });
  });

  // Advanced Executive BI Dashboard Endpoint
  app.get('/api/v1/dashboard/advanced', { preHandler: requireDashboardAdmin }, async (req, reply) => {
    const schoolId = dashboardSchoolId(req.auth!);
    const platformWide = schoolId === null;
    const wSchool = platformWide ? '' : 'WHERE school_id = ?';
    const pSchool = schoolId === null ? [] : [schoolId];

    const [stuCounts] = await queryRows<RowDataPacket>(
      `SELECT COUNT(*) AS total,
              SUM(CASE WHEN lifecycle_stage = 'active' THEN 1 ELSE 0 END) AS active_cnt,
              SUM(CASE WHEN lifecycle_stage = 'promoted' THEN 1 ELSE 0 END) AS promoted_cnt,
              SUM(CASE WHEN lifecycle_stage = 'alumni' THEN 1 ELSE 0 END) AS alumni_cnt
       FROM students ${wSchool}`,
      pSchool
    );

    const [admCounts] = await queryRows<RowDataPacket>(
      `SELECT COUNT(*) AS total,
              SUM(CASE WHEN status = 'inquiry' THEN 1 ELSE 0 END) AS inquiry_cnt,
              SUM(CASE WHEN status = 'enrolled' THEN 1 ELSE 0 END) AS enrolled_cnt
       FROM admissions ${wSchool}`,
      pSchool
    );

    const [feeTotals] = await queryRows<RowDataPacket>(
      `SELECT COALESCE(SUM(amount_due), 0) AS total_billed,
              COALESCE(SUM(amount_paid), 0) AS total_collected,
              COALESCE(SUM(CASE WHEN status = 'overdue' THEN amount_due - amount_paid ELSE 0 END), 0) AS overdue_amt,
              COUNT(*) AS invoice_count
       FROM fee_invoices ${wSchool}`,
      pSchool
    );

    const paymentBreakdown = await queryRows<RowDataPacket>(
      `SELECT payment_method, COALESCE(SUM(amount), 0) AS total, COUNT(*) AS tx_count
       FROM fee_payments ${wSchool} GROUP BY payment_method`,
      pSchool
    );

    const [attSummary] = await queryRows<RowDataPacket>(
      `SELECT COUNT(*) AS total,
              SUM(CASE WHEN status = 'present' THEN 1 ELSE 0 END) AS present_cnt,
              SUM(CASE WHEN source = 'biometric_adms' THEN 1 ELSE 0 END) AS biometric_cnt
       FROM attendance_records ${wSchool}`,
      pSchool
    );

    const [examAvg] = await queryRows<RowDataPacket>(
      `SELECT COALESCE(AVG((em.marks_obtained / NULLIF(e.max_marks, 0)) * 100), 0) AS avg_pct,
              COUNT(*) AS graded_count
       FROM exam_marks em JOIN exams e ON e.id = em.exam_id ${platformWide ? '' : 'WHERE em.school_id = ?'}`,
      pSchool
    );

    const classDistribution = await queryRows<RowDataPacket>(
       `SELECT s.class_name, COUNT(DISTINCT s.id) AS count, COUNT(a.id) AS marks,
              ROUND(100 * SUM(a.status = 'present') / NULLIF(COUNT(a.id), 0), 1) AS presentPct
       FROM students s LEFT JOIN attendance_records a
         ON a.school_id = s.school_id AND a.person_type = 'student' AND a.person_id = s.id
       ${platformWide ? '' : 'WHERE s.school_id = ?'} GROUP BY s.class_name ORDER BY s.class_name`,
      pSchool
    );

    const attendanceMix = await queryRows<RowDataPacket>(
      `SELECT person_type, status, COUNT(*) AS weekCount, SUM(attendance_date = CURDATE()) AS dayCount
       FROM attendance_records
       WHERE attendance_date BETWEEN CURDATE() - INTERVAL 6 DAY AND CURDATE()
       ${platformWide ? '' : 'AND school_id = ?'} GROUP BY person_type, status`,
      pSchool
    );

    const monthlyTrend = await queryRows<RowDataPacket>(
      `WITH RECURSIVE months AS (
         SELECT CAST(DATE_FORMAT(CURRENT_DATE - INTERVAL 5 MONTH, '%Y-%m-01') AS DATE) AS month_start, 1 AS seq
         UNION ALL SELECT month_start + INTERVAL 1 MONTH, seq + 1 FROM months WHERE seq < 6
       )
       SELECT DATE_FORMAT(m.month_start, '%b') AS month,
         (SELECT COALESCE(SUM(amount), 0) FROM fee_payments WHERE paid_at >= m.month_start
          AND paid_at < m.month_start + INTERVAL 1 MONTH AND status = 'success' ${platformWide ? '' : 'AND school_id = ?'}) AS collected,
         (SELECT ROUND(100 * AVG(status = 'present'), 1) FROM attendance_records WHERE attendance_date >= m.month_start
          AND attendance_date < m.month_start + INTERVAL 1 MONTH ${platformWide ? '' : 'AND school_id = ?'}) AS attendance
       FROM months m ORDER BY m.month_start`,
      [...pSchool, ...pSchool]
    );

    const recentBiometric = await queryRows<RowDataPacket>(
      `SELECT id, device_code, person_name, verify_mode, synced_mode, punch_time
       FROM biometric_logs ${wSchool} ORDER BY id DESC LIMIT 6`,
      pSchool
    );

    const recentPayments = await queryRows<RowDataPacket>(
      `SELECT fp.id, fp.receipt_no, fp.amount, fp.payment_method, fp.paid_at, st.full_name AS student_name
       FROM fee_payments fp JOIN students st ON st.id = fp.student_id
       ${platformWide ? '' : 'WHERE fp.school_id = ?'} ORDER BY fp.id DESC LIMIT 6`,
      pSchool
    );

    const liveVehicles = await queryRows<RowDataPacket>(
      `SELECT g1.device_code, g1.vehicle_number, g1.driver_name, g1.speed_kmh, g1.trip_status, g1.next_stop, g1.eta_minutes
       FROM gps_telemetry g1
       INNER JOIN (SELECT device_code, MAX(id) AS max_id FROM gps_telemetry GROUP BY school_id, device_code) l ON l.max_id = g1.id
       ${platformWide ? '' : 'WHERE g1.school_id = ?'}`,
      pSchool
    );

    const [schoolsCount] = await queryRows<RowDataPacket>(`SELECT COUNT(*) AS cnt FROM schools ${platformWide ? '' : 'WHERE id = ?'}`, pSchool);
    const [inquiriesCount] = await queryRows<RowDataPacket>(`SELECT COUNT(*) AS cnt FROM contact_inquiries ${wSchool}`, pSchool);

    const totalAtt = Number(attSummary?.total ?? 0);
    const presentAtt = Number(attSummary?.present_cnt ?? 0);
    const totalBilled = Number(feeTotals?.total_billed ?? 0);
    const totalCollected = Number(feeTotals?.total_collected ?? 0);

    return reply.send({
      kpis: {
        schoolsCount: Number(schoolsCount?.cnt ?? 0),
        studentsTotal: Number(stuCounts?.total ?? 0),
        studentsActive: Number(stuCounts?.active_cnt ?? 0),
        admissionsTotal: Number(admCounts?.total ?? 0),
        inquiriesCount: Number(inquiriesCount?.cnt ?? 0),
        totalBilled,
        totalCollected,
        collectionRate: totalBilled > 0 ? Math.round((totalCollected / totalBilled) * 1000) / 10 : 0,
        overdueAmount: Number(feeTotals?.overdue_amt ?? 0),
        attendanceRate: totalAtt > 0 ? Math.round((presentAtt / totalAtt) * 1000) / 10 : null,
        biometricPunches: Number(attSummary?.biometric_cnt ?? 0),
        examAveragePct: Math.round(Number(examAvg?.avg_pct ?? 0) * 10) / 10,
        activeBuses: liveVehicles.length,
      },
      classDistribution,
      paymentBreakdown,
      attendanceMix,
      monthlyTrend: monthlyTrend.map((row) => ({
        month: row.month,
        collected: Number(row.collected),
        attendance: row.attendance === null ? null : Number(row.attendance),
      })),
      recentBiometric,
      recentPayments,
      liveVehicles,
    });
  });
}
