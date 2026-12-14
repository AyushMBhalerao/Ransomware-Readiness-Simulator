const { owned } = require('../middleware/ownership');
/**
 * Assessment Routes
 * Maps /api/assessments endpoints to controller actions.
 */

const express = require('express');
const router = express.Router();
const assessmentController = require('../controllers/assessmentController');
const { authenticateToken } = require('../middleware/authMiddleware');

// All assessment routes require authentication
router.use(authenticateToken);

// Catalogue of domains and controls
router.get('/domains', assessmentController.getDomainsCatalogue);

// Assessments CRUD & Answer submissions
router.post('/', owned('organization', r => r.body.organization_id), assessmentController.createAssessment);
router.get('/', assessmentController.listAssessments);
router.get('/:id', owned('assessment', r => r.params.id), assessmentController.getAssessment);
router.post('/:id/answers', owned('assessment', r => r.params.id), assessmentController.saveAnswers);

// Phase 3: Scoring & Risk Engine Calculations
router.post('/:id/calculate', owned('assessment', r => r.params.id), assessmentController.calculateAssessmentScore);
router.get('/:id/results', owned('assessment', r => r.params.id), assessmentController.getAssessmentResults);

module.exports = router;
