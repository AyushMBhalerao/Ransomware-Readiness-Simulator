/**
 * Visualization & Analytics Controller
 * Handles HTTP requests for multi-domain radar charts, industry benchmark overlays,
 * maturity distribution histograms, and risk/readiness gauges.
 */

const visualizationService = require('../services/visualizationService');
const logger = require('../utils/logger');

class VisualizationController {
  /**
   * GET /api/visualization/assessment/:id
   * Fetch Chart.js-ready visualization payload for a specific assessment
   */
  async getVisualizationData(req, res, next) {
    try {
      const assessmentId = parseInt(req.params.id, 10);
      const requestedBenchmark = req.query.benchmark || null;

      if (isNaN(assessmentId)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid assessment ID provided.'
        });
      }

      const data = await visualizationService.getVisualizationData(assessmentId, requestedBenchmark);

      return res.status(200).json({
        success: true,
        message: 'Visualization datasets generated successfully.',
        data
      });
    } catch (error) {
      logger.error('Error generating visualization data:', error.message);
      next(error);
    }
  }

  /**
   * GET /api/visualization/benchmarks
   * Fetch list of available industry benchmark baselines
   */
  async getBenchmarks(req, res, next) {
    try {
      const benchmarks = visualizationService.getAvailableBenchmarks();

      return res.status(200).json({
        success: true,
        data: {
          benchmarks
        }
      });
    } catch (error) {
      logger.error('Error fetching benchmarks:', error.message);
      next(error);
    }
  }
}

module.exports = new VisualizationController();
