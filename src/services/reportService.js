/**
 * PDF Report Generation Service
 * Enterprise SOC Executive and Technical PDF Report Generator
 * Uses PDFKit for offline, deterministic, vector-rendered security audit reports.
 */

const PDFDocument = require('pdfkit');
const db = require('../config/db');
const scoringEngine = require('./scoringEngine');
const recommendationEngine = require('./recommendationEngine');
const logger = require('../utils/logger');

// Enterprise SOC Color Palette
const COLORS = {
  OBSIDIAN: '#090C10',
  GRAPHITE: '#161B22',
  CARD_BG: '#1F242C',
  BORDER_DARK: '#30363D',
  BORDER_LIGHT: '#E2E8F0',
  BG_LIGHT: '#F8FAFC',
  BG_LIGHT_ALT: '#EDF2F7',
  AMBER: '#F59E0B',
  AMBER_DARK: '#D97706',
  AMBER_LIGHT: '#FEF3C7',
  CRIMSON: '#EF4444',
  CRIMSON_LIGHT: '#FEE2E2',
  EMERALD: '#10B981',
  EMERALD_LIGHT: '#D1FAE5',
  CYAN: '#06B6D4',
  CYAN_LIGHT: '#CFFAFE',
  TEXT_PRIMARY: '#0F172A',
  TEXT_SECONDARY: '#475569',
  TEXT_MUTED: '#64748B',
  WHITE: '#FFFFFF'
};

class ReportService {
  /**
   * Generates Executive Readiness Audit PDF Report (2-3 pages)
   * @param {number} assessmentId 
   * @param {Object|null} dataOverride - Optional mock data for testing/offline runs
   * @returns {Promise<Buffer|null>}
   */
  async generateExecutiveReport(assessmentId, dataOverride = null) {
    const data = dataOverride || await this.fetchAssessmentReportData(assessmentId);
    if (!data) return null;

    const { assessment, scoring } = data;

    const doc = new PDFDocument({
      size: 'A4',
      margin: 40,
      bufferPages: true,
      info: {
        Title: `Executive Report - ${assessment.title || 'Assessment #' + assessmentId}`,
        Author: 'Ransomware Readiness & Response Simulator',
        Subject: 'Executive Cyber Readiness & Threat Exposure Audit',
        Keywords: 'Ransomware, Cybersecurity, Risk Assessment, Readiness, SOC'
      }
    });

    const streamPromise = this.streamToBuffer(doc);

    // 1. Cover Page
    this.drawCoverPage(doc, 'EXECUTIVE READINESS AUDIT REPORT', assessment, scoring);

    // 2. Page 2: Executive Overview, Plain-English Risk Narrative & 10-Domain Visual
    doc.addPage();
    this.drawPageHeader(doc, 'EXECUTIVE SUMMARY & POSTURE VERDICT');

    // Section 1: Executive Risk Narrative
    this.drawSectionTitle(doc, '1. Executive Risk Narrative & Assessment Verdict', doc.y);
    const narrative = this.generateExecutiveRiskNarrative(assessment, scoring);
    this.drawNarrativeCard(doc, narrative);

    // Section 2: Core KPI Metrics Grid
    this.drawSectionTitle(doc, '2. Core Readiness & Threat Exposure Metrics', doc.y + 10);
    this.drawKpiMetricsGrid(doc, scoring, assessment);

    // Section 3: 10-Domain Defense Posture Visual (Vector Chart)
    this.drawSectionTitle(doc, '3. 10-Domain Defense Posture Breakdown', doc.y + 10);
    this.drawDomainBarsVisual(doc, scoring.domain_scores || []);

    // 3. Page 3: Critical Safeguard Gaps & Strategic Leadership Action Plan
    doc.addPage();
    this.drawPageHeader(doc, 'CRITICAL GAPS & STRATEGIC ROADMAP');

    // Section 4: Top Critical Safeguard Gaps
    this.drawSectionTitle(doc, '4. Top Critical Safeguard Failures (Immediate Exposure)', doc.y);
    this.drawCriticalGapsSection(doc, scoring.critical_fails_details || []);

    // Section 5: Strategic Leadership Action Plan
    this.drawSectionTitle(doc, '5. Strategic Leadership Recommendations & Next Steps', doc.y + 12);
    this.drawExecutiveNextSteps(doc, scoring);

    // Finalize Page Numbers & Footers across all buffered pages
    this.drawPageFooters(doc, assessment.id || assessmentId, 'Executive Audit Report');

    doc.end();
    return streamPromise;
  }

  /**
   * Generates Comprehensive Technical Security Posture & Remediation PDF Report
   * @param {number} assessmentId 
   * @param {Object|null} dataOverride - Optional mock data for testing/offline runs
   * @returns {Promise<Buffer|null>}
   */
  async generateTechnicalReport(assessmentId, dataOverride = null) {
    const data = dataOverride || await this.fetchAssessmentReportData(assessmentId);
    if (!data) return null;

    const { assessment, scoring, recommendations, scenarioRun } = data;

    const doc = new PDFDocument({
      size: 'A4',
      margin: 40,
      bufferPages: true,
      info: {
        Title: `Technical Audit Report - ${assessment.title || 'Assessment #' + assessmentId}`,
        Author: 'Ransomware Readiness & Response Simulator',
        Subject: 'Full Technical Cybersecurity Audit & Remediation Roadmap',
        Keywords: 'Ransomware, Technical Audit, Controls, Remediation, What-If Simulation'
      }
    });

    const streamPromise = this.streamToBuffer(doc);

    // 1. Cover Page
    this.drawCoverPage(doc, 'COMPREHENSIVE TECHNICAL AUDIT REPORT', assessment, scoring);

    // 2. Section 1: Executive KPI & Architectural Summary
    doc.addPage();
    this.drawPageHeader(doc, 'TECHNICAL AUDIT OVERVIEW & ARCHITECTURE');
    this.drawSectionTitle(doc, '1. Technical Posture Baseline & Key Metrics', doc.y);
    this.drawKpiMetricsGrid(doc, scoring, assessment);

    // Domain Scores Summary Table
    this.drawSectionTitle(doc, '2. Multi-Domain Security Coverage Summary', doc.y + 10);
    this.drawTechnicalDomainSummaryTable(doc, scoring.domain_scores || []);

    // 3. Section 2: Detailed 10-Domain Control Audit Breakdown
    doc.addPage();
    this.drawPageHeader(doc, '10-DOMAIN CONTROL AUDIT BREAKDOWN');
    this.drawSectionTitle(doc, '3. Individual Security Control Verifications', doc.y);

    const domains = scoring.domain_scores || [];
    for (let i = 0; i < domains.length; i++) {
      const d = domains[i];
      this.checkPageBreak(doc, 90);
      this.drawDomainControlAuditBlock(doc, d);
    }

    // 4. Section 3: Prioritized Remediation Action Plan (3-Tier Roadmap)
    doc.addPage();
    this.drawPageHeader(doc, 'PRIORITIZED REMEDIATION ACTION PLAN');
    this.drawSectionTitle(doc, '4. ROI-Prioritized 3-Tier Remediation Roadmap', doc.y);
    this.drawTechnicalRecommendations(doc, recommendations);

    // 5. Section 4: What-If Ransomware Attack Simulation Results
    doc.addPage();
    this.drawPageHeader(doc, 'WHAT-IF RANSOMWARE ATTACK SIMULATION');
    this.drawSectionTitle(doc, '5. Dynamic What-If Threat Simulation Analysis', doc.y);
    this.drawSimulationResultsSection(doc, scenarioRun, assessment);

    // Finalize Page Numbers & Footers
    this.drawPageFooters(doc, assessment.id || assessmentId, 'Technical Audit & Remediation Report');

    doc.end();
    return streamPromise;
  }

