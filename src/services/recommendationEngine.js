/**
 * Prioritized Recommendations Engine
 * Dynamically generates ROI-ranked remediation action plans based on active assessment answers.
 * Formula: Priority Score = (Control Criticality Weight × Domain Weight × Risk Exposure × Risk Reduction) / Effort Factor
 */

const db = require('../config/db');
const logger = require('../utils/logger');

// Effort Divisors for ROI Prioritization
const EFFORT_FACTORS = {
  'Low': 1.0,
  'Medium': 1.75,
  'High': 2.75
};

// Categorization mapping logic
const TIER_MAPPING = {
  // Immediate Quick Wins: High Impact, Low Effort, Fast Implementation
  'NET-03': 'IMMEDIATE_QUICK_WIN',
  'IAM-01': 'IMMEDIATE_QUICK_WIN',
  'IAM-02': 'IMMEDIATE_QUICK_WIN',
  'NET-02': 'IMMEDIATE_QUICK_WIN',
  'LOG-02': 'IMMEDIATE_QUICK_WIN',
  'EML-02': 'IMMEDIATE_QUICK_WIN',
  'EML-03': 'IMMEDIATE_QUICK_WIN',
  'AWR-03': 'IMMEDIATE_QUICK_WIN',
  'IRP-03': 'IMMEDIATE_QUICK_WIN',
  'EDR-03': 'IMMEDIATE_QUICK_WIN',

  // Strategic Core Projects: Foundational Architecture & Deep Defense
  'BKP-01': 'STRATEGIC_CORE',
  'EDR-01': 'STRATEGIC_CORE',
  'IAM-03': 'STRATEGIC_CORE',
  'NET-01': 'STRATEGIC_CORE',
  'LOG-01': 'STRATEGIC_CORE',
  'VUL-01': 'STRATEGIC_CORE',
  'BKP-03': 'STRATEGIC_CORE',
  'EML-01': 'STRATEGIC_CORE',

  // Operational Hardening: Governance, Routine Drills, Training & Verification
  'BKP-02': 'OPERATIONAL_HARDENING',
  'EDR-02': 'OPERATIONAL_HARDENING',
  'VUL-02': 'OPERATIONAL_HARDENING',
  'VUL-03': 'OPERATIONAL_HARDENING',
  'LOG-03': 'OPERATIONAL_HARDENING',
  'IRP-01': 'OPERATIONAL_HARDENING',
  'IRP-02': 'OPERATIONAL_HARDENING',
  'REC-01': 'OPERATIONAL_HARDENING',
  'REC-02': 'OPERATIONAL_HARDENING',
  'REC-03': 'OPERATIONAL_HARDENING',
  'AWR-01': 'OPERATIONAL_HARDENING',
  'AWR-02': 'OPERATIONAL_HARDENING'
};

