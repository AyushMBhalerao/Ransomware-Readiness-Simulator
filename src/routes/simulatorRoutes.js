const { owned } = require('../middleware/ownership');
/**
 * Simulator Routes
 * Maps /api/simulator endpoints to controller actions.
 */

const express = require('express');
const router = express.Router();
const simulatorController = require('../controllers/simulatorController');
const { authenticateToken } = require('../middleware/authMiddleware');

// Require authentication for all simulator endpoints
router.use(authenticateToken);

router.get('/scenarios', simulatorController.getScenarios);
router.post('/run', owned('assessment', r => r.body.assessment_id), simulatorController.runSimulation);
router.get('/runs/:assessment_id', owned('assessment', r => r.params.assessment_id), simulatorController.getRuns);

module.exports = router;