  /**
   * Helper to collect PDF stream into a Buffer
   */
  streamToBuffer(doc) {
    return new Promise((resolve, reject) => {
      const buffers = [];
      doc.on('data', buffers.push.bind(buffers));
      doc.on('end', () => resolve(Buffer.concat(buffers)));
      doc.on('error', reject);
    });
  }

  /**
   * Fetches real database data for an assessment
   */
  async fetchAssessmentReportData(assessmentId) {
    try {
      // 1. Fetch Assessment & Org Details
      const [assessment] = await db.query(`
        SELECT a.*, o.name AS organization_name, o.industry, o.size, o.critical_systems,
               o.backup_rto_hours, o.backup_rpo_hours,
               u.full_name AS assessor_name, u.username AS assessor_username
        FROM assessments a
        JOIN organizations o ON a.organization_id = o.id
        LEFT JOIN users u ON a.assessor_id = u.id
        WHERE a.id = ?
      `, [assessmentId]);

      if (!assessment) return null;

      // 2. Fetch or calculate scoring results
      const scoring = await scoringEngine.calculateAssessment(assessmentId);
      if (!scoring) return null;

      // 3. Fetch recommendations
      let recommendations = null;
      try {
        recommendations = await recommendationEngine.generateOrGetRecommendations(assessmentId, false);
      } catch (recErr) {
        logger.warn(`Could not fetch recommendations for assessment #${assessmentId}: ${recErr.message}`);
      }

      // 4. Fetch latest What-If scenario run
      let scenarioRun = null;
      try {
        const runs = await db.query(`
          SELECT sr.*, s.scenario_code, s.title AS scenario_title, s.affected_asset_type, s.description AS scenario_desc
          FROM scenario_runs sr
          JOIN scenarios s ON sr.scenario_id = s.id
          WHERE sr.assessment_id = ?
          ORDER BY sr.created_at DESC
          LIMIT 1
        `, [assessmentId]);

        if (runs && runs.length > 0) {
          scenarioRun = runs[0];
          if (typeof scenarioRun.breakdown_json === 'string') {
            scenarioRun.breakdown = JSON.parse(scenarioRun.breakdown_json);
          } else {
            scenarioRun.breakdown = scenarioRun.breakdown_json;
          }
        }
      } catch (simErr) {
        logger.warn(`Could not fetch simulation runs for assessment #${assessmentId}: ${simErr.message}`);
      }

      return {
        assessment,
        scoring,
        recommendations,
        scenarioRun
      };
    } catch (error) {
      logger.error(`Error fetching report data for assessment #${assessmentId}: ${error.message}`);
      return null;
    }
  }

  // ==========================================================
  // PDF DRAWING HELPERS: COVER PAGE & GENERAL STYLING
  // ==========================================================

