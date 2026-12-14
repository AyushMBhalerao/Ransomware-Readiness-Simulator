const { owned } = require('../middleware/ownership');
/**
 * PDF Reports API Routes
 */

const express = require('express');
const router = express.Router();
const reportController = require('../controllers/reportController');
const { authenticateToken } = require('../middleware/authMiddleware');

// Protect all report endpoints with JWT authentication
router.use(authenticateToken);

// GET /api/reports/:assessmentId/executive
router.get('/:assessmentId/executive', owned('assessment', r => r.params.assessmentId), reportController.getExecutiveReport);

// GET /api/reports/:assessmentId/technical
router.get('/:assessmentId/technical', owned('assessment', r => r.params.assessmentId), reportController.getTechnicalReport);

module.exports = router;
