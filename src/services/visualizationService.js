/**
 * Visualization & Analytics Service
 * Transforms assessment results and multi-domain posture into Chart.js-ready data structures,
 * calculates dynamic industry benchmark overlays, maturity distributions, and risk/readiness gauges.
 */

const scoringEngine = require('./scoringEngine');
const logger = require('../utils/logger');

// Predefined Empirical Industry Benchmarks across all 10 Domains (0-100%)
// Domains order: BKP, EDR, IAM, NET, EML, VUL, LOG, IRP, REC, AWR
const INDUSTRY_BENCHMARKS = {
  'Finance & Banking': {
    id: 'finance',
    name: 'Finance & Banking',
    description: 'Highly regulated tier with strict compliance, mature IAM, SIEM ingestion, and immutable backup mandates.',
    overallAverage: 76.2,
    domainScores: {
      'BKP': 80.0,
      'EDR': 78.0,
      'IAM': 84.0,
      'NET': 76.0,
      'EML': 74.0,
      'VUL': 75.0,
      'LOG': 82.0,
      'IRP': 75.0,
      'REC': 76.0,
      'AWR': 72.0
    }
  },
  'Healthcare & Life Sciences': {
    id: 'healthcare',
    name: 'Healthcare & Life Sciences',
    description: 'High EHR availability priority with historical legacy device vulnerabilities and moderate segmentation.',
    overallAverage: 62.4,
    domainScores: {
      'BKP': 70.0,
      'EDR': 66.0,
      'IAM': 64.0,
      'NET': 58.0,
      'EML': 64.0,
      'VUL': 54.0,
      'LOG': 62.0,
      'IRP': 64.0,
      'REC': 66.0,
      'AWR': 56.0
    }
  },
  'Technology & SaaS': {
    id: 'technology',
    name: 'Technology & SaaS',
    description: 'Cloud-native Zero-Trust posture with aggressive EDR, modern MFA, and rapid vulnerability patching.',
    overallAverage: 78.5,
    domainScores: {
      'BKP': 76.0,
      'EDR': 86.0,
      'IAM': 88.0,
      'NET': 80.0,
      'EML': 78.0,
      'VUL': 80.0,
      'LOG': 82.0,
      'IRP': 74.0,
      'REC': 72.0,
      'AWR': 76.0
    }
  },
  'Manufacturing & Industrial': {
    id: 'manufacturing',
    name: 'Manufacturing & Industrial',
    description: 'Operational technology (OT/ICS) networks with legacy OS dependencies and developing air-gap segmentation.',
    overallAverage: 53.8,
    domainScores: {
      'BKP': 62.0,
      'EDR': 56.0,
      'IAM': 58.0,
      'NET': 52.0,
      'EML': 54.0,
      'VUL': 46.0,
      'LOG': 50.0,
      'IRP': 54.0,
      'REC': 58.0,
      'AWR': 48.0
    }
  },
  'Retail & E-Commerce': {
    id: 'retail',
    name: 'Retail & E-Commerce',
    description: 'PCI-DSS compliance focus with high customer data protection, active web filtering, and moderate DR.',
    overallAverage: 65.8,
    domainScores: {
      'BKP': 68.0,
      'EDR': 70.0,
      'IAM': 72.0,
      'NET': 68.0,
      'EML': 66.0,
      'VUL': 64.0,
      'LOG': 68.0,
      'IRP': 62.0,
      'REC': 64.0,
      'AWR': 62.0
    }
  },
  'Energy & Critical Infrastructure': {
    id: 'energy',
    name: 'Energy & Critical Infrastructure',
    description: 'High-resilience requirements with strict perimeter isolation, backup redundancy, and formal playbooks.',
    overallAverage: 69.4,
    domainScores: {
      'BKP': 74.0,
      'EDR': 70.0,
      'IAM': 74.0,
      'NET': 76.0,
      'EML': 65.0,
      'VUL': 68.0,
      'LOG': 72.0,
      'IRP': 72.0,
      'REC': 74.0,
      'AWR': 59.0
    }
  },
  'Education & Non-Profit': {
    id: 'education',
    name: 'Education & Non-Profit',
    description: 'Open network topology with distributed endpoints, budget constraints, and developing detection capability.',
    overallAverage: 49.8,
    domainScores: {
      'BKP': 54.0,
      'EDR': 50.0,
      'IAM': 54.0,
      'NET': 48.0,
      'EML': 52.0,
      'VUL': 44.0,
      'LOG': 46.0,
      'IRP': 48.0,
      'REC': 52.0,
      'AWR': 50.0
    }
  },
  'Government & Public Sector': {
    id: 'government',
    name: 'Government & Public Sector',
    description: 'Compliance-oriented with centralized logging mandates, formal tabletop drills, and steady patch cycles.',
    overallAverage: 67.2,
    domainScores: {
      'BKP': 72.0,
      'EDR': 68.0,
      'IAM': 74.0,
      'NET': 68.0,
      'EML': 64.0,
      'VUL': 62.0,
      'LOG': 72.0,
      'IRP': 70.0,
      'REC': 68.0,
      'AWR': 64.0
    }
  },
  'Global Enterprise Baseline': {
    id: 'global_average',
    name: 'Global Enterprise Baseline',
    description: 'Cross-industry empirical median representing standard mid-market enterprise readiness posture.',
    overallAverage: 61.2,
    domainScores: {
      'BKP': 66.0,
      'EDR': 64.0,
      'IAM': 66.0,
      'NET': 60.0,
      'EML': 60.0,
      'VUL': 56.0,
      'LOG': 62.0,
      'IRP': 60.0,
      'REC': 62.0,
      'AWR': 56.0
    }
  }
};

