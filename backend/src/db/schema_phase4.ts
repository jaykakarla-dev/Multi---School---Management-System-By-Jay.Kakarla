import { pool } from './pool.js';

const PHASE4_DDL: string[] = [
  `CREATE TABLE IF NOT EXISTS attendance_records (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    person_type ENUM('student','staff') NOT NULL DEFAULT 'student',
    person_id INT NOT NULL,
    person_name VARCHAR(160) NOT NULL,
    attendance_date DATE NOT NULL,
    status ENUM('present','absent','late','half_day','excused') NOT NULL DEFAULT 'present',
    source ENUM('manual','biometric_adms','mobile_app') NOT NULL DEFAULT 'manual',
    device_code VARCHAR(64) NULL,
    check_in_time TIME NULL,
    check_out_time TIME NULL,
    remarks VARCHAR(255) NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_att_person_date (school_id, person_type, person_id, attendance_date),
    CONSTRAINT fk_att_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS biometric_logs (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    device_code VARCHAR(64) NOT NULL,
    serial_number VARCHAR(100) NOT NULL,
    biometric_uid VARCHAR(48) NOT NULL,
    person_name VARCHAR(160) NULL,
    punch_time DATETIME NOT NULL,
    verify_mode VARCHAR(32) NOT NULL DEFAULT 'Fingerprint',
    punch_state VARCHAR(24) NOT NULL DEFAULT 'Check-In',
    raw_payload VARCHAR(255) NULL,
    synced_mode ENUM('adms_push','exe_agent','offline_replay') NOT NULL DEFAULT 'adms_push',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_bio_school_time (school_id, punch_time),
    CONSTRAINT fk_bio_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS transport_routes (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    route_code VARCHAR(48) NOT NULL UNIQUE,
    route_name VARCHAR(140) NOT NULL,
    stops_json LONGTEXT NOT NULL,
    vehicle_number VARCHAR(64) NOT NULL,
    driver_user_id INT NULL,
    driver_name VARCHAR(140) NOT NULL,
    driver_phone VARCHAR(40) NOT NULL,
    gps_device_code VARCHAR(64) NULL,
    status ENUM('active','in_transit','completed','maintenance') NOT NULL DEFAULT 'active',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_tr_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS gps_telemetry (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    route_id INT NULL,
    device_code VARCHAR(64) NOT NULL,
    vehicle_number VARCHAR(64) NOT NULL,
    driver_name VARCHAR(140) NULL,
    latitude DECIMAL(10,6) NOT NULL,
    longitude DECIMAL(10,6) NOT NULL,
    speed_kmh DECIMAL(6,2) NOT NULL DEFAULT 0.00,
    heading_deg INT NOT NULL DEFAULT 0,
    trip_status ENUM('en_route','stopped','idle','sos_alert') NOT NULL DEFAULT 'en_route',
    next_stop VARCHAR(140) NULL,
    eta_minutes INT NULL DEFAULT NULL,
    recorded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_gps_device_time (device_code, recorded_at),
    CONSTRAINT fk_gps_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS hr_employees (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    user_id INT NULL,
    emp_code VARCHAR(48) NOT NULL UNIQUE,
    full_name VARCHAR(160) NOT NULL,
    department VARCHAR(120) NOT NULL,
    designation VARCHAR(120) NOT NULL,
    biometric_uid VARCHAR(48) NULL,
    basic_salary DECIMAL(10,2) NOT NULL DEFAULT 45000.00,
    allowances DECIMAL(10,2) NOT NULL DEFAULT 8000.00,
    deductions DECIMAL(10,2) NOT NULL DEFAULT 2500.00,
    joining_date DATE NOT NULL,
    status ENUM('active','on_leave','resigned') NOT NULL DEFAULT 'active',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_hr_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS hr_leaves (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    employee_id INT NOT NULL,
    leave_type ENUM('Casual','Sick','Earned','Maternity','Duty') NOT NULL DEFAULT 'Casual',
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    reason VARCHAR(255) NOT NULL,
    status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
    reviewed_by INT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_hl_emp FOREIGN KEY (employee_id) REFERENCES hr_employees(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS hr_payroll (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    employee_id INT NOT NULL,
    pay_month VARCHAR(20) NOT NULL,
    gross_salary DECIMAL(10,2) NOT NULL,
    deductions DECIMAL(10,2) NOT NULL,
    net_salary DECIMAL(10,2) NOT NULL,
    status ENUM('draft','processed','paid') NOT NULL DEFAULT 'paid',
    paid_at DATETIME NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_emp_month (employee_id, pay_month),
    CONSTRAINT fk_hp_emp FOREIGN KEY (employee_id) REFERENCES hr_employees(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS inventory_items (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    item_code VARCHAR(48) NOT NULL UNIQUE,
    barcode VARCHAR(64) NOT NULL UNIQUE,
    name VARCHAR(160) NOT NULL,
    category ENUM('IT & Smartboard','Science Lab','Sports & Playground','Furniture','Library Asset','Maintenance') NOT NULL DEFAULT 'IT & Smartboard',
    quantity INT NOT NULL DEFAULT 1,
    min_stock INT NOT NULL DEFAULT 2,
    unit_cost DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    location VARCHAR(140) NOT NULL,
    condition_status ENUM('good','maintenance_due','under_repair','retired') NOT NULL DEFAULT 'good',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_inv_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS library_books (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    isbn VARCHAR(48) NOT NULL UNIQUE,
    title VARCHAR(180) NOT NULL,
    author VARCHAR(140) NOT NULL,
    category VARCHAR(80) NOT NULL,
    total_copies INT NOT NULL DEFAULT 5,
    available_copies INT NOT NULL DEFAULT 5,
    shelf_location VARCHAR(64) NOT NULL DEFAULT 'A-101',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_lib_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS library_issues (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    book_id INT NOT NULL,
    borrower_name VARCHAR(160) NOT NULL,
    borrower_ref VARCHAR(64) NOT NULL,
    issue_date DATE NOT NULL,
    due_date DATE NOT NULL,
    return_date DATE NULL,
    fine_amount DECIMAL(8,2) NOT NULL DEFAULT 0.00,
    status ENUM('issued','returned','overdue') NOT NULL DEFAULT 'issued',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_li_book FOREIGN KEY (book_id) REFERENCES library_books(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS hostel_rooms (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    building_name VARCHAR(120) NOT NULL,
    room_no VARCHAR(32) NOT NULL,
    room_type ENUM('AC Twin','Standard Quad','Dormitory') NOT NULL DEFAULT 'AC Twin',
    capacity INT NOT NULL DEFAULT 4,
    occupied INT NOT NULL DEFAULT 0,
    annual_fee DECIMAL(10,2) NOT NULL DEFAULT 48000.00,
    warden_name VARCHAR(140) NOT NULL,
    status ENUM('available','full','maintenance') NOT NULL DEFAULT 'available',
    UNIQUE KEY uq_hostel_room (school_id, building_name, room_no),
    CONSTRAINT fk_hr_room_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS hostel_allotments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    room_id INT NOT NULL,
    student_id INT NOT NULL,
    bed_code VARCHAR(24) NOT NULL,
    fee_status ENUM('paid','pending') NOT NULL DEFAULT 'paid',
    allotted_date DATE NOT NULL,
    status ENUM('active','vacated') NOT NULL DEFAULT 'active',
    CONSTRAINT fk_ha_room FOREIGN KEY (room_id) REFERENCES hostel_rooms(id) ON DELETE CASCADE,
    CONSTRAINT fk_ha_stu FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS lms_materials (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    class_name VARCHAR(40) NOT NULL,
    subject_name VARCHAR(100) NOT NULL,
    title VARCHAR(180) NOT NULL,
    material_type ENUM('PDF Notes','Video Lecture','Assignment','Live Class') NOT NULL DEFAULT 'PDF Notes',
    resource_url VARCHAR(255) NOT NULL,
    due_date DATE NULL,
    instructor_name VARCHAR(140) NOT NULL,
    description TEXT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_lms_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
];

export async function ensurePhase4Schema(): Promise<void> {
  const conn = await pool.getConnection();
  try {
    for (const ddl of PHASE4_DDL) {
      await conn.query(ddl);
    }
    const [legacy] = await conn.query("SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='gps_telemetry' AND COLUMN_NAME='eta_minutes' AND IS_NULLABLE='NO'");
    if (Array.isArray(legacy) && legacy.length) await conn.query("ALTER TABLE gps_telemetry MODIFY eta_minutes INT NULL DEFAULT NULL");
  } finally {
    conn.release();
  }
}
