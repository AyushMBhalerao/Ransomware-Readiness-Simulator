const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const { authenticateToken } = require('../middleware/authMiddleware');
const service = require('../services/intelligenceService');
const db = require('../config/db');
router.use(authenticateToken);
router.use(rateLimit({ windowMs: 60000, limit: 30 }));
const wrap = fn => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);
router.post('/telemetry', wrap(async (req, res) => {
  const { endpoint_id, events, window_seconds = 10 } = req.body;
  const kinds = ['CREATE', 'MODIFY', 'DELETE', 'RENAME'];
  if (typeof endpoint_id !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(endpoint_id) ||
      !Number.isFinite(window_seconds) || window_seconds < 1 || window_seconds > 300 ||
      !Array.isArray(events) || events.length < 1 || events.length > 500 ||
      events.some(e => !e || !kinds.includes(e.event_type) || typeof e.file_path !== 'string' || !e.file_path.length ||
        e.file_path.length > 255 || !Number.isFinite(e.timestamp) || e.timestamp < 0)) {
    return res.status(400).json({ success: false, message: 'Invalid telemetry batch' });
  }
  const sanitized = events.map(({ event_type, file_path, timestamp }) => ({ event_type, file_path, timestamp }));
  const id = await service.enqueue({ user_id: req.user.id, endpoint_id, events: sanitized, window_seconds });
  res.status(202).json({ success: true, data: { id } });
}));
router.get('/telemetry', wrap(async (req, res) => {
  res.json({ success: true, data: await db.query('SELECT id,endpoint_id,result,created_at FROM intelligence_batches WHERE user_id=? ORDER BY created_at DESC LIMIT 100', [req.user.id]) });
}));
router.post('/simulate', wrap(async (req, res) => {
  res.json({ success: true, data: await service.callAI('simulate', req.body) });
}));
router.get('/analyst/status', wrap(async (req, res) => {
  res.json({ success: true, data: await service.callAI('analyst/status') });
}));
router.post('/analyst', wrap(async (req, res) => {
  const { assessment_id } = req.body;
  const question = typeof req.body.question === 'string' ? req.body.question.trim() : '';
  if (question.length < 3 || question.length > 2000) return res.status(400).json({ success: false, message: 'Question must contain 3–2000 characters' });
  const previous_question = req.body.previous_question;
  if (previous_question !== undefined && (typeof previous_question !== 'string' || previous_question.length > 500)) return res.status(400).json({ success: false, message: 'Invalid previous question' });
  let context = {};
  if (assessment_id !== undefined) {
    if (!Number.isSafeInteger(assessment_id) || assessment_id <= 0) return res.status(400).json({ success: false, message: 'Invalid assessment ID' });
    const rows = await db.query(`SELECT a.id,a.title,r.readiness_score,r.risk_level,r.domain_scores
      FROM assessments a JOIN organizations o ON o.id=a.organization_id
      LEFT JOIN assessment_results r ON r.assessment_id=a.id WHERE a.id=? AND o.created_by=?`, [assessment_id, req.user.id]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'Assessment not found' });
    context = rows[0];
  }
  res.json({ success: true, data: await service.callAI('analyst', { question, context, previous_question }) });
}));
router.get('/threats', wrap(async (req, res) => {
  res.json({ success: true, data: await require('../services/threatIntelligence').knownExploited() });
}));
module.exports = router;
