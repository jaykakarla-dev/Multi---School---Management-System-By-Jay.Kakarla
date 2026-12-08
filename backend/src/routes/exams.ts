import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { isFamily, schoolScope, studentScope } from '../security/recordScope.js';
import type { FastifyInstance } from 'fastify';
import type { RowDataPacket } from 'mysql2/promise';
import { z } from 'zod';
import { execResult, queryRows } from '../db/pool.js';
import { requirePermission, hasModulePermission, type AuthContext } from '../security/rbac.js';
import { recordAudit } from '../services/audit.js';

const ExamSchema = z.object({
  examCode: z.string().min(2).max(48),
  title: z.string().min(2).max(160),
  className: z.string().min(1).max(40),
  subjectName: z.string().min(1).max(100),
  examMode: z.enum(['offline', 'online']).default('offline'),
  examDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  maxMarks: z.coerce.number().int().min(1).max(1000).default(100),
  passMarks: z.coerce.number().int().min(1).max(1000).default(35),
  durationMinutes: z.coerce.number().int().min(5).max(300).default(60),
  questions: z
    .array(
      z.object({
        id: z.string(),
        question: z.string(),
        options: z.array(z.string()).min(2),
        correctIndex: z.number().int().min(0),
        marks: z.number().int().min(1),
      })
    )
    .optional(),
  status: z.enum(['scheduled', 'live', 'completed', 'published']).default('scheduled'),
});

const MarkEntrySchema = z.object({
  studentId: z.coerce.number().int().positive(),
  marksObtained: z.coerce.number().min(0).max(1000),
  remarks: z.string().max(255).optional(),
});

