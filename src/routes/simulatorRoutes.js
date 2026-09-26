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
router.post('/run', simulatorController.runSimulation);
router.get('/runs/:assessment_id', simulatorController.getRuns);

module.exports = router;
