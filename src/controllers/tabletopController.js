/**
 * Tabletop Controller (Phase 9)
 * Handles endpoints for interactive incident response tabletop exercises,
 * branching story navigation, choice submission, run history, and debrief reports.
 */

const tabletopEngine = require('../services/tabletopEngine');
const logger = require('../utils/logger');

class TabletopController {
  /**
   * Fetch all available tabletop scenarios
   * GET /api/tabletop/scenarios
   */
  async getScenarios(req, res, next) {
    try {
      const scenarios = await tabletopEngine.getScenarios();
      return res.status(200).json({
        success: true,
        message: 'Tabletop scenarios retrieved successfully.',
        data: {
          scenarios,
          total: scenarios.length
        }
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Start a new tabletop exercise run
   * POST /api/tabletop/runs
   * Body: { assessment_id, scenario_id }
   */
  async startRun(req, res, next) {
    try {
      const { assessment_id, scenario_id } = req.body;
      const parsedAssessmentId = parseInt(assessment_id, 10);
      const parsedScenarioId = parseInt(scenario_id, 10);

      if (!assessment_id || !scenario_id || isNaN(parsedAssessmentId) || isNaN(parsedScenarioId)) {
        return res.status(400).json({
          success: false,
          message: 'Assessment ID and Scenario ID must be valid numbers.'
        });
      }

      const result = await tabletopEngine.startRun(
        parseInt(assessment_id, 10),
        parseInt(scenario_id, 10)
      );

      logger.info(`Tabletop exercise initiated: Assessment #${assessment_id}, Run #${result.run_id}`);

      return res.status(201).json({
        success: true,
        message: 'Tabletop exercise run started successfully.',
        data: result
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Fetch past runs for a given assessment
   * GET /api/tabletop/runs/:assessmentId
   */
  async getRunHistory(req, res, next) {
    try {
      const assessmentId = parseInt(req.params.assessmentId, 10);

      if (!assessmentId || isNaN(assessmentId)) {
        return res.status(400).json({
          success: false,
          message: 'Valid Assessment ID is required.'
        });
      }

      const runs = await tabletopEngine.getRunHistory(assessmentId);

      return res.status(200).json({
        success: true,
        message: 'Tabletop exercise history retrieved.',
        data: {
          runs,
          total: runs.length
        }
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get specific node and its choices
   * GET /api/tabletop/node/:nodeId
   */
  async getNode(req, res, next) {
    try {
      const nodeId = parseInt(req.params.nodeId, 10);

      if (!nodeId || isNaN(nodeId)) {
        return res.status(400).json({
          success: false,
          message: 'Valid Node ID is required.'
        });
      }

      const nodeData = await tabletopEngine.getNode(nodeId);

      return res.status(200).json({
        success: true,
        message: 'Node data retrieved successfully.',
        data: nodeData
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Submit a player decision choice
   * POST /api/tabletop/choice
   * Body: { run_id, choice_id }
   */
  async submitChoice(req, res, next) {
    try {
      const { run_id, choice_id } = req.body;
      const parsedRunId = parseInt(run_id, 10);
      const parsedChoiceId = parseInt(choice_id, 10);

      if (!run_id || !choice_id || isNaN(parsedRunId) || isNaN(parsedChoiceId)) {
        return res.status(400).json({
          success: false,
          message: 'Run ID and Choice ID must be valid numbers.'
        });
      }

      const result = await tabletopEngine.submitChoice(
        parseInt(run_id, 10),
        parseInt(choice_id, 10)
      );

      return res.status(200).json({
        success: true,
        message: result.is_terminal ? 'Scenario reached terminal outcome.' : 'Choice processed successfully.',
        data: result
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get full summary & debrief of a completed run
   * GET /api/tabletop/runs/:runId/summary
   */
  async getRunSummary(req, res, next) {
    try {
      const runId = parseInt(req.params.runId, 10);

      if (!runId || isNaN(runId)) {
        return res.status(400).json({
          success: false,
          message: 'Valid Run ID is required.'
        });
      }

      const summary = await tabletopEngine.getRunSummary(runId);

      return res.status(200).json({
        success: true,
        message: 'Run summary retrieved successfully.',
        data: summary
      });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new TabletopController();