class RecommendationEngine {
  /**
   * Generates or retrieves prioritized recommendations for an assessment
   * @param {number} assessmentId 
   * @param {boolean} forceRefresh 
   * @returns {Promise<Object>}
   */
  async generateOrGetRecommendations(assessmentId, forceRefresh = false) {
    // 1. Verify Assessment Exists
    const [assessment] = await db.query(`
      SELECT a.*, o.name AS organization_name, o.industry, o.size, o.backup_rto_hours, o.backup_rpo_hours
      FROM assessments a
      JOIN organizations o ON a.organization_id = o.id
      WHERE a.id = ?
    `, [assessmentId]);

    if (!assessment) {
      throw new Error(`Assessment #${assessmentId} not found.`);
    }

    // 2. If not forcing refresh, check if recommendations already exist
    if (!forceRefresh) {
      const existing = await this.getExistingRecommendations(assessmentId);
      if (existing && existing.items.length > 0) {
        return {
          assessment,
          ...existing
        };
      }
    }

    // 3. Fetch all controls, domains, and recommendation templates
    const controls = await db.query(`
      SELECT 
        c.id AS control_id,
        c.code AS control_code,
        c.title AS control_title,
        c.description AS control_description,
        c.guidance AS control_guidance,
        c.weight AS control_weight,
        c.is_critical,
        c.order_index,
        d.id AS domain_id,
        d.code AS domain_code,
        d.name AS domain_name,
        d.weight AS domain_weight,
        rt.id AS template_id,
        rt.title AS template_title,
        rt.action_summary,
        rt.detailed_guidance,
        rt.effort_level,
        rt.cost_tier,
        rt.risk_reduction_score,
        rt.priority_rank
      FROM controls c
      JOIN domains d ON c.domain_id = d.id
      LEFT JOIN recommendation_templates rt ON rt.control_id = c.id
      ORDER BY c.domain_id ASC, c.order_index ASC
    `);

    // 4. Fetch Assessment Answers
    const answers = await db.query(`
      SELECT control_id, answer, evidence_notes
      FROM assessment_answers
      WHERE assessment_id = ?
    `, [assessmentId]);

    const answersMap = {};
    answers.forEach(a => {
      answersMap[a.control_id] = a;
    });

    // 5. Filter unfulfilled or partial controls and calculate priority scores
    const generatedRecommendations = [];

    for (const ctrl of controls) {
      const ansObj = answersMap[ctrl.control_id];
      const answer = ansObj ? ansObj.answer : 'NOT_IMPLEMENTED'; // Default to NOT_IMPLEMENTED if unanswered

      // Skip fully implemented controls or non-applicable
      if (answer === 'IMPLEMENTED' || answer === 'NOT_APPLICABLE') {
        continue;
      }

      // Risk Exposure factor: NOT_IMPLEMENTED = 1.0, PARTIALLY_IMPLEMENTED = 0.55
      const riskExposure = answer === 'NOT_IMPLEMENTED' ? 1.0 : 0.55;

      // Criticality factor
      const criticalityMultiplier = ctrl.is_critical ? 1.75 : 1.0;
      const controlWeight = parseFloat(ctrl.control_weight) || 1.0;
      const domainWeight = parseFloat(ctrl.domain_weight) || 1.0;
      const baseRiskReduction = parseFloat(ctrl.risk_reduction_score) || 15.0;
      const effortFactor = EFFORT_FACTORS[ctrl.effort_level] || 1.75;

      // Priority Score Algorithm
      // Raw Score = ((Control Weight * Critical Multiplier * Domain Weight * Risk Exposure * Base Reduction) / Effort Factor) * 0.95
      let rawScore = ((controlWeight * criticalityMultiplier * domainWeight * riskExposure * baseRiskReduction) / effortFactor) * 0.95;
      const priorityScore = parseFloat(Math.min(99.9, Math.max(12.0, rawScore)).toFixed(1));

      // Determine Category Tier
      let category = TIER_MAPPING[ctrl.control_code];
      if (!category) {
        if (ctrl.effort_level === 'Low' || (priorityScore >= 70 && ctrl.effort_level !== 'High')) {
          category = 'IMMEDIATE_QUICK_WIN';
        } else if (ctrl.is_critical || ctrl.effort_level === 'High') {
          category = 'STRATEGIC_CORE';
        } else {
          category = 'OPERATIONAL_HARDENING';
        }
      }

      generatedRecommendations.push({
        assessment_id: assessmentId,
        control_id: ctrl.control_id,
        recommendation_template_id: ctrl.template_id,
        priority_score: priorityScore,
        priority_category: category,
        status: 'OPEN',
        control_code: ctrl.control_code,
        control_title: ctrl.control_title,
        domain_code: ctrl.domain_code,
        domain_name: ctrl.domain_name,
        is_critical: ctrl.is_critical === 1,
        current_answer: answer,
        title: ctrl.template_title || ctrl.control_title,
        action_summary: ctrl.action_summary || ctrl.control_description,
        detailed_guidance: ctrl.detailed_guidance || ctrl.control_guidance,
        effort_level: ctrl.effort_level || 'Medium',
        cost_tier: ctrl.cost_tier || '$$',
        risk_reduction_score: parseFloat(baseRiskReduction)
      });
    }

    // Sort by priority score descending
    generatedRecommendations.sort((a, b) => b.priority_score - a.priority_score);

    // 6. Save to assessment_recommendations table (upsert / refresh)
    await db.query('DELETE FROM assessment_recommendations WHERE assessment_id = ?', [assessmentId]);

    for (const rec of generatedRecommendations) {
      await db.query(`
        INSERT INTO assessment_recommendations 
          (assessment_id, control_id, recommendation_template_id, priority_score, priority_category, status)
        VALUES (?, ?, ?, ?, ?, ?)
      `, [
        rec.assessment_id,
        rec.control_id,
        rec.recommendation_template_id,
        rec.priority_score,
        rec.priority_category,
        rec.status
      ]);
    }

    // 7. Structure output & metrics
    return {
      assessment,
      ...this.buildResponsePayload(generatedRecommendations)
    };
  }

  /**
   * Retrieves existing stored recommendations from database
   * @param {number} assessmentId 
   */
  async getExistingRecommendations(assessmentId) {
    const rows = await db.query(`
      SELECT 
        ar.id AS recommendation_id,
        ar.assessment_id,
        ar.control_id,
        ar.recommendation_template_id,
        ar.priority_score,
        ar.priority_category,
        ar.status,
        ar.created_at,
        ar.updated_at,
        c.code AS control_code,
        c.title AS control_title,
        c.is_critical,
        d.code AS domain_code,
        d.name AS domain_name,
        rt.title,
        rt.action_summary,
        rt.detailed_guidance,
        rt.effort_level,
        rt.cost_tier,
        rt.risk_reduction_score,
        COALESCE(aa.answer, 'NOT_IMPLEMENTED') AS current_answer
      FROM assessment_recommendations ar
      JOIN controls c ON ar.control_id = c.id
      JOIN domains d ON c.domain_id = d.id
      LEFT JOIN recommendation_templates rt ON ar.recommendation_template_id = rt.id
      LEFT JOIN assessment_answers aa ON aa.assessment_id = ar.assessment_id AND aa.control_id = ar.control_id
      WHERE ar.assessment_id = ?
      ORDER BY ar.priority_score DESC
    `, [assessmentId]);

    if (rows.length === 0) return null;

    const items = rows.map(r => ({
      recommendation_id: r.recommendation_id,
      assessment_id: r.assessment_id,
      control_id: r.control_id,
      recommendation_template_id: r.recommendation_template_id,
      priority_score: parseFloat(r.priority_score),
      priority_category: r.priority_category,
      status: r.status,
      control_code: r.control_code,
      control_title: r.control_title,
      domain_code: r.domain_code,
      domain_name: r.domain_name,
      is_critical: r.is_critical === 1,
      current_answer: r.current_answer,
      title: r.title || r.control_title,
      action_summary: r.action_summary || '',
      detailed_guidance: r.detailed_guidance || '',
      effort_level: r.effort_level || 'Medium',
      cost_tier: r.cost_tier || '$$',
      risk_reduction_score: parseFloat(r.risk_reduction_score || 15.0),
      created_at: r.created_at,
      updated_at: r.updated_at
    }));

    return this.buildResponsePayload(items);
  }

