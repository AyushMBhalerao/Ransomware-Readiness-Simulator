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
app.use(express.json({ limit: '256kb' }));
if (process.env.TRUST_PROXY === '1') app.set('trust proxy', 1);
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

// Serve just the browser bundles required by the local UI.
const browserAssets = {
  'chart.js': 'chart.js/dist/chart.umd.min.js',
  'marked.js': 'marked/lib/marked.umd.js',
  'purify.js': 'dompurify/dist/purify.min.js',
  'inter.woff2': '@fontsource-variable/inter/files/inter-latin-wght-normal.woff2'
};
for (const [url, file] of Object.entries(browserAssets)) {
  app.get('/assets/' + url, (req, res) => res.sendFile(path.join(__dirname, '../node_modules', file)));
}

// 2. Static Frontend Assets
app.use(express.static(path.join(__dirname, '../public')));

// 3. API Routes
app.use('/api/intelligence', require('./routes/intelligenceRoutes'));
app.use('/api/health', healthRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/organizations', organizationRoutes);
app.use('/api/assessments', assessmentRoutes);
app.use('/api/detection', (req, res, next) => {
  if (process.env.NODE_ENV === 'production' || process.env.ENABLE_LOCAL_SANDBOX !== 'true') return res.status(403).json({ success: false, message: 'Shared local sandbox is disabled. Use opt-in endpoint telemetry.' });
  next();
}, detectionRoutes);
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
    if (process.env.ENABLE_LOCAL_SANDBOX === 'true' && process.env.NODE_ENV !== 'production') sandboxAgent.start();

    const server = require('http').createServer(app);
    const io = new (require('socket.io').Server)(server);
    io.use((socket, next) => {
      try {
        socket.user = require('jsonwebtoken').verify(socket.handshake.auth.token, require('./config/security').JWT_SECRET);
        next();
      } catch { next(new Error('Unauthorized')); }
    });
    io.on('connection', socket => {
      socket.join(`user:${socket.user.id}`);
      const remaining = Math.max(0, socket.user.exp * 1000 - Date.now());
      const timer = setTimeout(() => socket.disconnect(true), remaining);
      socket.on('disconnect', () => clearTimeout(timer));
    });
    if (process.env.ENABLE_INTELLIGENCE === 'true') await require('./services/intelligenceService').initialize(io);
    server.listen(PORT, () => {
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

if (require.main === module) startServer();

module.exports = app;
