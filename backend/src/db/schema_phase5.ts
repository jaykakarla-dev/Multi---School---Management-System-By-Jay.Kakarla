import { pool } from './pool.js';

export async function ensurePhase5Schema(): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS custom_reports (
      id INT AUTO_INCREMENT PRIMARY KEY,
      school_id INT NOT NULL,
      report_code VARCHAR(64) NOT NULL UNIQUE,
      title VARCHAR(180) NOT NULL,
      domain_key VARCHAR(64) NOT NULL,
      description VARCHAR(255) NULL,
      schedule_cron VARCHAR(64) NOT NULL DEFAULT 'Manual',
      visibility ENUM('school','super_admin','workspace_only','parents') NOT NULL DEFAULT 'school',
      columns_json LONGTEXT NULL,
      custom_rows_json LONGTEXT NULL,
      is_system TINYINT(1) NOT NULL DEFAULT 0,
      created_by INT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      CONSTRAINT fk_rep_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  await pool.query('ALTER TABLE custom_reports ADD COLUMN IF NOT EXISTS workspace_id INT NULL');
}
