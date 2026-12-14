const { owned } = require('../middleware/ownership');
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
router.get('/assessment/:assessmentId', owned('assessment', r => r.params.assessmentId), recommendationController.getRecommendations);
router.post('/generate', owned('assessment', r => r.body.assessment_id), recommendationController.generateRecommendations);
router.patch('/:id/status', owned('recommendation', r => r.params.id), recommendationController.updateRecommendationStatus);

module.exports = router;
