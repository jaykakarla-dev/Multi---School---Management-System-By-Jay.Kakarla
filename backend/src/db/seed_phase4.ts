import type { RowDataPacket } from 'mysql2/promise';
import { execResult, queryRows } from './pool.js';
import { ensurePhase4Schema } from './schema_phase4.js';

interface IdRow extends RowDataPacket {
  id: number;
}

export async function runPhase4Seed(): Promise<void> {
  await ensurePhase4Schema();

  const horizonRows = await queryRows<IdRow>(`SELECT id FROM schools WHERE code = 'HORIZON' LIMIT 1`);
  const horizonId = horizonRows[0]?.id ?? 1;

  const driverRows = await queryRows<IdRow>(`SELECT id FROM users WHERE email = 'driver@horizon.local' LIMIT 1`);
  const driverId = driverRows[0]?.id ?? null;
  const teacherRows = await queryRows<IdRow>(`SELECT id FROM users WHERE email = 'rohan.teacher@horizon.local' LIMIT 1`);
  const teacherId = teacherRows[0]?.id ?? null;
  const stuRows = await queryRows<IdRow>(`SELECT id FROM students WHERE admission_no = 'HIA-2026-101' LIMIT 1`);
  const ananyaId = stuRows[0]?.id ?? 1;

  const today = new Date().toISOString().slice(0, 10);

  // Attendance records
  await execResult(
    `INSERT IGNORE INTO attendance_records (school_id, person_type, person_id, person_name, attendance_date, status, source, device_code, check_in_time)
     VALUES
       (?, 'student', ?, 'Ananya Sharma', ?, 'present', 'biometric_adms', 'ZK-GATE-MAIN-01', '08:12:00'),
       (?, 'staff', 2, 'Dr. Meera Deshmukh', ?, 'present', 'biometric_adms', 'ZK-STAFF-BLK-02', '07:55:00'),
       (?, 'staff', 3, 'Prof. Rohan Verma', ?, 'present', 'biometric_adms', 'ZK-STAFF-BLK-02', '08:02:00')`,
    [horizonId, ananyaId, today, horizonId, today, horizonId, today]
  );

  // Biometric logs
  const existingBio = await queryRows<IdRow>(`SELECT id FROM biometric_logs WHERE school_id = ? LIMIT 1`, [horizonId]);
  if (!existingBio[0]) {
    await execResult(
      `INSERT INTO biometric_logs (school_id, device_code, serial_number, biometric_uid, person_name, punch_time, verify_mode, punch_state, synced_mode)
       VALUES
         (?, 'ZK-GATE-MAIN-01', 'DEMO-TERMINAL-1', '101', 'Ananya Sharma', NOW(), 'Face + Fingerprint', 'Check-In', 'adms_push'),
         (?, 'ZK-STAFF-BLK-02', 'DEMO-TERMINAL-2', 'EMP-001', 'Prof. Rohan Verma', NOW(), 'Fingerprint', 'Check-In', 'exe_agent')`,
      [horizonId, horizonId]
    );
  }

  // Transport routes & Live GPS telemetry
  const stopsNorth = JSON.stringify(['Knowledge Park Gate', 'Baner High Street', 'Balewadi Phata', 'Aundh Chowk', 'Horizon Campus']);
  const stopsSouth = JSON.stringify(['Kothrud Stand', 'Karve Nagar', 'Warje Junction', 'Bavdhan', 'Horizon Campus']);

  await execResult(
    `INSERT IGNORE INTO transport_routes (school_id, route_code, route_name, stops_json, vehicle_number, driver_user_id, driver_name, driver_phone, gps_device_code, status)
     VALUES
       (?, 'RT-NORTH-01', 'North Express (Baner - Aundh)', ?, 'MH-12-SC-1001', ?, 'Vikram Singh', '+91-98201-50005', 'GPS-BUS-01', 'in_transit'),
       (?, 'RT-SOUTH-02', 'South Express (Kothrud - Bavdhan)', ?, 'MH-12-SC-1002', NULL, 'Ramesh Yadav', '+91-98201-50009', 'GPS-BUS-02', 'active')`,
    [horizonId, stopsNorth, driverId, horizonId, stopsSouth]
  );

  const existingGps = await queryRows<IdRow>(`SELECT id FROM gps_telemetry WHERE school_id = ? LIMIT 1`, [horizonId]);
  if (!existingGps[0]) {
    await execResult(
      `INSERT INTO gps_telemetry (school_id, route_id, device_code, vehicle_number, driver_name, latitude, longitude, speed_kmh, heading_deg, trip_status, next_stop, eta_minutes)
       VALUES
         (?, 1, 'GPS-BUS-01', 'MH-12-SC-1001', 'Vikram Singh', 18.564210, 73.776850, 38.5, 115, 'en_route', 'Balewadi Phata', 6),
         (?, 2, 'GPS-BUS-02', 'MH-12-SC-1002', 'Ramesh Yadav', 18.507410, 73.807720, 29.0, 45, 'en_route', 'Bavdhan Plaza', 9)`,
      [horizonId, horizonId]
    );
  }

  // HR Employees, Leaves & Payroll
  await execResult(
    `INSERT IGNORE INTO hr_employees (school_id, user_id, emp_code, full_name, department, designation, biometric_uid, basic_salary, allowances, deductions, joining_date, status)
     VALUES
       (?, ?, 'EMP-HIA-001', 'Prof. Rohan Verma', 'STEM & Computer Science', 'HOD Computer Science', 'EMP-001', 68000.00, 14000.00, 4200.00, '2022-06-01', 'active'),
       (?, NULL, 'EMP-HIA-002', 'Neha Joshi', 'Accounts & Bursar', 'Finance Lead', 'EMP-002', 55000.00, 11000.00, 3100.00, '2023-01-15', 'active')`,
    [horizonId, teacherId, horizonId]
  );

  const empRows = await queryRows<IdRow>(`SELECT id FROM hr_employees WHERE emp_code = 'EMP-HIA-001' LIMIT 1`);
  if (empRows[0]) {
    const existingLeave = await queryRows<IdRow>(`SELECT id FROM hr_leaves WHERE employee_id = ? LIMIT 1`, [empRows[0].id]);
    if (!existingLeave[0]) {
      await execResult(
        `INSERT INTO hr_leaves (school_id, employee_id, leave_type, start_date, end_date, reason, status)
         VALUES (?, ?, 'Duty', '2026-12-18', '2026-12-19', 'Representing Horizon Robotics Team at National STEM Olympiad', 'pending')`,
        [horizonId, empRows[0].id]
      );
    }
    await execResult(
      `INSERT IGNORE INTO hr_payroll (school_id, employee_id, pay_month, gross_salary, deductions, net_salary, status, paid_at)
       VALUES (?, ?, '2026-11', 82000.00, 4200.00, 77800.00, 'paid', NOW())`,
      [horizonId, empRows[0].id]
    );
  }

  // Inventory & Assets w/ Barcode
  await execResult(
    `INSERT IGNORE INTO inventory_items (school_id, item_code, barcode, name, category, quantity, min_stock, unit_cost, location, condition_status)
     VALUES
       (?, 'AST-IT-001', '8901001000011', 'Interactive 4K Smartboard Panel 75"', 'IT & Smartboard', 18, 5, 115000.00, 'Academic Block A', 'good'),
       (?, 'AST-PLY-002', '8901001000028', 'FIFA Certified Turf Football Goal & Net Kit', 'Sports & Playground', 6, 2, 24000.00, 'North Adventure Playground', 'good'),
       (?, 'AST-LAB-003', '8901001000035', 'Arduino & AI Robotics Starter Kits', 'Science Lab', 45, 10, 4800.00, 'STEM Robotics Lab', 'good')`,
    [horizonId, horizonId, horizonId]
  );

  // Library Books
  await execResult(
    `INSERT IGNORE INTO library_books (school_id, isbn, title, author, category, total_copies, available_copies, shelf_location)
     VALUES
       (?, '978-0134685991', 'Effective Java (3rd Edition)', 'Joshua Bloch', 'Computer Science', 8, 7, 'CS-B2'),
       (?, '978-1492056355', 'Fluent Python', 'Luciano Ramalho', 'Programming & AI', 10, 9, 'CS-A1'),
       (?, '978-0307465351', 'The Lean Startup', 'Eric Ries', 'Entrepreneurship', 5, 5, 'MG-C4')`,
    [horizonId, horizonId, horizonId]
  );

  // Hostel Rooms
  await execResult(
    `INSERT IGNORE INTO hostel_rooms (school_id, building_name, room_no, room_type, capacity, occupied, annual_fee, warden_name, status)
     VALUES
       (?, 'Tagore Scholars Residence', 'T-201', 'AC Twin', 2, 1, 65000.00, 'Mr. Rajesh Kulkarni', 'available'),
       (?, 'Kalpana Girls Hostel', 'K-104', 'AC Twin', 2, 1, 65000.00, 'Mrs. Sunita Nair', 'available')`,
    [horizonId, horizonId]
  );

  // LMS & Online Classes
  const existingLms = await queryRows<IdRow>(`SELECT id FROM lms_materials WHERE school_id = ? LIMIT 1`, [horizonId]);
  if (!existingLms[0]) {
    await execResult(
      `INSERT INTO lms_materials (school_id, class_name, subject_name, title, material_type, resource_url, due_date, instructor_name, description)
       VALUES
         (?, 'Grade 8', 'Computer Science', 'Python AI & FastAPI Microservices Lab Guide', 'PDF Notes', 'https://cdn.multischoolerp.local/lms/python-ai-guide.pdf', NULL, 'Prof. Rohan Verma', 'Step-by-step hands-on worksheet for building student analytics APIs.'),
         (?, 'Grade 8', 'Mathematics', 'Live Doubt-Clearing Session: Quadratic Equations', 'Live Class', 'https://meet.multischoolerp.local/grade8-math-live', '2026-12-12', 'Prof. Rohan Verma', 'Interactive virtual whiteboard class with live quiz polls.'),
         (?, 'Grade 8', 'Physics & Robotics', 'Weekend Assignment: Ultrasonic Sensor Rover Design', 'Assignment', 'https://cdn.multischoolerp.local/lms/rover-assignment.pdf', '2026-12-18', 'Dr. Meera Deshmukh', 'Submit circuit diagram & Python microcontroller logic.')`,
      [horizonId, horizonId, horizonId]
    );
  }
}
