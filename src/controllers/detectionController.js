/**
 * Detection Controller
 * Provides endpoints for live telemetry events, ransomware alerts, and sandbox management.
 */

const db = require('../config/db');
const sandboxAgent = require('../services/sandboxAgent');
const logger = require('../utils/logger');
const path = require('path');
const fs = require('fs');

/**
 * Get recent file telemetry events from the sandbox
 * GET /api/detection/events
 */
async function getEvents(req, res, next) {
  try {
    const limit = parseInt(req.query.limit, 10) || 50;

    const events = await db.query(`
      SELECT * FROM detection_events 
      ORDER BY id DESC 
      LIMIT ?
    `, [limit]);

    const totalEventsResult = await db.query('SELECT COUNT(*) as count FROM detection_events');

    return res.status(200).json({
      success: true,
      data: {
        events,
        total: totalEventsResult[0].count
      }
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get active ransomware detection alerts
 * GET /api/detection/alerts
 */
async function getAlerts(req, res, next) {
  try {
    const alerts = await db.query(`
      SELECT * FROM detection_alerts 
      ORDER BY id DESC 
      LIMIT 50
    `);

    const parsedAlerts = alerts.map(a => ({
      ...a,
      metadata: typeof a.metadata === 'string' ? JSON.parse(a.metadata) : a.metadata
    }));

    const criticalCount = alerts.filter(a => a.severity === 'CRITICAL').length;
    const highCount = alerts.filter(a => a.severity === 'HIGH').length;

    return res.status(200).json({
      success: true,
      data: {
        alerts: parsedAlerts,
        total: alerts.length,
        summary: {
          critical: criticalCount,
          high: highCount,
          medium: alerts.filter(a => a.severity === 'MEDIUM').length
        }
      }
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get live sandbox agent status
 * GET /api/detection/status
 */
async function getStatus(req, res, next) {
  try {
    const status = sandboxAgent.getStatus();
    return res.status(200).json({
      success: true,
      data: status
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Reset / Clear telemetry and alert logs
 * POST /api/detection/clear
 */
async function clearLogs(req, res, next) {
  try {
    await db.query('DELETE FROM detection_events');
    await db.query('DELETE FROM detection_alerts');

    logger.info(`Telemetry and alert logs cleared by user #${req.user.id}`);

    return res.status(200).json({
      success: true,
      message: 'Telemetry events and detection alert logs cleared successfully.'
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Reset sandbox directory to fresh dummy files
 * POST /api/detection/reset
 */
async function resetSandbox(req, res, next) {
  try {
    const result = sandboxAgent.resetSandbox();
    return res.status(200).json({
      success: true,
      message: 'Sandbox directory restored with clean dummy test files.',
      data: result
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Trigger programmatic safe attack simulation
 * POST /api/detection/simulate
 */
async function triggerSimulation(req, res, next) {
  try {
    const sandboxDir = path.resolve(process.cwd(), process.env.SANDBOX_PATH || './sandbox');
    if (!fs.existsSync(sandboxDir)) {
      fs.mkdirSync(sandboxDir, { recursive: true });
    }

    // 1. Provision 6 test files
    const testFiles = ['sales_pitch.docx', 'client_list.xlsx', 'sql_dump.bak', 'tax_filing.pdf'];
    for (const f of testFiles) {
      fs.writeFileSync(path.join(sandboxDir, f), `SAFE TELEMETRY DATA ${Date.now()}`);
    }

    // 2. Rapid modify burst
    for (let i = 0; i < 4; i++) {
      const p = path.join(sandboxDir, testFiles[i]);
      if (fs.existsSync(p)) {
        fs.appendFileSync(p, `\n[BURST_MODIFICATION_${Date.now()}]`);
      }
    }

    // 3. Rename to .locked
    for (let i = 0; i < 3; i++) {
      const oldP = path.join(sandboxDir, testFiles[i]);
      const newP = path.join(sandboxDir, `${testFiles[i]}.locked`);
      if (fs.existsSync(oldP)) {
        fs.renameSync(oldP, newP);
      }
    }

    return res.status(200).json({
      success: true,
      message: 'Simulated attack pattern executed in ./sandbox. Telemetry captured.'
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getEvents,
  getAlerts,
  getStatus,
  clearLogs,
  resetSandbox,
  triggerSimulation
};
