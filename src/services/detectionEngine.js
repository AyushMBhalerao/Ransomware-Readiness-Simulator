/**
 * Multi-Signal Ransomware Detection Rule Engine
 * Analyzes safe sandbox file-system telemetry in sliding windows to detect
 * ransomware-like behavior patterns (Burst modifications, Extension anomalies, Rapid deletions).
 */

const db = require('../config/db');
const logger = require('../utils/logger');

// Known ransomware-associated extensions
const SUSPICIOUS_EXTENSIONS = new Set([
  '.locked', '.crypto', '.enc', '.crypted', '.ransom',
  '.wnry', '.lockbit', '.blackcat', '.darkside', '.vault',
  '.crypt', '.aes', '.ryuk', '.hive', '.conti'
]);

class DetectionEngine {
  constructor() {
    this.slidingWindow = []; // Stores recent events within last 10 seconds
    this.windowDurationMs = 5000; // 5 seconds analysis window
    this.alertCooldowns = new Map(); // Prevents spamming duplicate alerts (rule_name => last_alert_time)
    this.cooldownMs = 4000; // 4 seconds cooldown per rule
  }

  /**
   * Ingest and evaluate a single file event
   * @param {Object} event - { event_type, file_path, file_name, file_extension, timestamp }
   */
  async processEvent(event) {
    const now = Date.now();
    this.slidingWindow.push({ ...event, timestampMs: now });

    // Prune events older than 10 seconds
    this.slidingWindow = this.slidingWindow.filter(e => now - e.timestampMs <= 10000);

    // Filter events strictly within active 5-second window
    const recentEvents = this.slidingWindow.filter(e => now - e.timestampMs <= this.windowDurationMs);

    // Evaluate rules
    await this.evaluateRules(recentEvents, now);
  }

  async evaluateRules(events, now) {
    if (events.length === 0) return;

    // Signal 1: Count modifications and creations
    const modAndCreateEvents = events.filter(e => e.event_type === 'MODIFY' || e.event_type === 'CREATE');
    const deleteEvents = events.filter(e => e.event_type === 'DELETE');
    
    // Signal 2: Check for suspicious ransomware extensions
    const suspiciousExtEvents = events.filter(e => {
      const ext = (e.file_extension || '').toLowerCase();
      return SUSPICIOUS_EXTENSIONS.has(ext) || e.file_name.toLowerCase().includes('.locked');
    });

    // ==========================================================
    // Rule 1: Mass Extension Anomaly (Known Ransomware Suffixes)
    // ==========================================================
    if (suspiciousExtEvents.length >= 2) {
      const uniqueFiles = new Set(suspiciousExtEvents.map(e => e.file_name)).size;
      await this.raiseAlert({
        rule_name: 'Mass Extension Anomaly',
        severity: 'CRITICAL',
        description: `Detected ${uniqueFiles} file(s) rapidly renamed with known ransomware extensions (${suspiciousExtEvents.map(e => e.file_extension).filter(Boolean).slice(0, 3).join(', ')}).`,
        affected_files_count: uniqueFiles,
        confidence_score: 98,
        metadata: {
          matched_extensions: suspiciousExtEvents.map(e => e.file_extension),
          files: suspiciousExtEvents.map(e => e.file_name)
        }
      }, now);
    }

    // ==========================================================
    // Rule 2: Rapid File Modification Burst (> 8 events in 5s)
    // ==========================================================
    if (modAndCreateEvents.length >= 8) {
      const uniqueFiles = new Set(modAndCreateEvents.map(e => e.file_name)).size;
      await this.raiseAlert({
        rule_name: 'Rapid Modification Burst',
        severity: suspiciousExtEvents.length > 0 ? 'CRITICAL' : 'HIGH',
        description: `Unusually high rate of file writes detected: ${modAndCreateEvents.length} write events across ${uniqueFiles} file(s) within a 5-second sliding window.`,
        affected_files_count: uniqueFiles,
        confidence_score: 90,
        metadata: {
          event_count: modAndCreateEvents.length,
          rate_per_sec: (modAndCreateEvents.length / (this.windowDurationMs / 1000)).toFixed(1)
        }
      }, now);
    }

    // ==========================================================
    // Rule 3: Rapid Deletion Spike (Shadow Copy / Backup Wipe)
    // ==========================================================
    if (deleteEvents.length >= 4) {
      const uniqueFiles = new Set(deleteEvents.map(e => e.file_name)).size;
      await this.raiseAlert({
        rule_name: 'Rapid Deletion Spike',
        severity: 'HIGH',
        description: `Mass deletion spike detected: ${deleteEvents.length} files removed in quick succession, indicative of backup/shadow copy tampering.`,
        affected_files_count: uniqueFiles,
        confidence_score: 88,
        metadata: {
          deleted_files: deleteEvents.map(e => e.file_name)
        }
      }, now);
    }
  }

  /**
   * Persists alert to database if not in cooldown period
   */
  async handleAlertCooldown(ruleName, now) {
    const lastAlertTime = this.alertCooldowns.get(ruleName) || 0;
    if (now - lastAlertTime < this.cooldownMs) {
      return false; // Suppress duplicate
    }
    this.alertCooldowns.set(ruleName, now);
    return true;
  }

  async raiseAlert(alertData, now) {
    const canAlert = await this.handleAlertCooldown(alertData.rule_name, now);
    if (!canAlert) return;

    try {
      await db.query(`
        INSERT INTO detection_alerts 
          (rule_name, severity, description, affected_files_count, confidence_score, status, metadata)
        VALUES (?, ?, ?, ?, ?, 'ACTIVE', ?)
      `, [
        alertData.rule_name,
        alertData.severity,
        alertData.description,
        alertData.affected_files_count,
        alertData.confidence_score,
        JSON.stringify(alertData.metadata || {})
      ]);

      logger.warn(`🚨 [DETECTION ALERT - ${alertData.severity}] ${alertData.rule_name}: ${alertData.description}`);
    } catch (err) {
      logger.error('Failed to persist detection alert:', err.message);
    }
  }
}

module.exports = new DetectionEngine();