  /**
   * Update resolution status of a specific recommendation
   * @param {number} recommendationId 
   * @param {string} status 
   */
  async updateStatus(recommendationId, status) {
    const validStatuses = ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'ACCEPTED_RISK'];
    if (!validStatuses.includes(status)) {
      throw new Error(`Invalid status "${status}". Allowed: ${validStatuses.join(', ')}`);
    }

    const [rec] = await db.query('SELECT * FROM assessment_recommendations WHERE id = ?', [recommendationId]);
    if (!rec) {
      throw new Error(`Recommendation #${recommendationId} not found.`);
    }

    await db.query('UPDATE assessment_recommendations SET status = ? WHERE id = ?', [status, recommendationId]);

    // Return refreshed recommendations for this assessment
    return this.getExistingRecommendations(rec.assessment_id);
  }

  /**
   * Fetch all master recommendation templates
   */
  async getAllTemplates() {
    const templates = await db.query(`
      SELECT 
        rt.*,
        c.code AS control_code,
        c.title AS control_title,
        c.is_critical,
        d.code AS domain_code,
        d.name AS domain_name
      FROM recommendation_templates rt
      JOIN controls c ON rt.control_id = c.id
      JOIN domains d ON c.domain_id = d.id
      ORDER BY c.domain_id ASC, c.order_index ASC
    `);

    return templates;
  }

  /**
   * Helper to build categorized structures and aggregate summary metrics
   */
  buildResponsePayload(items) {
    // 3 Tiers
    const immediateQuickWins = items.filter(i => i.priority_category === 'IMMEDIATE_QUICK_WIN');
    const strategicCore = items.filter(i => i.priority_category === 'STRATEGIC_CORE');
    const operationalHardening = items.filter(i => i.priority_category === 'OPERATIONAL_HARDENING');

    // Aggregate Metrics
    const openItems = items.filter(i => i.status === 'OPEN' || i.status === 'IN_PROGRESS');
    const resolvedItems = items.filter(i => i.status === 'RESOLVED');
    const criticalGaps = items.filter(i => i.is_critical && (i.status === 'OPEN' || i.status === 'IN_PROGRESS'));
    const quickWinsCount = immediateQuickWins.filter(i => i.status === 'OPEN' || i.status === 'IN_PROGRESS').length;

    // Estimated risk reduction percentage (sum of base reductions, normalized)
    const totalPotentialReduction = items.reduce((sum, item) => sum + item.risk_reduction_score, 0);
    const resolvedReduction = resolvedItems.reduce((sum, item) => sum + item.risk_reduction_score, 0);
    const estimatedRiskReduction = Math.min(88.0, parseFloat((totalPotentialReduction * 0.14).toFixed(1)));

    return {
      metrics: {
        totalActionItems: items.length,
        openActionItems: openItems.length,
        resolvedActionItems: resolvedItems.length,
        criticalGapsCount: criticalGaps.length,
        quickWinsCount: quickWinsCount,
        estimatedRiskReductionPercent: estimatedRiskReduction,
        resolvedReductionPercent: parseFloat((resolvedReduction * 0.14).toFixed(1))
      },
      tiers: {
        immediateQuickWins: {
          title: 'Immediate Quick Wins',
          subtitle: 'High Impact / Low Effort remediation with rapid blast-radius reduction',
          badge: '⚡ Quick Wins',
          count: immediateQuickWins.length,
          items: immediateQuickWins
        },
        strategicCore: {
          title: 'Strategic Core Projects',
          subtitle: 'High-impact foundational infrastructure, EDR, and IAM architecture',
          badge: '🛡️ Core Infrastructure',
          count: strategicCore.length,
          items: strategicCore
        },
        operationalHardening: {
          title: 'Operational Hardening',
          subtitle: 'Continuous hygiene, routine restore testing, tabletop drills, and governance',
          badge: '⚙️ Operational Hardening',
          count: operationalHardening.length,
          items: operationalHardening
        }
      },
      items: items
    };
  }
}

module.exports = new RecommendationEngine();
