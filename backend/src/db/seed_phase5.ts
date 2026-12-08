import type { RowDataPacket } from 'mysql2/promise';
import { execResult, queryRows } from './pool.js';
import { ensurePhase5Schema } from './schema_phase5.js';

interface IdRow extends RowDataPacket {
  id: number;
}

const DEFAULT_REPORTS = [
  { code: 'RPT-STUDENTS-360', title: 'Student Lifecycle & Enrollment Master Report', domain: 'students', desc: 'Complete roster across Admitted, Active, Promoted & Alumni cohorts', vis: 'school' },
  { code: 'RPT-FEES-REVENUE', title: 'Fee Collection, UPI & Defaulters Report', domain: 'fees', desc: 'Paid vs pending fee receivables with UPI/Card/Wallet reconciliation', vis: 'school' },
  { code: 'RPT-EXAMS-RESULTS', title: 'Exam Marks, Grades & Merit Analytics Report', domain: 'exams', desc: 'Subject-wise scores, pass rates & online exam performance', vis: 'school' },
  { code: 'RPT-BIOMETRIC-ATT', title: 'Biometric Attendance & ZKTeco Sync Report', domain: 'attendance', desc: 'Daily attendance logs synced from ZKTeco ADMS terminals & mobile apps', vis: 'school' },
  { code: 'RPT-GPS-FLEET', title: 'Transport Routes & Live GPS Fleet Report', domain: 'gps', desc: 'Active vehicle coordinates, speeds, ETAs & route compliance', vis: 'school' },
  { code: 'RPT-HR-PAYROLL', title: 'HR Staff, Leaves & Monthly Payroll Register', domain: 'hr', desc: 'Gross pay, deductions, net salary & leave status summary', vis: 'school' },
  { code: 'RPT-INV-ASSETS', title: 'Inventory, Assets & Barcode Valuation Report', domain: 'inventory', desc: 'Stock levels, unit costs & barcode tagged campus assets', vis: 'school' },
  { code: 'RPT-LIBRARY-HOSTEL', title: 'Library Circulation & Hostel Occupancy Report', domain: 'library', desc: 'Book copies availability, active loans & hostel bed utilization', vis: 'school' },
  { code: 'RPT-COMM-SMTP', title: 'Parent Communication & Email SMTP Delivery Report', domain: 'communication', desc: 'Notices, SMS, Push & Email SMTP outbox audit status', vis: 'school' },
  { code: 'RPT-SECURITY-AUDIT', title: 'Multi-School Security, RBAC & Audit Trail Report', domain: 'security', desc: 'Encrypted backups, role access events & system security log', vis: 'super_admin' },
] as const;

export async function runPhase5Seed(): Promise<void> {
  await ensurePhase5Schema();
  const horizonRows = await queryRows<IdRow>(`SELECT id FROM schools WHERE code = 'HORIZON' LIMIT 1`);
  const horizonId = horizonRows[0]?.id ?? 1;

  for (const r of DEFAULT_REPORTS) {
    await execResult(
      `INSERT IGNORE INTO custom_reports (school_id, report_code, title, domain_key, description, visibility, is_system)
       VALUES (?, ?, ?, ?, ?, ?, 1)`,
      [horizonId, r.code, r.title, r.domain, r.desc, r.vis]
    );
  }
}
