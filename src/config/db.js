/**
 * Database Configuration & Connection Pool
 * Uses mysql2/promise for async/await SQL execution with safe parameterized queries.
 * Automatically verifies tables and seeds initial data on startup.
 */

const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const logger = require('../utils/logger');
require('dotenv').config();

const dbConfig = {
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT, 10) || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'ransomware_readiness_db',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  charset: 'utf8mb4'
};

const pool = mysql.createPool(dbConfig);

/**
 * Executes a parameterized SQL query
 */
async function query(sql, params = []) {
  try {
    const [results] = await pool.execute(sql, params);
    return results;
  } catch (error) {
    logger.error(`Database Query Error: ${error.message}`, { sql, params });
    throw error;
  }
}

/**
 * Initializes database tables and seeds default user accounts, domains, and controls
 */
async function initDatabase() {
  try {
    // 1. Create database if not exists
    const adminConnection = await mysql.createConnection({
      host: dbConfig.host,
      port: dbConfig.port,
      user: dbConfig.user,
      password: dbConfig.password
    });

    await adminConnection.query(
      `CREATE DATABASE IF NOT EXISTS \`${dbConfig.database}\` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`
    );
    await adminConnection.end();

    // 2. Test pool connection
    const connection = await pool.getConnection();
    logger.success(`Connected to MySQL Database: ${dbConfig.database} @ ${dbConfig.host}:${dbConfig.port}`);

    // 3. Create Users Table (Phase 1)
    await connection.query(`
      CREATE TABLE IF NOT EXISTS \`users\` (
        \`id\` INT AUTO_INCREMENT PRIMARY KEY,
        \`username\` VARCHAR(50) NOT NULL UNIQUE,
        \`email\` VARCHAR(100) NOT NULL UNIQUE,
        \`password_hash\` VARCHAR(255) NOT NULL,
        \`full_name\` VARCHAR(100) NOT NULL,
        \`role\` ENUM('admin', 'assessor') NOT NULL DEFAULT 'assessor',
        \`created_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX \`idx_username\` (\`username\`),
        INDEX \`idx_email\` (\`email\`),
        INDEX \`idx_role\` (\`role\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 4. Create Organizations Table (Phase 2)
    await connection.query(`
      CREATE TABLE IF NOT EXISTS \`organizations\` (
        \`id\` INT AUTO_INCREMENT PRIMARY KEY,
        \`name\` VARCHAR(150) NOT NULL,
        \`industry\` VARCHAR(100) NOT NULL,
        \`size\` ENUM('1-50', '51-200', '201-1000', '1000+') NOT NULL DEFAULT '51-200',
        \`critical_systems\` TEXT,
        \`backup_rto_hours\` INT DEFAULT 24,
        \`backup_rpo_hours\` INT DEFAULT 12,
        \`created_by\` INT,
        \`created_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (\`created_by\`) REFERENCES \`users\`(\`id\`) ON DELETE SET NULL,
        INDEX \`idx_org_name\` (\`name\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 5. Create Assessment Domains Table (Phase 2)
    await connection.query(`
      CREATE TABLE IF NOT EXISTS \`domains\` (
        \`id\` INT AUTO_INCREMENT PRIMARY KEY,
        \`code\` VARCHAR(20) NOT NULL UNIQUE,
        \`name\` VARCHAR(150) NOT NULL,
        \`description\` TEXT,
        \`weight\` DECIMAL(4,2) DEFAULT 1.00,
        \`order_index\` INT DEFAULT 0,
        INDEX \`idx_domain_code\` (\`code\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 6. Create Security Controls Table (Phase 2)
    await connection.query(`
      CREATE TABLE IF NOT EXISTS \`controls\` (
        \`id\` INT AUTO_INCREMENT PRIMARY KEY,
        \`domain_id\` INT NOT NULL,
        \`code\` VARCHAR(30) NOT NULL UNIQUE,
        \`title\` VARCHAR(255) NOT NULL,
        \`description\` TEXT NOT NULL,
        \`guidance\` TEXT,
        \`weight\` DECIMAL(4,2) DEFAULT 1.00,
        \`is_critical\` TINYINT(1) DEFAULT 0,
        \`order_index\` INT DEFAULT 0,
        FOREIGN KEY (\`domain_id\`) REFERENCES \`domains\`(\`id\`) ON DELETE CASCADE,
        INDEX \`idx_control_code\` (\`code\`),
        INDEX \`idx_domain_id\` (\`domain_id\`),
        INDEX \`idx_is_critical\` (\`is_critical\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 7. Create Assessments Table (Phase 2)
    await connection.query(`
      CREATE TABLE IF NOT EXISTS \`assessments\` (
        \`id\` INT AUTO_INCREMENT PRIMARY KEY,
        \`organization_id\` INT NOT NULL,
        \`title\` VARCHAR(200) NOT NULL,
        \`status\` ENUM('draft', 'in_progress', 'completed') DEFAULT 'draft',
        \`assessor_id\` INT,
        \`created_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (\`organization_id\`) REFERENCES \`organizations\`(\`id\`) ON DELETE CASCADE,
        FOREIGN KEY (\`assessor_id\`) REFERENCES \`users\`(\`id\`) ON DELETE SET NULL,
        INDEX \`idx_assessment_org\` (\`organization_id\`),
        INDEX \`idx_assessment_status\` (\`status\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 8. Create Assessment Answers Table (Phase 2)
    await connection.query(`
      CREATE TABLE IF NOT EXISTS \`assessment_answers\` (
        \`id\` INT AUTO_INCREMENT PRIMARY KEY,
        \`assessment_id\` INT NOT NULL,
        \`control_id\` INT NOT NULL,
        \`answer\` ENUM('IMPLEMENTED', 'PARTIALLY_IMPLEMENTED', 'NOT_IMPLEMENTED', 'NOT_APPLICABLE') NOT NULL,
        \`evidence_notes\` TEXT,
        \`updated_by\` INT,
        \`created_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY \`uk_assessment_control\` (\`assessment_id\`, \`control_id\`),
        FOREIGN KEY (\`assessment_id\`) REFERENCES \`assessments\`(\`id\`) ON DELETE CASCADE,
        FOREIGN KEY (\`control_id\`) REFERENCES \`controls\`(\`id\`) ON DELETE CASCADE,
        FOREIGN KEY (\`updated_by\`) REFERENCES \`users\`(\`id\`) ON DELETE SET NULL,
        INDEX \`idx_ans_assessment\` (\`assessment_id\`),
        INDEX \`idx_ans_control\` (\`control_id\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 9. Create Assessment Results Table (Phase 3)
    await connection.query(`
      CREATE TABLE IF NOT EXISTS \`assessment_results\` (
        \`id\` INT AUTO_INCREMENT PRIMARY KEY,
        \`assessment_id\` INT NOT NULL UNIQUE,
        \`readiness_score\` DECIMAL(5,2) NOT NULL,
        \`risk_score\` DECIMAL(5,2) NOT NULL,
        \`risk_level\` ENUM('Low', 'Moderate', 'High', 'Critical') NOT NULL,
        \`maturity_level\` INT NOT NULL,
        \`maturity_label\` VARCHAR(50) NOT NULL,
        \`critical_fails_count\` INT NOT NULL DEFAULT 0,
        \`critical_fails_details\` JSON,
        \`domain_scores\` JSON,
        \`calculated_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (\`assessment_id\`) REFERENCES \`assessments\`(\`id\`) ON DELETE CASCADE,
        INDEX \`idx_res_assessment\` (\`assessment_id\`),
        INDEX \`idx_res_risk\` (\`risk_level\`),
        INDEX \`idx_res_maturity\` (\`maturity_level\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 10. Create Detection Events Table (Phase 4)
    await connection.query(`
      CREATE TABLE IF NOT EXISTS \`detection_events\` (
        \`id\` INT AUTO_INCREMENT PRIMARY KEY,
        \`event_type\` ENUM('CREATE', 'MODIFY', 'RENAME', 'DELETE') NOT NULL,
        \`file_path\` VARCHAR(255) NOT NULL,
        \`file_name\` VARCHAR(255) NOT NULL,
        \`file_extension\` VARCHAR(50),
        \`timestamp\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        \`metadata\` JSON,
        INDEX \`idx_evt_type\` (\`event_type\`),
        INDEX \`idx_evt_time\` (\`timestamp\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 11. Create Detection Alerts Table (Phase 4)
    await connection.query(`
      CREATE TABLE IF NOT EXISTS \`detection_alerts\` (
        \`id\` INT AUTO_INCREMENT PRIMARY KEY,
        \`rule_name\` VARCHAR(100) NOT NULL,
        \`severity\` ENUM('CRITICAL', 'HIGH', 'MEDIUM', 'LOW') NOT NULL,
        \`description\` TEXT NOT NULL,
        \`affected_files_count\` INT NOT NULL DEFAULT 1,
        \`confidence_score\` INT NOT NULL DEFAULT 85,
        \`status\` ENUM('ACTIVE', 'RESOLVED', 'DISMISSED') DEFAULT 'ACTIVE',
        \`metadata\` JSON,
        \`timestamp\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX \`idx_alt_severity\` (\`severity\`),
        INDEX \`idx_alt_time\` (\`timestamp\`),
        INDEX \`idx_alt_rule\` (\`rule_name\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 12. Create Scenarios Table (Phase 5)
    await connection.query(`
      CREATE TABLE IF NOT EXISTS \`scenarios\` (
        \`id\` INT AUTO_INCREMENT PRIMARY KEY,
        \`scenario_code\` VARCHAR(50) NOT NULL UNIQUE,
        \`title\` VARCHAR(255) NOT NULL,
        \`description\` TEXT NOT NULL,
        \`baseline_impact_score\` DECIMAL(5,2) DEFAULT 75.00,
        \`affected_asset_type\` VARCHAR(100) NOT NULL,
        \`relevant_domains\` JSON,
        \`created_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX \`idx_scn_code\` (\`scenario_code\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 13. Create Scenario Simulation Runs Table (Phase 5)
    await connection.query(`
      CREATE TABLE IF NOT EXISTS \`scenario_runs\` (
        \`id\` INT AUTO_INCREMENT PRIMARY KEY,
        \`assessment_id\` INT NOT NULL,
        \`scenario_id\` INT NOT NULL,
        \`exposure_level\` INT NOT NULL DEFAULT 50,
        \`calculated_impact\` DECIMAL(5,2) NOT NULL,
        \`detection_score\` DECIMAL(5,2) NOT NULL,
        \`containment_score\` DECIMAL(5,2) NOT NULL,
        \`recovery_score\` DECIMAL(5,2) NOT NULL,
        \`scenario_risk_level\` ENUM('Low', 'Moderate', 'High', 'Critical') NOT NULL,
        \`breakdown_json\` JSON,
        \`created_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (\`assessment_id\`) REFERENCES \`assessments\`(\`id\`) ON DELETE CASCADE,
        FOREIGN KEY (\`scenario_id\`) REFERENCES \`scenarios\`(\`id\`) ON DELETE CASCADE,
        INDEX \`idx_run_assessment\` (\`assessment_id\`),
        INDEX \`idx_run_scenario\` (\`scenario_id\`),
        INDEX \`idx_run_risk\` (\`scenario_risk_level\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 14. Create Recommendation Templates Table (Phase 6)
    await connection.query(`
      CREATE TABLE IF NOT EXISTS \`recommendation_templates\` (
        \`id\` INT AUTO_INCREMENT PRIMARY KEY,
        \`control_id\` INT NOT NULL,
        \`title\` VARCHAR(255) NOT NULL,
        \`action_summary\` TEXT NOT NULL,
        \`detailed_guidance\` TEXT NOT NULL,
        \`effort_level\` ENUM('Low', 'Medium', 'High') NOT NULL DEFAULT 'Medium',
        \`cost_tier\` ENUM('$', '$$', '$$$') NOT NULL DEFAULT '$$',
        \`risk_reduction_score\` DECIMAL(5,2) NOT NULL DEFAULT 10.00,
        \`priority_rank\` INT DEFAULT 0,
        FOREIGN KEY (\`control_id\`) REFERENCES \`controls\`(\`id\`) ON DELETE CASCADE,
        INDEX \`idx_rec_control\` (\`control_id\`),
        INDEX \`idx_rec_effort\` (\`effort_level\`),
        INDEX \`idx_rec_cost\` (\`cost_tier\`),
        INDEX \`idx_rec_priority\` (\`priority_rank\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 15. Create Assessment Recommendations Table (Phase 6)
    await connection.query(`
      CREATE TABLE IF NOT EXISTS \`assessment_recommendations\` (
        \`id\` INT AUTO_INCREMENT PRIMARY KEY,
        \`assessment_id\` INT NOT NULL,
        \`control_id\` INT NOT NULL,
        \`recommendation_template_id\` INT NULL,
        \`priority_score\` DECIMAL(6,2) NOT NULL,
        \`priority_category\` ENUM('IMMEDIATE_QUICK_WIN', 'STRATEGIC_CORE', 'OPERATIONAL_HARDENING') NOT NULL,
        \`status\` ENUM('OPEN', 'IN_PROGRESS', 'RESOLVED', 'ACCEPTED_RISK') DEFAULT 'OPEN',
        \`created_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (\`assessment_id\`) REFERENCES \`assessments\`(\`id\`) ON DELETE CASCADE,
        FOREIGN KEY (\`control_id\`) REFERENCES \`controls\`(\`id\`) ON DELETE CASCADE,
        FOREIGN KEY (\`recommendation_template_id\`) REFERENCES \`recommendation_templates\`(\`id\`) ON DELETE SET NULL,
        INDEX \`idx_asrec_assessment\` (\`assessment_id\`),
        INDEX \`idx_asrec_control\` (\`control_id\`),
        INDEX \`idx_asrec_category\` (\`priority_category\`),
        INDEX \`idx_asrec_status\` (\`status\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 16. Create Tabletop Scenarios Table (Phase 9)
    await connection.query(`
      CREATE TABLE IF NOT EXISTS \`tabletop_scenarios\` (
        \`id\` INT AUTO_INCREMENT PRIMARY KEY,
        \`scenario_code\` VARCHAR(50) NOT NULL UNIQUE,
        \`title\` VARCHAR(255) NOT NULL,
        \`description\` TEXT NOT NULL,
        \`threat_actor_profile\` VARCHAR(255) NOT NULL,
        \`created_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX \`idx_tts_code\` (\`scenario_code\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 17. Create Tabletop Nodes Table (Phase 9)
    await connection.query(`
      CREATE TABLE IF NOT EXISTS \`tabletop_nodes\` (
        \`id\` INT AUTO_INCREMENT PRIMARY KEY,
        \`scenario_id\` INT NOT NULL,
        \`node_code\` VARCHAR(50) NOT NULL UNIQUE,
        \`stage_title\` VARCHAR(255) NOT NULL,
        \`narrative_text\` TEXT NOT NULL,
        \`is_terminal\` TINYINT(1) DEFAULT 0,
        \`outcome_label\` ENUM('BEST_CASE', 'MANAGED', 'POOR_RESPONSE', 'WORST_CASE') NULL,
        \`order_hint\` INT DEFAULT 0,
        FOREIGN KEY (\`scenario_id\`) REFERENCES \`tabletop_scenarios\`(\`id\`) ON DELETE CASCADE,
        INDEX \`idx_ttn_scenario\` (\`scenario_id\`),
        INDEX \`idx_ttn_code\` (\`node_code\`),
        INDEX \`idx_ttn_terminal\` (\`is_terminal\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 18. Create Tabletop Choices Table (Phase 9)
    await connection.query(`
      CREATE TABLE IF NOT EXISTS \`tabletop_choices\` (
        \`id\` INT AUTO_INCREMENT PRIMARY KEY,
        \`from_node_id\` INT NOT NULL,
        \`choice_text\` VARCHAR(255) NOT NULL,
        \`next_node_id\` INT NULL,
        \`containment_delta\` INT DEFAULT 0,
        \`data_loss_delta\` INT DEFAULT 0,
        \`downtime_delta\` INT DEFAULT 0,
        \`reputation_delta\` INT DEFAULT 0,
        FOREIGN KEY (\`from_node_id\`) REFERENCES \`tabletop_nodes\`(\`id\`) ON DELETE CASCADE,
        FOREIGN KEY (\`next_node_id\`) REFERENCES \`tabletop_nodes\`(\`id\`) ON DELETE CASCADE,
        INDEX \`idx_ttc_from\` (\`from_node_id\`),
        INDEX \`idx_ttc_next\` (\`next_node_id\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 19. Create Tabletop Runs Table (Phase 9)
    await connection.query(`
      CREATE TABLE IF NOT EXISTS \`tabletop_runs\` (
        \`id\` INT AUTO_INCREMENT PRIMARY KEY,
        \`assessment_id\` INT NOT NULL,
        \`scenario_id\` INT NOT NULL,
        \`started_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        \`completed_at\` TIMESTAMP NULL,
        \`final_outcome_label\` ENUM('BEST_CASE', 'MANAGED', 'POOR_RESPONSE', 'WORST_CASE') NULL,
        \`containment_score\` INT DEFAULT 50,
        \`data_loss_score\` INT DEFAULT 50,
        \`downtime_score\` INT DEFAULT 50,
        \`reputation_score\` INT DEFAULT 50,
        \`path_json\` JSON,
        FOREIGN KEY (\`assessment_id\`) REFERENCES \`assessments\`(\`id\`) ON DELETE CASCADE,
        FOREIGN KEY (\`scenario_id\`) REFERENCES \`tabletop_scenarios\`(\`id\`) ON DELETE CASCADE,
        INDEX \`idx_ttr_assessment\` (\`assessment_id\`),
        INDEX \`idx_ttr_scenario\` (\`scenario_id\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 20. Seed Default Users
    const [adminRows] = await connection.execute('SELECT id FROM users WHERE username = ? LIMIT 1', ['admin']);
    if (adminRows.length === 0) {
      const adminPasswordHash = await bcrypt.hash('Admin@123', 10);
      await connection.execute(
        'INSERT INTO users (username, email, password_hash, full_name, role) VALUES (?, ?, ?, ?, ?)',
        ['admin', 'admin@readiness.local', adminPasswordHash, 'System Administrator', 'admin']
      );
      logger.info('Default Administrator account initialized: username "admin", password "Admin@123"');
    }

    const [assessorRows] = await connection.execute('SELECT id FROM users WHERE username = ? LIMIT 1', ['assessor']);
    if (assessorRows.length === 0) {
      const assessorPasswordHash = await bcrypt.hash('Assessor@123', 10);
      await connection.execute(
        'INSERT INTO users (username, email, password_hash, full_name, role) VALUES (?, ?, ?, ?, ?)',
        ['assessor', 'assessor@readiness.local', assessorPasswordHash, 'Lead Security Assessor', 'assessor']
      );
      logger.info('Default Assessor account initialized: username "assessor", password "Assessor@123"');
    }

    // 17. Seed 10 Domains
    const domainsData = [
      [1, 'BKP', 'Backup & Disaster Recovery', 'Protection, immutability, offline isolation, and regular restoration testing of critical backups.', 1.20, 1],
      [2, 'EDR', 'Endpoint Security & EDR', 'Advanced endpoint detection, behavioral monitoring, anti-ransomware defenses, and host isolation.', 1.15, 2],
      [3, 'IAM', 'Identity & Access Management', 'MFA on administrative/remote access, least privilege enforcement, and credential hygiene.', 1.25, 3],
      [4, 'NET', 'Network Architecture & Segmentation', 'Microsegmentation, DMZ isolation, perimeter firewalls, and restriction of lateral movement.', 1.10, 4],
      [5, 'EML', 'Email & Phishing Protection', 'Inbound email filtering, sandboxing, link detonation, and anti-spoofing (DMARC/SPF/DKIM).', 1.00, 5],
      [6, 'VUL', 'Vulnerability & Patch Management', 'Rapid patching cycles for critical internet-facing vulnerabilities and automated asset scanning.', 1.10, 6],
      [7, 'LOG', 'Logging, Monitoring & Detection', 'Centralized SIEM, Sysmon command-line logging, real-time alert triage, and log tamper resistance.', 1.15, 7],
      [8, 'IRP', 'Incident Response Planning', 'Documented ransomware playbooks, isolated emergency communication channels, and tabletop exercises.', 1.20, 8],
      [9, 'REC', 'Business Continuity & Recovery', 'Validated disaster recovery plans, clean-room rebuild infrastructure, and defined RTO/RPO.', 1.10, 9],
      [10, 'AWR', 'Security Awareness & Training', 'Continuous employee training, simulated phishing campaigns, and one-click incident reporting.', 0.85, 10]
    ];

    for (const d of domainsData) {
      await connection.execute(`
        INSERT INTO domains (id, code, name, description, weight, order_index)
        VALUES (?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE name=VALUES(name), description=VALUES(description), weight=VALUES(weight), order_index=VALUES(order_index)
      `, d);
    }

    // 18. Seed 30 Controls across the 10 Domains
    const controlsData = [
      // Domain 1: BKP
      [1, 1, 'BKP-01', 'Immutable & Offline Backups', 'Critical system backups are stored in an offline, air-gapped, or cloud immutable format inaccessible from active directory domains.', 'Ensure ransomware encrypting the primary network cannot wipe or encrypt backup repositories via administrative credentials.', 1.5, 1, 1],
      [2, 1, 'BKP-02', 'Regular Backup Restoration Testing', 'Full-system restoration drills are performed at least quarterly to validate data integrity, recovery procedures, and RTO/RPO targets.', 'Test restoring virtual machines and critical databases to an isolated staging environment.', 1.3, 1, 2],
      [3, 1, 'BKP-03', '3-2-1-1-0 Backup Architecture', 'Organization maintains 3 copies of data on 2 different media types, 1 offsite, 1 immutable/offline, with 0 restoration errors verified.', 'Verifies multi-tiered resilience against catastrophic data loss.', 1.0, 0, 3],
      // Domain 2: EDR
      [4, 2, 'EDR-01', 'Next-Gen EDR with Behavioral Blocking', 'EDR agents with real-time heuristic and ransomware behavior blocking are deployed on 100% of servers and user endpoints.', 'EDR must actively detect rapid encryption bursts, shadow copy deletion, and process hollowing.', 1.5, 1, 1],
      [5, 2, 'EDR-02', 'Application Allowlisting & Script Control', 'Execution of unapproved binaries and dangerous scripting engines (PowerShell, WScript, MSHTA) is restricted on workstations.', 'Prevents initial stage payload execution from unauthorized directories (e.g., AppData, Temp).', 1.1, 0, 2],
      [6, 2, 'EDR-03', 'Agent Tamper Protection & Isolation', 'Endpoint protection agent has tamper protection enabled and supports automated network containment of compromised hosts.', 'Ensures ransomware cannot kill the antivirus service and allows 1-click quarantine.', 1.0, 0, 3],
      // Domain 3: IAM
      [7, 3, 'IAM-01', 'Mandatory MFA on Privileged & Remote Access', 'Multi-Factor Authentication is strictly enforced for all administrative logins, cloud consoles, VPNs, and remote desktop services.', 'Ransomware actors frequently buy stolen credentials; MFA stops 99% of automated credential stuffing.', 1.5, 1, 1],
      [8, 3, 'IAM-02', 'Revocation of Local Administrator Rights', 'Standard user accounts do not possess local administrative rights on laptops or workstations.', 'Prevents malware from executing kernel-level drivers or modifying system-wide configurations.', 1.2, 0, 2],
      [9, 3, 'IAM-03', 'Tiered Administrative Model & Credential Hygiene', 'Dedicated privileged accounts (e.g. Domain Admin) are isolated and never logged into lower-tier user workstations.', 'Prevents LSASS credential dumping and Pass-the-Hash lateral movement.', 1.3, 1, 3],
      // Domain 4: NET
      [10, 4, 'NET-01', 'Network Segmentation for Critical Assets', 'Critical databases, production servers, and backup repositories are placed in isolated VLANs with firewall policy enforcement.', 'Prevents a compromised workstation from having direct unrestricted SMB/RPC access to servers.', 1.4, 1, 1],
      [11, 4, 'NET-02', 'Disabled Legacy Protocols (SMBv1, NetBIOS)', 'Obsolete and vulnerable protocols (SMBv1, LLMNR, NetBIOS-NS) are disabled across all endpoints and servers.', 'Eliminates propagation vectors used by worms and ransomware families (e.g., WannaCry, EternalBlue).', 1.1, 0, 2],
      [12, 4, 'NET-03', 'Zero Direct Internet RDP/SSH Exposure', 'Remote management ports (RDP 3389, SSH 22, VNC) are not exposed directly to the public internet.', 'All remote access must traverse an encrypted VPN or Zero-Trust Network Access (ZTNA) proxy with MFA.', 1.5, 1, 3],
      // Domain 5: EML
      [13, 5, 'EML-01', 'Attachment Sandboxing & Link Detonation', 'Inbound email gateway inspects all attachments in a dynamic sandbox and analyzes URL destinations at time-of-click.', 'Catches weaponized Office documents, archive payloads, and disguised malicious executables.', 1.2, 0, 1],
      [14, 5, 'EML-02', 'Email Authentication (SPF, DKIM, DMARC)', 'DMARC policy is configured with reject (p=reject) or quarantine on all organizational inbound and outbound domains.', 'Stops domain spoofing and CEO fraud spear-phishing.', 1.0, 0, 2],
      [15, 5, 'EML-03', 'External Origin Warning Banners', 'Prominent visual warning headers are appended to all emails originating outside the organization.', 'Increases user scrutiny before opening external attachments or clicking links.', 0.8, 0, 3],
      // Domain 6: VUL
      [16, 6, 'VUL-01', 'Rapid Internet-Facing Vulnerability Patching', 'Known Exploited Vulnerabilities (KEVs) on internet-facing devices (firewalls, VPN gateways) are patched within 72 hours.', 'Initial access brokers aggressively scan for zero-day and n-day vulnerabilities on perimeter devices.', 1.5, 1, 1],
      [17, 6, 'VUL-02', 'Continuous Asset Discovery & Scanning', 'Internal networks and external perimeters are scanned at least monthly to detect unpatched software and shadow IT.', 'Maintains an accurate inventory of exploitable services and outdated dependencies.', 1.0, 0, 2],
      [18, 6, 'VUL-03', 'End-of-Life (EOL) System Decommissioning', 'Unsupported legacy operating systems (Windows 7/2008) are either upgraded, replaced, or strictly air-gapped.', 'Eliminates unpatchable vulnerabilities in core infrastructure.', 1.1, 0, 3],
      // Domain 7: LOG
      [19, 7, 'LOG-01', 'Centralized Log Ingestion & SIEM Coverage', 'Security event logs from Domain Controllers, Firewalls, EDR, and VPNs are forwarded in real-time to a central SIEM.', 'Ensures forensic evidence survives if local machine logs are deleted or encrypted by attackers.', 1.4, 1, 1],
      [20, 7, 'LOG-02', 'Command-Line & PowerShell Auditing (Sysmon/4688)', 'Process creation auditing (Windows Event 4688 with command lines or Sysmon) is enabled across all endpoints.', 'Enables detection of obfuscated PowerShell commands, vssadmin shadow copy deletion, and living-off-the-land binaries.', 1.2, 0, 2],
      [21, 7, 'LOG-03', '24/7 Security Monitoring & Ransomware Alerting', 'Security Operations Center (SOC) or managed SOC continuously monitors and triages anomalous behavior alerts.', 'Reduces mean time to detect (MTTD) before widespread encryption occurs.', 1.3, 0, 3],
      // Domain 8: IRP
      [22, 8, 'IRP-01', 'Documented Ransomware Response Playbook', 'Formal incident response plan contains specific step-by-step procedures for ransomware isolation, escalation, and legal reporting.', 'Predefined roles, containment protocols, and key decision-makers prevent panic during an active attack.', 1.4, 1, 1],
      [23, 8, 'IRP-02', 'Ransomware Simulation & Tabletop Exercises', 'Technical staff and executive leadership conduct ransomware tabletop simulation exercises at least annually.', 'Validates decision-making regarding operations shutdown, regulatory notification, and ransom non-payment policy.', 1.1, 0, 2],
      [24, 8, 'IRP-03', 'Out-of-Band Emergency Communications', 'Dedicated secondary communication channel (e.g. Signal, out-of-band email) is established for incident handlers.', 'Ensures communication remains secure if corporate email and Active Directory are fully compromised.', 1.2, 0, 3],
      // Domain 9: REC
      [25, 9, 'REC-01', 'Disaster Recovery Plan with Defined RTO/RPO', 'Formal Disaster Recovery Plan document defines maximum tolerable downtime (RTO) and data loss (RPO) for key business units.', 'Guides priority ordering of system recovery and business continuity operations.', 1.3, 1, 1],
      [26, 9, 'REC-02', 'Clean-Room Rebuild Infrastructure', 'Pre-configured clean staging environment and trusted golden images exist to safely reinstall and recover compromised servers.', 'Avoids restoring dormant malware or persistence mechanisms back into production.', 1.2, 0, 2],
      [27, 9, 'REC-03', 'Retained Incident Response & Digital Forensics SLA', 'Contractual retainer in place with third-party incident response and digital forensics firm with guaranteed SLA.', 'Provides rapid surge capacity and specialized negotiation/forensics expertise during crises.', 1.0, 0, 3],
      // Domain 10: AWR
      [28, 10, 'AWR-01', 'Simulated Phishing & Social Engineering Drills', 'Employees undergo monthly simulated phishing drills with immediate feedback and targeted coaching for repeat clickers.', 'Reduces user susceptibility to social engineering and initial compromise.', 0.9, 0, 1],
      [29, 10, 'AWR-02', 'Annual Cybersecurity & Hygiene Training', 'All staff complete annual training covering password safety, spotting suspicious behavior, and social engineering tactics.', 'Instills a security-first culture across all operational departments.', 0.8, 0, 2],
      [30, 10, 'AWR-03', 'One-Click Suspicious Activity Reporting', 'An easy-to-use "Report Phishing" button is integrated into email clients with automated triage routing to SOC.', 'Empowers employees as human sensors to detect active spear-phishing campaigns quickly.', 0.8, 0, 3]
    ];

    for (const c of controlsData) {
      await connection.execute(`
        INSERT INTO controls (id, domain_id, code, title, description, guidance, weight, is_critical, order_index)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE title=VALUES(title), description=VALUES(description), guidance=VALUES(guidance), weight=VALUES(weight), is_critical=VALUES(is_critical), order_index=VALUES(order_index)
      `, c);
    }

    // 19. Seed Scenario Templates (Phase 5)
    const scenariosData = [
      [1, 'SCN-01', '40% File Server Encryption', 'Ransomware spreads to enterprise file shares and NAS volumes, rapidly encrypting document shares and department repositories.', 70.00, 'Enterprise File Shares & NAS Storage', JSON.stringify(['BKP', 'EDR', 'NET', 'LOG'])],
      [2, 'SCN-02', 'Endpoint Compromise via Spear-Phishing', 'Targeted spear-phishing email delivers weaponized attachment, bypassing gateway to execute modular ransomware dropper on employee laptop.', 65.00, 'User Endpoints & Remote Workstations', JSON.stringify(['EML', 'EDR', 'AWR', 'IAM'])],
      [3, 'SCN-03', 'Offline Backup Destruction / Unavailable', 'Attackers achieve lateral movement to backup management server, attempting to wipe shadow copies and corrupt online backup storage.', 95.00, 'Backup Repositories & Disaster Recovery', JSON.stringify(['BKP', 'REC', 'IAM', 'NET'])],
      [4, 'SCN-04', 'Privileged Admin Domain Escalation', 'Attackers dump LSASS credentials, exploit unpatched DC vulnerabilities, and deploy ransomware enterprise-wide via Group Policy Objects (GPO).', 90.00, 'Domain Controllers & Identity Provider', JSON.stringify(['IAM', 'LOG', 'NET', 'VUL'])],
      [5, 'SCN-05', 'Network-Wide Enterprise Outbreak', 'Unrestricted lateral movement across flat network triggers automated simultaneous ransomware execution on servers, endpoints, and databases.', 100.00, 'Entire Corporate Network & Cloud Infrastructure', JSON.stringify(['NET', 'IAM', 'EDR', 'BKP', 'IRP', 'REC', 'LOG'])]
    ];

    for (const s of scenariosData) {
      await connection.execute(`
        INSERT INTO scenarios (id, scenario_code, title, description, baseline_impact_score, affected_asset_type, relevant_domains)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE title=VALUES(title), description=VALUES(description), baseline_impact_score=VALUES(baseline_impact_score), affected_asset_type=VALUES(affected_asset_type), relevant_domains=VALUES(relevant_domains)
      `, s);
    }

    // 20. Seed Recommendation Templates for 30 Controls (Phase 6)
    const recTemplatesData = [
      // Domain 1: BKP
      [1, 1, 'Implement Immutable & Air-Gapped Cloud/Tape Backup Storage', 'Configure AWS S3 Object Lock (Compliance mode) or offline air-gapped storage isolated from Active Directory credentials.', '1. Provision immutable storage with write-once-read-many (WORM) retention.\n2. Store backup administrative credentials in an out-of-band vault with MFA.\n3. Ensure backup network interfaces use isolated VLANs without direct workstation routing.', 'High', '$$$', 28.50, 1],
      [2, 2, 'Establish Automated Quarterly Full-System Restore Drills', 'Institute automated sandbox restore validation for critical databases and domain controllers every quarter to verify RTO/RPO targets.', '1. Create automated staging scripts that restore database backups to an isolated sandbox network.\n2. Verify application integrity and execute database consistency checks (DBCC).\n3. Document restore duration against target RTO (24h) and RPO (12h).', 'Medium', '$$', 22.00, 5],
      [3, 3, 'Adopt Complete 3-2-1-1-0 Enterprise Backup Topology', 'Maintain 3 copies of data on 2 different media types, with 1 offsite, 1 immutable/offline, and 0 restoration errors.', '1. Audit backup copies across on-premises NAS and cloud cold storage.\n2. Implement weekly automated hash validation to ensure 0 data corruption errors upon backup ingest.', 'High', '$$', 16.00, 14],
      // Domain 2: EDR
      [4, 4, 'Deploy Next-Gen EDR with Heuristic Anti-Ransomware Engines', 'Roll out Next-Gen EDR agents across 100% of servers, virtual machines, and user workstations with automated blocking enabled.', '1. Configure EDR policy to Aggressive Blocking for rapid file encryption bursts and shadow copy manipulation.\n2. Enable kernel-level behavior monitoring and automated endpoint network quarantine upon detection.\n3. Verify agent health reporting to cloud console.', 'Medium', '$$$', 29.00, 2],
      [5, 5, 'Enforce Application Allowlisting & PowerShell Constrained Language Mode', 'Block execution of unapproved binaries and dangerous scripting interpreters (WScript, CScript, MSHTA) from user profile directories.', '1. Deploy AppLocker or WDAC via GPO to block .exe/.bat execution in %AppData% and %Temp%.\n2. Enforce PowerShell ConstrainedLanguage mode for standard non-administrative users.', 'Medium', '$', 18.50, 11],
      [6, 6, 'Enable EDR Tamper Resistance & Single-Click Network Containment', 'Activate password-protected agent tamper defense and test automated isolation workflows for compromised endpoints.', '1. Enable tamper protection in central EDR portal to prevent malware from killing agent services or modifying registry keys.\n2. Validate that isolated hosts retain only SOC telemetry connectivity.', 'Low', '$', 15.00, 17],
      // Domain 3: IAM
      [7, 7, 'Enforce Phishing-Resistant MFA on All Remote & Admin Access', 'Require FIDO2 / hardware token or push MFA on VPNs, RDP gateways, cloud admin consoles, and domain administrative accounts.', '1. Enable conditional access policies requiring MFA for all external connection attempts.\n2. Eliminate legacy authentication protocols (Basic Auth, POP3/IMAP) that bypass MFA challenges.\n3. Require MFA for elevated privilege escalation (PIM/PAM).', 'Low', '$$', 30.00, 3],
      [8, 8, 'Revoke Local Administrator Rights from Standard Endpoints', 'Remove end-user accounts from local Administrators groups and deploy Just-In-Time (JIT) elevation solutions.', '1. Audit workstation local Administrators groups via GPO/Intune and purge all non-IT accounts.\n2. Implement Windows LAPS with automated password rotation.\n3. Provide a self-service ticketed JIT elevation utility for approved software installs.', 'Low', '$', 19.00, 9],
      [9, 9, 'Architect Tiered Active Directory Administration (Tier 0/1/2)', 'Isolate Domain Admin credentials to dedicated Privileged Access Workstations (PAWs) and block login to Tier 1/2 systems.', '1. Establish Tier 0 (Domain Controllers/PKI), Tier 1 (Enterprise Servers), and Tier 2 (Workstations) account separation.\n2. Enforce Deny logon locally and Deny logon through Remote Desktop Services policies across tiers to stop Pass-the-Hash.\n3. Enable Windows Protected Process Light (PPL) for LSASS to block memory scraping tools (Mimikatz).', 'High', '$$$', 26.00, 4],
      // Domain 4: NET
      [10, 10, 'Implement Microsegmentation & Internal Firewall Isolation', 'Segment databases, backup targets, and payment infrastructure into isolated VLANs with strict Layer 4/7 firewall rules.', '1. Map asset dependency flows and create firewall rules allowing only necessary application ports.\n2. Disallow direct East-West traffic between workstation subnets.\n3. Enforce network access control (NAC) to quarantine unauthorized endpoints.', 'High', '$$$', 27.50, 6],
      [11, 11, 'Disable Insecure Legacy Protocols (SMBv1, LLMNR, NetBIOS-NS)', 'Deactivate legacy broadcast protocols and SMBv1 across all domain controllers, member servers, and workstations via GPO.', '1. Deploy GPO setting Turn off multicast name resolution to mitigate LLMNR spoofing and NTLM hash capture.\n2. Uninstall SMBv1 feature on all Windows server roles and enable SMB signing/encryption.', 'Low', '$', 17.00, 12],
      [12, 12, 'Eliminate Direct Internet Exposure of Management Ports (RDP/SSH)', 'Close inbound ports 3389, 22, and 445 on perimeter firewalls; require Zero-Trust Network Access (ZTNA) or VPN tunnels.', '1. Perform immediate external port scan to identify exposed administrative interfaces.\n2. Remove public port-forwarding rules for RDP/SSH and place management access behind an authenticated TLS reverse proxy or VPN.', 'Low', '$', 32.00, 1],
      // Domain 5: EML
      [13, 13, 'Deploy Dynamic Email Attachment Sandboxing & Time-of-Click URL Protection', 'Upgrade email security gateway to detonate incoming Office documents, archives, and executables in a secure cloud sandbox.', '1. Configure Secure Email Gateway (SEG) to inspect weaponized macros and password-protected ZIP archives.\n2. Enable real-time URL rewriting and time-of-click link scanning to intercept delayed malicious payloads.', 'Medium', '$$$', 19.50, 10],
      [14, 14, 'Enforce Strict DMARC Quarantine/Reject Alignment', 'Configure SPF, DKIM, and advance DMARC policy to p=reject across all corporate sending domains.', '1. Audit DNS SPF records to include only authorized mail servers.\n2. Generate 2048-bit DKIM keys and update DNS records.\n3. Transition DMARC policy from p=none to p=quarantine, then p=reject, monitoring DMARC aggregate reports.', 'Low', '$', 14.00, 18],
      [15, 15, 'Deploy High-Visibility External Email Origin Banners', 'Inject prominent amber warning headers into all inbound emails originating from external domains.', '1. Create mail transport rule in Exchange/Google Workspace to append visual warning tags to external messages.\n2. Train users to scrutinize sender addresses when external warning banners are visible.', 'Low', '$', 11.00, 24],
      // Domain 6: VUL
      [16, 16, 'Institute Emergency 72-Hour Patch SLA for Edge Devices (KEVs)', 'Establish an expedited emergency patching protocol for internet-facing VPN gateways, firewalls, and hypervisors upon CVE release.', '1. Subscribe to CISA Known Exploited Vulnerabilities (KEV) catalog feeds.\n2. Configure automated maintenance windows for perimeter firewalls and SSL-VPN appliances.\n3. Implement hot-patching procedures for critical remote code execution (RCE) flaws.', 'Medium', '$$', 27.00, 7],
      [17, 17, 'Automate Monthly Vulnerability Scans & Attack Surface Management', 'Deploy automated vulnerability scanners across internal subnets and external IP ranges to detect unpatched software.', '1. Schedule weekly credentialed internal scans and continuous external attack surface discovery.\n2. Integrate scanner findings into IT helpdesk ticketing system with automated remediation SLAs.', 'Medium', '$$', 15.50, 16],
      [18, 18, 'Decommission or Air-Gap Unsupported Legacy Systems (EOL)', 'Phase out Windows 7/2008 and unmaintained systems, or place remaining legacy hardware behind strict isolated firewall boundaries.', '1. Perform complete network inventory to identify all operating systems beyond vendor end-of-life.\n2. Prioritize hardware replacement or virtualization onto supported OS platforms.\n3. For un-upgradable industrial systems, apply micro-segmentation with zero internet egress.', 'High', '$$$', 18.00, 13],
      // Domain 7: LOG
      [19, 19, 'Deploy Centralized SIEM Ingestion with Tamper-Resistant Log Forwarding', 'Stream Windows Event Logs, firewall traffic, VPN connections, and EDR telemetry to an immutable centralized SIEM.', '1. Deploy log shipping agents across all Domain Controllers and critical servers.\n2. Enable write-once log retention in the SIEM to prevent attackers from purging local event logs.\n3. Set up ingestion alerting for sudden drops in log forwarder volume.', 'High', '$$$', 25.50, 8],
      [20, 20, 'Enable Windows Event 4688 Command-Line Logging & Sysmon Telemetry', 'Enforce detailed command-line argument logging and install Sysmon to capture process creation and PowerShell script execution.', '1. Enable Include command line in process creation events via GPO (Event ID 4688).\n2. Deploy Microsoft Sysmon with SwiftOnSecurity configuration to monitor process injection and suspicious network sockets.\n3. Enable PowerShell Script Block Logging (Event ID 4104).', 'Low', '$', 19.00, 10],
      [21, 21, 'Engage 24/7 Managed SOC for Continuous Threat Hunting & Alert Triage', 'Contract a 24/7 Managed Detection and Response (MDR/SOC) service to investigate anomalous behavior around the clock.', '1. Define escalation thresholds and SLA requirements for critical ransomware indicators (e.g., < 15 minute triage).\n2. Configure automated paging and SMS alerts for on-call cybersecurity personnel.\n3. Establish monthly SOC threat briefing meetings.', 'High', '$$$', 20.00, 9],
      // Domain 8: IRP
      [22, 22, 'Formulate Ransomware-Specific Incident Response Playbook & Chain of Command', 'Publish step-by-step procedures for network containment, evidence preservation, legal notification, and executive escalation.', '1. Document explicit technical criteria for initiating emergency network segmentation or system shutdown.\n2. Define crisis communication hierarchy including Legal Counsel, Cyber Insurance, and PR teams.\n3. Distribute physical printed binders of the playbook to key emergency responders.', 'Medium', '$', 24.00, 8],
      [23, 23, 'Execute Annual Ransomware Tabletop Simulations with Executive Leadership', 'Conduct facilitated breach scenario walkthroughs with technical staff, C-suite, and legal to stress-test crisis response.', '1. Design realistic scenario injecting double-extortion ransomware and data exfiltration.\n2. Evaluate leadership decision-making regarding regulatory notification, ransom non-payment, and business continuity.\n3. Formulate an After-Action Report (AAR) to address identified response gaps.', 'Medium', '$$', 16.50, 15],
      [24, 24, 'Establish Out-of-Band Encrypted Emergency Communication Channels', 'Provision dedicated secondary communication infrastructure (e.g. Signal, out-of-band email) decoupled from corporate Active Directory.', '1. Set up an isolated Signal group or secure external conference line for the Incident Response team.\n2. Verify that all team members have credentials and applications installed on non-domain mobile devices.\n3. Test the emergency call-tree quarterly.', 'Low', '$', 16.00, 16],
      // Domain 9: REC
      [25, 25, 'Formalize Disaster Recovery Plan with Audited Business Unit RTO/RPO Targets', 'Document and validate maximum allowable downtime (RTO) and data loss (RPO) benchmarks for all tier-1 applications.', '1. Conduct a Business Impact Analysis (BIA) with department heads to catalog critical business dependencies.\n2. Define priority recovery sequencing (Domain Controllers -> Databases -> ERP -> User Workstations).\n3. Re-evaluate SLAs with external cloud providers to ensure compliance with enterprise RTO/RPO.', 'Medium', '$', 23.00, 9],
      [26, 26, 'Provision Clean-Room Staging Environment & Hardened Golden Images', 'Maintain an isolated recovery enclave and pre-hardened operating system images to rebuild compromised infrastructure safely.', '1. Provision a quarantined staging cluster with no network connectivity to production.\n2. Create and maintain cryptographically signed CIS-hardened golden OS templates.\n3. Validate restoration into the clean room to eliminate residual adversary persistence mechanisms.', 'High', '$$$', 18.50, 12],
      [27, 27, 'Procure Incident Response Retainer with Guaranteed Emergency SLA', 'Execute a contract retainer with a reputable third-party digital forensics and incident response (DFIR) vendor.', '1. Establish master service agreement (MSA) with guaranteed < 2-hour remote response time and on-site deployment SLA.\n2. Pre-authorize emergency retainer funds to avoid contractual delays during an active attack.\n3. Conduct an annual onboarding call with the vendor to share network topology diagrams.', 'Medium', '$$', 14.50, 19],
      // Domain 10: AWR
      [28, 28, 'Launch Monthly Phishing Simulations with Automated Coaching', 'Subject all employees to monthly randomized phishing simulations with immediate remediation modules for repeat offenders.', '1. Deploy diverse phishing templates mimicking supplier invoices, password resets, and executive emails.\n2. Automatically enroll users who click links or submit credentials into 5-minute micro-training courses.\n3. Track click-rate reduction and report monthly trends to department heads.', 'Medium', '$$', 13.50, 20],
      [29, 29, 'Mandate Annual Interactive Ransomware Defense & Credential Safety Curriculum', 'Require all staff and contractors to complete interactive training covering password hygiene, MFA fatigue, and social engineering.', '1. Implement modular, role-specific training content (e.g. Finance, HR, IT).\n2. Enforce 100% completion tracking with HR compliance notifications for overdue staff.\n3. Include real-world case studies demonstrating the operational impact of ransomware attacks.', 'Medium', '$', 11.50, 22],
      [30, 30, 'Integrate One-Click Report Suspicious Email Add-in with Automated SOC Triage', 'Install a direct reporting button into email clients that automatically forwards suspicious payloads to the SOC queue.', '1. Deploy Outlook/Web mail reporting add-in across all user accounts via Microsoft 365 / Google Workspace.\n2. Configure automated SOC parser to extract sender headers, attachments, and URLs for sandbox analysis.\n3. Send automated positive feedback emails to employees who correctly identify phishing lures.', 'Low', '$', 12.00, 21]
    ];

    for (const r of recTemplatesData) {
      await connection.execute(`
        INSERT INTO recommendation_templates (id, control_id, title, action_summary, detailed_guidance, effort_level, cost_tier, risk_reduction_score, priority_rank)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE 
          title=VALUES(title),
          action_summary=VALUES(action_summary),
          detailed_guidance=VALUES(detailed_guidance),
          effort_level=VALUES(effort_level),
          cost_tier=VALUES(cost_tier),
          risk_reduction_score=VALUES(risk_reduction_score),
          priority_rank=VALUES(priority_rank)
      `, r);
    }

    // 21. Seed Tabletop Scenarios (Phase 9)
    const tabletopScenariosData = [
      [
        1,
        'TTS-01',
        'Operation BlackByte: Financial Phishing & Double Extortion Breach',
        'A finance department accountant opens a password-protected zip file attached to a spoofed vendor invoice email. An obfuscated Qakbot loader executes in memory, establishing beaconing C2 communication and initiating Cobalt Strike lateral movement across the internal subnet.',
        'FIN7 / BlackByte Ransomware Affiliate (Financial Motivation, Double Extortion)'
      ],
      [
        2,
        'TTS-02',
        'Operation RedViper: Internet-Exposed RDP & Active Directory Sabotage',
        'A legacy staging server with port 3389 exposed to the public internet without MFA is brute-forced using credentials leaked in a dark web dump. The adversary gains a persistent foothold, deploys Mimikatz to scrape Domain Admin hashes, and prepares enterprise-wide LockBit 3.0 encryption via GPO.',
        'LockBit 3.0 Syndicate / Initial Access Broker (Automated RDP Brute-Force to Domain Escalation)'
      ]
    ];

    for (const s of tabletopScenariosData) {
      await connection.execute(`
        INSERT INTO tabletop_scenarios (id, scenario_code, title, description, threat_actor_profile)
        VALUES (?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE 
          scenario_code=VALUES(scenario_code),
          title=VALUES(title),
          description=VALUES(description),
          threat_actor_profile=VALUES(threat_actor_profile)
      `, s);
    }

    // 22. Seed Tabletop Nodes (Phase 9)
    const tabletopNodesData = [
      // TTS-01 Nodes (Scenario ID 1)
      [1, 1, 'TTS01-N1', 'Stage 1: Inbound Phishing Alert & Host Beaconing', 'At 08:42 AM, the SOC alerts on anomalous HTTPS outbound traffic from a workstation in Accounts Payable. A finance employee reports their PDF viewer crashed after opening an encrypted ZIP attachment labeled \'Overdue_Invoice_INV-9821.zip\'. Endpoint telemetry confirms an unsigned PowerShell payload spawned from Excel, attempting to beacon to known BlackByte C2 IP addresses.', 0, null, 1],
      [2, 1, 'TTS01-N2A', 'Stage 2A: Workstation Quarantined & Credential Sweep', 'The endpoint was isolated within 6 minutes. Memory acquisition reveals the attacker extracted cached Kerberos tickets and attempted LSASS injection. Network sensors detect no secondary beacons from the accounting VLAN yet, but the user\'s Active Directory account has administrative rights on two local shared network folders.', 0, null, 2],
      [3, 1, 'TTS01-N2B', 'Stage 2B: Uncontained Beaconing & Lateral Traversal', 'While the security team monitored C2 packets, the adversary leveraged Cobalt Strike PsExec to jump to the department file server. Sysmon logs now indicate multiple administrative PowerShell sessions invoking \'vssadmin delete shadows\' and scanning for open SMB shares on the core database subnet.', 0, null, 2],
      [4, 1, 'TTS01-N2C', 'Stage 2C: Delayed Triage & Widespread Propagation', 'The local antivirus scan came back clean because the malware operates entirely fileless in memory. By 10:15 AM, multiple employees in HR and Logistics report that network shared drives are disconnected and system files have appended the \'.blackbyte\' extension. Active Directory authentication requests are spiking rapidly.', 0, null, 2],
      [5, 1, 'TTS01-N3A', 'Stage 3A: Exfiltration Interception & Backup Hardening', 'With Kerberos tickets revoked and MFA enforced, the adversary\'s lateral hops are failing. However, data loss prevention (DLP) alerts show an automated mega.nz upload attempting to exfiltrate 14GB of financial payroll archives. The backup management server remains isolated behind its management VLAN.', 0, null, 3],
      [6, 1, 'TTS01-N3B', 'Stage 3B: Ransom Note Dropped & Extortion Demand', 'The primary file server is partially encrypted and displays a ransom note demanding $750,000 in Monero within 48 hours to avoid publishing customer records on a public leak site. Production databases are currently unaffected, but operations on the accounting share are halted.', 0, null, 3],
      [7, 1, 'TTS01-N3C', 'Stage 3C: Shadow Copies Wiped & Domain Admin Seized', 'The adversary has gained Domain Administrator privileges and deployed an enterprise-wide GPO to push the BlackByte locker. Shadow copies across all online hypervisors have been purged. The executive team is in panic as core ERP systems begin failing.', 0, null, 3],
      [8, 1, 'TTS01-N4_BEST', 'Incident Terminated: Clean Room Containment & Zero Data Loss', 'Decisive early host isolation and rapid krbtgt revocation completely halted the BlackByte campaign before lateral propagation. Backup air-gapping successfully protected all snapshot tiers. Zero files were encrypted, zero data was exfiltrated, and business operations resumed in under 4 hours.', 1, 'BEST_CASE', 4],
      [9, 1, 'TTS01-N4_MANAGED', 'Incident Resolved: Controlled Restoration from Cold Backups', 'The threat actors managed to encrypt several non-critical departmental file shares and staged minor data for exfiltration. However, robust offline backups and incident escalation protocols prevented domain-wide ransomware deployment. Systems restored cleanly within 24 hours.', 1, 'MANAGED', 4],
      [10, 1, 'TTS01-N4_POOR', 'Major Disruption: Protracted Recovery & Leaked Customer Records', 'Delayed containment allowed attackers to dump administrative credentials and exfiltrate 80GB of sensitive customer data to a dark web leak site. Recovery required 5 days of downtime and significant forensic re-architecting, resulting in regulatory scrutiny.', 1, 'POOR_RESPONSE', 4],
      [11, 1, 'TTS01-N4_WORST', 'Catastrophic Outbreak: Total Enterprise Encryption & Extortion Payment', 'Hesitation and flawed triage resulted in total Active Directory takeover, wiping of online backups, and encryption of 95% of servers. Leadership succumbed to paying a multi-million dollar ransom, only to receive a faulty decryptor that corrupted vital databases.', 1, 'WORST_CASE', 4],

      // TTS-02 Nodes (Scenario ID 2)
      [12, 2, 'TTS02-N1', 'Stage 1: Rogue RDP Session on DMZ Staging Server', 'At 02:14 AM on Sunday, perimeter firewall logs record a successful Remote Desktop (RDP) login to a legacy customer portal staging server (IP 192.168.10.45) from an IP address in Eastern Europe. The account used belongs to a former contractor whose Active Directory account was not decommissioned. No MFA challenge was triggered.', 0, null, 1],
      [13, 2, 'TTS02-N2A', 'Stage 2A: Perimeter Port Closed & Forensic Acquisition', 'Inbound RDP port 3389 was instantly blocked at the edge firewall and the staging VM disconnected from the DMZ switch. Memory dumps show the attacker had uploaded a batch of reconnaissance tools (AdFind, BloodHound) but had not yet established persistent reverse shells into the internal LAN.', 0, null, 2],
      [14, 2, 'TTS02-N2B', 'Stage 2B: LSASS Memory Dumping in Progress', 'The intruder noticed interactive session activity and quickly executed Mimikatz via PowerShell, dumping plaintext credentials and NTLM hashes for a Domain Admin who had logged onto the staging VM earlier that week. The attacker is now testing SMB authentication against internal Domain Controllers.', 0, null, 2],
      [15, 2, 'TTS02-N2C', 'Stage 2C: Malicious Group Policy Object (GPO) Pushed', 'Because the alert was triaged as low priority, the attacker operated unchallenged for 4 hours. By 06:00 AM, the LockBit group created a malicious GPO named \'WindowsUpdateOptimization\' configured to distribute the LockBit 3.0 executable to all domain-joined workstations and servers at next policy refresh.', 0, null, 2],
      [16, 2, 'TTS02-N3A', 'Stage 3A: GPO Tamper Thwarted & Clean-Room Verification', 'Domain Controller audit logs revealed the compromised contractor account. All administrative passwords were reset, Kerberos tickets flushed, and stale contractor accounts purged. Security engineers are verifying clean-room integrity before reconnecting the staging network segment.', 0, null, 3],
      [17, 2, 'TTS02-N3B', 'Stage 3B: Workstation Encryption Burst & Volume Shadow Deletion', 'LockBit payloads have begun executing on 25 workstations across Sales and Customer Support. Volume Shadow copies on those machines are destroyed via \'vssadmin.exe\'. However, the primary SQL database clusters and VMware hypervisors remain unencrypted due to internal firewall segmentation.', 0, null, 3],
      [18, 2, 'TTS02-N3C', 'Stage 3C: Core Database Virtual Machines Encrypted', 'The malicious GPO triggered simultaneously across 120 endpoints and 14 production virtual machines. The LockBit wallpaper now appears on Domain Controllers, file servers, and payment databases. Attackers left a README note claiming 250GB of customer financial records will be auctioned.', 0, null, 3],
      [19, 2, 'TTS02-N4_BEST', 'Zero Impact: Perimeter Hardened & Lateral Movement Neutralized', 'Rapid closure of internet-exposed RDP ports and immediate administrative credential invalidation completely isolated the intrusion. Clean-room verification ensured no persistent backdoors remained. Zero enterprise servers were encrypted.', 1, 'BEST_CASE', 4],
      [20, 2, 'TTS02-N4_MANAGED', 'Containment Achieved: Limited Endpoint Impact & Clean Snapshot Rollback', 'LockBit payload executed on a localized batch of staging workstations, but segmented VLAN architecture and immutable cloud snapshots prevented critical database compromise. Production systems restored within 12 hours.', 1, 'MANAGED', 4],
      [21, 2, 'TTS02-N4_POOR', 'Severe Disruption: Core Production Outage & Data Loss', 'Adversaries abused unsegmented administrative privileges to deploy ransomware across multiple tier-1 production databases. Although complete disaster was avoided via tape backups, recovery took over 7 days with substantial data lag.', 1, 'POOR_RESPONSE', 4],
      [22, 2, 'TTS02-N4_WORST', 'Total Catastrophe: Enterprise Gridlock & Destructive Domain Demolition', 'Ignored alerts and delayed escalation allowed LockBit affiliates to push ransomware across the entire domain via malicious GPOs. Backups were wiped, core infrastructure corrupted, and recovery costs exceeded $3M with severe brand damage.', 1, 'WORST_CASE', 4]
    ];

    for (const n of tabletopNodesData) {
      await connection.execute(`
        INSERT INTO tabletop_nodes (id, scenario_id, node_code, stage_title, narrative_text, is_terminal, outcome_label, order_hint)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE 
          scenario_id=VALUES(scenario_id),
          node_code=VALUES(node_code),
          stage_title=VALUES(stage_title),
          narrative_text=VALUES(narrative_text),
          is_terminal=VALUES(is_terminal),
          outcome_label=VALUES(outcome_label),
          order_hint=VALUES(order_hint)
      `, n);
    }

    // 23. Seed Tabletop Choices (Phase 9)
    const tabletopChoicesData = [
      // Choices for TTS-01
      [1, 1, 'Isolate the accountant\'s workstation immediately via EDR and revoke their AD session tokens.', 2, 25, 20, 10, 15],
      [2, 1, 'Silently monitor C2 traffic to identify the adversary\'s full infrastructure before acting.', 3, -20, -25, -10, -20],
      [3, 1, 'Instruct the accountant to reboot their PC and execute a standard local antivirus scan.', 4, -35, -30, -15, -25],

      [4, 2, 'Trigger enterprise-wide Kerberos ticket reset (krbtgt double-reset) and enforce MFA across all admin sessions.', 5, 25, 20, -5, 15],
      [5, 2, 'Scan only the local subnet and leave Domain Controller credentials unchanged to avoid disrupting business.', 6, -10, -15, 10, -10],

      [6, 3, 'Sever all external internet egress at the perimeter firewall and isolate the accounting VLAN.', 6, 15, 10, -20, 5],
      [7, 3, 'Attempt to manually hunt and kill malicious PowerShell processes on the Domain Controller.', 7, -25, -25, -15, -25],

      [8, 4, 'Declare an emergency network blackout and physically disconnect all on-premise switches.', 7, 10, -10, -30, -10],
      [9, 4, 'Log a low-priority ticket with external IT support and wait for standard morning business hours.', 11, -40, -40, -35, -40],

      [10, 5, 'Switch backup storage to out-of-band immutable air-gap mode and block mega.nz egress IPs at edge proxy.', 8, 25, 25, 15, 20],
      [11, 5, 'Leave online backups connected while attempting to patch the file server vulnerability in-place.', 9, 5, -10, 5, 5],

      [12, 6, 'Refuse extortion contact, restore file shares from immutable offline snapshots, and notify regulators.', 9, 15, 10, -10, 15],
      [13, 6, 'Engage the ransomware operators via dark web chat to negotiate payment without verifying backup health.', 10, -20, -25, -20, -30],

      [14, 7, 'Engage retained DFIR firm, isolate surviving storage volumes, and rebuild domain controllers from golden images.', 10, 10, -15, -25, -10],
      [15, 7, 'Authorize emergency payment of $1.2M ransom demand from corporate reserves without technical validation.', 11, -30, -35, -30, -45],

      // Choices for TTS-02
      [16, 12, 'Block inbound RDP port 3389 immediately at perimeter firewall and disconnect staging server.', 13, 25, 20, 15, 20],
      [17, 12, 'Log into staging server via RDP in parallel to observe intruder actions interactively.', 14, -15, -20, -10, -15],
      [18, 12, 'Assume session is an offshore contractor working late and defer review to Monday morning.', 15, -35, -35, -20, -30],

      [19, 13, 'Audit Domain Controller event logs (Event 4624/4672) and invalidate all administrative passwords & tickets.', 16, 25, 20, -5, 15],
      [20, 13, 'Delete the staging VM immediately without investigating lateral hops or auditing active credentials.', 17, -10, -15, 5, -10],

      [21, 14, 'Enforce Active Directory safe-mode lockdown and sever inter-VLAN routing to protect database clusters.', 17, 15, 10, -20, 5],
      [22, 14, 'Run an anti-malware scan on Domain Controllers while leaving production services fully online.', 18, -25, -25, -15, -25],

      [23, 15, 'Isolate infected Domain Controllers, cut data center internet uplinks, and failover to secondary DNS.', 18, 10, -10, -25, -10],
      [24, 15, 'Send an all-staff email requesting employees save files and shut down computers manually at end-of-day.', 22, -40, -40, -35, -45],

      [25, 16, 'Deploy hardened golden image templates in a clean-room staging enclave and verify all DC replication.', 19, 25, 25, 15, 20],
      [26, 16, 'Re-enable Domain Controllers without re-imaging or verifying scheduled task persistence.', 20, 5, -10, 10, 5],

      [27, 17, 'Trigger EDR network quarantine on affected workstation pool and restore file shares from immutable snapshots.', 20, 15, 10, -10, 15],
      [28, 17, 'Attempt to manually copy files off partially encrypted hard drives across the local network.', 21, -20, -25, -20, -25],

      [29, 18, 'Initiate bare-metal disaster recovery from offline backup tapes and file mandatory regulatory disclosures.', 21, 10, -15, -25, -10],
      [30, 18, 'Contact dark web ransomware broker to wire extortion funds in hopes of receiving an instant master key.', 22, -30, -35, -30, -45]
    ];

    for (const c of tabletopChoicesData) {
      await connection.execute(`
        INSERT INTO tabletop_choices (id, from_node_id, choice_text, next_node_id, containment_delta, data_loss_delta, downtime_delta, reputation_delta)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE 
          from_node_id=VALUES(from_node_id),
          choice_text=VALUES(choice_text),
          next_node_id=VALUES(next_node_id),
          containment_delta=VALUES(containment_delta),
          data_loss_delta=VALUES(data_loss_delta),
          downtime_delta=VALUES(downtime_delta),
          reputation_delta=VALUES(reputation_delta)
      `, c);
    }

    connection.release();
    logger.success('Database schema verified and seed data (Phases 1-6, Phase 9) populated successfully.');
  } catch (error) {
    logger.error('Failed to initialize database schema or seed data:', error.message);
    throw error;
  }
}

module.exports = {
  pool,
  query,
  initDatabase
};
