import type { RowDataPacket } from 'mysql2/promise';
import { encryptAES256 } from '../security/crypto.js';
import { execResult, queryRows } from './pool.js';
import { ensurePhase3Schema } from './schema_phase3.js';

interface IdRow extends RowDataPacket {
  id: number;
}

export async function runPhase3Seed(): Promise<void> {
  await ensurePhase3Schema();

  const horizonRows = await queryRows<IdRow>(`SELECT id FROM schools WHERE code = 'HORIZON' LIMIT 1`);
  const oakRows = await queryRows<IdRow>(`SELECT id FROM schools WHERE code = 'OAKRIDGE' LIMIT 1`);
  const horizonId = horizonRows[0]?.id ?? 1;
  const oakridgeId = oakRows[0]?.id ?? horizonId;

  const parentRows = await queryRows<IdRow>(`SELECT id FROM users WHERE email = 'parent@horizon.local' LIMIT 1`);
  const parentId = parentRows[0]?.id ?? null;
  const teacherRows = await queryRows<IdRow>(`SELECT id FROM users WHERE email = 'rohan.teacher@horizon.local' LIMIT 1`);
  const teacherId = teacherRows[0]?.id ?? null;

  // Admissions
  await execResult(
    `INSERT IGNORE INTO admissions (school_id, application_no, applicant_name, parent_name, parent_email, parent_phone, target_class, previous_school, status, notes, source)
     VALUES
       (?, 'ADM-2026-001', 'Aarav Mehta', 'Sanjay Mehta', 'sanjay.mehta@example.edu', '+91-98200-77111', 'Grade 6', 'Sunrise Public School', 'approved', 'Merit scholarship interview cleared', 'portal'),
       (?, 'ADM-2026-002', 'Zoya Khan', 'Farhan Khan', 'farhan.khan@example.edu', '+91-98200-77222', 'Grade 4', 'Little Angels Academy', 'under_review', 'Campus tour completed via Demo School site', 'demo_website'),
       (?, 'ADM-2026-003', 'Vivaan Rao', 'Kavita Rao', 'kavita.rao@example.edu', '+91-98200-77333', 'Grade 9', 'Oakwood High', 'inquiry', 'Interested in Robotics & STEM lab', 'demo_website')`,
    [horizonId, horizonId, oakridgeId]
  );

  // Students
  await execResult(
    `INSERT IGNORE INTO students (school_id, admission_no, full_name, class_name, section, roll_no, gender, dob, parent_user_id, parent_name, parent_email, parent_phone, lifecycle_stage, biometric_uid, medical_notes_enc, address)
     VALUES
       (?, 'HIA-2026-101', 'Ananya Sharma', 'Grade 8', 'A', '8A-01', 'Female', '2013-05-14', ?, 'Priya Sharma (Parent)', 'parent@horizon.local', '+91-98201-40004', 'active', '101', ?, '402 Emerald Heights, Baner, Pune'),
       (?, 'HIA-2026-102', 'Kabir Malhotra', 'Grade 8', 'A', '8A-02', 'Male', '2013-08-22', NULL, 'Rajesh Malhotra', 'rajesh.m@example.edu', '+91-98201-55001', 'active', '102', ?, '18 Palm Grove, Wakad, Pune'),
       (?, 'HIA-2026-103', 'Diya Nair', 'Grade 10', 'B', '10B-04', 'Female', '2011-02-09', NULL, 'Suresh Nair', 'suresh.nair@example.edu', '+91-98201-55002', 'promoted', '103', ?, '77 Lotus Enclave, Aundh, Pune'),
       (?, 'HIA-2021-019', 'Riya Deshpande', 'Grade 12', 'A', '12A-11', 'Female', '2007-11-03', NULL, 'Anil Deshpande', 'anil.d@example.edu', '+91-98201-55003', 'alumni', '104', ?, '91 Scholar Lane, Kothrud, Pune'),
       (?, 'OAK-2026-201', 'Ishaan Verma', 'Grade 9', 'A', '9A-01', 'Male', '2012-07-19', NULL, 'Nitin Verma', 'nitin.v@example.edu', '+91-98450-88111', 'active', '201', ?, '12 Electronic City Phase 1, Bengaluru')`,
    [
      horizonId, parentId, encryptAES256('Blood Group: O+, No known allergies'),
      horizonId, encryptAES256('Blood Group: B+, Mild peanut sensitivity'),
      horizonId, encryptAES256('Blood Group: A+, Spectacles'),
      horizonId, encryptAES256('Blood Group: AB+, Cleared for athletics'),
      oakridgeId, encryptAES256('Blood Group: O-, Asthma inhaler kept in nurse bay'),
    ]
  );

  const stuRows = await queryRows<IdRow>(`SELECT id FROM students WHERE admission_no = 'HIA-2026-101' LIMIT 1`);
  const stu2Rows = await queryRows<IdRow>(`SELECT id FROM students WHERE admission_no = 'HIA-2026-102' LIMIT 1`);
  const stu3Rows = await queryRows<IdRow>(`SELECT id FROM students WHERE admission_no = 'HIA-2026-103' LIMIT 1`);
  const ananyaId = stuRows[0]?.id ?? 1;
  const kabirId = stu2Rows[0]?.id ?? ananyaId;
  const diyaId = stu3Rows[0]?.id ?? ananyaId;

  // Fee Structures
  await execResult(
    `INSERT IGNORE INTO fee_structures (school_id, code, title, class_name, frequency, amount, late_fee_per_day)
     VALUES
       (?, 'FEE-G8-QTR', 'Grade 8 Tuition & STEM Lab (Quarterly)', 'Grade 8', 'quarterly', 18500.00, 50.00),
       (?, 'FEE-G10-QTR', 'Grade 10 Board Prep & Tuition (Quarterly)', 'Grade 10', 'quarterly', 22500.00, 50.00),
       (?, 'FEE-TRN-QTR', 'Campus GPS Bus Transport (Quarterly)', 'All', 'quarterly', 4500.00, 20.00)`,
    [horizonId, horizonId, horizonId]
  );

  // Fee Invoices
  await execResult(
    `INSERT IGNORE INTO fee_invoices (school_id, student_id, invoice_no, title, amount_due, amount_paid, due_date, status)
     VALUES
       (?, ?, 'INV-HIA-2026-001', 'Q3 Tuition & STEM Lab Fee - Ananya Sharma', 18500.00, 18500.00, '2026-10-15', 'paid'),
       (?, ?, 'INV-HIA-2026-002', 'Q4 Tuition & Campus Bus Fee - Ananya Sharma', 23000.00, 0.00, '2026-12-20', 'unpaid'),
       (?, ?, 'INV-HIA-2026-003', 'Q4 Tuition & STEM Lab Fee - Kabir Malhotra', 18500.00, 8500.00, '2026-12-10', 'partial'),
       (?, ?, 'INV-HIA-2026-004', 'Q4 Board Prep Fee - Diya Nair', 22500.00, 0.00, '2026-11-30', 'overdue')`,
    [horizonId, ananyaId, horizonId, ananyaId, horizonId, kabirId, horizonId, diyaId]
  );

  const paidInv = await queryRows<IdRow>(`SELECT id FROM fee_invoices WHERE invoice_no = 'INV-HIA-2026-001' LIMIT 1`);
  if (paidInv[0]) {
    await execResult(
      `INSERT IGNORE INTO fee_payments (school_id, invoice_id, student_id, receipt_no, amount, payment_method, gateway_ref, payer_reference, status, paid_by_user_id)
       VALUES (?, ?, ?, 'RCPT-2026-9001', 18500.00, 'UPI', 'UPI-TXN-884920112', 'priya.sharma@okaxis', 'success', ?)`,
      [horizonId, paidInv[0].id, ananyaId, parentId]
    );
  }

  // Timetable
  const existingTt = await queryRows<IdRow>(`SELECT id FROM timetable_slots WHERE school_id = ? LIMIT 1`, [horizonId]);
  if (!existingTt[0]) {
    await execResult(
      `INSERT INTO timetable_slots (school_id, class_name, section, day_of_week, period_time, subject_name, teacher_name, room_no)
       VALUES
         (?, 'Grade 8', 'A', 'Monday', '08:30 - 09:20', 'Mathematics & AI Logic', 'Prof. Rohan Verma', 'STEM-201'),
         (?, 'Grade 8', 'A', 'Monday', '09:30 - 10:20', 'Physics & Robotics', 'Dr. Meera Deshmukh', 'LAB-02'),
         (?, 'Grade 8', 'A', 'Tuesday', '08:30 - 09:20', 'Computer Science (Python & TS)', 'Prof. Rohan Verma', 'COMP-101'),
         (?, 'Grade 8', 'A', 'Wednesday', '10:30 - 11:20', 'English Literature', 'Ms. Kavita Iyer', 'ROOM-108')`,
      [horizonId, horizonId, horizonId, horizonId]
    );
  }

  // Exams (1 offline + 1 interactive online exam!)
  const sampleQuestions = JSON.stringify([
    { id: 'q1', question: 'Which encryption algorithm protects sensitive ERP records at rest?', options: ['MD5', 'AES-256-GCM', 'ROT13', 'Base64'], correctIndex: 1, marks: 10 },
    { id: 'q2', question: 'What protocol do ZKTeco biometric terminals use for cloud push sync?', options: ['ADMS / iClock', 'FTP', 'POP3', 'Telnet'], correctIndex: 0, marks: 10 },
    { id: 'q3', question: 'What is 15 x 12?', options: ['160', '180', '190', '200'], correctIndex: 1, marks: 10 },
  ]);

  await execResult(
    `INSERT IGNORE INTO exams (school_id, exam_code, title, class_name, subject_name, exam_mode, exam_date, max_marks, pass_marks, duration_minutes, questions_json, status)
     VALUES
       (?, 'EXM-2026-TERM1-MATH', 'Mid-Term Mathematics Examination', 'Grade 8', 'Mathematics', 'offline', '2026-10-25', 100, 35, 120, NULL, 'published'),
       (?, 'EXM-2026-ONLINE-STEM', 'Online STEM & Coding Assessment', 'Grade 8', 'Computer Science', 'online', '2026-12-15', 30, 12, 30, ?, 'live')`,
    [horizonId, horizonId, sampleQuestions]
  );

  const mathExam = await queryRows<IdRow>(`SELECT id FROM exams WHERE exam_code = 'EXM-2026-TERM1-MATH' LIMIT 1`);
  if (mathExam[0]) {
    await execResult(
      `INSERT IGNORE INTO exam_marks (school_id, exam_id, student_id, marks_obtained, grade, remarks)
       VALUES
         (?, ?, ?, 94.00, 'A+', 'Exceptional analytical accuracy'),
         (?, ?, ?, 81.50, 'A', 'Strong problem solving')`,
      [horizonId, mathExam[0].id, ananyaId, horizonId, mathExam[0].id, kabirId]
    );
  }

  // Certificates
  await execResult(
    `INSERT IGNORE INTO certificates (school_id, student_id, certificate_no, cert_type, title, body_text, issued_by, issue_date, status)
     VALUES
       (?, ?, 'CERT-HIA-2026-001', 'Bonafide', 'Bonafide Student Certificate', 'This is to certify that Ananya Sharma (Admission No: HIA-2026-101) is a bonafide student of Grade 8-A at Horizon International Academy for the academic year 2026-27.', 'Dr. Meera Deshmukh (Principal)', '2026-11-01', 'issued'),
       (?, ?, 'CERT-HIA-2026-002', 'Merit', 'STEM Innovation Merit Award', 'Awarded to Kabir Malhotra for securing 1st place in the Inter-School Robotics & Coding Challenge 2026.', 'Dr. Meera Deshmukh (Principal)', '2026-11-15', 'issued')`,
    [horizonId, ananyaId, horizonId, kabirId]
  );

  // Notices & Chat
  const existingNotice = await queryRows<IdRow>(`SELECT id FROM notices WHERE school_id = ? LIMIT 1`, [horizonId]);
  if (!existingNotice[0]) {
    await execResult(
      `INSERT INTO notices (school_id, title, body, audience, channel, priority)
       VALUES
         (?, 'Annual Robotics Expo & Science Carnival 2026', 'Parents are warmly invited to the Main Campus Auditorium & STEM Quad this Saturday 10:00 AM - 2:00 PM.', 'all', 'all_channels', 'important'),
         (?, 'Q4 Fee Payment & Online UPI Window Open', 'Pay tuition and bus fees seamlessly via UPI, Card, or Wallet inside the Parent Portal with instant receipt download.', 'parents', 'email', 'normal')`,
      [horizonId, horizonId]
    );
  }

  if (parentId && teacherId) {
    const existingChat = await queryRows<IdRow>(`SELECT id FROM chat_messages WHERE school_id = ? LIMIT 1`, [horizonId]);
    if (!existingChat[0]) {
      const threadKey = `school:${horizonId}:u:${Math.min(parentId, teacherId)}:${Math.max(parentId, teacherId)}`;
      await execResult(
        `INSERT INTO chat_messages (school_id, thread_key, sender_user_id, recipient_user_id, message_text, is_read)
         VALUES
           (?, ?, ?, ?, 'Hello Prof. Rohan! How is Ananya performing in the Python & Robotics lab this week?', 1),
           (?, ?, ?, ?, 'Hello Ms. Priya! Ananya scored 94% in Math and led her robotics squad cleanly. Keep encouraging her!', 0)`,
        [horizonId, threadKey, parentId, teacherId, horizonId, threadKey, teacherId, parentId]
      );
    }
  }
}