  /**
   * Draws the Enterprise SOC Cover Page
   */
  drawCoverPage(doc, reportSubtitle, assessment, scoring) {
    const pageWidth = doc.page.width;
    const contentWidth = pageWidth - 80;
    const dateStr = new Date().toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });

    // Top Obsidian Header Block
    doc.rect(40, 40, contentWidth, 135).fill(COLORS.OBSIDIAN);
    doc.rect(40, 40, contentWidth, 4).fill(COLORS.AMBER);

    // Platform Branding
    doc.font('Helvetica-Bold').fontSize(10).fillColor(COLORS.AMBER)
      .text('RANSOMWARE READINESS ASSESSMENT & RESPONSE SIMULATOR', 55, 55, { width: contentWidth - 30 });

    doc.font('Helvetica-Bold').fontSize(18).fillColor(COLORS.WHITE)
      .text(reportSubtitle, 55, 75, { width: contentWidth - 30 });

    doc.font('Helvetica').fontSize(9.5).fillColor('#94A3B8')
      .text('Enterprise Cyber Posture Audit, Maturity Benchmarking & Defensive Resilience', 55, 125, { width: contentWidth - 30 });

    doc.font('Helvetica-Bold').fontSize(8.5).fillColor(COLORS.CYAN)
      .text('LOCAL CYBERSECURITY EVALUATION PLATFORM', 55, 145, { width: contentWidth - 30 });

    // Target Organization Profile Card
    const orgCardY = 190;
    const orgCardHeight = 210;
    doc.roundedRect(40, orgCardY, contentWidth, orgCardHeight, 6)
      .fillAndStroke(COLORS.BG_LIGHT, COLORS.BORDER_LIGHT);

    doc.rect(40, orgCardY, contentWidth, 26).fill(COLORS.GRAPHITE);
    doc.font('Helvetica-Bold').fontSize(9).fillColor(COLORS.AMBER)
      .text('TARGET AUDIT PROFILE & ORGANIZATIONAL SCOPE', 52, orgCardY + 8);

    // Org Profile Grid
    const col1X = 55;
    const col2X = 300;
    let rowY = orgCardY + 38;

    this.drawMetaRow(doc, col1X, rowY, 'Organization Name:', assessment.organization_name || 'Target Enterprise', true);
    this.drawMetaRow(doc, col2X, rowY, 'Assessment Title:', assessment.title || `Assessment #${assessment.id}`, true);
    rowY += 26;

    this.drawMetaRow(doc, col1X, rowY, 'Industry Vertical:', assessment.industry || 'General Industry');
    this.drawMetaRow(doc, col2X, rowY, 'Assessment ID:', `#${assessment.id || 'N/A'}`);
    rowY += 26;

    this.drawMetaRow(doc, col1X, rowY, 'Organization Size:', `${assessment.size || '51-200'} Employees`);
    this.drawMetaRow(doc, col2X, rowY, 'Lead Assessor:', assessment.assessor_name || assessment.assessor_username || 'System Assessor');
    rowY += 26;

    this.drawMetaRow(doc, col1X, rowY, 'Target RTO (Max Downtime):', `${assessment.backup_rto_hours || 24} Hours`);
    this.drawMetaRow(doc, col2X, rowY, 'Target RPO (Max Data Loss):', `${assessment.backup_rpo_hours || 12} Hours`);
    rowY += 26;

    this.drawMetaRow(doc, col1X, rowY, 'Critical Systems Scope:', assessment.critical_systems || 'Core Enterprise Servers, Databases & Shares');
    this.drawMetaRow(doc, col2X, rowY, 'Audit Date:', dateStr);

    // Executive Snapshot Card
    const snapY = 415;
    const snapHeight = 160;
    doc.roundedRect(40, snapY, contentWidth, snapHeight, 6)
      .fillAndStroke(COLORS.BG_LIGHT, COLORS.BORDER_LIGHT);

    doc.rect(40, snapY, contentWidth, 26).fill(COLORS.GRAPHITE);
    doc.font('Helvetica-Bold').fontSize(9).fillColor(COLORS.AMBER)
      .text('EXECUTIVE POSTURE SNAPSHOT', 52, snapY + 8);

    // 4 Metric Highlight Cards inside Snapshot
    const cardW = (contentWidth - 30) / 4;
    const cardY = snapY + 36;
    const cardH = 108;

    this.drawMetricBox(doc, 45, cardY, cardW, cardH, 'Readiness Score', `${scoring.readiness_score}%`, this.getScoreColor(scoring.readiness_score), 'Overall Defense');
    this.drawMetricBox(doc, 45 + cardW + 10, cardY, cardW, cardH, 'Inherent Risk', scoring.risk_level.toUpperCase(), this.getRiskColor(scoring.risk_level), `Score: ${scoring.risk_score}/100`);
    this.drawMetricBox(doc, 45 + (cardW + 10) * 2, cardY, cardW, cardH, 'Maturity Level', `Level ${scoring.maturity_level}`, COLORS.AMBER, scoring.maturity_label.replace(/^Level \d+: /, ''));
    this.drawMetricBox(doc, 45 + (cardW + 10) * 3, cardY, cardW, cardH, 'Critical Fails', `${scoring.critical_fails_count}`, scoring.critical_fails_count > 0 ? COLORS.CRIMSON : COLORS.EMERALD, scoring.critical_fails_count > 0 ? 'Failed Controls' : 'Zero Critical Gaps');

    // Classification / Disclaimer Banner at Bottom
    const footerBannerY = 590;
    doc.roundedRect(40, footerBannerY, contentWidth, 75, 4)
      .fillAndStroke('#FFFBEB', '#FDE68A');

    doc.font('Helvetica-Bold').fontSize(8.5).fillColor(COLORS.AMBER_DARK)
      .text('SECURITY AUDIT CLASSIFICATION & DISTRIBUTION NOTICE', 52, footerBannerY + 10);

    doc.font('Helvetica').fontSize(7.5).fillColor(COLORS.TEXT_SECONDARY)
      .text(
        'CONFIDENTIAL // TLP:AMBER. This cybersecurity audit document contains sensitive technical assessment data, threat exposure metrics, and remediation guidance. Distribution is strictly restricted to authorized organizational stakeholders, risk management officers, and executive leadership.',
        52, footerBannerY + 24, { width: contentWidth - 24, lineGap: 2 }
      );
  }

  /**
   * Draws standard header banner on internal pages
   */
  drawPageHeader(doc, pageTitle) {
    const contentWidth = doc.page.width - 80;
    doc.rect(40, 30, contentWidth, 24).fill(COLORS.OBSIDIAN);
    doc.font('Helvetica-Bold').fontSize(8).fillColor(COLORS.AMBER)
      .text('RANSOMWARE READINESS SIMULATOR', 50, 38);
    doc.font('Helvetica').fontSize(8).fillColor(COLORS.WHITE)
      .text(`  |   ${pageTitle}`, 250, 38, { width: contentWidth - 210, align: 'left' });

    doc.rect(40, 54, contentWidth, 1).fill(COLORS.BORDER_LIGHT);
    doc.y = 65;
  }

  /**
   * Draws section title
   */
  drawSectionTitle(doc, title, y) {
    doc.y = y;
    doc.font('Helvetica-Bold').fontSize(11).fillColor(COLORS.OBSIDIAN)
      .text(title, 40, doc.y);
    doc.rect(40, doc.y + 3, doc.page.width - 80, 1.5).fill(COLORS.AMBER);
    doc.y += 8;
  }

  /**
   * Helper to check for needed height and trigger page break
   */
  checkPageBreak(doc, neededHeight = 70) {
    if (doc.y + neededHeight > doc.page.height - 50) {
      doc.addPage();
      this.drawPageHeader(doc, 'DETAILED AUDIT BREAKDOWN (CONTINUED)');
      return true;
    }
    return false;
  }

  /**
   * Formats plain-English deterministic risk narrative
   */
  generateExecutiveRiskNarrative(assessment, scoring) {
    const org = assessment.organization_name || 'The organization';
    const ind = assessment.industry || 'General';
    const score = scoring.readiness_score;
    const risk = scoring.risk_level;
    const mat = scoring.maturity_label;
    const critCount = scoring.critical_fails_count || 0;
    const critCodes = (scoring.critical_fails_details || []).map(c => c.code).join(', ') || 'None';

    let postureVerdict = '';
    if (score >= 80) {
      postureVerdict = `The organization demonstrates an advanced, proactive cyber defense architecture with robust anti-ransomware capabilities across endpoints, identity, and disaster recovery workflows.`;
    } else if (score >= 50) {
      postureVerdict = `The organization exhibits a developing baseline posture with partial ransomware defenses, but maintains structural exposures in critical access vectors that require urgent remediation.`;
    } else {
      postureVerdict = `The organization currently operates under severe cyber threat exposure with critical deficiencies across foundational security safeguards, leaving core systems highly susceptible to destructive ransomware outbreaks.`;
    }

    let critSummary = '';
    if (critCount > 0) {
      critSummary = ` Notably, ${critCount} critical fail-safe safeguard(s) were found unfulfilled (${critCodes}), which introduces immediate lateral propagation risk and enforces a strict maturity cap under our evaluation model.`;
    } else {
      critSummary = ` All designated critical fail-safe controls are fully operational, establishing essential defense-in-depth against automated extortion attacks.`;
    }

    return `Executive Assessment Summary for ${org} (${ind}): The organization has achieved an overall Ransomware Readiness Score of ${score}%, placing its cyber defense posture at ${mat} with an inherent risk rating of ${risk.toUpperCase()}. ${postureVerdict}${critSummary} Executive leadership should direct immediate priority toward the top remedial actions outlined in this report to harden administrative access, enforce immutable backups, and ensure verified operational recovery targets.`;
  }

  /**
   * Draws narrative text card
   */
  drawNarrativeCard(doc, narrative) {
    const contentWidth = doc.page.width - 80;
    const startY = doc.y + 4;
    
    // Estimate height
    doc.font('Helvetica').fontSize(8.5);
    const textHeight = doc.heightOfString(narrative, { width: contentWidth - 28, lineGap: 3 });
    const cardHeight = Math.max(54, textHeight + 18);

    doc.roundedRect(40, startY, contentWidth, cardHeight, 4)
      .fillAndStroke(COLORS.BG_LIGHT, COLORS.BORDER_LIGHT);
    
    // Amber Left Accent Bar
    doc.rect(40, startY, 4, cardHeight).fill(COLORS.AMBER);

    doc.font('Helvetica').fontSize(8.5).fillColor(COLORS.TEXT_PRIMARY)
      .text(narrative, 52, startY + 9, { width: contentWidth - 24, lineGap: 3 });

    doc.y = startY + cardHeight;
  }

  /**
   * Draws 4 KPI boxes in a 2x2 or 4x1 grid
   */
  drawKpiMetricsGrid(doc, scoring, assessment) {
    const contentWidth = doc.page.width - 80;
    const startY = doc.y + 6;
    const boxW = (contentWidth - 30) / 4;
    const boxH = 58;

    this.drawMetricBox(doc, 40, startY, boxW, boxH, 'Readiness Score', `${scoring.readiness_score}%`, this.getScoreColor(scoring.readiness_score), 'Multi-Domain Weighted');
    this.drawMetricBox(doc, 40 + boxW + 10, startY, boxW, boxH, 'Inherent Risk Rating', scoring.risk_level.toUpperCase(), this.getRiskColor(scoring.risk_level), `Index: ${scoring.risk_score} / 100`);
    this.drawMetricBox(doc, 40 + (boxW + 10) * 2, startY, boxW, boxH, 'Maturity Tier', `Level ${scoring.maturity_level}`, COLORS.AMBER, scoring.maturity_label.replace(/^Level \d+: /, ''));
    this.drawMetricBox(doc, 40 + (boxW + 10) * 3, startY, boxW, boxH, 'Critical Fails', `${scoring.critical_fails_count}`, scoring.critical_fails_count > 0 ? COLORS.CRIMSON : COLORS.EMERALD, scoring.critical_fails_count > 0 ? 'Failed Controls' : 'Zero Failures');

    doc.y = startY + boxH + 4;
  }

  /**
   * Draws vector-rendered horizontal progress bars for all 10 domains
   */
  drawDomainBarsVisual(doc, domainScores) {
    const contentWidth = doc.page.width - 80;
    const startY = doc.y + 6;
    const barHeight = 15;
    const rowSpacing = 20;

    doc.roundedRect(40, startY, contentWidth, (domainScores.length * rowSpacing) + 26, 4)
      .fillAndStroke(COLORS.BG_LIGHT, COLORS.BORDER_LIGHT);

    // Table Header
    doc.rect(40, startY, contentWidth, 20).fill(COLORS.GRAPHITE);
    doc.font('Helvetica-Bold').fontSize(8).fillColor(COLORS.WHITE)
      .text('DOMAIN CODE & SECURITY LAYER', 50, startY + 6);
    doc.text('WEIGHT', 240, startY + 6);
    doc.text('DEFENSIVE READINESS POSTURE (0 - 100%)', 300, startY + 6);
    doc.text('SCORE', 485, startY + 6, { align: 'right', width: 60 });

    let currentY = startY + 26;

    domainScores.forEach((d, idx) => {
      const isAlt = idx % 2 === 1;
      if (isAlt) {
        doc.rect(40, currentY - 2, contentWidth, rowSpacing).fill('#F1F5F9');
      }

      // Domain Code & Name
      doc.font('Helvetica-Bold').fontSize(8).fillColor(COLORS.OBSIDIAN)
        .text(`${d.code}: `, 50, currentY + 2, { continued: true });
      doc.font('Helvetica').fontSize(7.5).fillColor(COLORS.TEXT_SECONDARY)
        .text(d.name.length > 28 ? d.name.substring(0, 26) + '...' : d.name);

      // Weight
      doc.font('Helvetica').fontSize(7.5).fillColor(COLORS.TEXT_MUTED)
        .text(`${parseFloat(d.weight).toFixed(2)}x`, 240, currentY + 2);

      // Bar Chart Vector
      const barX = 295;
      const maxBarWidth = 180;
      const score = Math.max(0, Math.min(100, parseFloat(d.score) || 0));
      const fillWidth = Math.max(4, (score / 100) * maxBarWidth);
      const barColor = this.getScoreColor(score);

      // Background Bar Track
      doc.roundedRect(barX, currentY + 3, maxBarWidth, 8, 3).fill('#CBD5E1');
      // Filled Progress Bar
      doc.roundedRect(barX, currentY + 3, fillWidth, 8, 3).fill(barColor);

      // Score Text
      doc.font('Helvetica-Bold').fontSize(8).fillColor(barColor)
        .text(`${score.toFixed(1)}%`, 485, currentY + 2, { align: 'right', width: 60 });

      currentY += rowSpacing;
    });

    doc.y = currentY + 8;
  }

  /**
   * Draws Critical Safeguard Failures section
   */
  drawCriticalGapsSection(doc, criticalFailures) {
    const contentWidth = doc.page.width - 80;
    const startY = doc.y + 6;

    if (!criticalFailures || criticalFailures.length === 0) {
      doc.roundedRect(40, startY, contentWidth, 50, 4)
        .fillAndStroke(COLORS.EMERALD_LIGHT, '#A7F3D0');
      doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#065F46')
        .text('✓ ZERO CRITICAL FAILURES DETECTED', 55, startY + 12);
      doc.font('Helvetica').fontSize(8).fillColor('#047857')
        .text('All foundational critical safeguards (Air-gapped Backups, Multi-Factor Authentication, EDR behavioral blocking, and Perimeter Port Restrictions) are operational.', 55, startY + 26, { width: contentWidth - 30 });
      doc.y = startY + 60;
      return;
    }

    let currentY = startY;
    const topGaps = criticalFailures.slice(0, 5);

    topGaps.forEach((gap, index) => {
      this.checkPageBreak(doc, 75);
      currentY = doc.y;

      const boxH = 58;
      doc.roundedRect(40, currentY, contentWidth, boxH, 4)
        .fillAndStroke(COLORS.BG_LIGHT, COLORS.BORDER_LIGHT);

      // Crimson Left Accent
      doc.rect(40, currentY, 4, boxH).fill(COLORS.CRIMSON);

      // Header Tag
      doc.font('Helvetica-Bold').fontSize(8.5).fillColor(COLORS.CRIMSON)
        .text(`CRITICAL GAP #${index + 1}: ${gap.code} — ${gap.title}`, 52, currentY + 7);

      doc.font('Helvetica-Bold').fontSize(7.5).fillColor(COLORS.TEXT_PRIMARY)
        .text('Risk Impact: ', 52, currentY + 22, { continued: true });
      doc.font('Helvetica').fontSize(7.5).fillColor(COLORS.TEXT_SECONDARY)
        .text(gap.impact || 'High operational ransomware exposure.', { width: contentWidth - 24 });

      doc.font('Helvetica-Bold').fontSize(7.5).fillColor(COLORS.AMBER_DARK)
        .text('Remediation Mandate: ', 52, currentY + 38, { continued: true });
      doc.font('Helvetica').fontSize(7.5).fillColor(COLORS.TEXT_PRIMARY)
        .text(gap.recommendation || 'Implement required control immediately.', { width: contentWidth - 24 });

      doc.y = currentY + boxH + 8;
    });
  }

  /**
   * Draws Strategic Leadership Recommendations & Action Items
   */
  drawExecutiveNextSteps(doc, scoring) {
    const contentWidth = doc.page.width - 80;
    const startY = doc.y + 4;

    const steps = [
      {
        priority: 'P1: IMMEDIATE (0 - 30 DAYS)',
        title: 'Remediate Perimeter & Identity Vulnerabilities',
        desc: 'Enforce phishing-resistant MFA on all remote portals (VPN/RDP), revoke standard user local administrative rights, and ensure public management ports are closed.'
      },
      {
        priority: 'P2: SHORT-TERM (30 - 60 DAYS)',
        title: 'Verify Immutable Backups & Quarterly Restore Drills',
        desc: 'Establish immutable cloud Object Lock or air-gapped backup storage and execute automated restore validation against isolated sandboxes to verify RTO/RPO targets.'
      },
      {
        priority: 'P3: STRATEGIC (60 - 120 DAYS)',
        title: 'Deploy Next-Gen EDR & 24/7 SOC Telemetry Monitoring',
        desc: 'Ensure 100% endpoint EDR coverage with automated network containment, forward centralized logs to a tamper-resistant SIEM, and rehearse formal tabletop exercises.'
      }
    ];

    let currentY = startY;
    steps.forEach(step => {
      this.checkPageBreak(doc, 48);
      currentY = doc.y;

      const cardH = 44;
      doc.roundedRect(40, currentY, contentWidth, cardH, 4)
        .fillAndStroke(COLORS.BG_LIGHT, COLORS.BORDER_LIGHT);

      doc.font('Helvetica-Bold').fontSize(8).fillColor(COLORS.AMBER_DARK)
        .text(step.priority, 50, currentY + 6);

      doc.font('Helvetica-Bold').fontSize(8.5).fillColor(COLORS.OBSIDIAN)
        .text(step.title, 190, currentY + 6);

      doc.font('Helvetica').fontSize(7.5).fillColor(COLORS.TEXT_SECONDARY)
        .text(step.desc, 50, currentY + 20, { width: contentWidth - 20, lineGap: 1.5 });

      doc.y = currentY + cardH + 6;
    });
  }

  // ==========================================================
  // TECHNICAL REPORT SPECIFIC HELPERS
  // ==========================================================

  /**
   * Draws multi-domain summary table on Technical Report Page 2
   */
  drawTechnicalDomainSummaryTable(doc, domains) {
    const contentWidth = doc.page.width - 80;
    const startY = doc.y + 6;
    const rowH = 18;

    doc.rect(40, startY, contentWidth, 20).fill(COLORS.GRAPHITE);
    doc.font('Helvetica-Bold').fontSize(8).fillColor(COLORS.WHITE);
    doc.text('CODE', 48, startY + 6);
    doc.text('DOMAIN NAME', 90, startY + 6);
    doc.text('WEIGHT', 280, startY + 6);
    doc.text('CONTROLS', 340, startY + 6);
    doc.text('SCORE', 420, startY + 6);
    doc.text('STATUS', 480, startY + 6);

    let currentY = startY + 20;

    domains.forEach((d, idx) => {
      const isAlt = idx % 2 === 1;
      if (isAlt) doc.rect(40, currentY, contentWidth, rowH).fill('#F8FAFC');

      const score = parseFloat(d.score) || 0;
      const statusText = score >= 80 ? 'Optimized' : (score >= 50 ? 'Developing' : 'Critical Gap');
      const statusColor = this.getScoreColor(score);

      doc.font('Helvetica-Bold').fontSize(8).fillColor(COLORS.OBSIDIAN)
        .text(d.code, 48, currentY + 5);

      doc.font('Helvetica').fontSize(7.5).fillColor(COLORS.TEXT_PRIMARY)
        .text(d.name, 90, currentY + 5);

      doc.font('Helvetica').fontSize(7.5).fillColor(COLORS.TEXT_MUTED)
        .text(`${parseFloat(d.weight).toFixed(2)}x`, 280, currentY + 5);

      doc.font('Helvetica').fontSize(7.5).fillColor(COLORS.TEXT_SECONDARY)
        .text(`${d.answered_controls || 3} / ${d.total_controls || 3}`, 340, currentY + 5);

      doc.font('Helvetica-Bold').fontSize(8).fillColor(statusColor)
        .text(`${score.toFixed(1)}%`, 420, currentY + 5);

      doc.font('Helvetica-Bold').fontSize(7.5).fillColor(statusColor)
        .text(statusText, 480, currentY + 5);

      currentY += rowH;
    });

    doc.rect(40, currentY, contentWidth, 1).fill(COLORS.BORDER_LIGHT);
    doc.y = currentY + 8;
  }

  /**
   * Draws a complete domain control audit block (Domain header + all control answers)
   */
  drawDomainControlAuditBlock(doc, domain) {
    const contentWidth = doc.page.width - 80;
    const startY = doc.y + 6;

    // Domain Title Header
    doc.rect(40, startY, contentWidth, 22).fill(COLORS.OBSIDIAN);
    doc.font('Helvetica-Bold').fontSize(9).fillColor(COLORS.AMBER)
      .text(`DOMAIN [${domain.code}]: ${domain.name.toUpperCase()}`, 48, startY + 6, { continued: true });
    doc.font('Helvetica-Bold').fontSize(8.5).fillColor(this.getScoreColor(domain.score))
      .text(`  —  Readiness Score: ${domain.score}%  (Weight: ${domain.weight}x)`, { align: 'right', width: contentWidth - 20 });

    let currentY = startY + 24;

    const controls = domain.controls || [];
    controls.forEach(ctrl => {
      this.checkPageBreak(doc, 45);
      currentY = doc.y;

      const isCritical = !!ctrl.is_critical;
      const answer = ctrl.answer || 'NOT_IMPLEMENTED';
      const answerBadge = this.formatAnswerBadge(answer);

      // Card box per control
      const boxHeight = ctrl.evidence_notes ? 52 : 38;
      doc.roundedRect(40, currentY, contentWidth, boxHeight, 3)
        .fillAndStroke(isCritical && answer === 'NOT_IMPLEMENTED' ? '#FEF2F2' : COLORS.BG_LIGHT, COLORS.BORDER_LIGHT);

      // Left bar
      doc.rect(40, currentY, 3, boxHeight).fill(isCritical ? COLORS.AMBER : '#94A3B8');

      // Control Code & Title
      doc.font('Helvetica-Bold').fontSize(8).fillColor(isCritical ? COLORS.AMBER_DARK : COLORS.OBSIDIAN)
        .text(`${ctrl.code}${isCritical ? ' ★ [CRITICAL]' : ''}: `, 48, currentY + 6, { continued: true });
      doc.font('Helvetica-Bold').fontSize(8).fillColor(COLORS.TEXT_PRIMARY)
        .text(ctrl.title, { width: contentWidth - 160 });

      // Answer Status Pill on Right
      doc.roundedRect(contentWidth - 75, currentY + 4, 110, 15, 3).fill(answerBadge.bg);
      doc.font('Helvetica-Bold').fontSize(7).fillColor(answerBadge.text)
        .text(answerBadge.label, contentWidth - 75, currentY + 8, { width: 110, align: 'center' });

      // Weight and Score
      doc.font('Helvetica').fontSize(7).fillColor(COLORS.TEXT_MUTED)
        .text(`Weight: ${ctrl.weight}x  |  Credit: ${ctrl.scoreEarned !== undefined ? ctrl.scoreEarned : '1.0'}`, 48, currentY + 20);

      // Evidence Notes if available
      if (ctrl.evidence_notes) {
        doc.font('Helvetica-Oblique').fontSize(7).fillColor(COLORS.TEXT_SECONDARY)
          .text(`Evidence Notes: ${ctrl.evidence_notes}`, 48, currentY + 32, { width: contentWidth - 20 });
      }

      doc.y = currentY + boxHeight + 4;
    });

    doc.y += 6;
  }

  /**
   * Draws 3-Tier Prioritized Remediation Roadmap
   */
  drawTechnicalRecommendations(doc, recommendations) {
    const contentWidth = doc.page.width - 80;

    if (!recommendations || !recommendations.tiers) {
      doc.font('Helvetica').fontSize(8.5).fillColor(COLORS.TEXT_MUTED)
        .text('No prioritized recommendations generated for this assessment profile.');
      return;
    }

    const { metrics, tiers } = recommendations;

    // Metrics Summary Card
    const startY = doc.y + 4;
    doc.roundedRect(40, startY, contentWidth, 46, 4)
      .fillAndStroke(COLORS.BG_LIGHT, COLORS.BORDER_LIGHT);

    doc.font('Helvetica-Bold').fontSize(8).fillColor(COLORS.OBSIDIAN)
      .text(`Total Action Items: ${metrics.totalActionItems}  |  Open Gaps: ${metrics.openActionItems}  |  Resolved: ${metrics.resolvedActionItems}  |  Critical Gaps: ${metrics.criticalGapsCount}`, 50, startY + 10);

    doc.font('Helvetica').fontSize(7.5).fillColor(COLORS.TEXT_SECONDARY)
      .text(`Projected Posture Risk Reduction: +${metrics.estimatedRiskReductionPercent}%  (Achieved to date: ${metrics.resolvedReductionPercent}%)`, 50, startY + 26);

    doc.y = startY + 54;

    // Render 3 Tiers
    this.drawTierBlock(doc, 'TIER 1: IMMEDIATE QUICK WINS (HIGH IMPACT / LOW EFFORT)', tiers.immediateQuickWins.items, COLORS.AMBER_DARK);
    this.drawTierBlock(doc, 'TIER 2: STRATEGIC CORE PROJECTS (FOUNDATIONAL DEFENSE)', tiers.strategicCore.items, '#2563EB');
    this.drawTierBlock(doc, 'TIER 3: OPERATIONAL HARDENING (CONTINUOUS HYGIENE & DRILLS)', tiers.operationalHardening.items, '#059669');
  }

  /**
   * Helper to draw a specific recommendation tier block
   */
  drawTierBlock(doc, tierTitle, items, accentColor) {
    const contentWidth = doc.page.width - 80;
    this.checkPageBreak(doc, 70);

    doc.rect(40, doc.y, contentWidth, 18).fill(COLORS.GRAPHITE);
    doc.font('Helvetica-Bold').fontSize(8).fillColor(COLORS.AMBER)
      .text(`${tierTitle} (${(items || []).length} Actions)`, 48, doc.y + 5);

    doc.y += 22;

    if (!items || items.length === 0) {
      doc.font('Helvetica-Oblique').fontSize(7.5).fillColor(COLORS.TEXT_MUTED)
        .text('No active action items in this tier.', 50, doc.y);
      doc.y += 12;
      return;
    }

    items.slice(0, 8).forEach(item => {
      this.checkPageBreak(doc, 52);
      const curY = doc.y;
      const boxH = 46;

      doc.roundedRect(40, curY, contentWidth, boxH, 3)
        .fillAndStroke(COLORS.BG_LIGHT, COLORS.BORDER_LIGHT);
      doc.rect(40, curY, 3, boxH).fill(accentColor);

      // Title & Code
      doc.font('Helvetica-Bold').fontSize(8).fillColor(COLORS.OBSIDIAN)
        .text(`${item.control_code}: ${item.title}`, 48, curY + 6, { width: contentWidth - 140 });

      // ROI Score & Effort Pills
      doc.font('Helvetica-Bold').fontSize(7.5).fillColor(accentColor)
        .text(`Priority ROI: ${item.priority_score} | Effort: ${item.effort_level} | Cost: ${item.cost_tier}`, 48, curY + 18);

      // Guidance / Action Summary
      const summaryText = (item.action_summary || item.detailed_guidance || '').substring(0, 160);
      doc.font('Helvetica').fontSize(7).fillColor(COLORS.TEXT_SECONDARY)
        .text(summaryText, 48, curY + 30, { width: contentWidth - 20, lineGap: 1 });

      // Status Pill on far right
      const statusColor = item.status === 'RESOLVED' ? COLORS.EMERALD : (item.status === 'IN_PROGRESS' ? COLORS.AMBER : COLORS.CRIMSON);
      doc.font('Helvetica-Bold').fontSize(7).fillColor(statusColor)
        .text(`[${item.status || 'OPEN'}]`, contentWidth - 40, curY + 6, { width: 75, align: 'right' });

      doc.y = curY + boxH + 4;
    });

    doc.y += 6;
  }

  /**
   * Draws What-If Simulation Results section on Technical Report
   */
  drawSimulationResultsSection(doc, scenarioRun, assessment) {
    const contentWidth = doc.page.width - 80;

    if (!scenarioRun || !scenarioRun.breakdown) {
      doc.roundedRect(40, doc.y + 4, contentWidth, 60, 4)
        .fillAndStroke(COLORS.BG_LIGHT, COLORS.BORDER_LIGHT);
      doc.font('Helvetica-Bold').fontSize(8.5).fillColor(COLORS.OBSIDIAN)
        .text('No What-If Ransomware Simulation Executed', 52, doc.y + 16);
      doc.font('Helvetica').fontSize(7.5).fillColor(COLORS.TEXT_MUTED)
        .text('To evaluate hypothetical ransomware blast radius and operational downtime under active threat scenarios, execute a scenario run from the What-If Simulator module.', 52, doc.y + 30, { width: contentWidth - 24 });
      doc.y += 75;
      return;
    }

    const sim = scenarioRun.breakdown;
    const startY = doc.y + 4;

    // Simulation Summary Banner
    doc.roundedRect(40, startY, contentWidth, 75, 4)
      .fillAndStroke(COLORS.BG_LIGHT, COLORS.BORDER_LIGHT);

    doc.rect(40, startY, contentWidth, 20).fill(COLORS.OBSIDIAN);
    doc.font('Helvetica-Bold').fontSize(8).fillColor(COLORS.AMBER)
      .text(`LATEST SIMULATION: [${sim.scenario_code || scenarioRun.scenario_code}] ${sim.scenario_title || scenarioRun.scenario_title}`, 48, startY + 6);

    doc.font('Helvetica-Bold').fontSize(8).fillColor(COLORS.TEXT_PRIMARY)
      .text(`Target Asset: `, 48, startY + 26, { continued: true });
    doc.font('Helvetica').fontSize(8).fillColor(COLORS.TEXT_SECONDARY)
      .text(`${sim.affected_asset_type || 'Enterprise Storage'}  |  Exposure Level: ${sim.exposure_level || 50}%`);

    doc.font('Helvetica-Bold').fontSize(8).fillColor(this.getRiskColor(sim.scenario_risk_level))
      .text(`Calculated Attack Impact: ${sim.calculated_impact || scenarioRun.calculated_impact} / 100 (${(sim.scenario_risk_level || scenarioRun.scenario_risk_level).toUpperCase()} RISK)`, 48, startY + 42);

    const dScores = sim.defense_scores || {};
    doc.font('Helvetica').fontSize(7.5).fillColor(COLORS.TEXT_MUTED)
      .text(`Defense Effectiveness: Containment: ${dScores.containment_score || scenarioRun.containment_score}% | Detection: ${dScores.detection_score || scenarioRun.detection_score}% | Recovery: ${dScores.recovery_score || scenarioRun.recovery_score}%`, 48, startY + 58);

    doc.y = startY + 84;

    // 5-Stage Attack Progression
    if (sim.attack_progression && Array.isArray(sim.attack_progression)) {
      this.drawSectionTitle(doc, '5-Stage Cyber Kill Chain Attack Progression Evaluation', doc.y);

      sim.attack_progression.forEach(stage => {
        this.checkPageBreak(doc, 48);
        const curY = doc.y;
        const cardH = 42;

        const isBlocked = stage.status === 'BLOCKED';
        const isContained = stage.status === 'PARTIALLY_CONTAINED';
        const statusColor = isBlocked ? COLORS.EMERALD : (isContained ? COLORS.AMBER : COLORS.CRIMSON);

        doc.roundedRect(40, curY, contentWidth, cardH, 3)
          .fillAndStroke(COLORS.BG_LIGHT, COLORS.BORDER_LIGHT);
        doc.rect(40, curY, 3, cardH).fill(statusColor);

        doc.font('Helvetica-Bold').fontSize(8).fillColor(COLORS.OBSIDIAN)
          .text(`Stage ${stage.stage_number}: ${stage.stage_name}`, 48, curY + 6, { width: contentWidth - 130 });

        doc.font('Helvetica-Bold').fontSize(7.5).fillColor(statusColor)
          .text(`[${stage.status}] (${stage.stage_score}%)`, contentWidth - 40, curY + 6, { width: 75, align: 'right' });

        doc.font('Helvetica').fontSize(7).fillColor(COLORS.TEXT_SECONDARY)
          .text(stage.outcome_summary || '', 48, curY + 18, { width: contentWidth - 20 });

        doc.font('Helvetica-Oblique').fontSize(6.8).fillColor(COLORS.TEXT_MUTED)
          .text(`Bottleneck: ${stage.bottleneck || 'N/A'}`, 48, curY + 29, { width: contentWidth - 20 });

        doc.y = curY + cardH + 4;
      });
    }
  }

  // ==========================================================
  // SHARED UTILITIES & DRAWING HELPERS
  // ==========================================================

  /**
   * Draws a standardized metric highlight box
   */
  drawMetricBox(doc, x, y, width, height, label, value, valueColor, subtext) {
    doc.roundedRect(x, y, width, height, 4)
      .fillAndStroke(COLORS.WHITE, COLORS.BORDER_LIGHT);

    doc.font('Helvetica-Bold').fontSize(7.5).fillColor(COLORS.TEXT_MUTED)
      .text(label.toUpperCase(), x + 6, y + 8, { width: width - 12, align: 'center' });

    doc.font('Helvetica-Bold').fontSize(14).fillColor(valueColor)
      .text(value, x + 6, y + 24, { width: width - 12, align: 'center' });

    doc.font('Helvetica').fontSize(6.8).fillColor(COLORS.TEXT_SECONDARY)
      .text(subtext, x + 4, y + height - 16, { width: width - 8, align: 'center' });
  }

  /**
   * Draws a metadata key/value row
   */
  drawMetaRow(doc, x, y, label, value, isHighlight = false) {
    doc.font('Helvetica-Bold').fontSize(8).fillColor(COLORS.TEXT_MUTED)
      .text(label, x, y, { width: 110 });

    doc.font(isHighlight ? 'Helvetica-Bold' : 'Helvetica').fontSize(8).fillColor(isHighlight ? COLORS.OBSIDIAN : COLORS.TEXT_PRIMARY)
      .text(value, x + 115, y, { width: 125 });
  }

  /**
   * Draws page footers and page numbering on all buffered pages
   */
  drawPageFooters(doc, assessmentId, reportType) {
    const range = doc.bufferedPageRange();
    const totalPages = range.count;

    for (let i = range.start; i < range.start + totalPages; i++) {
      doc.switchToPage(i);

      // Skip footer line on Cover Page (Page 1) or draw minimal disclaimer
      const footerY = doc.page.height - 32;
      const contentWidth = doc.page.width - 80;

      doc.rect(40, footerY - 5, contentWidth, 0.75).fill(COLORS.BORDER_LIGHT);

      doc.font('Helvetica').fontSize(7).fillColor(COLORS.TEXT_MUTED)
        .text(`Ransomware Readiness & Response Simulator  |  Assessment #${assessmentId}  |  ${reportType}  |  CONFIDENTIAL`, 40, footerY, {
          width: contentWidth - 70,
          align: 'left'
        });

      doc.font('Helvetica-Bold').fontSize(7).fillColor(COLORS.TEXT_MUTED)
        .text(`Page ${i + 1} of ${totalPages}`, doc.page.width - 100, footerY, {
          width: 60,
          align: 'right'
        });
    }
  }

  formatAnswerBadge(answer) {
    switch (answer) {
      case 'IMPLEMENTED':
        return { label: '✓ IMPLEMENTED', bg: COLORS.EMERALD_LIGHT, text: '#065F46' };
      case 'PARTIALLY_IMPLEMENTED':
        return { label: '⚠ PARTIAL', bg: COLORS.AMBER_LIGHT, text: '#92400E' };
      case 'NOT_APPLICABLE':
        return { label: '— N/A', bg: '#F1F5F9', text: '#64748B' };
      default:
        return { label: '✕ NOT IMPLEMENTED', bg: COLORS.CRIMSON_LIGHT, text: '#991B1B' };
    }
  }

  getScoreColor(score) {
    const num = parseFloat(score) || 0;
    if (num >= 80) return COLORS.EMERALD;
    if (num >= 50) return COLORS.AMBER;
    return COLORS.CRIMSON;
  }

  getRiskColor(riskLevel) {
    const level = (riskLevel || '').toLowerCase();
    if (level === 'low') return COLORS.EMERALD;
    if (level === 'moderate') return COLORS.AMBER;
    return COLORS.CRIMSON;
  }
}

module.exports = new ReportService();
