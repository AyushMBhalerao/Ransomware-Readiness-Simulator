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
router.post('/', assessmentController.createAssessment);
router.get('/', assessmentController.listAssessments);
router.get('/:id', assessmentController.getAssessment);
router.post('/:id/answers', assessmentController.saveAnswers);

// Phase 3: Scoring & Risk Engine Calculations
router.post('/:id/calculate', assessmentController.calculateAssessmentScore);
router.get('/:id/results', assessmentController.getAssessmentResults);

module.exports = router;
