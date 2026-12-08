import { pool } from './pool.js';
import { ensurePhase3Schema } from './schema_phase3.js';
import { ensurePhase4Schema } from './schema_phase4.js';
import { ensurePhase5Schema } from './schema_phase5.js';
import { ensureSecurityLicensingSchema } from './schema_security_licensing.js';
import { ensureWebsitesSchema } from './schema_websites.js';

const DDL_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS subscription_plans (
    id INT AUTO_INCREMENT PRIMARY KEY,
    code VARCHAR(40) NOT NULL UNIQUE,
    name VARCHAR(120) NOT NULL,
    price_monthly DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    price_yearly DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    max_students INT NOT NULL DEFAULT 1000,
    max_staff INT NOT NULL DEFAULT 150,
    features_json LONGTEXT NOT NULL,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS schools (
    id INT AUTO_INCREMENT PRIMARY KEY,
    code VARCHAR(32) NOT NULL UNIQUE,
    name VARCHAR(180) NOT NULL,
    slug VARCHAR(120) NOT NULL UNIQUE,
    domain VARCHAR(180) NULL,
    email VARCHAR(180) NOT NULL,
    phone VARCHAR(40) NOT NULL,
    address TEXT NULL,
    subscription_plan_id INT NULL,
    status ENUM('active','trial','suspended','archived') NOT NULL DEFAULT 'active',
    theme_color VARCHAR(20) NOT NULL DEFAULT '#1E3A8A',
    language VARCHAR(16) NOT NULL DEFAULT 'en',
    rtl_enabled TINYINT(1) NOT NULL DEFAULT 0,
    max_students INT NOT NULL DEFAULT 2500,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_school_plan FOREIGN KEY (subscription_plan_id) REFERENCES subscription_plans(id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `ALTER TABLE schools ADD COLUMN IF NOT EXISTS subscription_ends_on DATE NULL`,

  `CREATE TABLE IF NOT EXISTS saas_invoices (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    plan_id INT NULL,
    invoice_number VARCHAR(64) NOT NULL UNIQUE,
    amount DECIMAL(10,2) NOT NULL,
    currency VARCHAR(10) NOT NULL DEFAULT 'INR',
    status ENUM('paid','pending','overdue','cancelled') NOT NULL DEFAULT 'pending',
    due_date DATE NOT NULL,
    paid_at DATETIME NULL,
    notes VARCHAR(255) NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_saas_inv_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
    CONSTRAINT fk_saas_inv_plan FOREIGN KEY (plan_id) REFERENCES subscription_plans(id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS workspaces (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NULL,
    slug VARCHAR(64) NOT NULL,
    name VARCHAR(140) NOT NULL,
    category ENUM('platform','academic','finance','operations','communication','portal') NOT NULL DEFAULT 'operations',
    icon VARCHAR(64) NOT NULL DEFAULT 'LayoutGrid',
    description VARCHAR(255) NULL,
    sort_order INT NOT NULL DEFAULT 0,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_workspace_school_slug (school_id, slug),
    CONSTRAINT fk_workspace_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS roles (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NULL,
    workspace_id INT NULL,
    slug VARCHAR(64) NOT NULL,
    name VARCHAR(120) NOT NULL,
    description VARCHAR(255) NULL,
    is_system TINYINT(1) NOT NULL DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_role_school_slug (school_id, slug),
    CONSTRAINT fk_role_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
    CONSTRAINT fk_role_workspace FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS role_permissions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    role_id INT NOT NULL,
    module_key VARCHAR(64) NOT NULL,
    can_create TINYINT(1) NOT NULL DEFAULT 0,
    can_view TINYINT(1) NOT NULL DEFAULT 0,
    can_edit TINYINT(1) NOT NULL DEFAULT 0,
    can_manage TINYINT(1) NOT NULL DEFAULT 0,
    can_delete TINYINT(1) NOT NULL DEFAULT 0,
    can_import TINYINT(1) NOT NULL DEFAULT 0,
    can_export TINYINT(1) NOT NULL DEFAULT 0,
    can_print TINYINT(1) NOT NULL DEFAULT 0,
    UNIQUE KEY uq_role_module (role_id, module_key),
    CONSTRAINT fk_perm_role FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NULL,
    user_type ENUM('super_admin','school_admin','staff','teacher','parent','student','driver') NOT NULL DEFAULT 'staff',
    full_name VARCHAR(160) NOT NULL,
    email VARCHAR(180) NOT NULL UNIQUE,
    phone VARCHAR(40) NULL,
    password_hash VARCHAR(255) NOT NULL,
    avatar_url VARCHAR(255) NULL,
    department VARCHAR(120) NULL,
    designation VARCHAR(120) NULL,
    preferred_language VARCHAR(16) NOT NULL DEFAULT 'en',
    rtl_mode TINYINT(1) NOT NULL DEFAULT 0,
    status ENUM('active','inactive','suspended') NOT NULL DEFAULT 'active',
    gov_id_enc TEXT NULL,
    emergency_contact_enc TEXT NULL,
    last_login_at DATETIME NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_user_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS profile_photos (
    user_id INT PRIMARY KEY, image_bytes MEDIUMBLOB NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS artifact_access (
    artifact VARCHAR(40) PRIMARY KEY, restricted BOOLEAN NOT NULL DEFAULT FALSE
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS agent_school_keys (
    school_id INT PRIMARY KEY, key_hash CHAR(64) UNIQUE NOT NULL,
    FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS user_workspaces (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    school_id INT NULL,
    workspace_id INT NOT NULL,
    role_id INT NOT NULL,
    is_default TINYINT(1) NOT NULL DEFAULT 0,
    status ENUM('active','revoked') NOT NULL DEFAULT 'active',
    assigned_by INT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_user_workspace (user_id, workspace_id),
    CONSTRAINT fk_uw_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_uw_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
    CONSTRAINT fk_uw_workspace FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE,
    CONSTRAINT fk_uw_role FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS refresh_tokens (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    token_hash VARCHAR(128) NOT NULL UNIQUE,
    expires_at DATETIME NOT NULL,
    revoked_at DATETIME NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_rt_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS smtp_configs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NULL,
    host VARCHAR(180) NOT NULL,
    port INT NOT NULL DEFAULT 587,
    secure TINYINT(1) NOT NULL DEFAULT 0,
    username VARCHAR(180) NOT NULL,
    password_enc TEXT NOT NULL,
    from_name VARCHAR(160) NOT NULL,
    from_email VARCHAR(180) NOT NULL,
    use_dev_outbox TINYINT(1) NOT NULL DEFAULT 1,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    last_tested_at DATETIME NULL,
    last_test_status VARCHAR(255) NULL,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_smtp_school (school_id),
    CONSTRAINT fk_smtp_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS email_outbox (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NULL,
    to_email VARCHAR(255) NOT NULL,
    subject VARCHAR(255) NOT NULL,
    body_html LONGTEXT NOT NULL,
    body_text LONGTEXT NULL,
    status ENUM('queued','sent','captured_dev','failed') NOT NULL DEFAULT 'queued',
    transport_mode VARCHAR(40) NOT NULL DEFAULT 'dev_outbox',
    error_message TEXT NULL,
    sent_by INT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_outbox_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS device_registry (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    device_type ENUM('biometric','gps') NOT NULL,
    device_code VARCHAR(64) NOT NULL UNIQUE,
    serial_or_imei VARCHAR(100) NOT NULL,
    name VARCHAR(140) NOT NULL,
    vendor VARCHAR(80) NOT NULL,
    protocol VARCHAR(40) NOT NULL,
    ip_or_route VARCHAR(120) NOT NULL,
    port INT NOT NULL DEFAULT 4370,
    location_or_vehicle VARCHAR(140) NOT NULL,
    sync_interval_sec INT NOT NULL DEFAULT 30,
    offline_buffer TINYINT(1) NOT NULL DEFAULT 1,
    enabled TINYINT(1) NOT NULL DEFAULT 1,
    last_seen_at DATETIME NULL,
    status ENUM('online','offline','syncing','maintenance') NOT NULL DEFAULT 'online',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_device_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS audit_logs (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NULL,
    workspace_id INT NULL,
    user_id INT NULL,
    action VARCHAR(64) NOT NULL,
    module_key VARCHAR(64) NOT NULL,
    entity_type VARCHAR(64) NULL,
    entity_id VARCHAR(64) NULL,
    summary VARCHAR(255) NOT NULL,
    metadata_json LONGTEXT NULL,
    ip_address VARCHAR(64) NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_audit_school_created (school_id, created_at),
    INDEX idx_audit_module (module_key)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS system_backups (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NULL,
    backup_name VARCHAR(180) NOT NULL,
    file_path VARCHAR(255) NOT NULL,
    size_bytes BIGINT NOT NULL DEFAULT 0,
    encrypted TINYINT(1) NOT NULL DEFAULT 1,
    tables_count INT NOT NULL DEFAULT 0,
    status ENUM('completed','failed') NOT NULL DEFAULT 'completed',
    created_by INT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS system_settings (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NULL,
    setting_key VARCHAR(120) NOT NULL,
    setting_value LONGTEXT NOT NULL,
    is_encrypted TINYINT(1) NOT NULL DEFAULT 0,
    updated_by INT NULL,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_setting_school_key (school_id, setting_key)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
];

export async function ensureCoreSchema(): Promise<void> {
  const conn = await pool.getConnection();
  try {
    for (const ddl of DDL_STATEMENTS) {
      await conn.query(ddl);
    }
  } finally {
    conn.release();
  }
  await ensurePhase3Schema();
  await ensurePhase4Schema();
  await ensurePhase5Schema();
  await ensureWebsitesSchema();
  await ensureSecurityLicensingSchema();
}
