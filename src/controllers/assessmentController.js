/**
 * Assessment Controller
 * Manages assessment instances, question catalogues (domains & controls), and evidence-based answer submissions.
 */

const db = require('../config/db');
const logger = require('../utils/logger');

/**
 * Get all assessment domains and controls catalogue
 * GET /api/assessments/domains
 */
async function getDomainsCatalogue(req, res, next) {
  try {
    const domains = await db.query('SELECT * FROM domains ORDER BY order_index ASC');
    const controls = await db.query('SELECT * FROM controls ORDER BY domain_id ASC, order_index ASC');

    // Group controls by domain_id
    const catalogue = domains.map(domain => {
      return {
        ...domain,
        controls: controls.filter(c => c.domain_id === domain.id)
      };
    });

    return res.status(200).json({
      success: true,
      data: {
        domains: catalogue,
        totalDomains: domains.length,
        totalControls: controls.length
      }
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Create a new assessment instance for an organization
 * POST /api/assessments
 */
async function createAssessment(req, res, next) {
  try {
    const { organization_id, title } = req.body;
    const orgId = parseInt(organization_id, 10);

    if (!organization_id || !title || isNaN(orgId)) {
      return res.status(400).json({
        success: false,
        message: 'Valid Organization ID and Assessment Title are required.'
      });
    }

    // Verify organization exists
    const [org] = await db.query('SELECT id, name FROM organizations WHERE id = ?', [organization_id]);
    if (!org) {
      return res.status(404).json({
        success: false,
        message: `Organization #${organization_id} not found.`
      });
    }

    const result = await db.query(`
      INSERT INTO assessments (organization_id, title, status, assessor_id)
      VALUES (?, ?, 'draft', ?)
    `, [organization_id, title.trim(), req.user.id]);

    const [newAssessment] = await db.query(`
      SELECT 
        a.*,
        o.name AS organization_name,
        u.full_name AS assessor_name
      FROM assessments a
      JOIN organizations o ON a.organization_id = o.id
      LEFT JOIN users u ON a.assessor_id = u.id
      WHERE a.id = ?
    `, [result.insertId]);

    logger.info(`Assessment created: "${title}" (ID: ${result.insertId}) for Organization "${org.name}" by ${req.user.username}`);

    return res.status(201).json({
      success: true,
      message: 'Assessment created successfully.',
      data: {
        assessment: newAssessment
      }
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get assessment details, questions catalogue, and current answers
 * GET /api/assessments/:id
 */
async function getAssessment(req, res, next) {
  try {
    const assessmentId = parseInt(req.params.id, 10);

    if (isNaN(assessmentId)) {
      return res.status(400).json({
        success: false,
        message: 'Valid Assessment ID is required.'
      });
    }

    // 1. Fetch Assessment & Org Details
    const [assessment] = await db.query(`
      SELECT 
        a.*,
        o.name AS organization_name,
        o.industry AS organization_industry,
        o.size AS organization_size,
        o.critical_systems,
        o.backup_rto_hours,
        o.backup_rpo_hours,
        u.full_name AS assessor_name
      FROM assessments a
      JOIN organizations o ON a.organization_id = o.id
      LEFT JOIN users u ON a.assessor_id = u.id
      WHERE a.id = ?
    `, [assessmentId]);

    if (!assessment) {
      return res.status(404).json({
        success: false,
        message: `Assessment #${assessmentId} not found.`
      });
    }

    // 2. Fetch Domains and Controls
    const domains = await db.query('SELECT * FROM domains ORDER BY order_index ASC');
    const controls = await db.query('SELECT * FROM controls ORDER BY domain_id ASC, order_index ASC');

    // 3. Fetch Existing Answers
    const answers = await db.query(`
      SELECT 
        ans.id,
        ans.control_id,
        ans.answer,
        ans.evidence_notes,
        ans.updated_at,
        u.full_name AS updated_by_name
      FROM assessment_answers ans
      LEFT JOIN users u ON ans.updated_by = u.id
      WHERE ans.assessment_id = ?
    `, [assessmentId]);

    // Map answers by control_id for rapid O(1) lookup
    const answersMap = {};
    answers.forEach(a => {
      answersMap[a.control_id] = {
        answer: a.answer,
        evidence_notes: a.evidence_notes,
        updated_at: a.updated_at,
        updated_by_name: a.updated_by_name
      };
    });

    // Structure domains with controls and answer states
    const structuredDomains = domains.map(domain => {
      const domainControls = controls
        .filter(c => c.domain_id === domain.id)
        .map(c => ({
          ...c,
          current_answer: answersMap[c.id] ? answersMap[c.id].answer : null,
          evidence_notes: answersMap[c.id] ? answersMap[c.id].evidence_notes : '',
          updated_at: answersMap[c.id] ? answersMap[c.id].updated_at : null
        }));

      const answeredInDomain = domainControls.filter(c => c.current_answer !== null).length;

      return {
        ...domain,
        total_controls: domainControls.length,
        answered_controls: answeredInDomain,
        controls: domainControls
      };
    });

    const totalControls = controls.length;
    const totalAnswered = Object.keys(answersMap).length;
    const completionPercentage = totalControls > 0 ? Math.round((totalAnswered / totalControls) * 100) : 0;

    return res.status(200).json({
      success: true,
      data: {
        assessment,
        domains: structuredDomains,
        stats: {
          totalControls,
          totalAnswered,
          completionPercentage,
          status: assessment.status
        }
      }
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Save / Update assessment answers and evidence notes
 * POST /api/assessments/:id/answers
 */
async function saveAnswers(req, res, next) {
  try {
    const assessmentId = parseInt(req.params.id, 10);

    if (isNaN(assessmentId)) {
      return res.status(400).json({
        success: false,
        message: 'Valid Assessment ID is required.'
      });
    }

    const { answers } = req.body; // Array of { control_id, answer, evidence_notes }

    if (!Array.isArray(answers) || answers.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Request body must contain an array of answer objects.'
      });
    }

    // Verify assessment exists
    const [assessment] = await db.query('SELECT id FROM assessments WHERE id = ?', [assessmentId]);
    if (!assessment) {
      return res.status(404).json({
        success: false,
        message: `Assessment #${assessmentId} not found.`
      });
    }

    const validAnswers = ['IMPLEMENTED', 'PARTIALLY_IMPLEMENTED', 'NOT_IMPLEMENTED', 'NOT_APPLICABLE'];

    let savedCount = 0;
    for (const item of answers) {
      const { control_id, answer, evidence_notes } = item;

      if (!control_id || !answer || !validAnswers.includes(answer)) {
        continue; // Skip invalid entries
      }

      await db.query(`
        INSERT INTO assessment_answers 
          (assessment_id, control_id, answer, evidence_notes, updated_by)
        VALUES (?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
          answer = VALUES(answer),
          evidence_notes = VALUES(evidence_notes),
          updated_by = VALUES(updated_by),
          updated_at = CURRENT_TIMESTAMP
      `, [
        assessmentId,
        control_id,
        answer,
        evidence_notes ? evidence_notes.trim() : null,
        req.user.id
      ]);

      savedCount++;
    }

    // Update assessment status
    const totalControlsResult = await db.query('SELECT COUNT(id) as total FROM controls');
    const totalAnsweredResult = await db.query(
      'SELECT COUNT(id) as answered FROM assessment_answers WHERE assessment_id = ?',
      [assessmentId]
    );

    const totalControls = totalControlsResult[0].total;
    const totalAnswered = totalAnsweredResult[0].answered;
    const newStatus = totalAnswered >= totalControls ? 'completed' : 'in_progress';

    await db.query('UPDATE assessments SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [
      newStatus,
      assessmentId
    ]);

    logger.info(`Saved ${savedCount} answers for Assessment #${assessmentId}. Status updated to: ${newStatus}`);

    return res.status(200).json({
      success: true,
      message: `Successfully saved ${savedCount} responses.`,
      data: {
        savedCount,
        totalAnswered,
        totalControls,
        completionPercentage: Math.round((totalAnswered / totalControls) * 100),
        status: newStatus
      }
    });
  } catch (error) {
    next(error);
  }
}

/**
 * List all assessments
 * GET /api/assessments
 */
async function listAssessments(req, res, next) {
  try {
    const assessments = await db.query(`
      SELECT 
        a.id,
        a.title,
        a.status,
        a.created_at,
        a.updated_at,
        o.id AS organization_id,
        o.name AS organization_name,
        o.industry AS organization_industry,
        u.full_name AS assessor_name,
        (SELECT COUNT(*) FROM controls) AS total_controls,
        COUNT(ans.id) AS answered_controls,
        r.readiness_score,
        r.risk_level,
        r.maturity_label
      FROM assessments a
      JOIN organizations o ON a.organization_id = o.id
      LEFT JOIN users u ON a.assessor_id = u.id
      LEFT JOIN assessment_answers ans ON a.id = ans.assessment_id
      LEFT JOIN assessment_results r ON a.id = r.assessment_id
      WHERE o.created_by = ?
      GROUP BY a.id
      ORDER BY a.updated_at DESC
    `, [req.user.id]);

    return res.status(200).json({
      success: true,
      data: {
        assessments,
        total: assessments.length
      }
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Trigger scoring, risk & maturity calculation for an assessment
 * POST /api/assessments/:id/calculate
 */
async function calculateAssessmentScore(req, res, next) {
  try {
    const assessmentId = parseInt(req.params.id, 10);

    if (isNaN(assessmentId)) {
      return res.status(400).json({
        success: false,
        message: 'Valid Assessment ID is required.'
      });
    }

    const scoringEngine = require('../services/scoringEngine');
    
    const results = await scoringEngine.calculateAssessment(assessmentId);

    return res.status(200).json({
      success: true,
      message: 'Assessment score, risk rating, and maturity model calculated successfully.',
      data: {
        results
      }
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get stored assessment scoring and maturity results
 * GET /api/assessments/:id/results
 */
async function getAssessmentResults(req, res, next) {
  try {
    const assessmentId = parseInt(req.params.id, 10);

    if (isNaN(assessmentId)) {
      return res.status(400).json({
        success: false,
        message: 'Valid Assessment ID is required.'
      });
    }

    const [existingResult] = await db.query(
      'SELECT * FROM assessment_results WHERE assessment_id = ?',
      [assessmentId]
    );

    if (existingResult) {
      // Parse JSON columns
      const parsed = {
        ...existingResult,
        critical_fails_details: typeof existingResult.critical_fails_details === 'string' 
          ? JSON.parse(existingResult.critical_fails_details) 
          : existingResult.critical_fails_details,
        domain_scores: typeof existingResult.domain_scores === 'string'
          ? JSON.parse(existingResult.domain_scores)
          : existingResult.domain_scores
      };

      return res.status(200).json({
        success: true,
        data: {
          results: parsed
        }
      });
    }

    // If not calculated yet, run calculation now
    const scoringEngine = require('../services/scoringEngine');
    const results = await scoringEngine.calculateAssessment(assessmentId);

    return res.status(200).json({
      success: true,
      data: {
        results
      }
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getDomainsCatalogue,
  createAssessment,
  getAssessment,
  saveAnswers,
  listAssessments,
  calculateAssessmentScore,
  getAssessmentResults
};
