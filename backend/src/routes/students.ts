import { randomUUID } from 'node:crypto';
import { isFamily, schoolScope, studentScope } from '../security/recordScope.js';
import { parseCsv } from '../services/csv.js';
import type { FastifyInstance } from 'fastify';
import type { RowDataPacket } from 'mysql2/promise';
import { z } from 'zod';
import { execResult, queryRows, withTransaction } from '../db/pool.js';
import { decryptAES256, encryptAES256 } from '../security/crypto.js';
import { requirePermission, hasModulePermission } from '../security/rbac.js';
import { recordAudit } from '../services/audit.js';

const AdmissionSchema = z.object({
  schoolId: z.coerce.number().int().positive().optional(),
  applicantName: z.string().min(2).max(160),
  parentName: z.string().min(2).max(160),
  parentEmail: z.string().email(),
  parentPhone: z.string().min(5).max(40),
  targetClass: z.string().min(1).max(40),
  previousSchool: z.string().max(160).optional().nullable(),
  notes: z.string().max(1000).optional().nullable(),
  source: z.enum(['portal', 'demo_website', 'walk_in', 'import']).default('portal'),
});

const StudentSchema = z.object({
  schoolId: z.coerce.number().int().positive().optional(),
  admissionNo: z.string().min(2).max(48),
  fullName: z.string().min(2).max(160),
  className: z.string().min(1).max(40),
  section: z.string().min(1).max(16).default('A'),
  rollNo: z.string().min(1).max(24),
  gender: z.enum(['Female', 'Male', 'Other']).default('Female'),
  dob: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  parentName: z.string().min(2).max(160),
  parentEmail: z.string().email(),
  parentPhone: z.string().min(5).max(40),
  lifecycleStage: z.enum(['admitted', 'active', 'promoted', 'alumni', 'transferred']).default('active'),
  biometricUid: z.string().max(48).optional().nullable(),
  medicalNotes: z.string().max(500).optional(),
  address: z.string().max(500).optional().nullable(),
});

const studentInsert=`INSERT INTO students
         (school_id, admission_no, full_name, class_name, section, roll_no, gender, dob, parent_name, parent_email, parent_phone, lifecycle_stage, biometric_uid, medical_notes_enc, address)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;
function studentValues(d:z.infer<typeof StudentSchema>,schoolId:number){ return [
          schoolId,
          d.admissionNo,
          d.fullName,
          d.className,
          d.section,
          d.rollNo,
          d.gender,
          d.dob ?? null,
          d.parentName,
          d.parentEmail,
          d.parentPhone,
          d.lifecycleStage,
          d.biometricUid ?? null,
          d.medicalNotes ? encryptAES256(d.medicalNotes) : null,
          d.address ?? null,
        ]; }

export async function ensureStudentLeavesSchema(): Promise<void> {
  await execResult(`
    CREATE TABLE IF NOT EXISTS student_leaves (
      id INT AUTO_INCREMENT PRIMARY KEY,
      school_id INT NOT NULL,
      student_id INT NOT NULL,
      parent_user_id INT NULL,
      leave_type ENUM('Sick','Casual','Family Event','Medical','Travel') NOT NULL DEFAULT 'Sick',
      start_date DATE NOT NULL,
      end_date DATE NOT NULL,
      reason VARCHAR(255) NOT NULL,
      letter_body TEXT NOT NULL,
      status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
      school_remarks VARCHAR(255) NULL,
      reviewed_by INT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT fk_sl_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
      CONSTRAINT fk_sl_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  const existing = await queryRows<RowDataPacket>(`SELECT id FROM student_leaves LIMIT 1`);
  if (!existing[0]) {
    const stu = await queryRows<RowDataPacket>(
      `SELECT id, school_id, parent_user_id FROM students ORDER BY id ASC LIMIT 1`
    );
    if (stu[0]) {
      await execResult(
        `INSERT INTO student_leaves (school_id, student_id, parent_user_id, leave_type, start_date, end_date, reason, letter_body, status)
         VALUES (?, ?, ?, 'Family Event', '2026-12-10', '2026-12-11', 'Family function out of town', 'Dear Principal, kindly grant 2 days leave for Ananya Sharma to attend a family wedding in Mumbai.', 'pending')`,
        [stu[0].school_id, stu[0].id, stu[0].parent_user_id ?? null]
      );
    }
  }
}

