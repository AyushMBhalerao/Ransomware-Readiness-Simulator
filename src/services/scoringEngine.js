/**
 * Scoring & Risk Engine
 * Implements weighted multi-domain readiness calculation, 5-level maturity mapping,
 * independent risk scoring, and critical-control fail-safe override logic.
 */

const db = require('../config/db');
const logger = require('../utils/logger');

// Answer values to credit weight multipliers
const ANSWER_SCORES = {
  'IMPLEMENTED': 1.0,
  'PARTIALLY_IMPLEMENTED': 0.5,
  'NOT_IMPLEMENTED': 0.0,
  'NOT_APPLICABLE': null // Excluded from denominator
};

// 5-Level Maturity Model definition
const MATURITY_LEVELS = [
  { level: 1, label: 'Level 1: Initial', min: 0.0, max: 20.0, desc: 'Ad-hoc, reactive defenses with severe structural gaps.' },
  { level: 2, label: 'Level 2: Developing', min: 20.01, max: 40.0, desc: 'Basic perimeter security; lacks immutable backups and comprehensive MFA.' },
  { level: 3, label: 'Level 3: Defined', min: 40.01, max: 65.0, desc: 'Formal policies in place; baseline EDR, MFA, and segmentation established.' },
  { level: 4, label: 'Level 4: Managed', min: 65.01, max: 85.0, desc: 'Proactive detection, immutable backups, and routine restoration testing.' },
  { level: 5, label: 'Level 5: Optimized', min: 85.01, max: 100.0, desc: 'Zero Trust posture, automated incident containment, and verified resilience.' }
];

// Critical Control metadata & specific risk impacts
const CRITICAL_CONTROL_IMPACTS = {
  'BKP-01': {
    title: 'Immutable & Offline Backups',
    riskImpact: 'Catastrophic Data Loss: Ransomware adversaries will wipe or encrypt online backups, forcing total dependency on decryption keys.',
    recommendation: 'Implement offline air-gapped or immutable cloud Object Lock repositories immediately (Priority P1).'
  },
  'BKP-02': {
    title: 'Regular Backup Restoration Testing',
    riskImpact: 'Unverified Recovery: Backups may fail during restoration, leading to extended downtime beyond acceptable RTO.',
    recommendation: 'Establish quarterly automated restoration drills to an isolated staging environment.'
  },
  'EDR-01': {
    title: 'Next-Gen EDR with Behavioral Blocking',
    riskImpact: 'Undetected Encryption Bursts: Attackers can execute ransomware undetected across multiple endpoints.',
    recommendation: 'Deploy Next-Gen EDR with behavioral heuristic anti-ransomware blocking across 100% of hosts.'
  },
  'IAM-01': {
    title: 'Mandatory MFA on Privileged & Remote Access',
    riskImpact: 'Trivial Credential Compromise: Stolen credentials allow attackers direct initial access and domain takeover.',
    recommendation: 'Enforce phishing-resistant MFA on all VPN, RDP, Cloud, and Domain Admin logins.'
  },
  'IAM-03': {
    title: 'Tiered Admin Model & Credential Hygiene',
    riskImpact: 'Rapid Lateral Movement: Domain Admin credentials dumped from compromised workstations via LSASS.',
    recommendation: 'Separate administrative accounts from daily workstation logins using a tiered administration architecture.'
  },
  'NET-01': {
    title: 'Network Segmentation for Critical Assets',
    riskImpact: 'Unrestricted Blast Radius: A single compromised workstation can directly reach and encrypt critical database servers.',
    recommendation: 'Isolate critical databases, backup servers, and management interfaces in dedicated firewalled VLANs.'
  },
  'NET-03': {
    title: 'Zero Direct Internet RDP/SSH Exposure',
    riskImpact: 'Direct Perimeter Attack: Exposed RDP/SSH ports are actively brute-forced and exploited by initial access brokers.',
    recommendation: 'Immediately close public RDP/SSH ports; require MFA-authenticated VPN or ZTNA tunnels.'
  },
  'VUL-01': {
    title: 'Rapid Internet-Facing Vulnerability Patching',
    riskImpact: 'Exploitation of Known Vulnerabilities: Attackers exploit known public CVEs on perimeter firewalls within hours.',
    recommendation: 'Institute an emergency 72-hour patching protocol for Internet-facing Known Exploited Vulnerabilities (KEVs).'
  },
  'LOG-01': {
    title: 'Centralized Log Ingestion & SIEM Coverage',
    riskImpact: 'Forensic Blindspot: Local system event logs are cleared by ransomware before encryption, leaving no trace.',
    recommendation: 'Forward all security logs to a centralized, tamper-resistant SIEM in real-time.'
  },
  'IRP-01': {
    title: 'Documented Ransomware Response Playbook',
    riskImpact: 'Chaotic Containment: Lack of predefined isolation procedures causes delayed reaction and widespread infection.',
    recommendation: 'Publish and rehearse a specific Ransomware Incident Response Playbook with predefined containment roles.'
  },
  'REC-01': {
    title: 'Disaster Recovery Plan with Defined RTO/RPO',
    riskImpact: 'Unbounded Business Interruption: Lack of recovery priority sequences leads to prolonged operational paralysis.',
    recommendation: 'Formalize a Disaster Recovery Plan with explicitly verified RTO and RPO targets for critical systems.'
  }
};

