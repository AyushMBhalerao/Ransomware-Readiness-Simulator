/**
 * Tabletop Simulator Engine (Phase 9)
 * Manages branching narrative incident response simulations, score progression,
 * and contextual debriefs linked to organizational assessment postures.
 */

const db = require('../config/db');
const logger = require('../utils/logger');

class TabletopEngine {
  /**
   * Helper to clamp numeric scores between 0 and 100
   */
  clampScore(val) {
    return Math.max(0, Math.min(100, Math.round(val)));
  }

  /**
   * Fetch all available tabletop scenarios with node metrics
   */
  async getScenarios() {
    const scenarios = await db.query(`
      SELECT ts.*,
             COUNT(DISTINCT tn.id) as total_nodes,
             SUM(CASE WHEN tn.is_terminal = 1 THEN 1 ELSE 0 END) as terminal_outcomes_count
      FROM tabletop_scenarios ts
      LEFT JOIN tabletop_nodes tn ON ts.id = tn.scenario_id
      GROUP BY ts.id
      ORDER BY ts.id ASC
    `);

    return scenarios.map(s => ({
      ...s,
      total_nodes: parseInt(s.total_nodes, 10) || 0,
      terminal_outcomes_count: parseInt(s.terminal_outcomes_count, 10) || 0
    }));
  }

  /**
   * Start a new tabletop exercise run for a specific assessment and scenario
   */
  async startRun(assessmentId, scenarioId) {
    // 1. Validate scenario
    const scenarioRows = await db.query('SELECT * FROM tabletop_scenarios WHERE id = ?', [scenarioId]);
    if (scenarioRows.length === 0) {
      throw new Error(`Tabletop Scenario #${scenarioId} not found.`);
    }
    const scenario = scenarioRows[0];

    // 2. Validate assessment
    const assessmentRows = await db.query(`
      SELECT a.*, o.name as org_name, o.industry as org_industry
      FROM assessments a
      LEFT JOIN organizations o ON a.organization_id = o.id
      WHERE a.id = ?
    `, [assessmentId]);

    if (assessmentRows.length === 0) {
      throw new Error(`Assessment #${assessmentId} not found.`);
    }
    const assessment = assessmentRows[0];

    // 3. Find root node (order_hint = 1 or lowest order_hint)
    const rootNodeRows = await db.query(`
      SELECT * FROM tabletop_nodes
      WHERE scenario_id = ? AND is_terminal = 0
      ORDER BY order_hint ASC, id ASC
      LIMIT 1
    `, [scenarioId]);

    if (rootNodeRows.length === 0) {
      throw new Error(`No starting node found for Scenario #${scenarioId}.`);
    }
    const rootNode = rootNodeRows[0];

    // 4. Fetch choices for root node
    const choices = await db.query(`
      SELECT * FROM tabletop_choices
      WHERE from_node_id = ?
      ORDER BY id ASC
    `, [rootNode.id]);

    // 5. Initialize tabletop_runs row with baseline scores (50 each)
    const initialPath = [];
    const insertResult = await db.query(`
      INSERT INTO tabletop_runs (
        assessment_id, scenario_id, started_at, completed_at,
        final_outcome_label, containment_score, data_loss_score,
        downtime_score, reputation_score, path_json
      ) VALUES (?, ?, CURRENT_TIMESTAMP, NULL, NULL, 50, 50, 50, 50, ?)
    `, [assessmentId, scenarioId, JSON.stringify(initialPath)]);

    const runId = insertResult.insertId;

    logger.info(`Started Tabletop Run #${runId} for Assessment #${assessmentId}, Scenario: ${scenario.scenario_code}`);

    return {
      run_id: runId,
      scenario: {
        id: scenario.id,
        scenario_code: scenario.scenario_code,
        title: scenario.title,
        description: scenario.description,
        threat_actor_profile: scenario.threat_actor_profile
      },
      assessment: {
        id: assessment.id,
        title: assessment.title,
        org_name: assessment.org_name,
        org_industry: assessment.org_industry
      },
      current_node: rootNode,
      choices: choices.map(c => ({
        id: c.id,
        from_node_id: c.from_node_id,
        choice_text: c.choice_text,
        containment_delta: c.containment_delta,
        data_loss_delta: c.data_loss_delta,
        downtime_delta: c.downtime_delta,
        reputation_delta: c.reputation_delta
      })),
      scores: {
        containment_score: 50,
        data_loss_score: 50,
        downtime_score: 50,
        reputation_score: 50
      },
      is_terminal: false,
      path: []
    };
  }

