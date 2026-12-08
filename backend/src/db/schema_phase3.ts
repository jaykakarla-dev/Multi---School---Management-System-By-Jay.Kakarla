import { pool } from './pool.js';

const PHASE3_DDL: string[] = [
  `CREATE TABLE IF NOT EXISTS admissions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    application_no VARCHAR(48) NOT NULL UNIQUE,
    applicant_name VARCHAR(160) NOT NULL,
    parent_name VARCHAR(160) NOT NULL,
    parent_email VARCHAR(180) NOT NULL,
    parent_phone VARCHAR(40) NOT NULL,
    target_class VARCHAR(40) NOT NULL,
    previous_school VARCHAR(160) NULL,
    status ENUM('inquiry','under_review','approved','enrolled','rejected') NOT NULL DEFAULT 'inquiry',
    notes TEXT NULL,
    source ENUM('portal','demo_website','walk_in','import') NOT NULL DEFAULT 'portal',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_adm_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS students (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    admission_no VARCHAR(48) NOT NULL UNIQUE,
    full_name VARCHAR(160) NOT NULL,
    class_name VARCHAR(40) NOT NULL,
    section VARCHAR(16) NOT NULL DEFAULT 'A',
    roll_no VARCHAR(24) NOT NULL,
    gender ENUM('Female','Male','Other') NOT NULL DEFAULT 'Female',
    dob DATE NULL,
    parent_user_id INT NULL,
    parent_name VARCHAR(160) NOT NULL,
    parent_email VARCHAR(180) NOT NULL,
    parent_phone VARCHAR(40) NOT NULL,
    lifecycle_stage ENUM('admitted','active','promoted','alumni','transferred') NOT NULL DEFAULT 'active',
    biometric_uid VARCHAR(48) NULL,
    medical_notes_enc TEXT NULL,
    address TEXT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_stu_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
    CONSTRAINT fk_stu_parent FOREIGN KEY (parent_user_id) REFERENCES users(id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS fee_structures (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    code VARCHAR(48) NOT NULL UNIQUE,
    title VARCHAR(140) NOT NULL,
    class_name VARCHAR(40) NOT NULL,
    frequency ENUM('monthly','quarterly','annual','one_time') NOT NULL DEFAULT 'quarterly',
    amount DECIMAL(10,2) NOT NULL,
    late_fee_per_day DECIMAL(8,2) NOT NULL DEFAULT 25.00,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_fs_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS fee_invoices (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    student_id INT NOT NULL,
    fee_structure_id INT NULL,
    invoice_no VARCHAR(64) NOT NULL UNIQUE,
    title VARCHAR(160) NOT NULL,
    amount_due DECIMAL(10,2) NOT NULL,
    amount_paid DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    due_date DATE NOT NULL,
    status ENUM('unpaid','partial','paid','overdue','waived') NOT NULL DEFAULT 'unpaid',
    reminder_count INT NOT NULL DEFAULT 0,
    last_reminded_at DATETIME NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_fi_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
    CONSTRAINT fk_fi_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS fee_payments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    invoice_id INT NOT NULL,
    student_id INT NOT NULL,
    receipt_no VARCHAR(64) NOT NULL UNIQUE,
    amount DECIMAL(10,2) NOT NULL,
    payment_method ENUM('UPI','Card','Wallet','NetBanking','Cash','BankTransfer') NOT NULL DEFAULT 'UPI',
    gateway_ref VARCHAR(120) NOT NULL,
    payer_reference VARCHAR(120) NULL,
    status ENUM('success','pending','refunded') NOT NULL DEFAULT 'success',
    paid_by_user_id INT NULL,
    paid_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_fp_invoice FOREIGN KEY (invoice_id) REFERENCES fee_invoices(id) ON DELETE CASCADE,
    CONSTRAINT fk_fp_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS timetable_slots (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    class_name VARCHAR(40) NOT NULL,
    section VARCHAR(16) NOT NULL DEFAULT 'A',
    day_of_week ENUM('Monday','Tuesday','Wednesday','Thursday','Friday','Saturday') NOT NULL,
    period_time VARCHAR(40) NOT NULL,
    subject_name VARCHAR(100) NOT NULL,
    teacher_name VARCHAR(140) NOT NULL,
    room_no VARCHAR(40) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_tt_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS exams (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    exam_code VARCHAR(48) NOT NULL UNIQUE,
    title VARCHAR(160) NOT NULL,
    class_name VARCHAR(40) NOT NULL,
    subject_name VARCHAR(100) NOT NULL,
    exam_mode ENUM('offline','online') NOT NULL DEFAULT 'offline',
    exam_date DATE NOT NULL,
    max_marks INT NOT NULL DEFAULT 100,
    pass_marks INT NOT NULL DEFAULT 35,
    duration_minutes INT NOT NULL DEFAULT 60,
    questions_json LONGTEXT NULL,
    status ENUM('scheduled','live','completed','published') NOT NULL DEFAULT 'scheduled',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_exam_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS exam_marks (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    exam_id INT NOT NULL,
    student_id INT NOT NULL,
    marks_obtained DECIMAL(6,2) NOT NULL,
    grade VARCHAR(8) NOT NULL,
    remarks VARCHAR(255) NULL,
    answers_json LONGTEXT NULL,
    submitted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_exam_student (exam_id, student_id),
    CONSTRAINT fk_em_exam FOREIGN KEY (exam_id) REFERENCES exams(id) ON DELETE CASCADE,
    CONSTRAINT fk_em_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS certificates (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    student_id INT NOT NULL,
    certificate_no VARCHAR(64) NOT NULL UNIQUE,
    cert_type ENUM('TC','Bonafide','Character','Merit','Custom') NOT NULL DEFAULT 'Bonafide',
    title VARCHAR(160) NOT NULL,
    body_text TEXT NOT NULL,
    issued_by VARCHAR(140) NOT NULL,
    issue_date DATE NOT NULL,
    status ENUM('issued','revoked','draft') NOT NULL DEFAULT 'issued',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_cert_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
    CONSTRAINT fk_cert_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS notices (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    title VARCHAR(180) NOT NULL,
    body TEXT NOT NULL,
    audience ENUM('all','parents','staff','students','drivers') NOT NULL DEFAULT 'all',
    channel ENUM('in_app','email','sms','push','all_channels') NOT NULL DEFAULT 'all_channels',
    priority ENUM('normal','important','urgent') NOT NULL DEFAULT 'normal',
    published_by INT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_notice_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS chat_messages (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    thread_key VARCHAR(120) NOT NULL,
    sender_user_id INT NOT NULL,
    recipient_user_id INT NOT NULL,
    message_text TEXT NOT NULL,
    is_read TINYINT(1) NOT NULL DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_chat_thread (thread_key, created_at),
    CONSTRAINT fk_chat_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS communication_logs (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    channel ENUM('SMS','Email','Push','In-App') NOT NULL,
    recipient VARCHAR(180) NOT NULL,
    subject VARCHAR(200) NOT NULL,
    content TEXT NOT NULL,
    status ENUM('delivered','captured_dev','queued','failed') NOT NULL DEFAULT 'delivered',
    sent_by INT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_commlog_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
];

export async function ensurePhase3Schema(): Promise<void> {
  const conn = await pool.getConnection();
  try {
    for (const ddl of PHASE3_DDL) {
      await conn.query(ddl);
    }
  } finally {
    conn.release();
  }
}