/**
 * Calculates comprehensive scoring, maturity, risk levels, and critical overrides
 * @param {number} assessmentId - Target assessment ID
 * @returns {Promise<Object>} Calculated results object
 */
async function calculateAssessment(assessmentId) {
  // 1. Fetch Assessment & Org Details
  const [assessment] = await db.query(`
    SELECT a.*, o.name AS organization_name, o.industry, o.size, o.backup_rto_hours, o.backup_rpo_hours
    FROM assessments a
    JOIN organizations o ON a.organization_id = o.id
    WHERE a.id = ?
  `, [assessmentId]);

  if (!assessment) {
    throw new Error(`Assessment #${assessmentId} not found.`);
  }

  // 2. Fetch Domains, Controls, and User Answers
  const domains = await db.query('SELECT * FROM domains ORDER BY order_index ASC');
  const controls = await db.query('SELECT * FROM controls ORDER BY domain_id ASC, order_index ASC');
  const answers = await db.query(`
    SELECT * FROM assessment_answers WHERE assessment_id = ?
  `, [assessmentId]);

  const answersMap = {};
  answers.forEach(a => {
    answersMap[a.control_id] = a;
  });

  // 3. Domain Scoring Calculation
  const domainResults = [];
  let totalDomainWeightedScore = 0;
  let totalDomainWeightSum = 0;

  const criticalFailures = [];
  const criticalPartials = [];

  domains.forEach(domain => {
    const domainControls = controls.filter(c => c.domain_id === domain.id);
    let domainEarnedWeight = 0;
    let domainApplicableWeight = 0;
    let answeredCount = 0;

    const controlBreakdown = [];

    domainControls.forEach(control => {
      const userAns = answersMap[control.id];
      const answerVal = userAns ? userAns.answer : 'NOT_IMPLEMENTED';
      const scoreMultiplier = ANSWER_SCORES[answerVal];

      if (userAns) answeredCount++;

      // Check Critical Controls
      if (control.is_critical) {
        if (answerVal === 'NOT_IMPLEMENTED') {
          criticalFailures.push({
            code: control.code,
            title: control.title,
            domain_code: domain.code,
            domain_name: domain.name,
            answer: answerVal,
            impact: CRITICAL_CONTROL_IMPACTS[control.code]?.riskImpact || 'High operational risk due to missing critical ransomware safeguard.',
            recommendation: CRITICAL_CONTROL_IMPACTS[control.code]?.recommendation || 'Implement this critical control immediately.'
          });
        } else if (answerVal === 'PARTIALLY_IMPLEMENTED') {
          criticalPartials.push({
            code: control.code,
            title: control.title,
            domain_code: domain.code,
            domain_name: domain.name,
            answer: answerVal,
            impact: 'Incomplete implementation of critical safeguard leaves partial attack surface exposed.'
          });
        }
      }

      if (scoreMultiplier !== null) {
        // Applicable control
        domainApplicableWeight += parseFloat(control.weight);
        domainEarnedWeight += scoreMultiplier * parseFloat(control.weight);
      }

      controlBreakdown.push({
        id: control.id,
        code: control.code,
        title: control.title,
        is_critical: !!control.is_critical,
        weight: parseFloat(control.weight),
        answer: answerVal,
        scoreEarned: scoreMultiplier !== null ? (scoreMultiplier * parseFloat(control.weight)) : 'N/A'
      });
    });

    const domainScore = domainApplicableWeight > 0 
      ? Math.round((domainEarnedWeight / domainApplicableWeight) * 10000) / 100 
      : 100.0;

    const domainWeight = parseFloat(domain.weight);
    totalDomainWeightedScore += domainScore * domainWeight;
    totalDomainWeightSum += domainWeight;

    domainResults.push({
      id: domain.id,
      code: domain.code,
      name: domain.name,
      weight: domainWeight,
      score: domainScore,
      total_controls: domainControls.length,
      answered_controls: answeredCount,
      controls: controlBreakdown
    });
  });

  // 4. Overall Readiness Score (0-100%)
  const overallReadiness = totalDomainWeightSum > 0 
    ? Math.round((totalDomainWeightedScore / totalDomainWeightSum) * 100) / 100 
    : 0.0;

  // 5. Uncapped Maturity Level Mapping
  let rawMaturityLevel = 1;
  let maturityLabel = 'Level 1: Initial';
  let maturityDesc = '';

  for (const m of MATURITY_LEVELS) {
    if (overallReadiness >= m.min && overallReadiness <= m.max) {
      rawMaturityLevel = m.level;
      maturityLabel = m.label;
      maturityDesc = m.desc;
      break;
    }
  }

  // 6. Critical Control Fail-Safe Overrides & Maturity Caps
  const criticalFailsCount = criticalFailures.length;
  let maturityCapApplied = false;
  let maturityCapReason = null;
  let finalMaturityLevel = rawMaturityLevel;

  if (criticalFailsCount >= 2 && rawMaturityLevel > 2) {
    finalMaturityLevel = 2;
    maturityLabel = 'Level 2: Developing (Capped)';
    maturityCapApplied = true;
    maturityCapReason = `Maturity capped at Level 2 due to ${criticalFailsCount} failed Critical Controls (${criticalFailures.map(f => f.code).join(', ')}). A high overall score cannot override missing core safeguards.`;
  } else if (criticalFailsCount === 1 && rawMaturityLevel > 3) {
    finalMaturityLevel = 3;
    maturityLabel = 'Level 3: Defined (Capped)';
    maturityCapApplied = true;
    maturityCapReason = `Maturity capped at Level 3 due to 1 failed Critical Control (${criticalFailures[0].code}: ${criticalFailures[0].title}).`;
  }

  // 7. Independent Risk Score Calculation (0-100)
  // Base Risk is inverse of readiness: 100 - Readiness
  // Plus heavy penalty for failed and partial critical controls
  const baseRisk = Math.max(0, 100 - overallReadiness);
  const criticalPenalty = (criticalFailsCount * 12) + (criticalPartials.length * 4);
  const calculatedRiskScore = Math.min(100, Math.round((baseRisk + criticalPenalty) * 100) / 100);

  // Determine Risk Level with Overrides
  let riskLevel = 'Low';
  let riskOverrideApplied = false;
  let riskOverrideReason = null;

  if (calculatedRiskScore <= 25) {
    riskLevel = 'Low';
  } else if (calculatedRiskScore <= 50) {
    riskLevel = 'Moderate';
  } else if (calculatedRiskScore <= 75) {
    riskLevel = 'High';
  } else {
    riskLevel = 'Critical';
  }

  // Override Rule: Any 2+ critical fails force risk to at least HIGH or CRITICAL
  if (criticalFailsCount >= 3 || (criticalFailures.some(f => f.code === 'BKP-01') && criticalFailures.some(f => f.code === 'IAM-01'))) {
    if (riskLevel !== 'Critical') {
      riskLevel = 'Critical';
      riskOverrideApplied = true;
      riskOverrideReason = 'Risk elevated to CRITICAL due to severe compound failure of core ransomware defenses (Backups & MFA/EDR).';
    }
  } else if (criticalFailsCount >= 1 && (riskLevel === 'Low' || riskLevel === 'Moderate')) {
    riskLevel = 'High';
    riskOverrideApplied = true;
    riskOverrideReason = `Risk elevated to HIGH due to missing critical safeguard: ${criticalFailures.map(f => f.code).join(', ')}.`;
  }

  const calculationResult = {
    assessment,
    assessment_id: assessmentId,
    readiness_score: overallReadiness,
    overall_readiness_score: overallReadiness,
    risk_score: calculatedRiskScore,
    inherent_risk_score: calculatedRiskScore,
    risk_level: riskLevel,
    maturity_level: finalMaturityLevel,
    maturity_label: maturityLabel,
    maturity_desc: maturityDesc,
    maturity_cap_applied: maturityCapApplied,
    maturity_cap_reason: maturityCapReason,
    risk_override_applied: riskOverrideApplied,
    risk_override_reason: riskOverrideReason,
    critical_fails_count: criticalFailsCount,
    critical_fails_details: criticalFailures,
    critical_failures: criticalFailures,
    critical_partials_details: criticalPartials,
    domain_scores: domainResults,
    calculated_at: new Date().toISOString()
  };

  // 8. Persist results to assessment_results table
  await db.query(`
    INSERT INTO assessment_results 
      (assessment_id, readiness_score, risk_score, risk_level, maturity_level, maturity_label, critical_fails_count, critical_fails_details, domain_scores)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE
      readiness_score = VALUES(readiness_score),
      risk_score = VALUES(risk_score),
      risk_level = VALUES(risk_level),
      maturity_level = VALUES(maturity_level),
      maturity_label = VALUES(maturity_label),
      critical_fails_count = VALUES(critical_fails_count),
      critical_fails_details = VALUES(critical_fails_details),
      domain_scores = VALUES(domain_scores),
      calculated_at = CURRENT_TIMESTAMP
  `, [
    assessmentId,
    overallReadiness,
    calculatedRiskScore,
    riskLevel,
    finalMaturityLevel,
    maturityLabel,
    criticalFailsCount,
    JSON.stringify(criticalFailures),
    JSON.stringify(domainResults)
  ]);

  logger.success(`Calculated assessment #${assessmentId}: Readiness=${overallReadiness}%, Risk=${riskLevel} (${calculatedRiskScore}), Maturity=${maturityLabel}`);

  return calculationResult;
}

module.exports = {
  calculateAssessment,
  MATURITY_LEVELS,
  ANSWER_SCORES
};
