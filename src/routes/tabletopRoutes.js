/**
 * Tabletop Routes (Phase 9)
 * Maps /api/tabletop endpoints to TabletopController actions.
 */

const express = require('express');
const router = express.Router();
const tabletopController = require('../controllers/tabletopController');
const { authenticateToken } = require('../middleware/authMiddleware');

// Require JWT authentication for all tabletop endpoints
router.use(authenticateToken);

// Scenario Discovery
router.get('/scenarios', tabletopController.getScenarios);

// Run Lifecycle
router.post('/runs', tabletopController.startRun);
router.get('/runs/:assessmentId', tabletopController.getRunHistory);
router.get('/runs/:runId/summary', tabletopController.getRunSummary);

// Story Traversal & Choice Execution
router.get('/node/:nodeId', tabletopController.getNode);
router.post('/choice', tabletopController.submitChoice);

module.exports = router;
