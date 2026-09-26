/**
 * Simulator Controller
 * Provides endpoints for What-If Ransomware Simulation scenarios and execution runs.
 */

const db = require('../config/db');
const simulatorEngine = require('../services/simulatorEngine');
const logger = require('../utils/logger');

/**
 * Fetch all available scenario templates
 * GET /api/simulator/scenarios
 */
async function getScenarios(req, res, next) {
  try {
    const scenarios = await db.query('SELECT * FROM scenarios ORDER BY id ASC');
    
    const parsedScenarios = scenarios.map(s => ({
      ...s,
      relevant_domains: typeof s.relevant_domains === 'string' ? JSON.parse(s.relevant_domains) : s.relevant_domains
    }));

    return res.status(200).json({
      success: true,
      data: {
        scenarios: parsedScenarios,
        total: scenarios.length
      }
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Run dynamic What-If simulation
 * POST /api/simulator/run
 */
async function runSimulation(req, res, next) {
  try {
    const { assessment_id, scenario_id, exposure_level } = req.body;
    const parsedAssessmentId = parseInt(assessment_id, 10);
    const parsedScenarioId = parseInt(scenario_id, 10);

    if (!assessment_id || !scenario_id || isNaN(parsedAssessmentId) || isNaN(parsedScenarioId)) {
      return res.status(400).json({
        success: false,
        message: 'Assessment ID and Scenario ID must be valid numbers.'
      });
    }

    const exposure = parseInt(exposure_level, 10) || 50;
    const result = await simulatorEngine.runSimulation(
      parseInt(assessment_id, 10),
      parseInt(scenario_id, 10),
      exposure
    );

    logger.info(`What-If Simulation executed: Assessment #${assessment_id}, Scenario #${scenario_id}, Risk: ${result.scenario_risk_level}`);

    return res.status(200).json({
      success: true,
      message: 'Simulation executed successfully.',
      data: {
        simulation: result
      }
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Fetch past simulation runs for an assessment
 * GET /api/simulator/runs/:assessment_id
 */
async function getRuns(req, res, next) {
  try {
    const assessmentId = parseInt(req.params.assessment_id, 10);

    if (isNaN(assessmentId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid assessment ID.'
      });
    }

    const runs = await db.query(`
      SELECT sr.*, s.scenario_code, s.title as scenario_title
      FROM scenario_runs sr
      JOIN scenarios s ON sr.scenario_id = s.id
      WHERE sr.assessment_id = ?
      ORDER BY sr.id DESC
      LIMIT 20
    `, [assessmentId]);

    const parsedRuns = runs.map(r => ({
      ...r,
      breakdown: typeof r.breakdown_json === 'string' ? JSON.parse(r.breakdown_json) : r.breakdown_json
    }));

    return res.status(200).json({
      success: true,
      data: {
        runs: parsedRuns,
        total: runs.length
      }
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getScenarios,
  runSimulation,
  getRuns
};
