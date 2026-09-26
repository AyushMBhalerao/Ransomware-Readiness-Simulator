/**
 * Main Express Application Server
 * Ransomware Readiness Assessment & Response Simulator
 */

const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const path = require('path');
require('dotenv').config();

const logger = require('./utils/logger');
const db = require('./config/db');
const authRoutes = require('./routes/authRoutes');
const healthRoutes = require('./routes/healthRoutes');
const organizationRoutes = require('./routes/organizationRoutes');
const assessmentRoutes = require('./routes/assessmentRoutes');
const detectionRoutes = require('./routes/detectionRoutes');
const simulatorRoutes = require('./routes/simulatorRoutes');
const recommendationRoutes = require('./routes/recommendationRoutes');
const visualizationRoutes = require('./routes/visualizationRoutes');
const reportRoutes = require('./routes/reportRoutes');
const tabletopRoutes = require('./routes/tabletopRoutes');
const sandboxAgent = require('./services/sandboxAgent');
const { errorHandler, notFoundHandler } = require('./middleware/errorHandler');

const app = express();
const PORT = process.env.PORT || 3000;

// 1. Core Middlewares
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Custom HTTP request logger using morgan
app.use(
  morgan((tokens, req, res) => {
    return `${tokens.method(req, res)} ${tokens.url(req, res)} ${tokens.status(req, res)} - ${tokens['response-time'](req, res)} ms`;
  }, {
    stream: {
      write: (message) => logger.http(message.trim())
    }
  })
);

// 2. Static Frontend Assets
app.use(express.static(path.join(__dirname, '../public')));

// 3. API Routes
app.use('/api/health', healthRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/organizations', organizationRoutes);
app.use('/api/assessments', assessmentRoutes);
app.use('/api/detection', detectionRoutes);
app.use('/api/simulator', simulatorRoutes);
app.use('/api/recommendations', recommendationRoutes);
app.use('/api/visualization', visualizationRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/tabletop', tabletopRoutes);

// Frontend Page Route Aliases
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/index.html'));
});

app.get('/dashboard', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/dashboard.html'));
});

// 4. Fallback 404 & Error Handling
app.use('/api/*', notFoundHandler);
app.use(errorHandler);

// 5. Bootstrap Server, Database & Safe Sandbox Monitor
async function startServer() {
  try {
    console.log(`
  =============================================================
   🛡️  RANSOMWARE READINESS ASSESSMENT & RESPONSE SIMULATOR  🛡️
  =============================================================
   Final-Year Cybersecurity Engineering Platform (Safe & Local)
  =============================================================
    `);

    logger.info('Initializing system and verifying MySQL database connection...');
    await db.initDatabase();

    // Start Safe Sandbox File Monitoring Agent (Phase 4)
    sandboxAgent.start();

    app.listen(PORT, () => {
      logger.success(`Server is running live at: http://localhost:${PORT}`);
      logger.info(`Authentication Portal: http://localhost:${PORT}`);
      logger.info(`Dashboard Shell:       http://localhost:${PORT}/dashboard`);
      logger.info(`API Health Endpoint:   http://localhost:${PORT}/api/health`);
    });
  } catch (error) {
    logger.error('Failed to start server due to database or configuration failure:', error.message);
    process.exit(1);
  }
}

startServer();

module.exports = app;
