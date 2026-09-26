/**
 * Recommendation Controller
 * Handles generation, retrieval, and status updates for assessment remediation recommendations.
 */

const recommendationEngine = require('../services/recommendationEngine');
const logger = require('../utils/logger');

/**
 * Fetch or generate recommendations for an assessment
 * GET /api/recommendations/assessment/:assessmentId
 */
async function getRecommendations(req, res, next) {
  try {
    const assessmentId = parseInt(req.params.assessmentId, 10);
    const forceRefresh = req.query.refresh === 'true';

    if (!assessmentId || isNaN(assessmentId)) {
      return res.status(400).json({
        success: false,
        message: 'Valid Assessment ID is required.'
      });
    }

    const result = await recommendationEngine.generateOrGetRecommendations(assessmentId, forceRefresh);

    return res.status(200).json({
      success: true,
      data: result
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Force generate/refresh recommendations for an assessment
 * POST /api/recommendations/generate
 */
async function generateRecommendations(req, res, next) {
  try {
    const { assessment_id, force_refresh } = req.body;
    const assessmentId = parseInt(assessment_id, 10);

    if (!assessmentId || isNaN(assessmentId)) {
      return res.status(400).json({
        success: false,
        message: 'Valid Assessment ID parameter is required.'
      });
    }

    const result = await recommendationEngine.generateOrGetRecommendations(assessmentId, force_refresh !== false);

    logger.info(`Remediation Plan Generated: Assessment #${assessmentId}, Total Items: ${result.metrics.totalActionItems}, Quick Wins: ${result.metrics.quickWinsCount}`);

    return res.status(200).json({
      success: true,
      message: 'Remediation plan generated successfully.',
      data: result
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Update the status of a specific recommendation item
 * PATCH /api/recommendations/:id/status
 */
async function updateRecommendationStatus(req, res, next) {
  try {
    const recommendationId = parseInt(req.params.id, 10);
    const { status } = req.body;

    const validStatuses = ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'ACCEPTED_RISK'];
    if (!recommendationId || isNaN(recommendationId) || !status || !validStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Valid Recommendation ID and allowed status (${validStatuses.join(', ')}) are required.`
      });
    }

    const updatedPlan = await recommendationEngine.updateStatus(recommendationId, status);

    logger.info(`Recommendation #${recommendationId} status updated to "${status}" by user ${req.user.username}`);

    return res.status(200).json({
      success: true,
      message: `Recommendation status updated to ${status}.`,
      data: updatedPlan
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Fetch all master recommendation templates
 * GET /api/recommendations/templates
 */
async function getTemplates(req, res, next) {
  try {
    const templates = await recommendationEngine.getAllTemplates();

    return res.status(200).json({
      success: true,
      data: {
        templates,
        total: templates.length
      }
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getRecommendations,
  generateRecommendations,
  updateRecommendationStatus,
  getTemplates
};