class VisualizationService {
  /**
   * Retrieves full visualization analytics payload formatted for Chart.js
   * @param {number} assessmentId 
   * @param {string|null} requestedBenchmark 
   */
  async getVisualizationData(assessmentId, requestedBenchmark = null) {
    // 1. Fetch Assessment Scoring Results
    const scoring = await scoringEngine.calculateAssessment(assessmentId);
    const assessment = scoring.assessment || {};
    const orgIndustry = assessment.industry || assessment.organization_industry || 'General';
    const readinessScore = scoring.overall_readiness_score ?? scoring.readiness_score ?? 0;
    const riskScore = scoring.inherent_risk_score ?? scoring.risk_score ?? 0;
    const criticalFailures = scoring.critical_failures || scoring.critical_fails_details || [];

    // 2. Resolve Benchmark Profile
    const benchmark = this.resolveBenchmark(requestedBenchmark || orgIndustry);

    // 3. Domain Radar Data
    const domainLabels = [];
    const domainCodes = [];
    const assessmentScores = [];
    const benchmarkScores = [];
    const domainDetails = [];

    scoring.domain_scores.forEach(d => {
      domainLabels.push(d.name);
      domainCodes.push(d.code);
      assessmentScores.push(d.score);

      const bScore = benchmark.domainScores[d.code] || 60.0;
      benchmarkScores.push(bScore);

      const delta = parseFloat((d.score - bScore).toFixed(1));
      let status = 'LAGGING';
      if (delta >= 10) status = 'LEADING';
      else if (delta >= -5) status = 'PAR';

      domainDetails.push({
        id: d.id,
        code: d.code,
        name: d.name,
        score: d.score,
        benchmarkScore: bScore,
        delta: delta,
        status: status,
        weight: d.weight,
        answeredControls: d.answered_controls,
        totalControls: d.total_controls,
        maturityLevel: this.getDomainMaturityLevel(d.score)
      });
    });

    // 4. Maturity Level Distribution (10 Domains across Levels 1-5)
    const maturityDistribution = {
      1: { label: 'Level 1: Initial (0-20%)', count: 0, domains: [], color: '#EF4444' },
      2: { label: 'Level 2: Developing (21-40%)', count: 0, domains: [], color: '#F97316' },
      3: { label: 'Level 3: Defined (41-65%)', count: 0, domains: [], color: '#F59E0B' },
      4: { label: 'Level 4: Managed (66-85%)', count: 0, domains: [], color: '#3B82F6' },
      5: { label: 'Level 5: Optimized (86-100%)', count: 0, domains: [], color: '#10B981' }
    };

    domainDetails.forEach(d => {
      const lvl = d.maturityLevel;
      if (maturityDistribution[lvl]) {
        maturityDistribution[lvl].count++;
        maturityDistribution[lvl].domains.push({ code: d.code, name: d.name, score: d.score });
      }
    });

    // 5. Key Strengths & Gaps
    const sortedByScore = [...domainDetails].sort((a, b) => b.score - a.score);
    const sortedByDelta = [...domainDetails].sort((a, b) => a.delta - b.delta);

    const topStrength = sortedByScore[0] || null;
    const topGap = sortedByDelta[0] || null;
    const vsBenchmarkDelta = parseFloat((readinessScore - benchmark.overallAverage).toFixed(1));

    // 6. Return Structured Chart.js Payload
    return {
      assessment: {
        id: assessment.id || assessmentId,
        organizationName: assessment.organization_name || 'Target Organization',
        industry: orgIndustry,
        size: assessment.size || assessment.organization_size || 'N/A',
        backupRtoHours: assessment.backup_rto_hours,
        backupRpoHours: assessment.backup_rpo_hours,
        status: assessment.status,
        calculatedAt: scoring.calculated_at
      },
      kpiMetrics: {
        overallReadiness: readinessScore,
        maturityLevel: scoring.maturity_level,
        maturityLabel: scoring.maturity_label,
        maturityCapApplied: scoring.maturity_cap_applied,
        maturityCapReason: scoring.maturity_cap_reason,
        inherentRiskScore: riskScore,
        riskLevel: scoring.risk_level,
        criticalFailsCount: criticalFailures.length,
        vsBenchmarkDelta: vsBenchmarkDelta,
        benchmarkName: benchmark.name,
        benchmarkAverage: benchmark.overallAverage,
        topStrength: topStrength ? { code: topStrength.code, name: topStrength.name, score: topStrength.score } : null,
        topGap: topGap ? { code: topGap.code, name: topGap.name, score: topGap.score, delta: topGap.delta } : null
      },
      radarChart: {
        labels: domainLabels,
        domainCodes: domainCodes,
        datasets: {
          assessment: {
            label: `${assessment.organization_name || 'Current Organization'} (Current Posture)`,
            data: assessmentScores,
            backgroundColor: 'rgba(245, 158, 11, 0.22)',
            borderColor: '#F59E0B',
            pointBackgroundColor: '#F59E0B',
            pointBorderColor: '#090C10',
            pointHoverBackgroundColor: '#FFFFFF',
            pointHoverBorderColor: '#F59E0B'
          },
          benchmark: {
            label: `${benchmark.name} Baseline`,
            data: benchmarkScores,
            backgroundColor: 'rgba(6, 182, 212, 0.12)',
            borderColor: '#06B6D4',
            borderDash: [5, 5],
            pointBackgroundColor: '#06B6D4',
            pointBorderColor: '#090C10',
            pointHoverBackgroundColor: '#FFFFFF',
            pointHoverBorderColor: '#06B6D4'
          }
        }
      },
      maturityBarChart: {
        labels: ['Level 1\nInitial', 'Level 2\nDeveloping', 'Level 3\nDefined', 'Level 4\nManaged', 'Level 5\nOptimized'],
        datasets: [{
          label: 'Number of Security Domains',
          data: [
            maturityDistribution[1].count,
            maturityDistribution[2].count,
            maturityDistribution[3].count,
            maturityDistribution[4].count,
            maturityDistribution[5].count
          ],
          backgroundColor: ['#EF4444', '#F97316', '#F59E0B', '#3B82F6', '#10B981'],
          borderColor: ['#EF4444', '#F97316', '#F59E0B', '#3B82F6', '#10B981'],
          borderWidth: 1,
          borderRadius: 6
        }],
        distributionDetails: maturityDistribution
      },
      gauges: {
        readinessGauge: {
          score: readinessScore,
          remainder: Math.max(0, 100 - readinessScore),
          color: readinessScore >= 80 ? '#10B981' : (readinessScore >= 50 ? '#F59E0B' : '#EF4444')
        },
        riskGauge: {
          score: riskScore,
          remainder: Math.max(0, 100 - riskScore),
          color: riskScore >= 70 ? '#EF4444' : (riskScore >= 40 ? '#F97316' : '#10B981')
        }
      },
      domainDetails: domainDetails,
      activeBenchmark: {
        id: benchmark.id,
        name: benchmark.name,
        description: benchmark.description,
        overallAverage: benchmark.overallAverage
      }
    };
  }