  /**
   * Retrieve a specific node and its available decision choices
   */
  async getNode(nodeId) {
    const nodeRows = await db.query('SELECT * FROM tabletop_nodes WHERE id = ?', [nodeId]);
    if (nodeRows.length === 0) {
      throw new Error(`Tabletop Node #${nodeId} not found.`);
    }
    const node = nodeRows[0];

    const choices = await db.query(`
      SELECT * FROM tabletop_choices
      WHERE from_node_id = ?
      ORDER BY id ASC
    `, [node.id]);

    return {
      node,
      choices: choices.map(c => ({
        id: c.id,
        from_node_id: c.from_node_id,
        choice_text: c.choice_text,
        containment_delta: c.containment_delta,
        data_loss_delta: c.data_loss_delta,
        downtime_delta: c.downtime_delta,
        reputation_delta: c.reputation_delta
      }))
    };
  }

  /**
   * Submit a player choice during an active tabletop exercise run
   */
  async submitChoice(runId, choiceId) {
    // 1. Fetch active run
    const runRows = await db.query(`
      SELECT tr.*, ts.scenario_code, ts.title as scenario_title
      FROM tabletop_runs tr
      JOIN tabletop_scenarios ts ON tr.scenario_id = ts.id
      WHERE tr.id = ?
    `, [runId]);

    if (runRows.length === 0) {
      throw new Error(`Tabletop Run #${runId} not found.`);
    }
    const run = runRows[0];

    if (run.completed_at) {
      throw new Error(`Tabletop Run #${runId} is already completed.`);
    }

    // 2. Fetch choice details
    const choiceRows = await db.query('SELECT * FROM tabletop_choices WHERE id = ?', [choiceId]);
    if (choiceRows.length === 0) {
      throw new Error(`Choice #${choiceId} not found.`);
    }
    const choice = choiceRows[0];

    // 3. Fetch from_node
    const fromNodeRows = await db.query('SELECT * FROM tabletop_nodes WHERE id = ?', [choice.from_node_id]);
    const fromNode = fromNodeRows[0] || {};

    // 4. Calculate new running scores (clamped between 0 and 100)
    const newContainment = this.clampScore((run.containment_score || 50) + (choice.containment_delta || 0));
    const newDataLoss = this.clampScore((run.data_loss_score || 50) + (choice.data_loss_delta || 0));
    const newDowntime = this.clampScore((run.downtime_score || 50) + (choice.downtime_delta || 0));
    const newReputation = this.clampScore((run.reputation_score || 50) + (choice.reputation_delta || 0));

    // 5. Parse current path and append step
    let path = [];
    try {
      path = typeof run.path_json === 'string' ? JSON.parse(run.path_json || '[]') : (run.path_json || []);
    } catch {
      path = [];
    }

    const stepNumber = path.length + 1;
    const pathStep = {
      step_number: stepNumber,
      from_node_id: choice.from_node_id,
      from_node_code: fromNode.node_code,
      stage_title: fromNode.stage_title,
      choice_id: choice.id,
      choice_text: choice.choice_text,
      deltas: {
        containment: choice.containment_delta,
        data_loss: choice.data_loss_delta,
        downtime: choice.downtime_delta,
        reputation: choice.reputation_delta
      },
      scores_after_step: {
        containment: newContainment,
        data_loss: newDataLoss,
        downtime: newDowntime,
        reputation: newReputation
      },
      next_node_id: choice.next_node_id,
      timestamp: new Date().toISOString()
    };
    path.push(pathStep);

    // 6. Fetch next node
    if (!choice.next_node_id) {
      throw new Error(`Choice #${choiceId} has no destination node configured.`);
    }

    const nextNodeRows = await db.query('SELECT * FROM tabletop_nodes WHERE id = ?', [choice.next_node_id]);
    if (nextNodeRows.length === 0) {
      throw new Error(`Destination Node #${choice.next_node_id} not found.`);
    }
    const nextNode = nextNodeRows[0];

    // 7. Check if destination node is terminal
    const isTerminal = nextNode.is_terminal === 1;

    if (isTerminal) {
      const outcomeLabel = nextNode.outcome_label || 'MANAGED';

      await db.query(`
        UPDATE tabletop_runs
        SET completed_at = CURRENT_TIMESTAMP,
            final_outcome_label = ?,
            containment_score = ?,
            data_loss_score = ?,
            downtime_score = ?,
            reputation_score = ?,
            path_json = ?
        WHERE id = ?
      `, [outcomeLabel, newContainment, newDataLoss, newDowntime, newReputation, JSON.stringify(path), runId]);

      // Generate debrief
      const debrief = await this.generateDebrief(run.assessment_id, run.scenario_id, outcomeLabel, {
        containment_score: newContainment,
        data_loss_score: newDataLoss,
        downtime_score: newDowntime,
        reputation_score: newReputation
      }, path);

      logger.info(`Tabletop Run #${runId} reached terminal outcome: ${outcomeLabel} (Containment: ${newContainment}%)`);

      return {
        is_terminal: true,
        run_id: runId,
        final_outcome_label: outcomeLabel,
        current_node: nextNode,
        choices: [],
        scores: {
          containment_score: newContainment,
          data_loss_score: newDataLoss,
          downtime_score: newDowntime,
          reputation_score: newReputation
        },
        path,
        debrief
      };
    } else {
      // Non-terminal node: update run scores & path
      await db.query(`
        UPDATE tabletop_runs
        SET containment_score = ?,
            data_loss_score = ?,
            downtime_score = ?,
            reputation_score = ?,
            path_json = ?
        WHERE id = ?
      `, [newContainment, newDataLoss, newDowntime, newReputation, JSON.stringify(path), runId]);

      const nextChoices = await db.query(`
        SELECT * FROM tabletop_choices
        WHERE from_node_id = ?
        ORDER BY id ASC
      `, [nextNode.id]);

      return {
        is_terminal: false,
        run_id: runId,
        current_node: nextNode,
        choices: nextChoices.map(c => ({
          id: c.id,
          from_node_id: c.from_node_id,
          choice_text: c.choice_text,
          containment_delta: c.containment_delta,
          data_loss_delta: c.data_loss_delta,
          downtime_delta: c.downtime_delta,
          reputation_delta: c.reputation_delta
        })),
        scores: {
          containment_score: newContainment,
          data_loss_score: newDataLoss,
          downtime_score: newDowntime,
          reputation_score: newReputation
        },
        path
      };
    }
  }

