const { owned } = require('../middleware/ownership');
/**
 * Visualization & Analytics API Routes
 */

const express = require('express');
const router = express.Router();
const visualizationController = require('../controllers/visualizationController');
const { authenticateToken } = require('../middleware/authMiddleware');

// Protect all visualization endpoints with JWT authentication
router.use(authenticateToken);

// GET /api/visualization/benchmarks
router.get('/benchmarks', visualizationController.getBenchmarks);

// GET /api/visualization/assessment/:id
router.get('/assessment/:id', owned('assessment', r => r.params.id), visualizationController.getVisualizationData);

module.exports = router;
