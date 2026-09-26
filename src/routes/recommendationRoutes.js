/**
 * Recommendation Routes
 * Maps /api/recommendations endpoints to controller actions.
 */

const express = require('express');
const router = express.Router();
const recommendationController = require('../controllers/recommendationController');
const { authenticateToken } = require('../middleware/authMiddleware');

// Require authentication for all recommendation endpoints
router.use(authenticateToken);

router.get('/templates', recommendationController.getTemplates);
router.get('/assessment/:assessmentId', recommendationController.getRecommendations);
router.post('/generate', recommendationController.generateRecommendations);
router.patch('/:id/status', recommendationController.updateRecommendationStatus);

module.exports = router;