  /**
   * Helper to map a domain score (0-100) to its maturity level 1-5
   */
  getDomainMaturityLevel(score) {
    if (score <= 20.0) return 1;
    if (score <= 40.0) return 2;
    if (score <= 65.0) return 3;
    if (score <= 85.0) return 4;
    return 5;
  }

  /**
   * Resolves an industry string or key to a valid benchmark definition
   */
  resolveBenchmark(identifier) {
    if (!identifier) return INDUSTRY_BENCHMARKS['Global Enterprise Baseline'];

    // Direct key lookup
    if (INDUSTRY_BENCHMARKS[identifier]) {
      return INDUSTRY_BENCHMARKS[identifier];
    }

    // Lookup by ID or loose match
    const lower = identifier.toLowerCase();
    for (const [key, val] of Object.entries(INDUSTRY_BENCHMARKS)) {
      if (val.id.toLowerCase() === lower || key.toLowerCase().includes(lower) || lower.includes(val.id.toLowerCase())) {
        return val;
      }
    }

    // Default fallback
    return INDUSTRY_BENCHMARKS['Global Enterprise Baseline'];
  }

  /**
   * Lists all available industry benchmark profiles
   */
  getAvailableBenchmarks() {
    return Object.entries(INDUSTRY_BENCHMARKS).map(([key, val]) => ({
      key: key,
      id: val.id,
      name: val.name,
      description: val.description,
      overallAverage: val.overallAverage
    }));
  }
}

module.exports = new VisualizationService();