  /**
   * Fetch past tabletop exercise runs for an assessment
   */
  async getRunHistory(assessmentId) {
    const runs = await db.query(`
      SELECT tr.*,
             ts.scenario_code,
             ts.title as scenario_title,
             ts.threat_actor_profile
      FROM tabletop_runs tr
      JOIN tabletop_scenarios ts ON tr.scenario_id = ts.id
      WHERE tr.assessment_id = ?
      ORDER BY tr.id DESC
      LIMIT 20
    `, [assessmentId]);

    return runs.map(r => ({
      ...r,
      path: typeof r.path_json === 'string' ? JSON.parse(r.path_json || '[]') : (r.path_json || [])
    }));
  }

  /**
   * Get full summary and debrief for a completed tabletop run
   */
  async getRunSummary(runId) {
    const runRows = await db.query(`
      SELECT tr.*,
             ts.scenario_code,
             ts.title as scenario_title,
             ts.description as scenario_description,
             ts.threat_actor_profile,
             a.title as assessment_title,
             o.name as org_name,
             o.industry as org_industry
      FROM tabletop_runs tr
      JOIN tabletop_scenarios ts ON tr.scenario_id = ts.id
      JOIN assessments a ON tr.assessment_id = a.id
      JOIN organizations o ON a.organization_id = o.id
      WHERE tr.id = ?
    `, [runId]);

    if (runRows.length === 0) {
      throw new Error(`Tabletop Run #${runId} not found.`);
    }
    const run = runRows[0];

    const path = typeof run.path_json === 'string' ? JSON.parse(run.path_json || '[]') : (run.path_json || []);

    const debrief = await this.generateDebrief(
      run.assessment_id,
      run.scenario_id,
      run.final_outcome_label || 'MANAGED',
      {
        containment_score: run.containment_score,
        data_loss_score: run.data_loss_score,
        downtime_score: run.downtime_score,
        reputation_score: run.reputation_score
      },
      path
    );

    return {
      run: {
        id: run.id,
        assessment_id: run.assessment_id,
        scenario_id: run.scenario_id,
        started_at: run.started_at,
        completed_at: run.completed_at,
        final_outcome_label: run.final_outcome_label,
        containment_score: run.containment_score,
        data_loss_score: run.data_loss_score,
        downtime_score: run.downtime_score,
        reputation_score: run.reputation_score,
        assessment_title: run.assessment_title,
        org_name: run.org_name,
        org_industry: run.org_industry
      },
      scenario: {
        id: run.scenario_id,
        scenario_code: run.scenario_code,
        title: run.scenario_title,
        description: run.scenario_description,
        threat_actor_profile: run.threat_actor_profile
      },
      path,
      scores: {
        containment_score: run.containment_score,
        data_loss_score: run.data_loss_score,
        downtime_score: run.downtime_score,
        reputation_score: run.reputation_score
      },
      debrief
    };
  }