export async function studentRoutes(app: FastifyInstance): Promise<void> {
  await ensureStudentLeavesSchema();
  // Public Admissions Inquiry endpoint for Demo School Website
  app.post('/api/v1/public/admissions', async (req, reply) => {
    const parsed = AdmissionSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid admission inquiry', details: parsed.error.flatten() });
    const d = parsed.data;
    const schoolRows = await queryRows<RowDataPacket>(`SELECT id FROM schools WHERE code = 'HORIZON' LIMIT 1`);
    const schoolId = d.schoolId ?? Number(schoolRows[0]?.id ?? 1);
    const appNo = `ADM-${new Date().getFullYear()}-${randomUUID()}`;

    const res = await execResult(
      `INSERT INTO admissions (school_id, application_no, applicant_name, parent_name, parent_email, parent_phone, target_class, previous_school, status, notes, source)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'inquiry', ?, 'demo_website')`,
      [schoolId, appNo, d.applicantName, d.parentName, d.parentEmail, d.parentPhone, d.targetClass, d.previousSchool ?? null, d.notes ?? null]
    );
    return reply.code(201).send({ applicationNo: appNo, id: res.insertId, status: 'inquiry' });
  });

  // Admissions CRUD
  app.get('/api/v1/admissions', { preHandler: requirePermission('students', 'view') }, async (req, reply) => {
    const scope = schoolScope(req.auth!, 'a.school_id');
    if (isFamily(req.auth!)) {
      scope.sql += ' AND a.parent_email = ?';
      scope.params.push(req.auth!.email);
    }
    const rows = await queryRows<RowDataPacket>(`SELECT a.*, s.name AS school_name FROM admissions a JOIN schools s ON s.id=a.school_id
      WHERE 1=1 ${scope.sql} ORDER BY a.id DESC`, scope.params);
    return reply.send({ admissions: rows });
  });

  app.post('/api/v1/admissions', { preHandler: requirePermission('students', 'create') }, async (req, reply) => {
    const parsed = AdmissionSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid admission', details: parsed.error.flatten() });
    const d = parsed.data;
    const schoolId = req.auth!.userType === 'super_admin' ? (d.schoolId ?? req.auth!.schoolId ?? 1) : (req.auth!.schoolId ?? 1);
    const appNo = `ADM-${new Date().getFullYear()}-${randomUUID()}`;
    const res = await execResult(
      `INSERT INTO admissions (school_id, application_no, applicant_name, parent_name, parent_email, parent_phone, target_class, previous_school, status, notes, source)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'inquiry', ?, ?)`,
      [schoolId, appNo, d.applicantName, d.parentName, d.parentEmail, d.parentPhone, d.targetClass, d.previousSchool ?? null, d.notes ?? null, d.source]
    );
    const rows = await queryRows<RowDataPacket>(`SELECT * FROM admissions WHERE id = ?`, [res.insertId]);
    return reply.code(201).send({ admission: rows[0] });
  });

  app.patch('/api/v1/admissions/:id/manage', { preHandler: requirePermission('students', 'manage') }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const parsed = z.object({ status: z.enum(['inquiry', 'under_review', 'approved', 'enrolled', 'rejected']) }).safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid status' });

    const scope = schoolScope(req.auth!);
    const status = parsed.data.status;
    const found = await withTransaction(async conn => {
      const [rows] = await conn.execute<RowDataPacket[]>(`SELECT * FROM admissions WHERE id=? ${scope.sql} FOR UPDATE`, [id, ...scope.params]);
      const admission = rows[0];
      if (!admission) return false;
      if (status === 'enrolled') {
        const number = `STU-${admission.school_id}-${id}`;
        await conn.execute(
          `INSERT INTO students (school_id, admission_no, full_name, class_name, section, roll_no, parent_name, parent_email, parent_phone, lifecycle_stage)
           SELECT ?, ?, ?, ?, 'A', ?, ?, ?, ?, 'admitted' FROM DUAL
           WHERE NOT EXISTS (SELECT 1 FROM students WHERE school_id=? AND admission_no=?)`,
          [admission.school_id, number, admission.applicant_name, admission.target_class, `NEW-${id}`, admission.parent_name,
            admission.parent_email, admission.parent_phone, admission.school_id, number]
        );
      }
      await conn.execute('UPDATE admissions SET status=? WHERE id=?', [status, id]);
      return true;
    });
    if (!found) return reply.code(404).send({ error: 'Admission not found' });
    return reply.send({ success: true, status: parsed.data.status });
  });

  app.delete('/api/v1/admissions/:id', { preHandler: requirePermission('students', 'delete') }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const existing = await queryRows<RowDataPacket>(`SELECT school_id FROM admissions WHERE id = ?`, [id]);
    if (!existing[0]) return reply.code(404).send({ error: 'Not found' });
    if (req.auth!.userType !== 'super_admin' && existing[0].school_id !== req.auth!.schoolId) {
      return reply.code(403).send({ error: 'Forbidden' });
    }
    await execResult(`DELETE FROM admissions WHERE id = ?`, [id]);
    return reply.send({ deleted: true });
  });

  // Students CRUD + 360° Detailed View
  app.get('/api/v1/students', { preHandler: requirePermission('students', 'view') }, async (req, reply) => {
    const q = req.query as { stage?: string };
    const scope = studentScope(req.auth!);
    if (q.stage) {
      scope.sql += ' AND st.lifecycle_stage = ?';
      scope.params.push(q.stage);
    }
    const students = await queryRows<RowDataPacket>(
      `SELECT st.id, st.school_id, s.name AS school_name, st.admission_no, st.full_name, st.class_name,
              st.section, st.roll_no, st.gender, st.dob, st.parent_name, st.parent_email, st.parent_phone,
              st.lifecycle_stage, st.biometric_uid, st.address, st.created_at
       FROM students st
       JOIN schools s ON s.id = st.school_id
       WHERE 1=1 ${scope.sql}
       ORDER BY st.id DESC`,
      scope.params
    );
    return reply.send({ students });
  });

  app.get('/api/v1/students/:id', { preHandler: requirePermission('students', 'view') }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const scope = studentScope(req.auth!);
    const rows = await queryRows<RowDataPacket>(`SELECT st.* FROM students st WHERE st.id = ? ${scope.sql} LIMIT 1`, [id, ...scope.params]);
    const st = rows[0];
    if (!st) return reply.code(404).send({ error: 'Student not found' });

    let medicalNotes: string | null = null;
    try {
      if (st.medical_notes_enc) medicalNotes = decryptAES256(String(st.medical_notes_enc));
    } catch {
      medicalNotes = null;
    }

    const invoices = await queryRows<RowDataPacket>(`SELECT * FROM fee_invoices WHERE student_id = ? ORDER BY id DESC`, [id]);
    const marks = await queryRows<RowDataPacket>(
      `SELECT em.*, e.title AS exam_title, e.subject_name, e.max_marks FROM exam_marks em JOIN exams e ON e.id = em.exam_id WHERE em.student_id = ?`,
      [id]
    );
    const certificates = await queryRows<RowDataPacket>(`SELECT * FROM certificates WHERE student_id = ? ORDER BY id DESC`, [id]);

    const { medical_notes_enc: _enc, ...safeStudent } = st;
    return reply.send({
      student: { ...safeStudent, medicalNotes },
      invoices,
      marks,
      certificates,
    });
  });

  app.post('/api/v1/students/import', {preHandler:requirePermission('students','import')}, async(req,reply)=>{
    const auth=req.auth!;
    if(!hasModulePermission(auth,'students','create'))return reply.code(403).send({error:'Student enrollment permission required.'});
    const school=auth.activeWorkspace?.schoolId;
    if(!school)return reply.code(400).send({error:'Select a school workspace before importing a roster.'});
    const payload=z.object({csv:z.string().min(1).max(1000000),preview:z.boolean()}).safeParse(req.body);
    if(!payload.success)return reply.code(400).send({error:'Choose a CSV file up to 1 MB.'});
    let parsed:ReturnType<typeof parseCsv>;
    try{parsed=parseCsv(payload.data.csv);}catch(err){return reply.code(400).send({error:err instanceof Error?err.message:'Invalid CSV.'});}
    if(!parsed.rows.length || parsed.rows.length>500)return reply.code(400).send({error:'Include between 1 and 500 students.'});
    if(parsed.columns.some(k=>!(Object.hasOwn(StudentSchema.shape,k))||k==='schoolId'))return reply.code(400).send({error:'Use the headers in the roster template.'});
    const students:z.infer<typeof StudentSchema>[]=[];
    const numbers=new Set<string>();
    for(const [index,row] of parsed.rows.entries()){
      const checked=StudentSchema.safeParse(Object.fromEntries(Object.entries(row).map(([k,v])=>[k,v.trim() || undefined])));
      if(!checked.success)return reply.code(400).send({error:'Record '+(index+2)+' needs a valid '+checked.error.issues[0]?.path.join('.')+'.'});
      const key=checked.data.admissionNo.toLowerCase();
      if(numbers.has(key))return reply.code(400).send({error:'Duplicate admission number in record '+(index+2)+'.'});
      numbers.add(key);students.push(checked.data);
    }
    const duplicate=await queryRows<RowDataPacket>('SELECT 1 AS found FROM students WHERE admission_no IN (?) LIMIT 1',[[...numbers]]);
    if(duplicate.length)return reply.code(409).send({error:'One or more admission numbers are already in use.'});
    if(payload.data.preview)return {count:students.length,sample:students.slice(0,5).map(d=>({name:d.fullName,admission:d.admissionNo,className:d.className}))};
    try{
      await withTransaction(async conn=>{for(const d of students)await conn.execute(studentInsert,studentValues(d,school));});
    }catch(err){if((err as {code?:string}).code==='ER_DUP_ENTRY')return reply.code(409).send({error:'An admission number is already in use. No students were imported.'});throw err;}
    await recordAudit({schoolId:school,userId:auth.userId,moduleKey:'students',action:'IMPORT_STUDENTS',entityType:'student',summary:'Imported '+students.length+' students',ipAddress:req.ip});
    return reply.code(201).send({count:students.length});
  });

  app.post('/api/v1/students', { preHandler: requirePermission('students', 'create') }, async (req, reply) => {
    const parsed = StudentSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid student payload', details: parsed.error.flatten() });
    const d = parsed.data;
    const schoolId = req.auth!.userType === 'super_admin' ? (d.schoolId ?? req.auth!.schoolId ?? 1) : (req.auth!.schoolId ?? 1);

    try {
      const res = await execResult(studentInsert,studentValues(d,schoolId));
      await recordAudit({
        schoolId,
        userId: req.auth!.userId,
        action: 'CREATE_STUDENT',
        moduleKey: 'students',
        entityType: 'student',
        entityId: res.insertId,
        summary: `Enrolled student ${d.fullName} (${d.admissionNo})`,
        ipAddress: req.ip,
      });
      const rows = await queryRows<RowDataPacket>(`SELECT * FROM students WHERE id = ?`, [res.insertId]);
      return reply.code(201).send({ student: rows[0] });
    } catch (err) {
      return reply.code(409).send({ error: err instanceof Error ? err.message : 'Duplicate admission number' });
    }
  });

  app.put('/api/v1/students/:id', { preHandler: requirePermission('students', 'edit') }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const parsed = StudentSchema.partial().safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid student update' });
    const existing = await queryRows<RowDataPacket>(`SELECT school_id FROM students WHERE id = ?`, [id]);
    if (!existing[0]) return reply.code(404).send({ error: 'Student not found' });
    if (req.auth!.userType !== 'super_admin' && existing[0].school_id !== req.auth!.schoolId) {
      return reply.code(403).send({ error: 'Forbidden' });
    }
    const d = parsed.data;
    await execResult(
      `UPDATE students SET
         full_name = COALESCE(?, full_name),
         class_name = COALESCE(?, class_name),
         section = COALESCE(?, section),
         roll_no = COALESCE(?, roll_no),
         parent_name = COALESCE(?, parent_name),
         parent_email = COALESCE(?, parent_email),
         parent_phone = COALESCE(?, parent_phone),
         lifecycle_stage = COALESCE(?, lifecycle_stage),
         biometric_uid = COALESCE(?, biometric_uid),
         medical_notes_enc = COALESCE(?, medical_notes_enc),
         address = COALESCE(?, address)
       WHERE id = ?`,
      [
        d.fullName ?? null,
        d.className ?? null,
        d.section ?? null,
        d.rollNo ?? null,
        d.parentName ?? null,
        d.parentEmail ?? null,
        d.parentPhone ?? null,
        d.lifecycleStage ?? null,
        d.biometricUid ?? null,
        d.medicalNotes ? encryptAES256(d.medicalNotes) : null,
        d.address ?? null,
        id,
      ]
    );
    const rows = await queryRows<RowDataPacket>(`SELECT * FROM students WHERE id = ?`, [id]);
    return reply.send({ student: rows[0] });
  });

  app.patch('/api/v1/students/:id/manage', { preHandler: requirePermission('students', 'manage') }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const parsed = z
      .object({
        lifecycleStage: z.enum(['admitted', 'active', 'promoted', 'alumni', 'transferred']),
        className: z.string().optional(),
        section: z.string().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid lifecycle update' });
    const existing = await queryRows<RowDataPacket>(`SELECT school_id FROM students WHERE id = ?`, [id]);
    if (!existing[0]) return reply.code(404).send({ error: 'Student not found' });
    if (req.auth!.userType !== 'super_admin' && existing[0].school_id !== req.auth!.schoolId) {
      return reply.code(403).send({ error: 'Forbidden' });
    }
    await execResult(
      `UPDATE students SET lifecycle_stage = ?, class_name = COALESCE(?, class_name), section = COALESCE(?, section) WHERE id = ?`,
      [parsed.data.lifecycleStage, parsed.data.className ?? null, parsed.data.section ?? null, id]
    );
    return reply.send({ success: true });
  });

  app.delete('/api/v1/students/:id', { preHandler: requirePermission('students', 'delete') }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const existing = await queryRows<RowDataPacket>(`SELECT school_id FROM students WHERE id = ?`, [id]);
    if (!existing[0]) return reply.code(404).send({ error: 'Student not found' });
    if (req.auth!.userType !== 'super_admin' && existing[0].school_id !== req.auth!.schoolId) {
      return reply.code(403).send({ error: 'Forbidden' });
    }
    await execResult(`DELETE FROM students WHERE id = ?`, [id]);
    return reply.send({ deleted: true });
  });

  // --- STUDENT LEAVE LETTERS & PARENT REQUESTS ---
  app.get('/api/v1/student-leaves', { preHandler: requirePermission('students', 'view') }, async (req, reply) => {
    const scope = studentScope(req.auth!);
    const rows = await queryRows<RowDataPacket>(
      `SELECT sl.*, st.full_name AS student_name, st.admission_no, st.class_name, st.section,
              st.parent_name, st.parent_email, u.full_name AS reviewer_name
       FROM student_leaves sl
       JOIN students st ON st.id = sl.student_id
       LEFT JOIN users u ON u.id = sl.reviewed_by
       WHERE sl.school_id = st.school_id ${scope.sql}
       ORDER BY sl.id DESC`,
      scope.params
    );
    return reply.send({ leaves: rows });
  });

  app.get('/api/v1/student-leaves/:id', { preHandler: requirePermission('students', 'view') }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const scope = studentScope(req.auth!);
    const rows = await queryRows<RowDataPacket>(
      `SELECT sl.*, st.full_name AS student_name, st.admission_no, st.class_name, st.section,
              st.parent_name, st.parent_email, st.parent_phone, s.name AS school_name, u.full_name AS reviewer_name
       FROM student_leaves sl
       JOIN students st ON st.id = sl.student_id
       JOIN schools s ON s.id = sl.school_id
       LEFT JOIN users u ON u.id = sl.reviewed_by
       WHERE sl.id = ? AND sl.school_id = st.school_id ${scope.sql} LIMIT 1`,
      [id, ...scope.params]
    );
    const row = rows[0];
    if (!row) return reply.code(404).send({ error: 'Student leave request not found' });
    return reply.send({ leave: row });
  });

  app.post('/api/v1/student-leaves', { preHandler: requirePermission('students', 'view') }, async (req, reply) => {
    const LeaveCreateSchema = z.object({
      studentId: z.coerce.number().int().positive(),
      leaveType: z.enum(['Sick', 'Casual', 'Family Event', 'Medical', 'Travel']).default('Sick'),
      startDate: z.string().date(),
      endDate: z.string().date(),
      reason: z.string().min(3).max(255),
      letterBody: z.string().min(5).max(3000),
    });
    const parsed = LeaveCreateSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid leave letter payload', details: parsed.error.flatten() });
    const d = parsed.data;

    if (d.endDate < d.startDate) return reply.code(400).send({ error: 'End date precedes start date' });
    if (!isFamily(req.auth!) && !hasModulePermission(req.auth!, 'students', 'create')) return reply.code(403).send({ error: 'Leave creation permission required' });
    const scope = studentScope(req.auth!);
    const stuRows = await queryRows<RowDataPacket>(`SELECT st.* FROM students st WHERE st.id=? ${scope.sql}`, [d.studentId, ...scope.params]);
    const st = stuRows[0];
    if (!st) return reply.code(404).send({ error: 'Student not found' });

    const isParentOrStudent = isFamily(req.auth!);
    const res = await execResult(
      `INSERT INTO student_leaves (school_id, student_id, parent_user_id, leave_type, start_date, end_date, reason, letter_body, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
      [st.school_id, d.studentId, isParentOrStudent ? req.auth!.userId : (st.parent_user_id ?? null), d.leaveType, d.startDate, d.endDate, d.reason, d.letterBody]
    );
    const created = await queryRows<RowDataPacket>(
      `SELECT sl.*, st.full_name AS student_name, st.class_name, st.section FROM student_leaves sl JOIN students st ON st.id = sl.student_id WHERE sl.id = ?`,
      [res.insertId]
    );
    return reply.code(201).send({ leave: created[0] });
  });

  app.put('/api/v1/student-leaves/:id', { preHandler: requirePermission('students', 'view') }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const scope = studentScope(req.auth!);
    const parsed = z
      .object({
        leaveType: z.enum(['Sick', 'Casual', 'Family Event', 'Medical', 'Travel']).optional(),
        startDate: z.string().date().optional(),
        endDate: z.string().date().optional(),
        reason: z.string().min(3).max(255).optional(),
        letterBody: z.string().min(5).max(3000).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid update' });
    const rows = await queryRows<RowDataPacket>(
      `SELECT sl.*, st.parent_email FROM student_leaves sl JOIN students st ON st.id = sl.student_id WHERE sl.id = ? AND sl.school_id = st.school_id ${scope.sql} LIMIT 1`,
      [id, ...scope.params]
    );
    const row = rows[0];
    if (!row) return reply.code(404).send({ error: 'Leave request not found' });
    if (!isFamily(req.auth!) && !hasModulePermission(req.auth!, 'students', 'edit')) return reply.code(403).send({ error: 'Leave editing permission required' });
    const d = parsed.data;
    const updated = await execResult(
      `UPDATE student_leaves SET
         leave_type = COALESCE(?, leave_type),
         start_date = COALESCE(?, start_date),
         end_date = COALESCE(?, end_date),
         reason = COALESCE(?, reason),
         letter_body = COALESCE(?, letter_body)
       WHERE id = ? AND status = 'pending' AND COALESCE(?, start_date) <= COALESCE(?, end_date)`,
      [d.leaveType ?? null, d.startDate ?? null, d.endDate ?? null, d.reason ?? null, d.letterBody ?? null, id, d.startDate ?? null, d.endDate ?? null]
    );
    if (!updated.affectedRows) return reply.code(409).send({ error: 'Only pending requests with valid dates can be edited' });
    return reply.send({ success: true });
  });

  app.patch('/api/v1/student-leaves/:id/manage', { preHandler: requirePermission('students', 'manage') }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const parsed = z
      .object({
        status: z.enum(['pending', 'approved', 'rejected']),
        schoolRemarks: z.string().max(255).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid decision payload' });
    const existing = await queryRows<RowDataPacket>(`SELECT school_id FROM student_leaves WHERE id = ?`, [id]);
    if (!existing[0]) return reply.code(404).send({ error: 'Leave request not found' });
    if (req.auth!.userType !== 'super_admin' && existing[0].school_id !== req.auth!.schoolId) {
      return reply.code(403).send({ error: 'Forbidden' });
    }
    await execResult(
      `UPDATE student_leaves SET status = ?, school_remarks = COALESCE(?, school_remarks), reviewed_by = ? WHERE id = ?`,
      [parsed.data.status, parsed.data.schoolRemarks ?? null, req.auth!.userId, id]
    );
    return reply.send({ success: true, status: parsed.data.status });
  });

  app.delete('/api/v1/student-leaves/:id', { preHandler: requirePermission('students', 'view') }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const scope = studentScope(req.auth!);
    const rows = await queryRows<RowDataPacket>(
      `SELECT sl.*, st.parent_email FROM student_leaves sl JOIN students st ON st.id = sl.student_id WHERE sl.id = ? AND sl.school_id = st.school_id ${scope.sql} LIMIT 1`,
      [id, ...scope.params]
    );
    if (!rows[0]) return reply.code(404).send({ error: 'Not found' });
    if (!isFamily(req.auth!) && !hasModulePermission(req.auth!, 'students', 'delete')) return reply.code(403).send({ error: 'Leave deletion permission required' });
    const deleted = await execResult("DELETE FROM student_leaves WHERE id=? AND status='pending'", [id]);
    if (!deleted.affectedRows) return reply.code(409).send({ error: 'Only pending requests can be removed' });
    return reply.send({ deleted: true });
  });
}
