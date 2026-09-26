/**
 * Safe Sandbox File-System Monitoring Agent
 * Strictly watches ONLY the designated local ./sandbox folder for harmless telemetry.
 * Automatically provisions non-critical dummy files for testing.
 */

const fs = require('fs');
const path = require('path');
const chokidar = require('chokidar');
const db = require('../config/db');
const logger = require('../utils/logger');
const detectionEngine = require('./detectionEngine');
require('dotenv').config();

const SANDBOX_DIR = path.resolve(process.cwd(), process.env.SANDBOX_PATH || './sandbox');

// Harmless dummy files template for simulated testing
const DUMMY_FILES = [
  { name: 'financial_quarterly_report_2026.xlsx', content: 'CONFIDENTIAL: Q1-Q4 Enterprise Revenue and Operational Expenditure Projections.' },
  { name: 'employee_records_confidential.docx', content: 'INTERNAL ONLY: Human Resources employee directory, emergency contacts, and department IDs.' },
  { name: 'customer_database_dump.sql', content: 'CREATE TABLE customers (id INT, email VARCHAR(100), full_name VARCHAR(100));' },
  { name: 'ehr_patient_medical_history.pdf', content: '%PDF-1.4 Mock Hospital Electronic Health Record - Sample Case Notes.' },
  { name: 'system_backup_shadow.bak', content: 'SYSTEM BACKUP HEADER: Database Shadow Copy Volume 1.0 (Non-critical Test File).' },
  { name: 'server_configuration.json', content: '{\n  "environment": "sandbox-test",\n  "cluster_nodes": 4,\n  "encryption_enabled": false\n}' },
  { name: 'network_architecture_diagram.png', content: 'MOCK BINARY DATA FOR NETWORK ARCHITECTURE DIAGRAM 2026' },
  { name: 'source_code_repository.zip', content: 'PK\x03\x04Mock compressed archive content for sandbox telemetry testing.' },
  { name: 'audit_compliance_log.txt', content: '2026-09-01 12:00:00 [AUDIT] System check passed with zero compliance violations.' },
  { name: 'payroll_master_ledger.csv', content: 'id,employee_name,designation,salary_tier\n101,John Doe,Lead Engineer,Tier-4\n102,Jane Smith,SOC Analyst,Tier-3' }
];

class SandboxAgent {
  constructor() {
    this.watcher = null;
    this.isWatching = false;
    this.monitoredPath = SANDBOX_DIR;
    this.monitoredFilesCount = 0;
  }

  /**
   * Initializes the sandbox directory and seeds dummy test files
   */
  seedDummyFiles() {
    try {
      if (!fs.existsSync(SANDBOX_DIR)) {
        fs.mkdirSync(SANDBOX_DIR, { recursive: true });
        logger.info(`Created safe local sandbox directory at: ${SANDBOX_DIR}`);
      }

      let createdCount = 0;
      DUMMY_FILES.forEach(file => {
        const filePath = path.join(SANDBOX_DIR, file.name);
        if (!fs.existsSync(filePath)) {
          fs.writeFileSync(filePath, file.content, 'utf8');
          createdCount++;
        }
      });

      const currentFiles = fs.readdirSync(SANDBOX_DIR);
      this.monitoredFilesCount = currentFiles.length;

      if (createdCount > 0) {
        logger.info(`Provisioned ${createdCount} harmless dummy test files in ./sandbox`);
      }
    } catch (err) {
      logger.error('Failed to seed sandbox dummy files:', err.message);
    }
  }

  /**
   * Cleans up simulated ransomware files (.locked, .crypto) and restores standard dummy files
   */
  resetSandbox() {
    try {
      if (fs.existsSync(SANDBOX_DIR)) {
        const files = fs.readdirSync(SANDBOX_DIR);
        files.forEach(file => {
          const filePath = path.join(SANDBOX_DIR, file);
          try {
            fs.unlinkSync(filePath);
          } catch (e) {
            // Ignore file busy errors
          }
        });
      }
      this.seedDummyFiles();
      logger.success('Safe sandbox restored with pristine dummy test files.');
      return { success: true, count: this.monitoredFilesCount };
    } catch (err) {
      logger.error('Failed to reset sandbox:', err.message);
      throw err;
    }
  }

  /**
   * Starts real-time file-system monitoring using chokidar
   */
  start() {
    this.seedDummyFiles();

    if (this.isWatching) {
      return;
    }

    try {
      logger.info(`Starting File-System Telemetry Agent strictly on: ${SANDBOX_DIR}`);

      this.watcher = chokidar.watch(SANDBOX_DIR, {
        ignored: /(^|[\/\\])\../, // Ignore hidden files
        persistent: true,
        ignoreInitial: true, // Don't trigger events on initial scan
        awaitWriteFinish: {
          stabilityThreshold: 100,
          pollInterval: 50
        }
      });

      this.watcher
        .on('add', (filePath) => this.handleEvent('CREATE', filePath))
        .on('change', (filePath) => this.handleEvent('MODIFY', filePath))
        .on('unlink', (filePath) => this.handleEvent('DELETE', filePath))
        .on('error', (err) => logger.error('Sandbox Watcher Error:', err.message));

      this.isWatching = true;
      logger.success(`Telemetry Agent is actively watching: ${SANDBOX_DIR}`);
    } catch (err) {
      logger.error('Failed to start chokidar watcher, falling back to basic monitor:', err.message);
    }
  }

  /**
   * Event dispatcher: records event in DB and triggers rule engine evaluation
   */
  async handleEvent(eventType, absoluteFilePath) {
    // STRICT BOUNDARY CHECK: Ensure event path is inside SANDBOX_DIR
    if (!absoluteFilePath.startsWith(SANDBOX_DIR)) {
      logger.warn(`Security boundary alert: Ignored event outside sandbox: ${absoluteFilePath}`);
      return;
    }

    const fileName = path.basename(absoluteFilePath);
    const fileExtension = path.extname(absoluteFilePath).toLowerCase();
    const relativePath = path.relative(process.cwd(), absoluteFilePath);

    const eventRecord = {
      event_type: eventType,
      file_path: relativePath,
      file_name: fileName,
      file_extension: fileExtension,
      timestamp: new Date().toISOString()
    };

    try {
      // 1. Insert into detection_events table
      await db.query(`
        INSERT INTO detection_events (event_type, file_path, file_name, file_extension, metadata)
        VALUES (?, ?, ?, ?, ?)
      `, [
        eventType,
        relativePath,
        fileName,
        fileExtension,
        JSON.stringify({ full_path: absoluteFilePath, size: this.getFileSize(absoluteFilePath) })
      ]);

      // 2. Feed event to detection rule engine
      await detectionEngine.processEvent(eventRecord);
    } catch (err) {
      logger.error('Failed to process detection event:', err.message);
    }
  }

  getFileSize(filePath) {
    try {
      if (fs.existsSync(filePath)) {
        return fs.statSync(filePath).size;
      }
    } catch {
      return 0;
    }
    return 0;
  }

  getStatus() {
    let currentFiles = 0;
    try {
      if (fs.existsSync(SANDBOX_DIR)) {
        currentFiles = fs.readdirSync(SANDBOX_DIR).length;
      }
    } catch {}

    return {
      active: this.isWatching,
      sandboxPath: SANDBOX_DIR,
      monitoredFilesCount: currentFiles
    };
  }

  stop() {
    if (this.watcher) {
      this.watcher.close();
      this.isWatching = false;
      logger.info('Stopped Sandbox Telemetry Agent.');
    }
  }
}

module.exports = new SandboxAgent();
