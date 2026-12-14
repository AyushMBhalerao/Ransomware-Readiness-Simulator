/**
 * Organization Profile Controller
 * Manages target organization profiles, industry types, and operational recovery parameters.
 */

const db = require('../config/db');
const logger = require('../utils/logger');

/**
 * Create a new organization profile
 * POST /api/organizations
 */
async function createOrganization(req, res, next) {
  try {
    const { name, industry, size, critical_systems, backup_rto_hours, backup_rpo_hours } = req.body;

    if (!name || !industry) {
      return res.status(400).json({
        success: false,
        message: 'Organization Name and Industry are required fields.'
      });
    }

    const validSizes = ['1-50', '51-200', '201-1000', '1000+'];
    const orgSize = validSizes.includes(size) ? size : '51-200';

    const rto = parseInt(backup_rto_hours, 10) || 24;
    const rpo = parseInt(backup_rpo_hours, 10) || 12;

    const result = await db.query(`
      INSERT INTO organizations 
        (name, industry, size, critical_systems, backup_rto_hours, backup_rpo_hours, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `, [
      name.trim(),
      industry.trim(),
      orgSize,
      critical_systems ? critical_systems.trim() : null,
      rto,
      rpo,
      req.user.id
    ]);

    const [createdOrganization] = await db.query(
      'SELECT * FROM organizations WHERE id = ?',
      [result.insertId]
    );

    logger.info(`Organization profile created: "${name}" (ID: ${result.insertId}) by user #${req.user.id}`);

    return res.status(201).json({
      success: true,
      message: 'Organization profile created successfully.',
      data: {
        organization: createdOrganization
      }
    });
  } catch (error) {
    next(error);
  }
}

/**
 * List all organizations with summary metadata
 * GET /api/organizations
 */
async function listOrganizations(req, res, next) {
  try {
    const orgs = await db.query(`
      SELECT 
        o.id,
        o.name,
        o.industry,
        o.size,
        o.critical_systems,
        o.backup_rto_hours,
        o.backup_rpo_hours,
        o.created_at,
        u.full_name AS created_by_name,
        COUNT(a.id) AS assessment_count
      FROM organizations o
      LEFT JOIN users u ON o.created_by = u.id
      LEFT JOIN assessments a ON o.id = a.organization_id
      WHERE o.created_by = ?
      GROUP BY o.id
      ORDER BY o.created_at DESC
    `, [req.user.id]);

    return res.status(200).json({
      success: true,
      data: {
        organizations: orgs,
        total: orgs.length
      }
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get organization profile details by ID
 * GET /api/organizations/:id
 */
async function getOrganization(req, res, next) {
  try {
    const orgId = parseInt(req.params.id, 10);

    if (isNaN(orgId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid organization ID provided.'
      });
    }

    const [org] = await db.query(`
      SELECT 
        o.*,
        u.full_name AS created_by_name
      FROM organizations o
      LEFT JOIN users u ON o.created_by = u.id
      WHERE o.id = ?
    `, [orgId]);

    if (!org) {
      return res.status(404).json({
        success: false,
        message: `Organization #${orgId} not found.`
      });
    }

    const assessments = await db.query(`
      SELECT 
        a.id,
        a.title,
        a.status,
        a.created_at,
        a.updated_at,
        u.full_name AS assessor_name,
        COUNT(ans.id) AS answered_controls_count
      FROM assessments a
      LEFT JOIN users u ON a.assessor_id = u.id
      LEFT JOIN assessment_answers ans ON a.id = ans.assessment_id
      WHERE a.organization_id = ?
      GROUP BY a.id
      ORDER BY a.created_at DESC
    `, [orgId]);

    return res.status(200).json({
      success: true,
      data: {
        organization: org,
        assessments
      }
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  createOrganization,
  listOrganizations,
  getOrganization
};
