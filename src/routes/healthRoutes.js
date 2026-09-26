/**
 * Health Check Routes
 * Verifies system operational status, MySQL connectivity, and environment parameters.
 */

const express = require('express');
const router = express.Router();
const db = require('../config/db');

router.get('/', async (req, res) => {
  let dbStatus = 'disconnected';
  let dbLatencyMs = null;
  const start = Date.now();

  try {
    await db.query('SELECT 1');
    dbStatus = 'connected';
    dbLatencyMs = Date.now() - start;
  } catch (error) {
    dbStatus = `error: ${error.message}`;
  }

  res.status(dbStatus === 'connected' ? 200 : 503).json({
    success: dbStatus === 'connected',
    service: 'Ransomware Readiness Assessment & Response Simulator',
    status: dbStatus === 'connected' ? 'healthy' : 'degraded',
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor(process.uptime()),
    database: {
      status: dbStatus,
      latencyMs: dbLatencyMs,
      host: process.env.DB_HOST || 'localhost',
      database: process.env.DB_NAME || 'ransomware_readiness_db'
    },
    environment: process.env.NODE_ENV || 'development'
  });
});

module.exports = router;
