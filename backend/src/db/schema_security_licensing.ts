import { pool } from './pool.js';

const SECURITY_LICENSING_DDL: string[] = [
  `CREATE TABLE IF NOT EXISTS license_keys (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NULL,
    school_id INT NULL,
    bound_email VARCHAR(180) NOT NULL,
    key_label VARCHAR(120) NOT NULL DEFAULT 'Customer 16-Digit Key',
    masked_key VARCHAR(32) NOT NULL,
    key_hmac VARCHAR(128) NOT NULL UNIQUE,
    key_hash VARCHAR(255) NOT NULL,
    encrypted_key LONGTEXT NOT NULL,
    binding_signature VARCHAR(128) NOT NULL,
    install_scope ENUM('demo_preview','full_install') NOT NULL DEFAULT 'full_install',
    status ENUM('active','used','revoked','expired') NOT NULL DEFAULT 'active',
    max_activations INT NOT NULL DEFAULT 3,
    activation_count INT NOT NULL DEFAULT 0,
    expires_at DATETIME NULL,
    last_verified_at DATETIME NULL,
    created_by_user_id INT NULL,
    notes VARCHAR(255) NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_lk_email (bound_email),
    CONSTRAINT fk_lk_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
    CONSTRAINT fk_lk_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS developer_keys (
    id INT AUTO_INCREMENT PRIMARY KEY,
    key_name VARCHAR(120) NOT NULL,
    masked_key VARCHAR(48) NOT NULL,
    key_hmac VARCHAR(128) NOT NULL UNIQUE,
    key_hash VARCHAR(255) NOT NULL,
    encrypted_key LONGTEXT NOT NULL,
    status ENUM('active','revoked') NOT NULL DEFAULT 'active',
    created_by_user_id INT NULL,
    last_verified_at DATETIME NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS auth_security_attempts (
    id INT AUTO_INCREMENT PRIMARY KEY,
    ip_address VARCHAR(64) NOT NULL,
    target_identifier VARCHAR(180) NOT NULL,
    attempt_kind ENUM('login','license_verify','developer_key','install') NOT NULL,
    failed_count INT NOT NULL DEFAULT 0,
    locked_until DATETIME NULL,
    last_attempt_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_sec_attempt (ip_address, target_identifier, attempt_kind)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS school_installations (
    school_id INT NOT NULL PRIMARY KEY,
    license_key_id INT NOT NULL,
    developer_key_id INT NOT NULL,
    installed_by_email VARCHAR(180) NOT NULL,
    organization_name VARCHAR(180) NOT NULL,
    integrity_seal VARCHAR(128) NOT NULL,
    installed_at DATETIME NOT NULL,
    FOREIGN KEY(school_id) REFERENCES schools(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS installation_state (
    id INT AUTO_INCREMENT PRIMARY KEY,
    install_mode ENUM('demo_preview','installed_licensed') NOT NULL DEFAULT 'demo_preview',
    school_id INT NULL,
    installed_by_email VARCHAR(180) NULL,
    organization_name VARCHAR(180) NULL,
    domain_host VARCHAR(180) NULL,
    license_key_id INT NULL,
    developer_key_id INT NULL,
    config_encrypted LONGTEXT NULL,
    integrity_seal VARCHAR(128) NULL,
    installed_at DATETIME NULL,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_inst_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
];

export async function ensureSecurityLicensingSchema(): Promise<void> {
  for (const ddl of SECURITY_LICENSING_DDL) {
    await pool.query(ddl);
  }
  await pool.query(`INSERT IGNORE INTO school_installations
    (school_id,license_key_id,developer_key_id,installed_by_email,organization_name,integrity_seal,installed_at)
    SELECT i.school_id,i.license_key_id,i.developer_key_id,i.installed_by_email,i.organization_name,i.integrity_seal,i.installed_at
    FROM installation_state i JOIN license_keys k ON k.id=i.license_key_id AND k.school_id=i.school_id
    WHERE i.install_mode='installed_licensed' AND i.integrity_seal IS NOT NULL AND i.installed_at IS NOT NULL`);
}
