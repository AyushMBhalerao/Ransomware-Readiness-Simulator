/**
 * What-If Ransomware Simulation Engine
 * Evaluates dynamic attack scenario impact against active organizational assessment postures.
 * Formula: Scenario Risk = Scenario Baseline Impact × Exposure × Control Weakness + Critical Penalties
 */

const db = require('../config/db');
const logger = require('../utils/logger');

class SimulatorEngine {
  /**
   * Run a simulation of a chosen scenario against an assessment profile
   * @param {number} assessmentId 
   * @param {number} scenarioId 
   * @param {number} exposureLevel (10 to 100)
   */
  async runSimulation(assessmentId, scenarioId, exposureLevel = 50) {
    // 1. Fetch Scenario Details
    const scenarioRows = await db.query('SELECT * FROM scenarios WHERE id = ?', [scenarioId]);
    if (scenarioRows.length === 0) {
      throw new Error(`Scenario with ID ${scenarioId} not found.`);
    }
    const scenario = scenarioRows[0];
    const baselineImpact = parseFloat(scenario.baseline_impact_score) || 75.0;

    // 2. Fetch Assessment & Organization Info
    const assessmentRows = await db.query(`
      SELECT a.*, o.name as org_name, o.industry as org_industry, o.size as org_size,
             o.backup_rto_hours, o.backup_rpo_hours
      FROM assessments a
      LEFT JOIN organizations o ON a.organization_id = o.id
      WHERE a.id = ?
    `, [assessmentId]);

    if (assessmentRows.length === 0) {
      throw new Error(`Assessment with ID ${assessmentId} not found.`);
    }
    const assessment = assessmentRows[0];

    // 3. Fetch All Control Answers with Weights & Critical Flags
    const answersRows = await db.query(`
      SELECT c.id, c.code, c.title, c.is_critical, c.weight, d.code as domain_code,
             aa.answer, aa.evidence_notes
      FROM controls c
      JOIN domains d ON c.domain_id = d.id
      LEFT JOIN assessment_answers aa ON aa.control_id = c.id AND aa.assessment_id = ?
      ORDER BY c.order_index ASC
    `, [assessmentId]);

    const controlMap = {};
    answersRows.forEach(c => {
      controlMap[c.code] = {
        id: c.id,
        code: c.code,
        title: c.title,
        is_critical: c.is_critical === 1,
        weight: parseFloat(c.weight) || 1.0,
        domain_code: c.domain_code,
        answer: c.answer || 'NOT_IMPLEMENTED',
        evidence_notes: c.evidence_notes || ''
      };
    });

    // 4. Calculate Domain-Specific Defense Capabilities
    const detectionScore = this.evaluateCapability(controlMap, ['LOG-01', 'LOG-02', 'LOG-03', 'EDR-01', 'EML-01']);
    const containmentScore = this.evaluateCapability(controlMap, ['NET-01', 'NET-02', 'NET-03', 'IAM-01', 'IAM-02', 'IAM-03', 'EDR-02', 'EDR-03']);
    const recoveryScore = this.evaluateCapability(controlMap, ['BKP-01', 'BKP-02', 'BKP-03', 'REC-01', 'REC-02', 'IRP-01']);

    // 5. Aggregate Defense Effectiveness & Control Weakness
    const weightedDefense = (containmentScore * 0.35) + (recoveryScore * 0.35) + (detectionScore * 0.30);
    const controlWeakness = Math.max(0, (100 - weightedDefense) / 100);

    // 6. Check Critical Control Failures Specific to Scenario
    let criticalPenalty = 0;
    const criticalGapsInScenario = [];

    const scenarioDomains = typeof scenario.relevant_domains === 'string' 
      ? JSON.parse(scenario.relevant_domains || '[]') 
      : (scenario.relevant_domains || []);

    Object.values(controlMap).forEach(ctrl => {
      if (ctrl.is_critical && scenarioDomains.includes(ctrl.domain_code)) {
        if (ctrl.answer === 'NOT_IMPLEMENTED') {
          criticalPenalty += 8;
          criticalGapsInScenario.push(ctrl);
        } else if (ctrl.answer === 'PARTIALLY_IMPLEMENTED') {
          criticalPenalty += 3;
        }
      }
    });

    // 7. Calculate Final Scenario Impact (Bounded 5 to 100)
    const exposureFactor = Math.min(100, Math.max(10, exposureLevel)) / 100;
    let rawImpact = (baselineImpact * exposureFactor * controlWeakness) + criticalPenalty;
    const calculatedImpact = parseFloat(Math.min(100, Math.max(5, rawImpact)).toFixed(1));

    // 8. Determine Scenario Risk Level
    let scenarioRiskLevel = 'Low';
    if (calculatedImpact > 75) scenarioRiskLevel = 'Critical';
    else if (calculatedImpact >= 55) scenarioRiskLevel = 'High';
    else if (calculatedImpact >= 30) scenarioRiskLevel = 'Moderate';

    // 9. Model 5-Stage Attack Progression Timeline
    const progressionStages = this.generateAttackProgression(controlMap, scenario, calculatedImpact);

    // 10. Estimate Downtime & Financial Impact Tier
    const targetRto = assessment.backup_rto_hours || 24;
    const targetRpo = assessment.backup_rpo_hours || 12;
    
    // Downtime multiplier based on recovery score and BKP-01/BKP-02 status
    let rtoMultiplier = 1.0;
    if (recoveryScore < 40) rtoMultiplier = 3.5;
    else if (recoveryScore < 70) rtoMultiplier = 2.0;
    else if (recoveryScore < 85) rtoMultiplier = 1.3;

    if (controlMap['BKP-01'] && controlMap['BKP-01'].answer === 'NOT_IMPLEMENTED') {
      rtoMultiplier += 1.5; // Massive delay if backups are wiped
    }

    const estimatedDowntimeHours = Math.round(targetRto * rtoMultiplier);
    const estimatedDataLossHours = Math.round(targetRpo * (recoveryScore < 50 ? 2.5 : 1.0));

    let financialTier = 'Moderate';
    if (calculatedImpact > 75) financialTier = 'Catastrophic ($$$$)';
    else if (calculatedImpact >= 55) financialTier = 'Severe ($$$)';
    else if (calculatedImpact >= 30) financialTier = 'Moderate ($$)';
    else financialTier = 'Low ($)';

    const simulationResults = {
      scenario_code: scenario.scenario_code,
      scenario_title: scenario.title,
      affected_asset_type: scenario.affected_asset_type,
      exposure_level: exposureLevel,
      baseline_impact: baselineImpact,
      calculated_impact: calculatedImpact,
      scenario_risk_level: scenarioRiskLevel,
      defense_scores: {
        detection_score: detectionScore,
        containment_score: containmentScore,
        recovery_score: recoveryScore,
        overall_defense: parseFloat(weightedDefense.toFixed(1))
      },
      impact_estimates: {
        target_rto_hours: targetRto,
        estimated_downtime_hours: estimatedDowntimeHours,
        downtime_delay_factor: `${rtoMultiplier.toFixed(1)}x`,
        target_rpo_hours: targetRpo,
        estimated_data_loss_hours: estimatedDataLossHours,
        financial_exposure_tier: financialTier
      },
      critical_gaps_count: criticalGapsInScenario.length,
      critical_gaps: criticalGapsInScenario.map(c => ({ code: c.code, title: c.title })),
      attack_progression: progressionStages
    };

    // 11. Persist Scenario Run in Database
    const insertResult = await db.query(`
      INSERT INTO scenario_runs (
        assessment_id, scenario_id, exposure_level, calculated_impact,
        detection_score, containment_score, recovery_score, scenario_risk_level, breakdown_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      assessmentId,
      scenarioId,
      exposureLevel,
      calculatedImpact,
      detectionScore,
      containmentScore,
      recoveryScore,
      scenarioRiskLevel,
      JSON.stringify(simulationResults)
    ]);

    return {
      run_id: insertResult.insertId,
      ...simulationResults
    };
  }

  /**
   * Helper: Calculates score for a list of control codes (0-100%)
   */
  evaluateCapability(controlMap, controlCodes) {
    let totalWeight = 0;
    let earnedWeight = 0;

    controlCodes.forEach(code => {
      const ctrl = controlMap[code];
      if (ctrl && ctrl.answer !== 'NOT_APPLICABLE') {
        const weight = ctrl.weight;
        totalWeight += weight;

        if (ctrl.answer === 'IMPLEMENTED') earnedWeight += weight * 1.0;
        else if (ctrl.answer === 'PARTIALLY_IMPLEMENTED') earnedWeight += weight * 0.5;
      }
    });

    if (totalWeight === 0) return 0;
    return parseFloat(((earnedWeight / totalWeight) * 100).toFixed(1));
  }

  /**
   * Helper: Builds 5-stage attack progression with exact control evaluations
   */
  generateAttackProgression(controlMap, scenario, overallImpact) {
    const stages = [
      {
        stage_number: 1,
        stage_name: 'Initial Infiltration & Vector Execution',
        technique: 'MITRE ATT&CK: Initial Access (T1566) & Execution (T1204)',
        controls: ['EML-01', 'AWR-01', 'VUL-01', 'EDR-01'],
        description: 'Attacker delivers payload via malicious spear-phishing attachment or unpatched internet service.'
      },
      {
        stage_number: 2,
        stage_name: 'Privilege Escalation & Defense Evasion',
        technique: 'MITRE ATT&CK: Privilege Escalation (T1068) & Evasion (T1562)',
        controls: ['IAM-01', 'IAM-02', 'EDR-02', 'EDR-03'],
        description: 'Malware attempts local admin elevation, disabling antivirus agents and process hollowing.'
      },
      {
        stage_number: 3,
        stage_name: 'Lateral Movement & Domain Enumeration',
        technique: 'MITRE ATT&CK: Lateral Movement (T1021) & Discovery (T1087)',
        controls: ['NET-01', 'NET-02', 'NET-03', 'IAM-03', 'LOG-02'],
        description: 'Attacker queries Active Directory, dumps LSASS tokens, and propagates via SMB/RDP.'
      },
      {
        stage_number: 4,
        stage_name: 'Backup Tampering & Shadow Volume Wipe',
        technique: 'MITRE ATT&CK: Inhibit System Recovery (T1490)',
        controls: ['BKP-01', 'BKP-03', 'LOG-01'],
        description: 'Attacker targets online backup repositories and executes shadow copy deletion (vssadmin).'
      },
      {
        stage_number: 5,
        stage_name: 'Mass Encryption & Business Disruption',
        technique: 'MITRE ATT&CK: Data Encrypted for Impact (T1486)',
        controls: ['BKP-02', 'REC-01', 'REC-02', 'IRP-01'],
        description: 'Automated rapid encryption burst across targeted storage volumes followed by ransom note.'
      }
    ];

    return stages.map(stage => {
      let stageTotalWeight = 0;
      let stageEarnedWeight = 0;
      const evaluatedControls = [];

      stage.controls.forEach(code => {
        const ctrl = controlMap[code];
        if (ctrl) {
          stageTotalWeight += ctrl.weight;
          let statusClass = 'pill-fail';
          if (ctrl.answer === 'IMPLEMENTED') {
            stageEarnedWeight += ctrl.weight * 1.0;
            statusClass = 'pill-pass';
          } else if (ctrl.answer === 'PARTIALLY_IMPLEMENTED') {
            stageEarnedWeight += ctrl.weight * 0.5;
            statusClass = 'pill-partial';
          }

          evaluatedControls.push({
            code: ctrl.code,
            title: ctrl.title,
            answer: ctrl.answer,
            is_critical: ctrl.is_critical,
            statusClass
          });
        }
      });

      const stageScore = stageTotalWeight > 0 ? (stageEarnedWeight / stageTotalWeight) * 100 : 0;
      let status = 'BREACHED';
      let outcomeSummary = '';
      let bottleneck = '';

      if (stageScore >= 75) {
        status = 'BLOCKED';
        outcomeSummary = `Safeguards effectively neutralized this stage (${Math.round(stageScore)}% defense). Attack halted before deeper propagation.`;
        bottleneck = 'None — Defenses operating effectively.';
      } else if (stageScore >= 45) {
        status = 'PARTIALLY_CONTAINED';
        outcomeSummary = `Attack partially slowed down (${Math.round(stageScore)}% defense), but residual access allowed lateral probing.`;
        const failedCtrl = evaluatedControls.find(c => c.answer === 'NOT_IMPLEMENTED');
        bottleneck = failedCtrl ? `Gaps in ${failedCtrl.code} (${failedCtrl.title}) weakened containment.` : 'Incomplete control enforcement.';
      } else {
        status = 'BREACHED';
        outcomeSummary = `Attack bypassed defenses completely (${Math.round(stageScore)}% defense) due to missing core controls.`;
        const criticalFail = evaluatedControls.find(c => c.is_critical && c.answer === 'NOT_IMPLEMENTED');
        bottleneck = criticalFail ? `CRITICAL FAILURE: ${criticalFail.code} is unmanaged.` : 'Severe control absence.';
      }

      return {
        stage_number: stage.stage_number,
        stage_name: stage.stage_name,
        technique: stage.technique,
        status,
        stage_score: parseFloat(stageScore.toFixed(1)),
        outcome_summary: outcomeSummary,
        bottleneck,
        evaluated_controls: evaluatedControls
      };
    });
  }
}

module.exports = new SimulatorEngine();