  /**
   * Generates a contextual debrief comparing exercise decisions to the organization's real assessment posture
   */
  async generateDebrief(assessmentId, scenarioId, outcomeLabel, finalScores, path = []) {
    // 1. Fetch organization's actual assessment answers for key controls
    const answerRows = await db.query(`
      SELECT c.code, c.title, c.is_critical, d.code as domain_code,
             aa.answer, aa.evidence_notes
      FROM controls c
      JOIN domains d ON c.domain_id = d.id
      LEFT JOIN assessment_answers aa ON aa.control_id = c.id AND aa.assessment_id = ?
      WHERE c.code IN ('IRP-01', 'IRP-02', 'IRP-03', 'NET-03', 'IAM-01', 'IAM-03', 'BKP-01', 'BKP-02', 'EDR-01', 'EDR-03', 'LOG-01', 'EML-01')
    `, [assessmentId]);

    const controlMap = {};
    answerRows.forEach(row => {
      controlMap[row.code] = row.answer || 'NOT_IMPLEMENTED';
    });

    // 2. Determine Outcome Headline and Narrative
    let outcomeTitle = 'Managed Response';
    let outcomeTone = 'neutral';
    let verdictSummary = '';

    if (outcomeLabel === 'BEST_CASE') {
      outcomeTitle = 'Best Case Containment';
      outcomeTone = 'success';
      verdictSummary = 'Exceptional incident leadership. Rapid containment, aggressive credential invalidation, and proactive backup air-gapping prevented enterprise damage and halted double-extortion exfiltration.';
    } else if (outcomeLabel === 'MANAGED') {
      outcomeTitle = 'Controlled / Managed Outcome';
      outcomeTone = 'warning';
      verdictSummary = 'Operational resilience maintained. While secondary file shares experienced disruption, core databases and identity tiers were preserved through offline backups and isolated VLAN architecture.';
    } else if (outcomeLabel === 'POOR_RESPONSE') {
      outcomeTitle = 'Suboptimal / High-Impact Response';
      outcomeTone = 'danger';
      verdictSummary = 'Severe organizational friction and delayed escalation permitted lateral expansion and sensitive data theft. Extended business downtime and regulatory reporting will follow.';
    } else if (outcomeLabel === 'WORST_CASE') {
      outcomeTitle = 'Catastrophic Response Failure';
      outcomeTone = 'critical';
      verdictSummary = 'Critical breakdown in crisis management. Flawed triage allowed total Active Directory takeover, shadow copy purge, and extortion payment without guarantee of data recovery.';
    }

    // 3. Compare with actual organization controls
    const gapAnalysis = [];

    // IRP-01 Check
    const irp01Status = controlMap['IRP-01'] || 'NOT_IMPLEMENTED';
    if (irp01Status === 'NOT_IMPLEMENTED') {
      gapAnalysis.push({
        control_code: 'IRP-01',
        title: 'Documented Ransomware Response Playbook',
        status: irp01Status,
        observation: 'Your organization currently has no documented ransomware playbook (marked NOT_IMPLEMENTED). This tabletop exercise demonstrated how hesitation in early host isolation directly accelerates lateral adversary traversal.'
      });
    } else if (irp01Status === 'PARTIALLY_IMPLEMENTED') {
      gapAnalysis.push({
        control_code: 'IRP-01',
        title: 'Documented Ransomware Response Playbook',
        status: irp01Status,
        observation: 'Your organization has a draft response plan (PARTIALLY_IMPLEMENTED). Ensure pre-authorized escalation thresholds for network disconnection are explicitly documented to eliminate response delays.'
      });
    } else {
      gapAnalysis.push({
        control_code: 'IRP-01',
        title: 'Documented Ransomware Response Playbook',
        status: irp01Status,
        observation: 'Your organization maintains a formal response playbook (IMPLEMENTED), aligning with the decisive early containment steps required in this exercise.'
      });
    }

    // BKP-01 Check
    const bkp01Status = controlMap['BKP-01'] || 'NOT_IMPLEMENTED';
    if (bkp01Status !== 'IMPLEMENTED') {
      gapAnalysis.push({
        control_code: 'BKP-01',
        title: 'Immutable & Offline Backups',
        status: bkp01Status,
        observation: `Immutable backup storage is ${bkp01Status}. In active double-extortion campaigns, adversaries specifically hunt online backup consoles. Air-gapped or WORM immutability is essential to prevent ransom extortion.`
      });
    }

    // NET-03 Check
    const net03Status = controlMap['NET-03'] || 'NOT_IMPLEMENTED';
    if (net03Status !== 'IMPLEMENTED') {
      gapAnalysis.push({
        control_code: 'NET-03',
        title: 'Zero Direct Internet RDP/SSH Exposure',
        status: net03Status,
        observation: `Direct internet access for management ports is ${net03Status}. Exposed RDP is the primary initial access vector for LockBit and BlackByte syndicates; eliminating public port forwarding stops 95% of opportunistic breaches.`
      });
    }

    // IAM-01 Check
    const iam01Status = controlMap['IAM-01'] || 'NOT_IMPLEMENTED';
    if (iam01Status !== 'IMPLEMENTED') {
      gapAnalysis.push({
        control_code: 'IAM-01',
        title: 'Mandatory MFA on Remote & Admin Access',
        status: iam01Status,
        observation: `Administrative Multi-Factor Authentication is ${iam01Status}. Stolen credentials scraped via Mimikatz cannot be weaponized externally when FIDO2/MFA challenges are enforced.`
      });
    }

    // 4. Strategic Recommendations for Leadership
    const recommendations = [
      'Conduct bi-annual executive tabletop simulations with Legal, Communications, and IT staff.',
      'Implement automated EDR host quarantine to remove human delay during off-hours beaconing alerts.',
      'Verify that offline backup snapshots have a 0% restoration error rate in a clean-room sandbox.'
    ];

    return {
      outcome_label: outcomeLabel,
      outcome_title: outcomeTitle,
      outcome_tone: outcomeTone,
      verdict_summary: verdictSummary,
      scores: finalScores,
      total_decisions_made: path.length,
      gap_analysis: gapAnalysis,
      strategic_recommendations: recommendations
    };
  }
}

module.exports = new TabletopEngine();