const CertificateSchema = z.object({
  studentId: z.coerce.number().int().positive(),
  certType: z.enum(['TC', 'Bonafide', 'Character', 'Merit', 'Custom']).default('Bonafide'),
  title: z.string().min(2).max(160),
  bodyText: z.string().min(10).max(2000),
  issuedBy: z.string().min(2).max(140).default('Principal Office'),
  issueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

function computeGrade(obtained: number, maxMarks: number): string {
  const pct = maxMarks > 0 ? (obtained / maxMarks) * 100 : 0;
  if (pct >= 90) return 'A+';
  if (pct >= 80) return 'A';
  if (pct >= 70) return 'B+';
  if (pct >= 60) return 'B';
  if (pct >= 50) return 'C';
  if (pct >= 35) return 'D';
  return 'F';
}

async function findExam(auth: AuthContext, id: number) {
  const scope = schoolScope(auth);
  const rows = await queryRows<RowDataPacket>(`SELECT * FROM exams WHERE id = ? ${scope.sql} LIMIT 1`, [id, ...scope.params]);
  return rows[0];
}

async function findStudent(auth: AuthContext, id: number) {
  const scope = studentScope(auth);
  const rows = await queryRows<RowDataPacket>(`SELECT st.id, st.school_id, st.class_name FROM students st WHERE st.id=? ${scope.sql}`, [id, ...scope.params]);
  return rows[0];
}

function displayExam(row: RowDataPacket, auth: AuthContext) {
  const { questions_json, ...exam } = row;
  const questions: Array<Record<string, unknown>> = questions_json ? JSON.parse(String(questions_json)) : [];
  if (!isFamily(auth) && (hasModulePermission(auth, 'exams', 'edit') || hasModulePermission(auth, 'exams', 'manage'))) {
    return { ...exam, questions_json, questions };
  }
  return { ...exam, questions: questions.map(({ id, question, options, marks }) => ({ id, question, options, marks })) };
}

export async function examRoutes(app: FastifyInstance): Promise<void> {
  // Timetable
  app.get('/api/v1/academics/timetable', { preHandler: requirePermission('exams', 'view') }, async (req, reply) => {
    const rows =
      req.auth!.userType === 'super_admin'
        ? await queryRows<RowDataPacket>(`SELECT * FROM timetable_slots ORDER BY id ASC`)
        : await queryRows<RowDataPacket>(`SELECT * FROM timetable_slots WHERE school_id = ? ORDER BY id ASC`, [req.auth!.schoolId ?? 0]);
    return reply.send({ timetable: rows });
  });

  // Exams CRUD
  app.get('/api/v1/exams', { preHandler: requirePermission('exams', 'view') }, async (req, reply) => {
    const scope = schoolScope(req.auth!);
    const rows = await queryRows<RowDataPacket>(`SELECT * FROM exams WHERE 1=1 ${scope.sql} ORDER BY id DESC`, scope.params);
    return reply.send({ exams: rows.map(row => displayExam(row, req.auth!)) });
  });

  app.get('/api/v1/exams/:id', { preHandler: requirePermission('exams', 'view') }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const exam = await findExam(req.auth!, id);
    if (!exam) return reply.code(404).send({ error: 'Exam not found' });
    const scope = studentScope(req.auth!);
    const marks = await queryRows<RowDataPacket>(
      `SELECT em.*, st.full_name AS student_name, st.admission_no, st.roll_no
       FROM exam_marks em JOIN students st ON st.id = em.student_id
       WHERE em.exam_id = ? AND st.school_id = ? ${scope.sql} ORDER BY em.marks_obtained DESC`,
      [id, exam.school_id, ...scope.params]
    );
    return reply.send({
      exam: displayExam(exam, req.auth!),
      marks,
    });
  });

  app.post('/api/v1/exams', { preHandler: requirePermission('exams', 'create') }, async (req, reply) => {
    const parsed = ExamSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid exam payload', details: parsed.error.flatten() });
    const d = parsed.data;
    const schoolId = req.auth!.schoolId ?? 1;
    const res = await execResult(
      `INSERT INTO exams (school_id, exam_code, title, class_name, subject_name, exam_mode, exam_date, max_marks, pass_marks, duration_minutes, questions_json, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        schoolId,
        d.examCode.toUpperCase(),
        d.title,
        d.className,
        d.subjectName,
        d.examMode,
        d.examDate,
        d.maxMarks,
        d.passMarks,
        d.durationMinutes,
        d.questions ? JSON.stringify(d.questions) : null,
        d.status,
      ]
    );
    const rows = await queryRows<RowDataPacket>(`SELECT * FROM exams WHERE id = ?`, [res.insertId]);
    return reply.code(201).send({ exam: rows[0] });
  });

  app.put('/api/v1/exams/:id', { preHandler: requirePermission('exams', 'edit') }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    if (!await findExam(req.auth!, id)) return reply.code(404).send({ error: 'Exam not found' });
    const parsed = ExamSchema.partial().safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid update' });
    const d = parsed.data;
    await execResult(
      `UPDATE exams SET
         title = COALESCE(?, title),
         class_name = COALESCE(?, class_name),
         subject_name = COALESCE(?, subject_name),
         exam_date = COALESCE(?, exam_date),
         max_marks = COALESCE(?, max_marks),
         status = COALESCE(?, status)
       WHERE id = ?`,
      [d.title ?? null, d.className ?? null, d.subjectName ?? null, d.examDate ?? null, d.maxMarks ?? null, d.status ?? null, id]
    );
    const rows = await queryRows<RowDataPacket>(`SELECT * FROM exams WHERE id = ?`, [id]);
    return reply.send({ exam: rows[0] });
  });

  app.post('/api/v1/exams/:id/marks', { preHandler: requirePermission('exams', 'manage') }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const parsed = MarkEntrySchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid marks payload' });
    const exam = await findExam(req.auth!, id);
    if (!exam) return reply.code(404).send({ error: 'Exam not found' });

    const student = await findStudent(req.auth!, parsed.data.studentId);
    if (!student || student.school_id !== exam.school_id) return reply.code(404).send({ error: 'Student not found' });
    if (parsed.data.marksObtained > Number(exam.max_marks)) return reply.code(400).send({ error: 'Score exceeds maximum marks' });
    const grade = computeGrade(parsed.data.marksObtained, Number(exam.max_marks));
    await execResult(
      `INSERT INTO exam_marks (school_id, exam_id, student_id, marks_obtained, grade, remarks)
       VALUES (?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE marks_obtained = VALUES(marks_obtained), grade = VALUES(grade), remarks = VALUES(remarks)`,
      [exam.school_id, id, parsed.data.studentId, parsed.data.marksObtained, grade, parsed.data.remarks ?? null]
    );
    return reply.send({ success: true, grade });
  });

  // Submit & Auto-Grade Online Exam
  app.post('/api/v1/exams/:id/submit-online', { preHandler: requirePermission('exams', 'view') }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const parsed = z.object({ studentId: z.coerce.number().int().positive(), answers: z.record(z.string(), z.number().int()) }).safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid submission' });

    const exam = await findExam(req.auth!, id);
    if (!exam || !exam.questions_json) return reply.code(404).send({ error: 'Online exam questions not found' });
    if (exam.exam_mode !== 'online' || exam.status !== 'live') return reply.code(409).send({ error: 'This exam is closed for submissions' });

    const student = await findStudent(req.auth!, parsed.data.studentId);
    if (!student || student.school_id !== exam.school_id) return reply.code(404).send({ error: 'Student not found' });
    if (!isFamily(req.auth!) && !hasModulePermission(req.auth!, 'exams', 'manage')) return reply.code(403).send({ error: 'Exam submission permission required' });
    if (student.class_name !== exam.class_name) return reply.code(400).send({ error: 'Choose a student in this exam class' });
    const questions = JSON.parse(String(exam.questions_json)) as Array<{ id: string; correctIndex: number; marks: number; options: string[] }>;
    const complete = questions.every(q => {
      const answer = parsed.data.answers[q.id];
      return answer !== undefined && answer >= 0 && answer < q.options.length;
    });
    if (!complete) return reply.code(400).send({ error: 'Choose an answer for every question' });
    let total = 0;
    for (const q of questions) {
      if (parsed.data.answers[q.id] === q.correctIndex) {
        total += q.marks;
      }
    }
    const grade = computeGrade(total, Number(exam.max_marks));
    await execResult(
      `INSERT INTO exam_marks (school_id, exam_id, student_id, marks_obtained, grade, remarks, answers_json)
       VALUES (?, ?, ?, ?, ?, 'Auto-graded online exam submission', ?)
       ON DUPLICATE KEY UPDATE id = id`,
      [exam.school_id, id, parsed.data.studentId, total, grade, JSON.stringify(parsed.data.answers)]
    );
    const [saved] = await queryRows<RowDataPacket>('SELECT answers_json, marks_obtained, grade FROM exam_marks WHERE exam_id=? AND student_id=?', [id, student.id]);
    if (!saved?.answers_json || !isDeepStrictEqual(JSON.parse(String(saved.answers_json)), parsed.data.answers)) {
      return reply.code(409).send({ error: 'This student already has a recorded result' });
    }
    return reply.send({ marksObtained: Number(saved.marks_obtained), maxMarks: exam.max_marks, grade: saved.grade });
  });

  // Report Card Generator
  app.get('/api/v1/exams/report-card/:studentId', { preHandler: requirePermission('exams', 'view') }, async (req, reply) => {
    const studentId = Number((req.params as { studentId: string }).studentId);
    const scope = studentScope(req.auth!);
    const stRows = await queryRows<RowDataPacket>(
      `SELECT st.id, st.full_name, st.admission_no, st.school_id, st.class_name, st.section, st.roll_no, st.parent_name, s.name AS school_name, s.address AS school_address FROM students st JOIN schools s ON s.id = st.school_id WHERE st.id = ? ${scope.sql} LIMIT 1`,
      [studentId, ...scope.params]
    );
    if (!stRows[0]) return reply.code(404).send({ error: 'Student not found' });
    const marks = await queryRows<RowDataPacket>(
      `SELECT em.marks_obtained, em.grade, em.remarks, e.title AS exam_title, e.subject_name, e.max_marks, e.pass_marks, e.exam_date
       FROM exam_marks em JOIN exams e ON e.id = em.exam_id WHERE em.student_id = ? AND e.school_id = ? ORDER BY e.exam_date DESC`,
      [studentId, stRows[0].school_id]
    );
    return reply.send({ student: stRows[0], marks });
  });

  app.delete('/api/v1/exams/:id', { preHandler: requirePermission('exams', 'delete') }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const scope = schoolScope(req.auth!);
    const result = await execResult(`DELETE FROM exams WHERE id = ? ${scope.sql}`, [id, ...scope.params]);
    if (!result.affectedRows) return reply.code(404).send({ error: 'Record not found' });
    return reply.send({ deleted: true });
  });

  // Certificates (TC / Bonafide / Character / Merit / Custom)
  app.get('/api/v1/certificates', { preHandler: requirePermission('exams', 'view') }, async (req, reply) => {
    const scope = studentScope(req.auth!);
    const rows = await queryRows<RowDataPacket>(`SELECT c.*, st.full_name AS student_name, st.admission_no, st.class_name
      FROM certificates c JOIN students st ON st.id=c.student_id AND st.school_id=c.school_id WHERE 1=1 ${scope.sql} ORDER BY c.id DESC`, scope.params);
    return reply.send({ certificates: rows });
  });

  app.post('/api/v1/certificates', { preHandler: requirePermission('exams', 'create') }, async (req, reply) => {
    const parsed = CertificateSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid certificate payload' });
    const d = parsed.data;
    const student = await findStudent(req.auth!, d.studentId);
    if (!student) return reply.code(404).send({ error: 'Student not found' });
    const certNo = `CERT-${student.school_id}-${randomUUID()}`;
    const res = await execResult(
      `INSERT INTO certificates (school_id, student_id, certificate_no, cert_type, title, body_text, issued_by, issue_date, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'issued')`,
      [student.school_id, d.studentId, certNo, d.certType, d.title, d.bodyText, d.issuedBy, d.issueDate]
    );
    await recordAudit({
      schoolId: Number(student.school_id),
      userId: req.auth!.userId,
      action: 'ISSUE_CERTIFICATE',
      moduleKey: 'exams',
      entityType: 'certificate',
      entityId: res.insertId,
      summary: `Issued ${d.certType} certificate ${certNo}`,
      ipAddress: req.ip,
    });
    const rows = await queryRows<RowDataPacket>(`SELECT * FROM certificates WHERE id = ?`, [res.insertId]);
    return reply.code(201).send({ certificate: rows[0] });
  });

  app.delete('/api/v1/certificates/:id', { preHandler: requirePermission('exams', 'delete') }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const scope = schoolScope(req.auth!);
    const result = await execResult(`DELETE FROM certificates WHERE id = ? ${scope.sql}`, [id, ...scope.params]);
    if (!result.affectedRows) return reply.code(404).send({ error: 'Record not found' });
    return reply.send({ deleted: true });
  });
}
