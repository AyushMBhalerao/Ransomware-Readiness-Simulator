/**
 * Detection Routes
 * Maps /api/detection endpoints to controller actions.
 */

const express = require('express');
const router = express.Router();
const detectionController = require('../controllers/detectionController');
const { authenticateToken } = require('../middleware/authMiddleware');

// All detection endpoints require authentication
router.use(authenticateToken);

router.get('/events', detectionController.getEvents);
router.get('/alerts', detectionController.getAlerts);
router.get('/status', detectionController.getStatus);
router.post('/clear', detectionController.clearLogs);
router.post('/reset', detectionController.resetSandbox);
router.post('/simulate', detectionController.triggerSimulation);

module.exports = router;
