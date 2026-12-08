import type { FastifyInstance } from 'fastify';
import type { RowDataPacket } from 'mysql2/promise';
import { z } from 'zod';
import { env } from '../config/env.js';
import { queryRows } from '../db/pool.js';
import { requirePermission } from '../security/rbac.js';

export async function aiRoutes(app: FastifyInstance): Promise<void> {
  app.post('/api/v1/ai/ask', { preHandler: requirePermission('ai_assistant', 'view') }, async (req, reply) => {
    const parsed = z.object({ prompt: z.string().min(2).max(2000) }).safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Prompt must be between 2 and 2000 characters' });

    const schoolId = req.auth!.schoolId ?? 1;
    const [stuRow] = await queryRows<RowDataPacket>(`SELECT COUNT(*) AS cnt FROM students WHERE school_id = ?`, [schoolId]);
    const [feeRow] = await queryRows<RowDataPacket>(
      `SELECT COALESCE(SUM(amount_paid), 0) AS collected,
              COALESCE(SUM(GREATEST(0, amount_due - amount_paid)), 0) AS pending
       FROM fee_invoices WHERE school_id = ?`,
      [schoolId]
    );
    const [attRow] = await queryRows<RowDataPacket>(
      `SELECT COUNT(*) AS total, SUM(CASE WHEN status = 'present' THEN 1 ELSE 0 END) AS present_cnt
       FROM attendance_records WHERE school_id = ?`,
      [schoolId]
    );
    const [gpsRow] = await queryRows<RowDataPacket>(`SELECT COUNT(DISTINCT device_code) AS buses FROM gps_telemetry WHERE school_id = ?`, [schoolId]);
    const [bioRow] = await queryRows<RowDataPacket>(`SELECT COUNT(*) AS cnt FROM device_registry WHERE school_id = ? AND device_type = 'biometric' AND enabled = 1`, [schoolId]);

    const attTotal = Number(attRow?.total ?? 0);
    const attPresent = Number(attRow?.present_cnt ?? 0);
    const attendanceRate = attTotal > 0 ? Math.round((attPresent / attTotal) * 1000) / 10 : 100;

    const snapshot = {
      studentsCount: Number(stuRow?.cnt ?? 0),
      attendanceRate,
      feesCollected: Number(feeRow?.collected ?? 0),
      feesPending: Number(feeRow?.pending ?? 0),
      activeBuses: Number(gpsRow?.buses ?? 0),
      biometricDevicesOnline: Number(bioRow?.cnt ?? 0),
    };

    try {
      const pyRes = await fetch(`${env.PYTHON_AI_URL}/ai/ask`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          school_id: schoolId,
          workspace_slug: req.auth!.activeWorkspace?.workspaceSlug ?? 'school_admin',
          prompt: parsed.data.prompt,
          context_snapshot: snapshot,
        }),
      });
      if (pyRes.ok) {
        const data = await pyRes.json();
        return reply.send({ engine: 'python-fastapi', ...(data as Record<string, unknown>) });
      }
    } catch {
      // Fallback if Python service is temporarily unavailable
    }

    return reply.send({
      engine: 'ts-fallback',
      answer: `Live Snapshot: ${snapshot.studentsCount} students, ${snapshot.attendanceRate}% attendance, ₹${snapshot.feesCollected} fees collected, ₹${snapshot.feesPending} pending, ${snapshot.activeBuses} tracked GPS vehicles.`,
      insights: [
        `Students: ${snapshot.studentsCount}`,
        `Biometric Terminals Online: ${snapshot.biometricDevicesOnline}`,
      ],
      recommendations: ['Ensure Python AI service on port 8000 is running for full analytics mode.'],
      metrics: snapshot,
      generatedAt: new Date().toISOString(),
    });
  });

  app.get('/api/v1/ai/risk-audit', { preHandler: requirePermission('ai_assistant', 'view') }, async (req, reply) => {
    const schoolId = req.auth!.schoolId ?? 1;
    const rows = await queryRows<RowDataPacket>(
      `SELECT st.id AS studentId,
              st.full_name AS fullName,
              st.class_name AS className,
              COALESCE((
                SELECT ROUND((SUM(CASE WHEN ar.status = 'present' THEN 1 ELSE 0 END) * 100.0) / NULLIF(COUNT(*), 0), 1)
                FROM attendance_records ar WHERE ar.person_type = 'student' AND ar.person_id = st.id
              ), 95.0) AS attendancePct,
              COALESCE((
                SELECT SUM(GREATEST(0, fi.amount_due - fi.amount_paid))
                FROM fee_invoices fi WHERE fi.student_id = st.id
              ), 0) AS unpaidAmount,
              COALESCE((
                SELECT ROUND(AVG((em.marks_obtained * 100.0) / NULLIF(e.max_marks, 0)), 1)
                FROM exam_marks em JOIN exams e ON e.id = em.exam_id WHERE em.student_id = st.id
              ), 82.0) AS avgMarksPct
       FROM students st
       WHERE st.school_id = ?
       ORDER BY st.id DESC
       LIMIT 50`,
      [schoolId]
    );

    const payloadStudents = rows.map((r) => ({
      studentId: Number(r.studentId),
      fullName: String(r.fullName),
      className: String(r.className),
      attendancePct: Number(r.attendancePct ?? 95),
      unpaidAmount: Number(r.unpaidAmount ?? 0),
      avgMarksPct: Number(r.avgMarksPct ?? 82),
    }));

    try {
      const pyRes = await fetch(`${env.PYTHON_AI_URL}/analytics/risk-audit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ schoolId, students: payloadStudents }),
      });
      if (pyRes.ok) {
        const pyJson = await pyRes.json();
        return reply.send({ engine: 'python-fastapi', ...(pyJson as Record<string, unknown>) });
      }
    } catch {
      // Fallback if Python service is temporarily unavailable
    }

    return reply.send({
      engine: 'ts-fallback',
      schoolId,
      healthScore: 88,
      cohortSummary: {
        evaluated: payloadStudents.length,
        highRiskCount: 0,
        mediumRiskCount: 0,
        lowRiskCount: payloadStudents.length,
        totalUnpaidINR: payloadStudents.reduce((acc, s) => acc + s.unpaidAmount, 0),
      },
      studentRisks: payloadStudents.map((s) => ({
        ...s,
        riskScore: s.unpaidAmount > 0 ? 15 : 0,
        riskLevel: 'LOW',
        reasons: ['Computed in TS fallback (start Python service for weighted risk model)'],
      })),
    });
  });
}
