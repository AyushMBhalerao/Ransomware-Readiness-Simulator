/**
 * Dashboard Controller Logic
 * Enterprise SOC Interface
 * Handles Authentication, Assessment Workflow, Scoring & Maturity Engine,
 * Phase 4 Harmless Sandbox Detection, and Phase 5 What-If Ransomware Simulator.
 */

document.addEventListener('DOMContentLoaded', async () => {
  // 1. Session Guard
  if (!apiClient.isAuthenticated()) {
    window.location.href = '/';
    return;
  }

  // State
  let currentUser = null;
  let currentAssessmentData = null;
  let currentScoringResults = null;
  let currentRecommendationsData = null;
  let availableScenarios = [];
  let selectedScenarioId = 1;
  let activeDomainIndex = 0;
  const localAnswers = {};

  // Core DOM Elements
  const userNameEl = document.getElementById('userName');
  const userRoleEl = document.getElementById('userRole');
  const userAvatarEl = document.getElementById('userAvatar');
  const logoutBtn = document.getElementById('logoutBtn');
  const dbStatusText = document.getElementById('dbStatusText');
  const dbStatusDot = document.getElementById('dbStatusDot');
  const uptimeMetric = document.getElementById('uptimeMetric');
  const userCountMetric = document.getElementById('userCountMetric');
  const assessmentCountMetric = document.getElementById('assessmentCountMetric');
  const telemetryEventCountMetric = document.getElementById('telemetryEventCountMetric');
  const adminSection = document.getElementById('adminSection');
  const usersTableBody = document.getElementById('usersTableBody');
  const pageTitle = document.getElementById('pageTitle');

  // Navigation Buttons & Views
  const navBtnOverview = document.getElementById('navBtnOverview');
  const navBtnAssessment = document.getElementById('navBtnAssessment');
  const navBtnScoring = document.getElementById('navBtnScoring');
  const navBtnDetection = document.getElementById('navBtnDetection');
  const navBtnSimulator = document.getElementById('navBtnSimulator');
  const navBtnRecommendations = document.getElementById('navBtnRecommendations');
  const navBtnVisualization = document.getElementById('navBtnVisualization');
  const navBtnReports = document.getElementById('navBtnReports');
  const viewOverview = document.getElementById('viewOverview');
  const viewAssessment = document.getElementById('viewAssessment');
  const viewScoring = document.getElementById('viewScoring');
  const viewDetection = document.getElementById('viewDetection');
  const viewSimulator = document.getElementById('viewSimulator');
  const viewRecommendations = document.getElementById('viewRecommendations');
  const viewVisualization = document.getElementById('viewVisualization');
  const viewReports = document.getElementById('viewReports');

  // Reports Module Elements (Phase 8)
  const reportsAssessmentSelect = document.getElementById('reportsAssessmentSelect');
  const reportsActiveContainer = document.getElementById('reportsActiveContainer');
  const reportsEmptyState = document.getElementById('reportsEmptyState');
  const btnDownloadExecutiveReport = document.getElementById('btnDownloadExecutiveReport');
  const btnDownloadTechnicalReport = document.getElementById('btnDownloadTechnicalReport');
  const reportStatusBanner = document.getElementById('reportStatusBanner');

  // Visualization Module Elements (Phase 7)
  const vizAssessmentSelect = document.getElementById('vizAssessmentSelect');
  const vizActiveContainer = document.getElementById('vizActiveContainer');
  const vizEmptyState = document.getElementById('vizEmptyState');
  const btnRefreshVisualization = document.getElementById('btnRefreshVisualization');
  const vizBenchmarkSelect = document.getElementById('vizBenchmarkSelect');
  const vizToggleBenchmark = document.getElementById('vizToggleBenchmark');
  const vizBenchmarkDescBadge = document.getElementById('vizBenchmarkDescBadge');
  const vizMetricDelta = document.getElementById('vizMetricDelta');
  const vizMetricDeltaDesc = document.getElementById('vizMetricDeltaDesc');
  const vizMetricStrength = document.getElementById('vizMetricStrength');
  const vizMetricStrengthName = document.getElementById('vizMetricStrengthName');
  const vizMetricGap = document.getElementById('vizMetricGap');
  const vizMetricGapName = document.getElementById('vizMetricGapName');
  const vizMetricRisk = document.getElementById('vizMetricRisk');
  const vizMetricRiskDesc = document.getElementById('vizMetricRiskDesc');
  const vizLegendBenchmarkPill = document.getElementById('vizLegendBenchmarkPill');
  const vizDomainCountBadge = document.getElementById('vizDomainCountBadge');
  const vizDomainListContainer = document.getElementById('vizDomainListContainer');
  const vizOverallMaturityTag = document.getElementById('vizOverallMaturityTag');
  const vizReadinessGaugeValue = document.getElementById('vizReadinessGaugeValue');
  const vizRiskGaugeValue = document.getElementById('vizRiskGaugeValue');
  let radarChartInstance = null;
  let maturityBarChartInstance = null;
  let readinessGaugeInstance = null;
  let riskGaugeInstance = null;

  // Tabletop Simulator Elements (Phase 9)
  const navBtnTabletop = document.getElementById('navBtnTabletop');
  const viewTabletop = document.getElementById('viewTabletop');
  const tabletopAssessmentSelect = document.getElementById('tabletopAssessmentSelect');
  const tabletopActiveContainer = document.getElementById('tabletopActiveContainer');
  const tabletopEmptyState = document.getElementById('tabletopEmptyState');
  const tabletopPickerView = document.getElementById('tabletopPickerView');
  const tabletopScenariosGrid = document.getElementById('tabletopScenariosGrid');
  const selectedScenarioTitle = document.getElementById('selectedScenarioTitle');
  const selectedScenarioActor = document.getElementById('selectedScenarioActor');
  const btnStartTabletopRun = document.getElementById('btnStartTabletopRun');
  const tabletopHistoryTableBody = document.getElementById('tabletopHistoryTableBody');
  const tabletopPlayView = document.getElementById('tabletopPlayView');
  const playScenarioCodeBadge = document.getElementById('playScenarioCodeBadge');
  const playScenarioTitle = document.getElementById('playScenarioTitle');
  const btnAbortTabletopRun = document.getElementById('btnAbortTabletopRun');
  const liveContainmentScore = document.getElementById('liveContainmentScore');
  const liveContainmentBar = document.getElementById('liveContainmentBar');
  const liveDataLossScore = document.getElementById('liveDataLossScore');
  const liveDataLossBar = document.getElementById('liveDataLossBar');
  const liveDowntimeScore = document.getElementById('liveDowntimeScore');
  const liveDowntimeBar = document.getElementById('liveDowntimeBar');
  const liveReputationScore = document.getElementById('liveReputationScore');
  const liveReputationBar = document.getElementById('liveReputationBar');
  const playStageTitle = document.getElementById('playStageTitle');
  const playStageOrder = document.getElementById('playStageOrder');
  const playNarrativeText = document.getElementById('playNarrativeText');
  const tabletopChoicesContainer = document.getElementById('tabletopChoicesContainer');
  const tabletopOutcomeView = document.getElementById('tabletopOutcomeView');
  const outcomeBadge = document.getElementById('outcomeBadge');
  const outcomeTitle = document.getElementById('outcomeTitle');
  const btnPlayAgain = document.getElementById('btnPlayAgain');
  const outcomeVerdictSummary = document.getElementById('outcomeVerdictSummary');
  const finalContainmentVal = document.getElementById('finalContainmentVal');
  const finalDataLossVal = document.getElementById('finalDataLossVal');
  const finalDowntimeVal = document.getElementById('finalDowntimeVal');
  const finalReputationVal = document.getElementById('finalReputationVal');
  const outcomePathTimeline = document.getElementById('outcomePathTimeline');
  const outcomeGapAnalysisList = document.getElementById('outcomeGapAnalysisList');
  const outcomeRecommendationsList = document.getElementById('outcomeRecommendationsList');

  // State for Tabletop
  let tabletopScenariosList = [];
  let selectedTabletopScenarioId = 1;
  let activeTabletopRunId = null;
  let activeTabletopRunData = null;

  // Quick Action Buttons
  const btnStartNewAssessmentQuick = document.getElementById('btnStartNewAssessmentQuick');
  const btnGoToRecommendationsQuick = document.getElementById('btnGoToRecommendationsQuick');
  const btnGoToDetectionQuick = document.getElementById('btnGoToDetectionQuick');
  const btnGoToSimulatorQuick = document.getElementById('btnGoToSimulatorQuick');
  const btnJumpToScoring = document.getElementById('btnJumpToScoring');
  const btnCalculateFromBar = document.getElementById('btnCalculateFromBar');
  const btnEmptyStateNew = document.getElementById('btnEmptyStateNew');
  const btnOpenNewAssessmentModal = document.getElementById('btnOpenNewAssessmentModal');
  const btnGoToAssessmentFromScoring = document.getElementById('btnGoToAssessmentFromScoring');
  const btnGoToRecommendationsFromScoring = document.getElementById('btnGoToRecommendationsFromScoring');
  const btnGoToAssessmentFromRec = document.getElementById('btnGoToAssessmentFromRec');
  const btnGoToSimulatorFromRec = document.getElementById('btnGoToSimulatorFromRec');
  const btnReturnToQuestionnaire = document.getElementById('btnReturnToQuestionnaire');
  const btnRecalculateScore = document.getElementById('btnRecalculateScore');

  // Assessment Elements
  const assessmentSelect = document.getElementById('assessmentSelect');
  const scoringAssessmentSelect = document.getElementById('scoringAssessmentSelect');
  const simAssessmentSelect = document.getElementById('simAssessmentSelect');
  const recAssessmentSelect = document.getElementById('recAssessmentSelect');
  const assessmentActiveWorkspace = document.getElementById('assessmentActiveWorkspace');
  const assessmentEmptyState = document.getElementById('assessmentEmptyState');
  const dispOrgName = document.getElementById('dispOrgName');
  const dispOrgIndustry = document.getElementById('dispOrgIndustry');
  const dispOrgSize = document.getElementById('dispOrgSize');
  const dispOrgRto = document.getElementById('dispOrgRto');
  const dispOrgRpo = document.getElementById('dispOrgRpo');
  const dispAssessmentStatus = document.getElementById('dispAssessmentStatus');
  const progressText = document.getElementById('progressText');
  const progressBarFill = document.getElementById('progressBarFill');
  const domainPillsContainer = document.getElementById('domainPillsContainer');
  const activeDomainTitle = document.getElementById('activeDomainTitle');
  const activeDomainDesc = document.getElementById('activeDomainDesc');
  const controlsListContainer = document.getElementById('controlsListContainer');
  const btnPrevDomain = document.getElementById('btnPrevDomain');
  const btnNextDomain = document.getElementById('btnNextDomain');
  const btnSaveAnswers = document.getElementById('btnSaveAnswers');
  const saveStatusIndicator = document.getElementById('saveStatusIndicator');

  // Scoring Elements
  const scoringActiveContainer = document.getElementById('scoringActiveContainer');
  const scoringEmptyState = document.getElementById('scoringEmptyState');
  const dispReadinessScore = document.getElementById('dispReadinessScore');
  const readinessScoreBar = document.getElementById('readinessScoreBar');
  const dispRiskBadge = document.getElementById('dispRiskBadge');
  const dispRiskScore = document.getElementById('dispRiskScore');
  const riskOverrideNotice = document.getElementById('riskOverrideNotice');
  const dispMaturityLabel = document.getElementById('dispMaturityLabel');
  const dispMaturityDesc = document.getElementById('dispMaturityDesc');
  const dispCriticalFailsCount = document.getElementById('dispCriticalFailsCount');
  const dispCriticalFailsText = document.getElementById('dispCriticalFailsText');
  const criticalOverrideCallout = document.getElementById('criticalOverrideCallout');
  const criticalOverrideReason = document.getElementById('criticalOverrideReason');
  const criticalFailuresList = document.getElementById('criticalFailuresList');
  const domainScoresGrid = document.getElementById('domainScoresGrid');

  // Detection Elements (Phase 4)
  const dispSandboxPath = document.getElementById('dispSandboxPath');
  const dispMonitoredFiles = document.getElementById('dispMonitoredFiles');
  const dispActiveAlertsCount = document.getElementById('dispActiveAlertsCount');
  const dispTotalEventsCount = document.getElementById('dispTotalEventsCount');
  const streamFeedList = document.getElementById('streamFeedList');
  const alertsFeedList = document.getElementById('alertsFeedList');
  const btnSimulateAttack = document.getElementById('btnSimulateAttack');
  const btnResetSandbox = document.getElementById('btnResetSandbox');
  const btnClearLogs = document.getElementById('btnClearLogs');

  // Simulator Elements (Phase 5)
  const scenariosGridContainer = document.getElementById('scenariosGridContainer');
  const exposureSlider = document.getElementById('exposureSlider');
  const dispExposureValue = document.getElementById('dispExposureValue');
  const btnRunSimulation = document.getElementById('btnRunSimulation');
  const simResultsContainer = document.getElementById('simResultsContainer');
  const simEmptyState = document.getElementById('simEmptyState');
  const simRiskBadge = document.getElementById('simRiskBadge');
  const simCalculatedImpact = document.getElementById('simCalculatedImpact');
  const simImpactBar = document.getElementById('simImpactBar');
  const simContainmentScore = document.getElementById('simContainmentScore');
  const simContainmentBar = document.getElementById('simContainmentBar');
  const simDetectionScore = document.getElementById('simDetectionScore');
  const simDetectionBar = document.getElementById('simDetectionBar');
  const simRecoveryScore = document.getElementById('simRecoveryScore');
  const simRecoveryBar = document.getElementById('simRecoveryBar');
  const simEstimatedDowntime = document.getElementById('simEstimatedDowntime');
  const simTargetRto = document.getElementById('simTargetRto');
  const simDelayFactor = document.getElementById('simDelayFactor');
  const simFinancialTier = document.getElementById('simFinancialTier');
  const simCriticalGapsCount = document.getElementById('simCriticalGapsCount');
  const attackTimelineContainer = document.getElementById('attackTimelineContainer');

  // Prioritized Recommendations Elements (Phase 6)
  const btnRefreshRecommendations = document.getElementById('btnRefreshRecommendations');
  const recActiveContainer = document.getElementById('recActiveContainer');
  const recEmptyState = document.getElementById('recEmptyState');
  const recNoFilterMatch = document.getElementById('recNoFilterMatch');
  const recTotalActions = document.getElementById('recTotalActions');
  const recOpenResolvedDesc = document.getElementById('recOpenResolvedDesc');
  const recCriticalGaps = document.getElementById('recCriticalGaps');
  const recQuickWinsCount = document.getElementById('recQuickWinsCount');
  const recRiskReduction = document.getElementById('recRiskReduction');
  const recRiskReductionBar = document.getElementById('recRiskReductionBar');
  const recResolvedReductionDesc = document.getElementById('recResolvedReductionDesc');
  const recFilterDomain = document.getElementById('recFilterDomain');
  const recFilterTier = document.getElementById('recFilterTier');
  const recFilterEffort = document.getElementById('recFilterEffort');
  const recFilterStatus = document.getElementById('recFilterStatus');
  const recSearchInput = document.getElementById('recSearchInput');
  const recBtnResetFilters = document.getElementById('recBtnResetFilters');
  const recBtnClearFilterEmpty = document.getElementById('recBtnClearFilterEmpty');
  const tierSectionQuickWins = document.getElementById('tierSectionQuickWins');
  const tierQuickWinsGrid = document.getElementById('tierQuickWinsGrid');
  const tierQuickWinsCountBadge = document.getElementById('tierQuickWinsCountBadge');
  const tierSectionStrategic = document.getElementById('tierSectionStrategic');
  const tierStrategicGrid = document.getElementById('tierStrategicGrid');
  const tierStrategicCountBadge = document.getElementById('tierStrategicCountBadge');
  const tierSectionHardening = document.getElementById('tierSectionHardening');
  const tierHardeningGrid = document.getElementById('tierHardeningGrid');
  const tierHardeningCountBadge = document.getElementById('tierHardeningCountBadge');

  // Modal Elements
  const newAssessmentModal = document.getElementById('newAssessmentModal');
  const modalCloseBtn = document.getElementById('modalCloseBtn');
  const modalCancelBtn = document.getElementById('modalCancelBtn');
  const formNewAssessment = document.getElementById('formNewAssessment');
  const modalOrgSelect = document.getElementById('modalOrgSelect');
  const newOrgFieldsGroup = document.getElementById('newOrgFieldsGroup');

  // ==========================================================
  // 1. Initial Profile & Health Verification
  // ==========================================================
  try {
    const profileRes = await apiClient.auth.getProfile();
    currentUser = profileRes.data.user;

    userNameEl.textContent = currentUser.full_name;
    userAvatarEl.textContent = currentUser.full_name.charAt(0).toUpperCase();
    userRoleEl.textContent = currentUser.role;
    userRoleEl.className = `user-role-tag ${currentUser.role === 'admin' ? 'role-admin' : 'role-assessor'}`;

    if (currentUser.role === 'admin' && adminSection) {
      adminSection.style.display = 'block';
      loadAdminUsers();
    }
  } catch (error) {
    console.error('Failed to load profile:', error);
    apiClient.logout();
    return;
  }

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  if (window.Chart) Chart.defaults.animation = reducedMotion.matches ? false : { duration: 420 };
  const mobileNav = matchMedia('(max-width: 860px)');
  const navToggle = document.getElementById('navToggle');
  const sidebar = document.getElementById('workspaceNav');
  for (const item of sidebar.querySelectorAll('.nav-item')) {
    item.setAttribute('aria-label', item.textContent.trim());
    item.title = item.textContent.trim();
  }
  function setNavigation(open) {
    document.body.classList.toggle('nav-collapsed', !open);
    navToggle.setAttribute('aria-expanded', String(open));
    sidebar.inert = mobileNav.matches && !open;
  }
  setNavigation(!mobileNav.matches);
  mobileNav.addEventListener('change', () => setNavigation(!mobileNav.matches));
  navToggle.addEventListener('click', () => setNavigation(navToggle.getAttribute('aria-expanded') !== 'true'));
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      if (newAssessmentModal.classList.contains('show')) closeModal();
      else if (mobileNav.matches) { setNavigation(false); navToggle.focus(); }
    }
  });
  let toastTimeout;
  function notify(message) {
    const toast = document.getElementById('workspaceToast');
    toast.textContent = message;
    toast.hidden = false;
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => { toast.hidden = true; }, 5000);
  }
  let scoreFrame;
  function animateScore(value) {
    cancelAnimationFrame(scoreFrame);
    const score = Number(value);
    document.getElementById('readinessArc').style.strokeDashoffset = 100 - score;
    const start = performance.now();
    function update(time) {
      const fraction = reducedMotion.matches ? 1 : Math.min(1, (time - start) / 420);
      dispReadinessScore.textContent = Number((score * fraction).toFixed(1)) + '%';
      if (fraction < 1) scoreFrame = requestAnimationFrame(update);
    }
    scoreFrame = requestAnimationFrame(update);
  }

  async function checkHealth() {
    try {
      const health = await apiClient.health.check();
      if (health.success) {
        dbStatusText.textContent = `MySQL Connected (${health.database.latencyMs}ms)`;
        dbStatusDot.className = 'status-dot';
        uptimeMetric.textContent = health.uptimeSeconds < 60 ? health.uptimeSeconds + 's' : Math.floor(health.uptimeSeconds / 60) + 'm';
        uptimeMetric.classList.remove('skeleton');
      } else {
        dbStatusText.textContent = 'MySQL Degraded';
        dbStatusDot.className = 'status-dot degraded';
      }
    } catch {
      dbStatusText.textContent = 'Backend Offline';
      dbStatusDot.className = 'status-dot degraded';
    }
  }

  checkHealth();
  setInterval(checkHealth, 15000);

  async function loadAdminUsers() {
    try {
      const res = await apiClient.auth.getUsers();
      if (res.success && res.data) {
        userCountMetric.textContent = res.data.total;
        usersTableBody.innerHTML = res.data.users.map(u => `
          <tr>
            <td class="mono">#${u.id}</td>
            <td><strong>${escapeHtml(u.full_name)}</strong></td>
            <td class="mono">${escapeHtml(u.username)}</td>
            <td>${escapeHtml(u.email)}</td>
            <td><span class="user-role-tag ${u.role === 'admin' ? 'role-admin' : 'role-assessor'}">${u.role}</span></td>
            <td class="mono" style="font-size:0.75rem; color:var(--text-muted);">${new Date(u.created_at).toLocaleString()}</td>
          </tr>
        `).join('');
      }
    } catch (error) {
      console.error('Error fetching admin users list:', error);
    }
  }

  // ==========================================================
  // 2. Navigation Switching
  // ==========================================================
  function switchView(viewName) {
    if (mobileNav.matches) setNavigation(false);
    document.querySelector('.main-wrapper').scrollTop = 0;
    [navBtnOverview, navBtnAssessment, navBtnScoring, navBtnDetection, navBtnSimulator, navBtnRecommendations, navBtnVisualization, navBtnReports, navBtnTabletop].forEach(btn => {
      if (btn) btn.classList.remove('active');
    });
    [viewOverview, viewAssessment, viewScoring, viewDetection, viewSimulator, viewRecommendations, viewVisualization, viewReports, viewTabletop].forEach(view => {
      if (view) view.classList.remove('active');
    });

    if (viewName === 'overview') {
      navBtnOverview.classList.add('active');
      viewOverview.classList.add('active');
      pageTitle.textContent = 'Platform Overview';
      loadOverviewMetrics();
    } else if (viewName === 'assessment') {
      navBtnAssessment.classList.add('active');
      viewAssessment.classList.add('active');
      pageTitle.textContent = 'Ransomware Readiness Assessment';
      loadAssessmentsDropdown();
    } else if (viewName === 'scoring') {
      navBtnScoring.classList.add('active');
      viewScoring.classList.add('active');
      pageTitle.textContent = 'Scoring, Risk & Maturity Engine';
      loadScoringView();
    } else if (viewName === 'detection') {
      navBtnDetection.classList.add('active');
      viewDetection.classList.add('active');
      pageTitle.textContent = 'Sandbox Telemetry & Detection Engine';
      pollDetectionTelemetry();
    } else if (viewName === 'simulator') {
      navBtnSimulator.classList.add('active');
      viewSimulator.classList.add('active');
      pageTitle.textContent = 'What-If Ransomware Attack Simulator';
      loadSimulatorView();
    } else if (viewName === 'recommendations') {
      navBtnRecommendations.classList.add('active');
      viewRecommendations.classList.add('active');
      pageTitle.textContent = 'Prioritized Recommendations & Remediation Plan';
      loadRecommendationsView();
    } else if (viewName === 'visualization') {
      if (navBtnVisualization) navBtnVisualization.classList.add('active');
      if (viewVisualization) viewVisualization.classList.add('active');
      pageTitle.textContent = 'Security Posture Analytics & Interactive Radar';
      if (typeof loadVisualizationView === 'function') loadVisualizationView();
    } else if (viewName === 'reports') {
      if (navBtnReports) navBtnReports.classList.add('active');
      if (viewReports) viewReports.classList.add('active');
      pageTitle.textContent = 'Executive & Technical PDF Reports';
      loadReportsView();
    } else if (viewName === 'tabletop') {
      if (navBtnTabletop) navBtnTabletop.classList.add('active');
      if (viewTabletop) viewTabletop.classList.add('active');
      pageTitle.textContent = 'Incident Response Tabletop Simulator';
      loadTabletopView();
    }
  }

  navBtnOverview.addEventListener('click', () => switchView('overview'));
  navBtnAssessment.addEventListener('click', () => switchView('assessment'));
  navBtnScoring.addEventListener('click', () => switchView('scoring'));
  navBtnDetection.addEventListener('click', () => switchView('detection'));
  navBtnSimulator.addEventListener('click', () => switchView('simulator'));
  navBtnRecommendations.addEventListener('click', () => switchView('recommendations'));
  if (navBtnVisualization) navBtnVisualization.addEventListener('click', () => switchView('visualization'));
  if (navBtnReports) navBtnReports.addEventListener('click', () => switchView('reports'));
  if (navBtnTabletop) navBtnTabletop.addEventListener('click', () => switchView('tabletop'));

  document.getElementById('overviewAssessments').addEventListener('click', () => switchView('assessment'));
  document.getElementById('btnGoToVisualizationQuick').addEventListener('click', () => switchView('visualization'));
  btnStartNewAssessmentQuick.addEventListener('click', () => {
    switchView('assessment');
    openNewModal();
  });
  btnGoToRecommendationsQuick.addEventListener('click', () => switchView('recommendations'));
  btnGoToDetectionQuick.addEventListener('click', () => switchView('detection'));
  btnGoToSimulatorQuick.addEventListener('click', () => switchView('simulator'));
  btnJumpToScoring.addEventListener('click', () => switchView('scoring'));
  btnCalculateFromBar.addEventListener('click', async () => {
    await saveAllAnswers();
    switchView('scoring');
  });
  btnEmptyStateNew.addEventListener('click', openNewModal);
  btnOpenNewAssessmentModal.addEventListener('click', openNewModal);
  btnGoToAssessmentFromScoring.addEventListener('click', () => switchView('assessment'));
  btnGoToRecommendationsFromScoring.addEventListener('click', () => switchView('recommendations'));
  btnGoToAssessmentFromRec.addEventListener('click', () => switchView('assessment'));
  btnGoToSimulatorFromRec.addEventListener('click', () => switchView('simulator'));
  btnReturnToQuestionnaire.addEventListener('click', () => switchView('assessment'));

  // ==========================================================
  // 3. Organization & Assessment Lifecycle
  // ==========================================================
  async function loadOverviewMetrics() {
    try {
      const res = await apiClient.assessments.list();
      if (res.success && res.data) {
        assessmentCountMetric.textContent = res.data.total;
        const assessments = res.data.assessments;
        const scored = assessments.filter(a => a.readiness_score != null);
        const average = document.getElementById('averageReadiness');
        average.textContent = scored.length ? Math.round(scored.reduce((sum, a) => sum + Number(a.readiness_score), 0) / scored.length) + '%' : '—';
        const recent = document.getElementById('recentAssessments');
        recent.replaceChildren();
        if (!assessments.length) recent.textContent = 'No assessments yet. Start one to record your first baseline.';
        for (const a of assessments.slice(0, 5)) {
          const row = document.createElement('button');
          row.className = 'recent-row';
          const title = document.createElement('strong');
          title.textContent = a.title;
          const org = document.createElement('small');
          org.textContent = a.organization_name;
          const result = document.createElement('span');
          result.textContent = a.readiness_score == null ? 'In progress' : Number(a.readiness_score) + '% readiness';
          row.append(title, org, result);
          row.addEventListener('click', async () => {
            switchView('assessment');
            await loadAssessmentsDropdown(a.id);
          });
          recent.append(row);
        }
        average.classList.remove('skeleton');
        assessmentCountMetric.classList.remove('skeleton');
      }

      const eventsRes = await apiClient.request('/intelligence/telemetry');
      if (eventsRes.success && eventsRes.data) {
        telemetryEventCountMetric.textContent = eventsRes.data.length;
      }
    } catch (err) {
      if (assessmentCountMetric.classList.contains('skeleton')) document.getElementById('recentAssessments').textContent = 'Unable to load assessments.';
      telemetryEventCountMetric.textContent = '—';
      console.error('Failed to load overview metrics:', err);
    } finally {
      document.querySelectorAll('.overview-metrics .skeleton').forEach(node => node.classList.remove('skeleton'));
    }
  }

  async function loadAssessmentsDropdown(autoSelectId = null) {
    try {
      const res = await apiClient.assessments.list();
      const assessments = res.data.assessments;

      assessmentSelect.innerHTML = '<option value="">-- Select an Assessment --</option>';
      scoringAssessmentSelect.innerHTML = '<option value="">-- Select an Assessment --</option>';
      simAssessmentSelect.innerHTML = '<option value="">-- Select an Assessment --</option>';
      recAssessmentSelect.innerHTML = '<option value="">-- Select an Assessment --</option>';
      if (vizAssessmentSelect) vizAssessmentSelect.innerHTML = '<option value="">-- Select an Assessment --</option>';
      if (reportsAssessmentSelect) reportsAssessmentSelect.innerHTML = '<option value="">-- Select an Assessment --</option>';
      if (tabletopAssessmentSelect) tabletopAssessmentSelect.innerHTML = '<option value="">-- Select an Assessment --</option>';

      assessments.forEach(a => {
        const opt1 = document.createElement('option');
        opt1.value = a.id;
        opt1.textContent = `${a.title} (${a.organization_name}) - [${a.status.toUpperCase()}]`;
        assessmentSelect.appendChild(opt1);

        const opt2 = document.createElement('option');
        opt2.value = a.id;
        opt2.textContent = `${a.title} (${a.organization_name}) - Readiness: ${a.readiness_score !== null ? a.readiness_score + '%' : 'Pending'}`;
        scoringAssessmentSelect.appendChild(opt2);

        const opt3 = document.createElement('option');
        opt3.value = a.id;
        opt3.textContent = `${a.title} (${a.organization_name})`;
        simAssessmentSelect.appendChild(opt3);

        const opt4 = document.createElement('option');
        opt4.value = a.id;
        opt4.textContent = `${a.title} (${a.organization_name})`;
        recAssessmentSelect.appendChild(opt4);

        if (vizAssessmentSelect) {
          const opt5 = document.createElement('option');
          opt5.value = a.id;
          opt5.textContent = `${a.title} (${a.organization_name})`;
          vizAssessmentSelect.appendChild(opt5);
        }

        if (reportsAssessmentSelect) {
          const opt6 = document.createElement('option');
          opt6.value = a.id;
          opt6.textContent = `${a.title} (${a.organization_name})`;
          reportsAssessmentSelect.appendChild(opt6);
        }

        if (tabletopAssessmentSelect) {
          const opt7 = document.createElement('option');
          opt7.value = a.id;
          opt7.textContent = `${a.title} (${a.organization_name})`;
          tabletopAssessmentSelect.appendChild(opt7);
        }
      });

      const selectedId = autoSelectId || assessmentSelect.value || (assessments.length > 0 ? assessments[0].id : null);

      if (selectedId) {
        assessmentSelect.value = selectedId;
        scoringAssessmentSelect.value = selectedId;
        simAssessmentSelect.value = selectedId;
        recAssessmentSelect.value = selectedId;
        if (vizAssessmentSelect) vizAssessmentSelect.value = selectedId;
        if (reportsAssessmentSelect) reportsAssessmentSelect.value = selectedId;
        if (tabletopAssessmentSelect) tabletopAssessmentSelect.value = selectedId;
        loadAssessmentDetails(selectedId);
      } else {
        showEmptyAssessmentState();
      }
    } catch (err) {
      console.error('Failed to load assessments dropdown:', err);
    }
  }

  function syncAllAssessmentSelects(val) {
    if (assessmentSelect) assessmentSelect.value = val;
    if (scoringAssessmentSelect) scoringAssessmentSelect.value = val;
    if (simAssessmentSelect) simAssessmentSelect.value = val;
    if (recAssessmentSelect) recAssessmentSelect.value = val;
    if (vizAssessmentSelect) vizAssessmentSelect.value = val;
    if (reportsAssessmentSelect) reportsAssessmentSelect.value = val;
    if (tabletopAssessmentSelect) tabletopAssessmentSelect.value = val;
  }

  assessmentSelect.addEventListener('change', (e) => {
    const val = e.target.value;
    syncAllAssessmentSelects(val);
    if (val) {
      loadAssessmentDetails(val);
    } else {
      showEmptyAssessmentState();
    }
  });

  scoringAssessmentSelect.addEventListener('change', (e) => {
    const val = e.target.value;
    syncAllAssessmentSelects(val);
    if (val) {
      loadScoringResults(val);
    }
  });

  simAssessmentSelect.addEventListener('change', (e) => {
    const val = e.target.value;
    syncAllAssessmentSelects(val);
  });

  recAssessmentSelect.addEventListener('change', (e) => {
    const val = e.target.value;
    syncAllAssessmentSelects(val);
    if (val) {
      loadRecommendationsView(val);
    }
  });

  if (reportsAssessmentSelect) {
    reportsAssessmentSelect.addEventListener('change', (e) => {
      const val = e.target.value;
      syncAllAssessmentSelects(val);
      loadReportsView();
    });
  }

  if (vizAssessmentSelect) {
    vizAssessmentSelect.addEventListener('change', (e) => {
      const val = e.target.value;
      syncAllAssessmentSelects(val);
      if (val) loadVisualizationView();
    });
  }

  if (btnRefreshVisualization) {
    btnRefreshVisualization.addEventListener('click', () => loadVisualizationView());
  }

  if (vizBenchmarkSelect) {
    vizBenchmarkSelect.addEventListener('change', () => loadVisualizationView());
  }

  if (vizToggleBenchmark) {
    vizToggleBenchmark.addEventListener('change', () => loadVisualizationView());
  }

  function showEmptyAssessmentState() {
    assessmentActiveWorkspace.style.display = 'none';
    assessmentEmptyState.style.display = 'block';
  }

  async function loadAssessmentDetails(assessmentId) {
    try {
      saveStatusIndicator.textContent = 'Loading...';
      const res = await apiClient.assessments.get(assessmentId);
      if (!res.success || !res.data) return;

      currentAssessmentData = res.data;
      const { assessment, domains, stats } = currentAssessmentData;

      domains.forEach(d => {
        d.controls.forEach(c => {
          localAnswers[c.id] = {
            answer: c.current_answer || null,
            evidence_notes: c.evidence_notes || ''
          };
        });
      });

      dispOrgName.textContent = assessment.organization_name;
      dispOrgIndustry.textContent = `Industry: ${assessment.organization_industry || 'N/A'}`;
      dispOrgSize.textContent = `Size: ${assessment.organization_size || 'N/A'}`;
      dispOrgRto.textContent = `Target RTO: ${assessment.backup_rto_hours || 24}h`;
      dispOrgRpo.textContent = `Target RPO: ${assessment.backup_rpo_hours || 12}h`;
      dispAssessmentStatus.textContent = `Status: ${assessment.status.toUpperCase()}`;

      updateProgressDisplay(stats.totalAnswered, stats.totalControls);
      renderDomainPills();
      renderActiveDomain();

      assessmentEmptyState.style.display = 'none';
      assessmentActiveWorkspace.style.display = 'block';
      saveStatusIndicator.textContent = 'Ready';
    } catch (err) {
      console.error('Failed to load assessment details:', err);
      saveStatusIndicator.textContent = 'Error loading';
    }
  }

  function updateProgressDisplay(answered, total) {
    const pct = total > 0 ? Math.round((answered / total) * 100) : 0;
    progressText.textContent = `${answered} / ${total} Controls (${pct}%)`;
    progressBarFill.style.width = `${pct}%`;
  }

  // ==========================================================
  // 4. Questionnaire Rendering
  // ==========================================================
  function renderDomainPills() {
    if (!currentAssessmentData || !currentAssessmentData.domains) return;

    domainPillsContainer.innerHTML = '';
    currentAssessmentData.domains.forEach((d, idx) => {
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.className = `domain-pill-btn ${idx === activeDomainIndex ? 'active' : ''}`;
      
      const answeredInDomain = d.controls.filter(c => localAnswers[c.id]?.answer !== null).length;
      const totalInDomain = d.controls.length;

      pill.innerHTML = `
        <span>${d.code}</span>
        <span class="domain-count-badge">${answeredInDomain}/${totalInDomain}</span>
      `;

      pill.addEventListener('click', () => {
        activeDomainIndex = idx;
        renderDomainPills();
        renderActiveDomain();
      });

      domainPillsContainer.appendChild(pill);
    });
  }

  function renderActiveDomain() {
    if (!currentAssessmentData || !currentAssessmentData.domains) return;
    const domain = currentAssessmentData.domains[activeDomainIndex];
    if (!domain) return;

    activeDomainTitle.textContent = `${domain.code} — ${domain.name}`;
    activeDomainDesc.textContent = domain.description;

    controlsListContainer.innerHTML = domain.controls.map(control => {
      const currentAns = localAnswers[control.id]?.answer || null;
      const notes = localAnswers[control.id]?.evidence_notes || '';

      return `
        <div class="control-card" data-control-id="${control.id}">
          <div class="control-card-header">
            <div style="display: flex; align-items: center; gap: 8px;">
              <span class="control-code">${control.code}</span>
              ${control.is_critical ? '<span class="critical-badge">Critical Safeguard</span>' : ''}
            </div>
            <span class="mono" style="font-size:0.75rem; color:var(--text-muted);">Weight: ${control.weight}x</span>
          </div>

          <div class="control-title">${escapeHtml(control.title)}</div>
          <div class="control-desc">${escapeHtml(control.description)}</div>

          ${control.guidance ? `
            <div class="control-guidance">
              <strong>Assessment Guidance:</strong> ${escapeHtml(control.guidance)}
            </div>
          ` : ''}

          <!-- 4 Answer Options -->
          <div class="answers-grid">
            <button type="button" 
              class="answer-option-btn ${currentAns === 'IMPLEMENTED' ? 'selected-implemented' : ''}"
              onclick="window.selectAnswer(${control.id}, 'IMPLEMENTED')">
              Implemented
            </button>
            <button type="button" 
              class="answer-option-btn ${currentAns === 'PARTIALLY_IMPLEMENTED' ? 'selected-partially' : ''}"
              onclick="window.selectAnswer(${control.id}, 'PARTIALLY_IMPLEMENTED')">
              Partially Implemented
            </button>
            <button type="button" 
              class="answer-option-btn ${currentAns === 'NOT_IMPLEMENTED' ? 'selected-not-implemented' : ''}"
              onclick="window.selectAnswer(${control.id}, 'NOT_IMPLEMENTED')">
              Not Implemented
            </button>
            <button type="button" 
              class="answer-option-btn ${currentAns === 'NOT_APPLICABLE' ? 'selected-na' : ''}"
              onclick="window.selectAnswer(${control.id}, 'NOT_APPLICABLE')">
              Not Applicable
            </button>
          </div>

          <!-- Evidence Notes Field -->
          <div class="evidence-box">
            <label for="evidence_${control.id}">Evidence & Auditor Notes:</label>
            <textarea id="evidence_${control.id}" 
              placeholder="e.g. Verified immutable backup policy, MFA enforcement token logs, EDR agent version..."
              oninput="window.updateEvidence(${control.id}, this.value)">${escapeHtml(notes)}</textarea>
          </div>
        </div>
      `;
    }).join('');

    btnPrevDomain.disabled = activeDomainIndex === 0;
    btnNextDomain.disabled = activeDomainIndex === currentAssessmentData.domains.length - 1;
  }

  window.selectAnswer = (controlId, answerValue) => {
    if (!localAnswers[controlId]) {
      localAnswers[controlId] = { answer: answerValue, evidence_notes: '' };
    } else {
      localAnswers[controlId].answer = answerValue;
    }

    renderDomainPills();
    renderActiveDomain();
    calculateLocalProgress();
    saveStatusIndicator.textContent = 'Unsaved changes';
  };

  window.updateEvidence = (controlId, notesValue) => {
    if (!localAnswers[controlId]) {
      localAnswers[controlId] = { answer: null, evidence_notes: notesValue };
    } else {
      localAnswers[controlId].evidence_notes = notesValue;
    }
    saveStatusIndicator.textContent = 'Unsaved changes';
  };

  function calculateLocalProgress() {
    if (!currentAssessmentData) return;
    let answered = 0;
    let total = 0;

    currentAssessmentData.domains.forEach(d => {
      d.controls.forEach(c => {
        total++;
        if (localAnswers[c.id]?.answer) answered++;
      });
    });

    updateProgressDisplay(answered, total);
  }

  btnPrevDomain.addEventListener('click', () => {
    if (activeDomainIndex > 0) {
      activeDomainIndex--;
      renderDomainPills();
      renderActiveDomain();
    }
  });

  btnNextDomain.addEventListener('click', () => {
    if (currentAssessmentData && activeDomainIndex < currentAssessmentData.domains.length - 1) {
      activeDomainIndex++;
      renderDomainPills();
      renderActiveDomain();
    }
  });

  async function saveAllAnswers() {
    if (!currentAssessmentData) return;

    btnSaveAnswers.disabled = true;
    saveStatusIndicator.textContent = 'Saving...';

    const answersPayload = [];
    Object.keys(localAnswers).forEach(controlId => {
      const entry = localAnswers[controlId];
      if (entry && entry.answer) {
        answersPayload.push({
          control_id: parseInt(controlId, 10),
          answer: entry.answer,
          evidence_notes: entry.evidence_notes || ''
        });
      }
    });

    if (answersPayload.length === 0) {
      saveStatusIndicator.textContent = 'No answers to save.';
      btnSaveAnswers.disabled = false;
      return;
    }

    try {
      const res = await apiClient.assessments.saveAnswers(currentAssessmentData.assessment.id, answersPayload);
      if (res.success) {
        notify('Assessment answers saved.');
        saveStatusIndicator.textContent = `Saved at ${new Date().toLocaleTimeString()}`;
        dispAssessmentStatus.textContent = `Status: ${res.data.status.toUpperCase()}`;
        updateProgressDisplay(res.data.totalAnswered, res.data.totalControls);
      }
    } catch (err) {
      saveStatusIndicator.textContent = `Error saving: ${err.message}`;
    } finally {
      btnSaveAnswers.disabled = false;
    }
  }

  btnSaveAnswers.addEventListener('click', saveAllAnswers);

  // ==========================================================
  // 5. Phase 3: Scoring & Maturity Engine
  // ==========================================================
  async function loadScoringView() {
    const targetId = scoringAssessmentSelect.value || assessmentSelect.value;
    if (!targetId) {
      scoringActiveContainer.style.display = 'none';
      scoringEmptyState.style.display = 'block';
      return;
    }

    scoringAssessmentSelect.value = targetId;
    await loadScoringResults(targetId);
  }

  async function loadScoringResults(assessmentId, forceRecalculate = false) {
    try {
      let res;
      if (forceRecalculate) {
        res = await apiClient.assessments.calculate(assessmentId);
      } else {
        res = await apiClient.assessments.getResults(assessmentId);
      }

      if (!res.success || !res.data || !res.data.results) {
        scoringActiveContainer.style.display = 'none';
        scoringEmptyState.style.display = 'block';
        return;
      }

      currentScoringResults = res.data.results;
      renderScoringDashboard(currentScoringResults);

      scoringEmptyState.style.display = 'none';
      scoringActiveContainer.style.display = 'block';
    } catch (err) {
      console.error('Failed to calculate assessment results:', err);
      scoringActiveContainer.style.display = 'none';
      scoringEmptyState.style.display = 'block';
    }
  }

  function renderScoringDashboard(results) {
    const {
      readiness_score,
      risk_score,
      risk_level,
      maturity_level,
      maturity_label,
      maturity_desc,
      maturity_cap_applied,
      maturity_cap_reason,
      risk_override_applied,
      risk_override_reason,
      critical_fails_count,
      critical_fails_details,
      domain_scores
    } = results;

    animateScore(readiness_score);
    readinessScoreBar.style.width = `${readiness_score}%`;

    dispRiskScore.textContent = risk_score;
    dispRiskBadge.textContent = risk_level;
    dispRiskBadge.className = `risk-badge-large risk-${risk_level.toLowerCase()}`;

    if (risk_override_applied && risk_override_reason) {
      riskOverrideNotice.innerHTML = `<strong>Override Active:</strong> ${escapeHtml(riskOverrideReason)}`;
      riskOverrideNotice.style.display = 'block';
    } else {
      riskOverrideNotice.textContent = 'Calculated independently from readiness';
    }

    dispMaturityLabel.textContent = maturity_label;
    dispMaturityDesc.textContent = maturity_cap_applied 
      ? maturity_cap_reason 
      : (maturity_desc || 'Organizational ransomware preparedness tier.');

    for (let i = 1; i <= 5; i++) {
      const stepEl = document.getElementById(`mStep${i}`);
      if (!stepEl) continue;

      stepEl.className = 'maturity-step';
      if (i < maturity_level) {
        stepEl.classList.add('passed');
      } else if (i === maturity_level) {
        stepEl.classList.add(maturity_cap_applied ? 'capped-limit' : 'active');
      }
    }

    dispCriticalFailsCount.textContent = critical_fails_count;
    dispCriticalFailsText.textContent = critical_fails_count === 0 
      ? 'All core safeguards active' 
      : `${critical_fails_count} Critical control${critical_fails_count > 1 ? 's' : ''} failed`;

    if (critical_fails_count > 0 && Array.isArray(critical_fails_details) && critical_fails_details.length > 0) {
      criticalOverrideCallout.style.display = 'block';
      criticalOverrideReason.textContent = `The organization has failed ${critical_fails_count} Critical Safeguards. Risk elevated and maturity capped.`;

      criticalFailuresList.innerHTML = critical_fails_details.map(f => `
        <div class="critical-override-item">
          <div><strong class="mono" style="color:var(--accent-amber);">[${escapeHtml(f.code)}]</strong> <strong>${escapeHtml(f.title)}</strong> (${escapeHtml(f.domain_name)})</div>
          <p><strong>Impact:</strong> ${escapeHtml(f.impact)}</p>
          <p style="color:#6ee7b7; margin-top:2px;"><strong>Remediation:</strong> ${escapeHtml(f.recommendation)}</p>
        </div>
      `).join('');
    } else {
      criticalOverrideCallout.style.display = 'none';
      criticalFailuresList.innerHTML = '';
    }

    if (Array.isArray(domain_scores)) {
      domainScoresGrid.innerHTML = domain_scores.map(d => {
        let fillClass = 'score-fill-high';
        if (d.score < 40) fillClass = 'score-fill-low';
        else if (d.score < 70) fillClass = 'score-fill-med';

        return `
          <div class="domain-score-card">
            <div class="domain-score-header">
              <div>
                <span class="mono" style="font-size:0.75rem; color:var(--accent-amber); font-weight:700;">${escapeHtml(d.code)}</span>
                <span class="domain-score-title" style="margin-left:6px;">${escapeHtml(d.name)}</span>
              </div>
              <span class="domain-score-pct mono" style="color:${d.score < 40 ? 'var(--status-danger)' : d.score < 70 ? 'var(--status-warning)' : 'var(--status-success)'};">
                ${d.score}%
              </span>
            </div>

            <div class="progress-bar-bg" style="height:5px; margin-bottom:8px;">
              <div class="progress-bar-fill ${fillClass}" style="width:${d.score}%;"></div>
            </div>

            <div style="display:flex; justify-content:space-between; font-size:0.72rem; color:var(--text-muted);">
              <span>Weight: ${d.weight}x</span>
              <span>Controls: ${d.answered_controls}/${d.total_controls}</span>
            </div>
          </div>
        `;
      }).join('');
    }
  }

  btnRecalculateScore.addEventListener('click', () => {
    const targetId = scoringAssessmentSelect.value || assessmentSelect.value;
    if (targetId) {
      loadScoringResults(targetId, true);
    }
  });

  // ==========================================================
  // 6. Phase 4: Sandbox Telemetry & Multi-Signal Detection
  // ==========================================================
  async function pollDetectionTelemetry() {
    try {
      const statusRes = await apiClient.detection.getStatus();
      if (statusRes.success && statusRes.data) {
        dispSandboxPath.textContent = `Target: ${statusRes.data.sandboxPath}`;
        dispMonitoredFiles.textContent = statusRes.data.monitoredFilesCount;
      }

      const eventsRes = await apiClient.detection.getEvents(40);
      if (eventsRes.success && eventsRes.data) {
        dispTotalEventsCount.textContent = eventsRes.data.total;
        renderEventsFeed(eventsRes.data.events);
      }

      const alertsRes = await apiClient.detection.getAlerts();
      if (alertsRes.success && alertsRes.data) {
        dispActiveAlertsCount.textContent = alertsRes.data.total;
        renderAlertsFeed(alertsRes.data.alerts);
      }
    } catch (err) {
      console.error('Telemetry polling error:', err);
    }
  }

  function renderEventsFeed(events) {
    if (!events || events.length === 0) {
      streamFeedList.innerHTML = `
        <div style="text-align:center; padding:30px; color:var(--text-muted); font-size:0.85rem;">
          No file events recorded yet. Run simulation to trigger telemetry.
        </div>
      `;
      return;
    }

    streamFeedList.innerHTML = events.map(evt => {
      let badgeClass = 'event-modify';
      if (evt.event_type === 'CREATE') badgeClass = 'event-create';
      else if (evt.event_type === 'DELETE') badgeClass = 'event-delete';
      else if (evt.event_type === 'RENAME') badgeClass = 'event-rename';

      return `
        <div class="event-ticker-row">
          <div style="display:flex; align-items:center; gap:8px; min-width:0;">
            <span class="event-badge ${badgeClass}">${evt.event_type}</span>
            <span class="mono" style="color:var(--text-primary); font-size:0.78rem; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">
              ${escapeHtml(evt.file_name)}
            </span>
          </div>
          <span class="mono" style="font-size:0.7rem; color:var(--text-muted); flex-shrink:0;">
            ${new Date(evt.timestamp).toLocaleTimeString()}
          </span>
        </div>
      `;
    }).join('');
  }

  function renderAlertsFeed(alerts) {
    if (!alerts || alerts.length === 0) {
      alertsFeedList.innerHTML = `
        <div style="text-align:center; padding:30px; color:var(--text-muted); font-size:0.85rem;">
          No active ransomware alerts. Sandbox file-system posture normal.
        </div>
      `;
      return;
    }

    alertsFeedList.innerHTML = alerts.map(alt => {
      let cardClass = 'alert-high';
      let sevClass = 'severity-high';
      if (alt.severity === 'CRITICAL') {
        cardClass = 'alert-critical';
        sevClass = 'severity-critical';
      } else if (alt.severity === 'MEDIUM') {
        cardClass = 'alert-medium';
        sevClass = 'severity-medium';
      }

      return `
        <div class="detection-alert-card ${cardClass}">
          <div class="alert-card-header">
            <div class="alert-rule-title">${escapeHtml(alt.rule_name)}</div>
            <span class="alert-severity-tag ${sevClass}">${alt.severity}</span>
          </div>
          <div style="font-size:0.8rem; color:var(--text-secondary); margin-bottom:8px;">
            ${escapeHtml(alt.description)}
          </div>
          <div style="display:flex; justify-content:space-between; align-items:center; font-size:0.72rem; color:var(--text-muted);" class="mono">
            <span>Confidence: ${alt.confidence_score}%</span>
            <span>Affected: ${alt.affected_files_count} files</span>
            <span>${new Date(alt.timestamp).toLocaleTimeString()}</span>
          </div>
        </div>
      `;
    }).join('');
  }

  btnSimulateAttack.addEventListener('click', async () => {
    btnSimulateAttack.disabled = true;
    btnSimulateAttack.textContent = 'Simulating...';

    try {
      const res = await apiClient.detection.simulateAttack();
      if (res.success) {
        setTimeout(pollDetectionTelemetry, 600);
        setTimeout(pollDetectionTelemetry, 1500);
      }
    } catch (err) {
      notify(`Simulation failed: ${err.message}`);
    } finally {
      btnSimulateAttack.disabled = false;
      btnSimulateAttack.innerHTML = `
        <svg class="icon-svg" viewBox="0 0 24 24">
          <polygon points="5 3 19 12 5 21 5 3"/>
        </svg>
        Run Safe Simulation
      `;
    }
  });

  btnResetSandbox.addEventListener('click', async () => {
    btnResetSandbox.disabled = true;
    try {
      await apiClient.detection.resetSandbox();
      await pollDetectionTelemetry();
    } catch (err) {
      notify(`Failed to reset sandbox: ${err.message}`);
    } finally {
      btnResetSandbox.disabled = false;
    }
  });

  btnClearLogs.addEventListener('click', async () => {
    if (confirm('Clear all sandbox telemetry events and detection alerts?')) {
      try {
        await apiClient.detection.clearLogs();
        await pollDetectionTelemetry();
      } catch (err) {
        notify(`Failed to clear logs: ${err.message}`);
      }
    }
  });

  setInterval(() => {
    if (viewDetection.classList.contains('active')) {
      pollDetectionTelemetry();
    }
  }, 2500);

  // ==========================================================
  // 7. Phase 5: What-If Ransomware Simulator
  // ==========================================================
  async function loadSimulatorView() {
    const targetId = simAssessmentSelect.value || assessmentSelect.value;
    if (targetId) {
      simAssessmentSelect.value = targetId;
    }

    try {
      const res = await apiClient.simulator.getScenarios();
      if (res.success && res.data && res.data.scenarios) {
        availableScenarios = res.data.scenarios;
        renderScenarioCards();
      }
    } catch (err) {
      console.error('Failed to load scenarios:', err);
    }
  }

  function renderScenarioCards() {
    scenariosGridContainer.innerHTML = availableScenarios.map(s => {
      const isSelected = s.id === selectedScenarioId;
      return `
        <div class="scenario-card-selectable ${isSelected ? 'selected' : ''}" data-scenario-id="${s.id}" onclick="window.selectScenario(${s.id})">
          <div>
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <span class="scn-code">${escapeHtml(s.scenario_code)}</span>
              <span class="nav-badge ${s.baseline_impact_score >= 90 ? 'badge-locked' : 'badge-active'}" style="font-size:0.65rem;">
                Base Impact: ${s.baseline_impact_score}
              </span>
            </div>
            <div class="scn-title">${escapeHtml(s.title)}</div>
            <div style="font-size:0.75rem; color:var(--text-secondary); margin-bottom:8px; line-height:1.3;">
              ${escapeHtml(s.description)}
            </div>
          </div>
          <div class="scn-asset mono">
            Target: ${escapeHtml(s.affected_asset_type)}
          </div>
        </div>
      `;
    }).join('');
  }

  window.selectScenario = (scenarioId) => {
    selectedScenarioId = scenarioId;
    renderScenarioCards();
  };

  exposureSlider.addEventListener('input', (e) => {
    dispExposureValue.textContent = `${e.target.value}% Exposure`;
  });

  btnRunSimulation.addEventListener('click', async () => {
    const targetAssessmentId = simAssessmentSelect.value || assessmentSelect.value;
    if (!targetAssessmentId) {
      notify('Please select an active assessment profile first.');
      return;
    }

    btnRunSimulation.disabled = true;
    btnRunSimulation.innerHTML = `
      <svg class="icon-svg" viewBox="0 0 24 24" style="animation: spin 1s linear infinite;">
        <circle cx="12" cy="12" r="10" stroke-dasharray="32" stroke-dashoffset="12"/>
      </svg>
      Simulating Threat...
    `;

    try {
      const exposure = parseInt(exposureSlider.value, 10) || 50;
      const res = await apiClient.simulator.run(targetAssessmentId, selectedScenarioId, exposure);

      if (res.success && res.data && res.data.simulation) {
        renderSimulationResults(res.data.simulation);
        simEmptyState.style.display = 'none';
        simResultsContainer.style.display = 'block';
      }
    } catch (err) {
      notify(`Simulation failed: ${err.message}`);
    } finally {
      btnRunSimulation.disabled = false;
      btnRunSimulation.innerHTML = `
        <svg class="icon-svg" viewBox="0 0 24 24">
          <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>
        </svg>
        Run What-If Simulation
      `;
    }
  });

  function renderSimulationResults(sim) {
    const {
      scenario_title,
      calculated_impact,
      scenario_risk_level,
      defense_scores,
      impact_estimates,
      critical_gaps_count,
      attack_progression
    } = sim;

    simCalculatedImpact.textContent = calculated_impact;
    simImpactBar.style.width = `${calculated_impact}%`;

    simRiskBadge.textContent = `${scenario_risk_level} Risk`;
    simRiskBadge.className = `risk-badge-large risk-${scenario_risk_level.toLowerCase()}`;

    simContainmentScore.textContent = `${defense_scores.containment_score}%`;
    simContainmentBar.style.width = `${defense_scores.containment_score}%`;

    simDetectionScore.textContent = `${defense_scores.detection_score}%`;
    simDetectionBar.style.width = `${defense_scores.detection_score}%`;

    simRecoveryScore.textContent = `${defense_scores.recovery_score}%`;
    simRecoveryBar.style.width = `${defense_scores.recovery_score}%`;

    simEstimatedDowntime.textContent = `${impact_estimates.estimated_downtime_hours} hrs`;
    simTargetRto.textContent = `${impact_estimates.target_rto_hours}h`;
    simDelayFactor.textContent = impact_estimates.downtime_delay_factor;
    simFinancialTier.textContent = `Financial Exposure: ${impact_estimates.financial_exposure_tier}`;

    simCriticalGapsCount.textContent = critical_gaps_count;

    // Render 5 Attack Progression Stages
    attackTimelineContainer.innerHTML = attack_progression.map(stage => {
      let stageClass = 'stage-breached';
      let tagClass = 'tag-breached';
      let statusText = 'Breached (Defenses Failed)';

      if (stage.status === 'BLOCKED') {
        stageClass = 'stage-blocked';
        tagClass = 'tag-blocked';
        statusText = 'Blocked (Neutralized)';
      } else if (stage.status === 'PARTIALLY_CONTAINED') {
        stageClass = 'stage-contained';
        tagClass = 'tag-contained';
        statusText = 'Contained (Probing Succeeded)';
      }

      return `
        <div class="timeline-stage-card ${stageClass}">
          <div class="stage-header">
            <div class="stage-num-title">
              <span class="stage-number-badge">${stage.stage_number}</span>
              <strong style="font-size:0.95rem;">${escapeHtml(stage.stage_name)}</strong>
            </div>
            <span class="stage-status-tag ${tagClass}">${statusText}</span>
          </div>

          <div style="font-size:0.75rem; color:var(--text-muted); margin-bottom:6px;" class="mono">
            ${escapeHtml(stage.technique)}
          </div>

          <div style="font-size:0.825rem; color:var(--text-secondary); margin-bottom:8px;">
            ${escapeHtml(stage.outcome_summary)}
          </div>

          <div style="font-size:0.78rem; color:#fca5a5;">
            <strong>Mitigation Bottleneck:</strong> ${escapeHtml(stage.bottleneck)}
          </div>            <div class="stage-controls-list">
            ${stage.evaluated_controls.map(c => `
              <span class="stage-control-pill ${c.statusClass}" title="${escapeHtml(c.title)}: ${c.answer}">
                ${c.is_critical ? '★ ' : ''}${c.code}: ${c.answer}
              </span>
            `).join('')}
          </div>
        </div>
      `;
    }).join('');
  }

  // ==========================================================
  // 8. Prioritized Recommendations Engine Logic (Phase 6)
  // ==========================================================
  async function loadRecommendationsView(assessmentId = null, forceRefresh = false) {
    const targetId = assessmentId || recAssessmentSelect.value || assessmentSelect.value;
    if (!targetId) {
      recActiveContainer.style.display = 'none';
      recEmptyState.style.display = 'block';
      return;
    }

    btnRefreshRecommendations.disabled = true;
    btnRefreshRecommendations.innerHTML = `
      <svg class="icon-svg" viewBox="0 0 24 24" style="animation: spin 1s linear infinite;">
        <path d="M21 12a9 9 0 1 1-6.219-8.56"/>
      </svg>
      Evaluating Plan...
    `;

    try {
      let res;
      if (forceRefresh) {
        res = await apiClient.recommendations.generate(targetId, true);
      } else {
        res = await apiClient.recommendations.getForAssessment(targetId, false);
      }

      if (res.success && res.data) {
        currentRecommendationsData = res.data;
        recEmptyState.style.display = 'none';
        recActiveContainer.style.display = 'block';
        renderRecommendationsView();
      } else {
        recActiveContainer.style.display = 'none';
        recEmptyState.style.display = 'block';
      }
    } catch (err) {
      console.error('Failed to load recommendations:', err);
      notify(`Failed to load remediation recommendations: ${err.message}`);
    } finally {
      btnRefreshRecommendations.disabled = false;
      btnRefreshRecommendations.innerHTML = `
        <svg class="icon-svg" viewBox="0 0 24 24">
          <polyline points="23 4 23 10 17 10"/>
          <polyline points="1 20 1 14 7 14"/>
          <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>
        </svg>
        Generate / Refresh Plan
      `;
    }
  }

  btnRefreshRecommendations.addEventListener('click', () => {
    if (recAssessmentSelect.value) {
      loadRecommendationsView(recAssessmentSelect.value, true);
    }
  });

  // Filter Event Handlers
  recFilterDomain.addEventListener('change', renderRecommendationsView);
  recFilterTier.addEventListener('change', renderRecommendationsView);
  recFilterEffort.addEventListener('change', renderRecommendationsView);
  recFilterStatus.addEventListener('change', renderRecommendationsView);
  recSearchInput.addEventListener('input', renderRecommendationsView);

  function resetRecFilters() {
    recFilterDomain.value = 'ALL';
    recFilterTier.value = 'ALL';
    recFilterEffort.value = 'ALL';
    recFilterStatus.value = 'ACTIVE';
    recSearchInput.value = '';
    renderRecommendationsView();
  }

  recBtnResetFilters.addEventListener('click', resetRecFilters);
  recBtnClearFilterEmpty.addEventListener('click', resetRecFilters);

  function renderRecommendationsView() {
    if (!currentRecommendationsData || !currentRecommendationsData.items) return;

    const { metrics, items } = currentRecommendationsData;

    // 1. Update Hero Metrics
    recTotalActions.textContent = metrics.totalActionItems;
    recOpenResolvedDesc.textContent = `${metrics.openActionItems} Open / In Progress · ${metrics.resolvedActionItems} Resolved`;
    recCriticalGaps.textContent = metrics.criticalGapsCount;
    recQuickWinsCount.textContent = metrics.quickWinsCount;
    recRiskReduction.textContent = `${metrics.estimatedRiskReductionPercent}%`;
    recRiskReductionBar.style.width = `${Math.min(100, metrics.estimatedRiskReductionPercent)}%`;
    recResolvedReductionDesc.textContent = `Resolved: ${metrics.resolvedReductionPercent}% achieved of ${metrics.estimatedRiskReductionPercent}%`;

    // 2. Filter Items
    const domainFilter = recFilterDomain.value;
    const tierFilter = recFilterTier.value;
    const effortFilter = recFilterEffort.value;
    const statusFilter = recFilterStatus.value;
    const searchFilter = recSearchInput.value.trim().toLowerCase();

    const filteredItems = items.filter(item => {
      // Domain filter
      if (domainFilter !== 'ALL' && item.domain_code !== domainFilter) return false;

      // Tier filter
      if (tierFilter !== 'ALL' && item.priority_category !== tierFilter) return false;

      // Effort filter
      if (effortFilter !== 'ALL' && item.effort_level !== effortFilter) return false;

      // Status filter
      if (statusFilter === 'ACTIVE') {
        if (item.status !== 'OPEN' && item.status !== 'IN_PROGRESS') return false;
      } else if (statusFilter !== 'ALL') {
        if (item.status !== statusFilter) return false;
      }

      // Keyword search
      if (searchFilter) {
        const textToSearch = `${item.control_code} ${item.title} ${item.action_summary} ${item.detailed_guidance} ${item.domain_name}`.toLowerCase();
        if (!textToSearch.includes(searchFilter)) return false;
      }

      return true;
    });

    // 3. Separate by Tier
    const quickWins = filteredItems.filter(i => i.priority_category === 'IMMEDIATE_QUICK_WIN');
    const strategic = filteredItems.filter(i => i.priority_category === 'STRATEGIC_CORE');
    const hardening = filteredItems.filter(i => i.priority_category === 'OPERATIONAL_HARDENING');

    tierQuickWinsCountBadge.textContent = `${quickWins.length} Items`;
    tierStrategicCountBadge.textContent = `${strategic.length} Items`;
    tierHardeningCountBadge.textContent = `${hardening.length} Items`;

    tierQuickWinsGrid.innerHTML = quickWins.length > 0
      ? quickWins.map(renderRecCardHtml).join('')
      : '<div style="font-size:0.8rem; color:var(--text-muted); text-align:center; padding:16px;">No immediate quick win recommendations matching current filters.</div>';

    tierStrategicGrid.innerHTML = strategic.length > 0
      ? strategic.map(renderRecCardHtml).join('')
      : '<div style="font-size:0.8rem; color:var(--text-muted); text-align:center; padding:16px;">No strategic core recommendations matching current filters.</div>';

    tierHardeningGrid.innerHTML = hardening.length > 0
      ? hardening.map(renderRecCardHtml).join('')
      : '<div style="font-size:0.8rem; color:var(--text-muted); text-align:center; padding:16px;">No operational hardening recommendations matching current filters.</div>';

    // Show or hide No Match empty state
    if (filteredItems.length === 0) {
      recNoFilterMatch.style.display = 'block';
    } else {
      recNoFilterMatch.style.display = 'none';
    }

    // Attach card event listeners (status change + accordion toggle)
    attachRecCardListeners();
  }

  function renderRecCardHtml(item) {
    const isResolved = item.status === 'RESOLVED';
    const isCritical = item.is_critical;
    const cardExtraClass = isResolved ? 'card-resolved' : (isCritical ? 'card-critical-gap' : '');

    // Priority badge
    let priorityBadgeHtml = '';
    if (item.priority_score >= 80 || isCritical) {
      priorityBadgeHtml = '<span class="badge-priority-critical">CRITICAL PRIORITY</span>';
    } else if (item.priority_score >= 50) {
      priorityBadgeHtml = '<span class="badge-priority-high">HIGH PRIORITY</span>';
    } else {
      priorityBadgeHtml = '<span class="badge-priority-medium">MEDIUM PRIORITY</span>';
    }

    // Effort pill class
    const effortClass = `effort-${(item.effort_level || 'medium').toLowerCase()}`;

    // Status select color class
    const statusClass = `status-${(item.status || 'open').toLowerCase().replace('_', '-')}`;

    // Clean guidance formatting
    const formattedGuidance = escapeHtml(item.detailed_guidance || item.action_summary || '');

    return `
      <div class="rec-card ${cardExtraClass}" data-rec-id="${item.recommendation_id}">
        
        <div class="rec-card-header">
          <div class="rec-card-tags-left">
            <span class="rec-control-pill" title="Security Control Code">${item.control_code}</span>
            <span class="rec-domain-tag">${escapeHtml(item.domain_name)}</span>
            <span class="rec-priority-score-pill" title="Calculated ROI Score">ROI: ${item.priority_score}</span>
          </div>

          <div class="rec-card-tags-right">
            ${priorityBadgeHtml}
            <span class="effort-pill ${effortClass}">${item.effort_level} Effort</span>
            <span class="cost-pill" title="Estimated Cost Tier">${item.cost_tier}</span>
            
            <select class="rec-status-select ${statusClass}" data-rec-id="${item.recommendation_id}" title="Update Action Item Status">
              <option value="OPEN" ${item.status === 'OPEN' ? 'selected' : ''}>⭕ Open</option>
              <option value="IN_PROGRESS" ${item.status === 'IN_PROGRESS' ? 'selected' : ''}>🔄 In Progress</option>
              <option value="RESOLVED" ${item.status === 'RESOLVED' ? 'selected' : ''}>✅ Resolved</option>
              <option value="ACCEPTED_RISK" ${item.status === 'ACCEPTED_RISK' ? 'selected' : ''}>⚠️ Accepted Risk</option>
            </select>
          </div>
        </div>

        <h4 class="rec-card-title">${escapeHtml(item.title)}</h4>
        <p class="rec-card-summary">${escapeHtml(item.action_summary)}</p>

        <div class="rec-card-footer">
          <div class="rec-footer-meta">
            <span class="rec-roi-badge">
              <svg class="icon-svg" style="width:14px; height:14px;" viewBox="0 0 24 24">
                <path d="m5 12 5 5L20 7"/>
              </svg>
              +${item.risk_reduction_score}% Risk Reduction
            </span>
            <span class="rec-gap-indicator">
              Assessment Gap: <strong>${item.current_answer.replace('_', ' ')}</strong>
            </span>
          </div>

          <button class="btn-toggle-guidance" type="button" data-target="guidance-${item.recommendation_id}">
            <span>Implementation Steps</span>
            <svg class="icon-svg" style="width:14px; height:14px;" viewBox="0 0 24 24">
              <polyline points="6 9 12 15 18 9"/>
            </svg>
          </button>
        </div>

        <div id="guidance-${item.recommendation_id}" class="rec-guidance-collapse">
          <h5>Technical Guidance & Implementation Steps</h5>
          <p>${formattedGuidance}</p>
        </div>

      </div>
    `;
  }

  function attachRecCardListeners() {
    // Status Select Changes
    document.querySelectorAll('.rec-status-select').forEach(select => {
      select.addEventListener('change', async (e) => {
        const recId = parseInt(e.target.getAttribute('data-rec-id'), 10);
        const newStatus = e.target.value;

        try {
          const res = await apiClient.recommendations.updateStatus(recId, newStatus);
          if (res.success && res.data) {
            currentRecommendationsData = res.data;
            renderRecommendationsView();
          }
        } catch (err) {
          notify(`Failed to update recommendation status: ${err.message}`);
          renderRecommendationsView(); // revert
        }
      });
    });

    // Guidance Accordions
    document.querySelectorAll('.btn-toggle-guidance').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const targetId = btn.getAttribute('data-target');
        const collapseEl = document.getElementById(targetId);
        if (collapseEl) {
          collapseEl.classList.toggle('show');
          const isShown = collapseEl.classList.contains('show');
          btn.querySelector('svg').style.transform = isShown ? 'rotate(180deg)' : 'rotate(0deg)';
        }
      });
    });
  }

  // ==========================================================
  // 9. Modal: Create Organization & Assessment
  // ==========================================================
  async function openNewModal() {
    newAssessmentModal.classList.add('show');
    modalCloseBtn.focus();
    formNewAssessment.reset();

    try {
      const orgsRes = await apiClient.organizations.list();
      modalOrgSelect.innerHTML = '<option value="NEW">+ Create New Organization Profile</option>';
      if (orgsRes.success && orgsRes.data.organizations) {
        orgsRes.data.organizations.forEach(o => {
          const opt = document.createElement('option');
          opt.value = o.id;
          opt.textContent = `${o.name} (${o.industry})`;
          modalOrgSelect.appendChild(opt);
        });
      }
    } catch (err) {
      console.error('Failed to fetch orgs for modal:', err);
    }
  }

  function closeModal() {
    newAssessmentModal.classList.remove('show');
  }

  modalCloseBtn.addEventListener('click', closeModal);
  modalCancelBtn.addEventListener('click', closeModal);

  modalOrgSelect.addEventListener('change', (e) => {
    if (e.target.value === 'NEW') {
      newOrgFieldsGroup.style.display = 'block';
      document.getElementById('newOrgName').required = true;
    } else {
      newOrgFieldsGroup.style.display = 'none';
      document.getElementById('newOrgName').required = false;
    }
  });

  formNewAssessment.addEventListener('submit', async (e) => {
    e.preventDefault();
    const submitBtn = document.getElementById('modalSubmitBtn');
    submitBtn.disabled = true;
    submitBtn.textContent = 'Initializing...';

    try {
      let orgId = modalOrgSelect.value;

      if (orgId === 'NEW') {
        const orgRes = await apiClient.organizations.create({
          name: document.getElementById('newOrgName').value.trim(),
          industry: document.getElementById('newOrgIndustry').value,
          size: document.getElementById('newOrgSize').value,
          critical_systems: document.getElementById('newOrgCriticalSystems').value,
          backup_rto_hours: document.getElementById('newOrgRto').value,
          backup_rpo_hours: document.getElementById('newOrgRpo').value
        });
        const createdOrg = orgRes.data?.organization;
        if (!createdOrg?.id) {
          throw new Error('Organization was created, but the server did not return its ID.');
        }
        orgId = createdOrg.id;
      }

      const assessRes = await apiClient.assessments.create({
        organization_id: orgId,
        title: document.getElementById('newAssessmentTitle').value.trim()
      });

      const createdAssessment = assessRes.data?.assessment;
      if (!createdAssessment?.id) {
        throw new Error('Assessment was created, but the server did not return its ID.');
      }

      closeModal();
      await loadAssessmentsDropdown(createdAssessment.id);
      switchView('assessment');
    } catch (err) {
      notify(`Failed to initialize assessment: ${err.message}`);
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Initialize Assessment';
    }
  });

  // ==========================================================
  // 10. Phase 8: Executive & Technical PDF Reports Logic
  // ==========================================================
  function loadReportsView() {
    const targetId = (reportsAssessmentSelect && reportsAssessmentSelect.value) || assessmentSelect.value;
    if (!targetId) {
      if (reportsActiveContainer) reportsActiveContainer.style.display = 'none';
      if (reportsEmptyState) reportsEmptyState.style.display = 'block';
      return;
    }

    if (reportsAssessmentSelect) reportsAssessmentSelect.value = targetId;
    if (reportsEmptyState) reportsEmptyState.style.display = 'none';
    if (reportsActiveContainer) reportsActiveContainer.style.display = 'block';
  }

  function showReportStatus(message, isError = false) {
    if (!reportStatusBanner) return;
    reportStatusBanner.style.display = 'block';
    reportStatusBanner.style.background = isError ? 'rgba(239, 68, 68, 0.15)' : 'rgba(16, 185, 129, 0.15)';
    reportStatusBanner.style.border = `1px solid ${isError ? '#ef4444' : '#10b981'}`;
    reportStatusBanner.style.color = isError ? '#fca5a5' : '#6ee7b7';
    reportStatusBanner.textContent = message;
    setTimeout(() => {
      if (reportStatusBanner) reportStatusBanner.style.display = 'none';
    }, 6000);
  }

  if (btnDownloadExecutiveReport) {
    btnDownloadExecutiveReport.addEventListener('click', async () => {
      const targetId = (reportsAssessmentSelect && reportsAssessmentSelect.value) || assessmentSelect.value;
      if (!targetId) {
        notify('Please select an active assessment profile first.');
        return;
      }

      const originalHtml = btnDownloadExecutiveReport.innerHTML;
      btnDownloadExecutiveReport.disabled = true;
      btnDownloadExecutiveReport.innerHTML = `
        <svg class="icon-svg" viewBox="0 0 24 24" style="animation: spin 1s linear infinite;">
          <path d="M21 12a9 9 0 1 1-6.219-8.56"/>
        </svg>
        Generating Executive PDF...
      `;

      try {
        await apiClient.reports.downloadReport(targetId, 'executive');
        showReportStatus(`Executive Readiness Audit PDF Report for Assessment #${targetId} downloaded successfully.`);
      } catch (err) {
        console.error('Executive report download failed:', err);
        showReportStatus(`Failed to generate executive report: ${err.message}`, true);
        notify(`Failed to download executive report: ${err.message}`);
      } finally {
        btnDownloadExecutiveReport.disabled = false;
        btnDownloadExecutiveReport.innerHTML = originalHtml;
      }
    });
  }

  if (btnDownloadTechnicalReport) {
    btnDownloadTechnicalReport.addEventListener('click', async () => {
      const targetId = (reportsAssessmentSelect && reportsAssessmentSelect.value) || assessmentSelect.value;
      if (!targetId) {
        notify('Please select an active assessment profile first.');
        return;
      }

      const originalHtml = btnDownloadTechnicalReport.innerHTML;
      btnDownloadTechnicalReport.disabled = true;
      btnDownloadTechnicalReport.innerHTML = `
        <svg class="icon-svg" viewBox="0 0 24 24" style="animation: spin 1s linear infinite;">
          <path d="M21 12a9 9 0 1 1-6.219-8.56"/>
        </svg>
        Generating Technical PDF...
      `;

      try {
        await apiClient.reports.downloadReport(targetId, 'technical');
        showReportStatus(`Comprehensive Technical Audit PDF Report for Assessment #${targetId} downloaded successfully.`);
      } catch (err) {
        console.error('Technical report download failed:', err);
        showReportStatus(`Failed to generate technical report: ${err.message}`, true);
        notify(`Failed to download technical report: ${err.message}`);
      } finally {
        btnDownloadTechnicalReport.disabled = false;
        btnDownloadTechnicalReport.innerHTML = originalHtml;
      }
    });
  }

  if (tabletopAssessmentSelect) {
    tabletopAssessmentSelect.addEventListener('change', (e) => {
      const val = e.target.value;
      syncAllAssessmentSelects(val);
      if (val) {
        loadTabletopView();
      } else {
        if (tabletopActiveContainer) tabletopActiveContainer.style.display = 'none';
        if (tabletopEmptyState) tabletopEmptyState.style.display = 'block';
      }
    });
  }

  // ==========================================================
  // 11. Tabletop Incident Simulator Logic (Phase 9)
  // ==========================================================
  async function loadTabletopView() {
    const targetId = (tabletopAssessmentSelect && tabletopAssessmentSelect.value) || assessmentSelect.value;
    if (!targetId) {
      if (tabletopActiveContainer) tabletopActiveContainer.style.display = 'none';
      if (tabletopEmptyState) tabletopEmptyState.style.display = 'block';
      return;
    }

    if (tabletopAssessmentSelect) tabletopAssessmentSelect.value = targetId;
    if (tabletopEmptyState) tabletopEmptyState.style.display = 'none';
    if (tabletopActiveContainer) tabletopActiveContainer.style.display = 'block';

    if (!activeTabletopRunId) {
      showTabletopPickerView();
    }

    await loadTabletopScenarios();
    await loadTabletopHistory(targetId);
  }

  async function loadTabletopScenarios() {
    try {
      const res = await apiClient.tabletop.getScenarios();
      if (res.success && res.data) {
        tabletopScenariosList = res.data.scenarios;
        renderTabletopScenarios(tabletopScenariosList);
      }
    } catch (err) {
      console.error('Failed to load tabletop scenarios:', err);
    }
  }

  function renderTabletopScenarios(scenarios) {
    if (!tabletopScenariosGrid) return;
    if (!scenarios || scenarios.length === 0) {
      tabletopScenariosGrid.innerHTML = '<div style="color: var(--text-muted);">No tabletop scenarios available.</div>';
      return;
    }

    tabletopScenariosGrid.innerHTML = scenarios.map((s, idx) => {
      const isSelected = s.id === selectedTabletopScenarioId || (!selectedTabletopScenarioId && idx === 0);
      if (isSelected) {
        selectedTabletopScenarioId = s.id;
        updateSelectedScenarioBanner(s);
      }
      return `
        <div class="tabletop-scenario-card ${isSelected ? 'active' : ''}" data-scenario-id="${s.id}">
          <div>
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
              <span class="badge ${s.scenario_code === 'TTS-01' ? 'badge-amber' : 'badge-crimson'}" style="font-family: var(--font-mono); font-size: 0.8rem;">${s.scenario_code}</span>
              <span style="font-size: 0.75rem; color: var(--text-muted);">${s.terminal_outcomes_count || 4} Branch Outcomes</span>
            </div>
            <h4 style="font-size: 1rem; margin-bottom: 8px; color: var(--text-primary);">${escapeHtml(s.title)}</h4>
            <p style="font-size: 0.82rem; color: var(--text-secondary); line-height: 1.5; margin-bottom: 14px;">${escapeHtml(s.description)}</p>
          </div>
          <div style="border-top: 1px solid var(--border-color); padding-top: 10px; font-size: 0.76rem; color: #fca5a5; font-family: var(--font-mono);">
            Adversary: ${escapeHtml(s.threat_actor_profile)}
          </div>
        </div>
      `;
    }).join('');

    tabletopScenariosGrid.querySelectorAll('.tabletop-scenario-card').forEach(card => {
      card.addEventListener('click', () => {
        const id = parseInt(card.dataset.scenarioId, 10);
        selectedTabletopScenarioId = id;
        tabletopScenariosGrid.querySelectorAll('.tabletop-scenario-card').forEach(c => c.classList.remove('active'));
        card.classList.add('active');
        const s = tabletopScenariosList.find(item => item.id === id);
        if (s) updateSelectedScenarioBanner(s);
      });
    });
  }

  function updateSelectedScenarioBanner(scenario) {
    if (selectedScenarioTitle) selectedScenarioTitle.textContent = `${scenario.scenario_code}: ${scenario.title}`;
    if (selectedScenarioActor) selectedScenarioActor.textContent = `Threat Actor Profile: ${scenario.threat_actor_profile}`;
  }

  function showTabletopPickerView() {
    if (tabletopPickerView) tabletopPickerView.style.display = 'block';
    if (tabletopPlayView) tabletopPlayView.style.display = 'none';
    if (tabletopOutcomeView) tabletopOutcomeView.style.display = 'none';
  }

  function showTabletopPlayView() {
    if (tabletopPickerView) tabletopPickerView.style.display = 'none';
    if (tabletopPlayView) tabletopPlayView.style.display = 'block';
    if (tabletopOutcomeView) tabletopOutcomeView.style.display = 'none';
  }

  function showTabletopOutcomeView() {
    if (tabletopPickerView) tabletopPickerView.style.display = 'none';
    if (tabletopPlayView) tabletopPlayView.style.display = 'none';
    if (tabletopOutcomeView) tabletopOutcomeView.style.display = 'block';
  }

  async function startTabletopRun() {
    const targetAssessmentId = (tabletopAssessmentSelect && tabletopAssessmentSelect.value) || assessmentSelect.value;
    if (!targetAssessmentId) {
      notify('Please select an active assessment profile first.');
      return;
    }

    if (!selectedTabletopScenarioId) {
      notify('Please select a scenario to simulate.');
      return;
    }

    try {
      if (btnStartTabletopRun) btnStartTabletopRun.disabled = true;
      const res = await apiClient.tabletop.startRun(targetAssessmentId, selectedTabletopScenarioId);
      if (res.success && res.data) {
        activeTabletopRunId = res.data.run_id;
        activeTabletopRunData = res.data;

        if (playScenarioCodeBadge) playScenarioCodeBadge.textContent = res.data.scenario.scenario_code;
        if (playScenarioTitle) playScenarioTitle.textContent = res.data.scenario.title;

        renderTabletopNode(res.data);
        showTabletopPlayView();
      }
    } catch (err) {
      console.error('Failed to start tabletop run:', err);
      notify(`Error starting tabletop simulation: ${err.message}`);
    } finally {
      if (btnStartTabletopRun) btnStartTabletopRun.disabled = false;
    }
  }

  function updateLiveScoreMeters(scores) {
    const cont = Math.max(0, Math.min(100, scores.containment_score || 50));
    const loss = Math.max(0, Math.min(100, scores.data_loss_score || 50));
    const down = Math.max(0, Math.min(100, scores.downtime_score || 50));
    const rep = Math.max(0, Math.min(100, scores.reputation_score || 50));

    if (liveContainmentScore) liveContainmentScore.textContent = `${cont}%`;
    if (liveContainmentBar) liveContainmentBar.style.width = `${cont}%`;

    if (liveDataLossScore) liveDataLossScore.textContent = `${loss}%`;
    if (liveDataLossBar) liveDataLossBar.style.width = `${loss}%`;

    if (liveDowntimeScore) liveDowntimeScore.textContent = `${down}%`;
    if (liveDowntimeBar) liveDowntimeBar.style.width = `${down}%`;

    if (liveReputationScore) liveReputationScore.textContent = `${rep}%`;
    if (liveReputationBar) liveReputationBar.style.width = `${rep}%`;
  }

  function renderTabletopNode(stepData) {
    const node = stepData.current_node;
    const choices = stepData.choices || [];
    const scores = stepData.scores || {};

    updateLiveScoreMeters(scores);

    if (playStageTitle) playStageTitle.textContent = node.stage_title;
    if (playStageOrder) playStageOrder.textContent = `Stage ${node.order_hint || 1} / 4`;
    if (playNarrativeText) playNarrativeText.textContent = node.narrative_text;

    if (!tabletopChoicesContainer) return;
    if (choices.length === 0) {
      tabletopChoicesContainer.innerHTML = '<div style="color: var(--text-muted);">No further choices at this stage.</div>';
      return;
    }

    tabletopChoicesContainer.innerHTML = choices.map((c, idx) => `
      <div class="tabletop-choice-card" data-choice-id="${c.id}">
        <div class="tabletop-choice-number">${idx + 1}</div>
        <div style="flex: 1;">
          <div class="tabletop-choice-text">${escapeHtml(c.choice_text)}</div>
          <div style="display: flex; gap: 12px; margin-top: 8px; font-size: 0.72rem; font-family: var(--font-mono); color: var(--text-muted);">
            <span>Containment: <strong style="color: ${c.containment_delta >= 0 ? 'var(--status-success)' : 'var(--accent-crimson)'}">${c.containment_delta >= 0 ? '+' : ''}${c.containment_delta}</strong></span>
            <span>Data Loss: <strong style="color: ${c.data_loss_delta >= 0 ? '#38bdf8' : 'var(--accent-crimson)'}">${c.data_loss_delta >= 0 ? '+' : ''}${c.data_loss_delta}</strong></span>
            <span>Uptime: <strong style="color: ${c.downtime_delta >= 0 ? 'var(--accent-amber)' : 'var(--accent-crimson)'}">${c.downtime_delta >= 0 ? '+' : ''}${c.downtime_delta}</strong></span>
            <span>Reputation: <strong style="color: ${c.reputation_delta >= 0 ? '#c084fc' : 'var(--accent-crimson)'}">${c.reputation_delta >= 0 ? '+' : ''}${c.reputation_delta}</strong></span>
          </div>
        </div>
        <button class="btn btn-secondary btn-sm" style="align-self: center; font-weight: 600; pointer-events: none;">
          Execute Decision &rarr;
        </button>
      </div>
    `).join('');

    tabletopChoicesContainer.querySelectorAll('.tabletop-choice-card').forEach(card => {
      card.addEventListener('click', () => {
        const choiceId = parseInt(card.dataset.choiceId, 10);
        handleChoiceSelection(choiceId);
      });
    });
  }

  async function handleChoiceSelection(choiceId) {
    if (!activeTabletopRunId) return;

    try {
      if (tabletopChoicesContainer) {
        tabletopChoicesContainer.querySelectorAll('.tabletop-choice-card').forEach(c => {
          c.style.pointerEvents = 'none';
          c.style.opacity = '0.6';
        });
      }

      const res = await apiClient.tabletop.submitChoice(activeTabletopRunId, choiceId);
      if (res.success && res.data) {
        if (res.data.is_terminal) {
          activeTabletopRunId = null;
          renderTabletopOutcome(res.data);
          showTabletopOutcomeView();
          const targetAssessmentId = (tabletopAssessmentSelect && tabletopAssessmentSelect.value) || assessmentSelect.value;
          if (targetAssessmentId) loadTabletopHistory(targetAssessmentId);
        } else {
          renderTabletopNode(res.data);
        }
      }
    } catch (err) {
      console.error('Failed to submit choice:', err);
      notify(`Error submitting choice: ${err.message}`);
    }
  }

  function renderTabletopOutcome(outcomeData) {
    const outcomeLabel = outcomeData.final_outcome_label || 'MANAGED';
    const debrief = outcomeData.debrief || {};
    const scores = outcomeData.scores || {};
    const path = outcomeData.path || [];

    if (outcomeBadge) {
      outcomeBadge.textContent = outcomeLabel.replace(/_/g, ' ');
      outcomeBadge.className = 'tabletop-outcome-badge ' + (
        outcomeLabel === 'BEST_CASE' ? 'outcome-best-case' :
        outcomeLabel === 'MANAGED' ? 'outcome-managed' :
        outcomeLabel === 'POOR_RESPONSE' ? 'outcome-poor-response' : 'outcome-worst-case'
      );
    }

    if (outcomeTitle) outcomeTitle.textContent = debrief.outcome_title || (outcomeData.current_node && outcomeData.current_node.stage_title) || 'Exercise Outcome';
    if (outcomeVerdictSummary) outcomeVerdictSummary.textContent = debrief.verdict_summary || (outcomeData.current_node && outcomeData.current_node.narrative_text) || '';

    if (finalContainmentVal) finalContainmentVal.textContent = `${scores.containment_score || 50}%`;
    if (finalDataLossVal) finalDataLossVal.textContent = `${scores.data_loss_score || 50}%`;
    if (finalDowntimeVal) finalDowntimeVal.textContent = `${scores.downtime_score || 50}%`;
    if (finalReputationVal) finalReputationVal.textContent = `${scores.reputation_score || 50}%`;

    if (outcomePathTimeline) {
      if (path.length === 0) {
        outcomePathTimeline.innerHTML = '<div style="color: var(--text-muted); font-size: 0.85rem;">No decision steps recorded.</div>';
      } else {
        outcomePathTimeline.innerHTML = path.map((step, idx) => `
          <div class="tabletop-timeline-step">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
              <strong style="font-size: 0.85rem; color: var(--accent-amber);">Step ${step.step_number || idx + 1}: ${escapeHtml(step.stage_title || 'Incident Phase')}</strong>
            </div>
            <div style="font-size: 0.82rem; color: var(--text-primary); margin-bottom: 6px;">
              &ldquo;${escapeHtml(step.choice_text)}&rdquo;
            </div>
            <div style="font-size: 0.72rem; font-family: var(--font-mono); color: var(--text-muted);">
              Containment: ${step.scores_after_step ? step.scores_after_step.containment : ''}% &bull; Data Loss: ${step.scores_after_step ? step.scores_after_step.data_loss : ''}% &bull; Uptime: ${step.scores_after_step ? step.scores_after_step.downtime : ''}%
            </div>
          </div>
        `).join('');
      }
    }

    if (outcomeGapAnalysisList) {
      const gaps = debrief.gap_analysis || [];
      if (gaps.length === 0) {
        outcomeGapAnalysisList.innerHTML = '<div style="color: var(--text-muted); font-size: 0.85rem;">No specific posture gaps identified for this run.</div>';
      } else {
        outcomeGapAnalysisList.innerHTML = gaps.map(g => `
          <div style="background: rgba(0,0,0,0.25); border: 1px solid var(--border-color); border-radius: var(--radius-sm); padding: 12px; margin-bottom: 10px;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
              <span class="mono" style="font-size: 0.78rem; font-weight: 700; color: var(--accent-amber);">${g.control_code}</span>
              <span class="badge ${g.status === 'IMPLEMENTED' ? 'badge-emerald' : 'badge-crimson'}" style="font-size: 0.7rem;">${g.status}</span>
            </div>
            <div style="font-size: 0.82rem; color: var(--text-primary); margin-bottom: 4px; font-weight: 600;">${escapeHtml(g.title)}</div>
            <div style="font-size: 0.78rem; color: var(--text-secondary); line-height: 1.5;">${escapeHtml(g.observation)}</div>
          </div>
        `).join('');
      }
    }

    if (outcomeRecommendationsList) {
      const recs = debrief.strategic_recommendations || [];
      outcomeRecommendationsList.innerHTML = recs.map(r => `<li>${escapeHtml(r)}</li>`).join('');
    }
  }

  async function loadTabletopHistory(assessmentId) {
    if (!tabletopHistoryTableBody) return;
    try {
      const res = await apiClient.tabletop.getRunHistory(assessmentId);
      if (res.success && res.data && res.data.runs.length > 0) {
        tabletopHistoryTableBody.innerHTML = res.data.runs.map(r => {
          const outcomeClass = 
            r.final_outcome_label === 'BEST_CASE' ? 'outcome-best-case' :
            r.final_outcome_label === 'MANAGED' ? 'outcome-managed' :
            r.final_outcome_label === 'POOR_RESPONSE' ? 'outcome-poor-response' : 'outcome-worst-case';
          
          return `
            <tr style="border-bottom: 1px solid var(--border-color);">
              <td class="mono" style="padding: 12px 16px;">#${r.id}</td>
              <td style="padding: 12px 16px;">
                <strong>${escapeHtml(r.scenario_code)}</strong><br>
                <span style="font-size: 0.75rem; color: var(--text-muted);">${escapeHtml(r.scenario_title)}</span>
              </td>
              <td style="padding: 12px 16px;">
                <span class="tabletop-outcome-badge ${outcomeClass}" style="font-size: 0.72rem; padding: 2px 8px;">
                  ${r.final_outcome_label ? r.final_outcome_label.replace(/_/g, ' ') : 'IN PROGRESS'}
                </span>
              </td>
              <td class="mono" style="padding: 12px 16px; font-size: 0.78rem;">
                ${r.containment_score}% / ${r.data_loss_score}% / ${r.downtime_score}% / ${r.reputation_score}%
              </td>
              <td class="mono" style="padding: 12px 16px; font-size: 0.75rem; color: var(--text-muted);">
                ${r.completed_at ? new Date(r.completed_at).toLocaleString() : 'In Progress'}
              </td>
              <td style="padding: 12px 16px; text-align: right;">
                <button class="btn btn-secondary btn-sm btn-view-run-summary" data-run-id="${r.id}">
                  View Debrief
                </button>
              </td>
            </tr>
          `;
        }).join('');

        tabletopHistoryTableBody.querySelectorAll('.btn-view-run-summary').forEach(btn => {
          btn.addEventListener('click', async () => {
            const runId = parseInt(btn.dataset.runId, 10);
            try {
              const summaryRes = await apiClient.tabletop.getRunSummary(runId);
              if (summaryRes.success && summaryRes.data) {
                renderTabletopOutcome(summaryRes.data);
                showTabletopOutcomeView();
              }
            } catch (err) {
              notify(`Failed to load run summary: ${err.message}`);
            }
          });
        });
      } else {
        tabletopHistoryTableBody.innerHTML = '<tr><td colspan="6" style="padding: 20px; text-align: center; color: var(--text-muted);">No past tabletop exercises recorded for this assessment yet.</td></tr>';
      }
    } catch (err) {
      console.error('Failed to load tabletop history:', err);
    }
  }

  if (btnStartTabletopRun) {
    btnStartTabletopRun.addEventListener('click', startTabletopRun);
  }

  // ==========================================================
  // 10. Phase 7: Data Visualization & Interactive Radar Logic
  // ==========================================================
  async function loadVisualizationView() {
    const targetId = (vizAssessmentSelect && vizAssessmentSelect.value) || assessmentSelect.value;

    if (!targetId) {
      if (vizActiveContainer) vizActiveContainer.style.display = 'none';
      if (vizEmptyState) vizEmptyState.style.display = 'block';
      return;
    }

    if (vizAssessmentSelect) vizAssessmentSelect.value = targetId;
    if (vizEmptyState) vizEmptyState.style.display = 'none';
    if (vizActiveContainer) vizActiveContainer.style.display = 'block';

    if (typeof Chart === 'undefined') {
      notify('Chart.js could not be loaded. Reload the dashboard and check the local application service.');
      return;
    }

    const originalRefreshHtml = btnRefreshVisualization ? btnRefreshVisualization.innerHTML : '';
    try {
      if (btnRefreshVisualization) {
        btnRefreshVisualization.disabled = true;
        btnRefreshVisualization.textContent = 'Loading...';
      }

      const selectedBenchmark = vizBenchmarkSelect && vizBenchmarkSelect.value ? vizBenchmarkSelect.value : null;
      const res = await apiClient.visualization.getData(targetId, selectedBenchmark);
      if (!res.success || !res.data) return;

      await populateVisualizationBenchmarks(res.data.activeBenchmark.id);
      renderVisualizationDashboard(res.data);
    } catch (err) {
      console.error('Failed to load visualization data:', err);
      notify(`Failed to load visualization: ${err.message}`);
    } finally {
      if (btnRefreshVisualization) {
        btnRefreshVisualization.disabled = false;
        btnRefreshVisualization.innerHTML = originalRefreshHtml;
      }
    }
  }

  async function populateVisualizationBenchmarks(activeBenchmarkId) {
    if (!vizBenchmarkSelect) return;
    if (vizBenchmarkSelect.options.length <= 1) {
      const res = await apiClient.visualization.getBenchmarks();
      if (res.success && res.data && Array.isArray(res.data.benchmarks)) {
        vizBenchmarkSelect.innerHTML = res.data.benchmarks.map(b => (
          `<option value="${escapeHtml(b.id)}">${escapeHtml(b.name)} (${b.overallAverage}%)</option>`
        )).join('');
      }
    }
    if (activeBenchmarkId) vizBenchmarkSelect.value = activeBenchmarkId;
  }

  function renderVisualizationDashboard(data) {
    const { kpiMetrics, radarChart, maturityBarChart, gauges, domainDetails, activeBenchmark } = data;
    const showBenchmark = !vizToggleBenchmark || vizToggleBenchmark.checked;

    if (vizMetricDelta) {
      const sign = kpiMetrics.vsBenchmarkDelta >= 0 ? '+' : '';
      vizMetricDelta.textContent = `${sign}${kpiMetrics.vsBenchmarkDelta}%`;
      vizMetricDelta.style.color = kpiMetrics.vsBenchmarkDelta >= 0 ? 'var(--accent-emerald)' : 'var(--accent-crimson)';
    }
    if (vizMetricDeltaDesc) vizMetricDeltaDesc.textContent = `vs ${kpiMetrics.benchmarkName} median (${kpiMetrics.benchmarkAverage}%)`;
    if (vizMetricStrength) vizMetricStrength.textContent = kpiMetrics.topStrength ? `${kpiMetrics.topStrength.score}%` : '--';
    if (vizMetricStrengthName) vizMetricStrengthName.textContent = kpiMetrics.topStrength ? `${kpiMetrics.topStrength.code} - ${kpiMetrics.topStrength.name}` : 'Highest scoring domain';
    if (vizMetricGap) vizMetricGap.textContent = kpiMetrics.topGap ? `${kpiMetrics.topGap.delta}%` : '--';
    if (vizMetricGapName) vizMetricGapName.textContent = kpiMetrics.topGap ? `${kpiMetrics.topGap.code} - ${kpiMetrics.topGap.name}` : 'Lowest scoring domain / largest gap';
    if (vizMetricRisk) vizMetricRisk.textContent = `${kpiMetrics.inherentRiskScore}%`;
    if (vizMetricRiskDesc) vizMetricRiskDesc.textContent = `${kpiMetrics.riskLevel.toUpperCase()} risk exposure`;
    if (vizBenchmarkDescBadge) vizBenchmarkDescBadge.textContent = `${activeBenchmark.name}: ${activeBenchmark.description}`;
    if (vizLegendBenchmarkPill) vizLegendBenchmarkPill.style.display = showBenchmark ? 'inline-flex' : 'none';
    if (vizOverallMaturityTag) vizOverallMaturityTag.textContent = `Level ${kpiMetrics.maturityLevel}: ${kpiMetrics.maturityLabel}`;
    if (vizReadinessGaugeValue) vizReadinessGaugeValue.textContent = `${gauges.readinessGauge.score}%`;
    if (vizRiskGaugeValue) vizRiskGaugeValue.textContent = `${gauges.riskGauge.score}%`;

    renderRadarChart(radarChart, showBenchmark);
    renderMaturityBarChart(maturityBarChart);
    renderGaugeCharts(gauges);
    renderDomainBreakdown(domainDetails);
  }

  function destroyChart(chart) {
    if (chart) chart.destroy();
  }

  function renderRadarChart(radarChart, showBenchmark) {
    const canvas = document.getElementById('radarChartCanvas');
    if (!canvas) return;

    destroyChart(radarChartInstance);
    const datasets = [radarChart.datasets.assessment];
    if (showBenchmark) datasets.push(radarChart.datasets.benchmark);

    radarChartInstance = new Chart(canvas, {
      type: 'radar',
      data: {
        labels: radarChart.domainCodes,
        datasets
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { labels: { color: '#E5E7EB' } },
          tooltip: {
            callbacks: {
              title: (items) => radarChart.labels[items[0].dataIndex],
              label: (item) => `${item.dataset.label}: ${item.formattedValue}%`
            }
          }
        },
        scales: {
          r: {
            min: 0,
            max: 100,
            ticks: { color: '#9CA3AF', backdropColor: 'transparent' },
            grid: { color: 'rgba(148, 163, 184, 0.24)' },
            angleLines: { color: 'rgba(148, 163, 184, 0.24)' },
            pointLabels: { color: '#E5E7EB', font: { size: 12, weight: '600' } }
          }
        }
      }
    });
  }

  function renderMaturityBarChart(maturityBarChart) {
    const canvas = document.getElementById('maturityBarCanvas');
    if (!canvas) return;

    destroyChart(maturityBarChartInstance);
    maturityBarChartInstance = new Chart(canvas, {
      type: 'bar',
      data: {
        labels: maturityBarChart.labels.map(label => label.replace('\\n', ' ')),
        datasets: maturityBarChart.datasets
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { ticks: { color: '#D1D5DB' }, grid: { display: false } },
          y: { beginAtZero: true, precision: 0, ticks: { color: '#9CA3AF', stepSize: 1 }, grid: { color: 'rgba(148, 163, 184, 0.16)' } }
        }
      }
    });
  }

  function renderGaugeCharts(gauges) {
    const readinessCanvas = document.getElementById('readinessGaugeCanvas');
    const riskCanvas = document.getElementById('riskGaugeCanvas');
    const gaugeOptions = {
      responsive: true,
      maintainAspectRatio: false,
      circumference: 180,
      rotation: 270,
      cutout: '72%',
      plugins: { legend: { display: false }, tooltip: { enabled: false } }
    };

    if (readinessCanvas) {
      destroyChart(readinessGaugeInstance);
      readinessGaugeInstance = new Chart(readinessCanvas, {
        type: 'doughnut',
        data: {
          datasets: [{
            data: [gauges.readinessGauge.score, gauges.readinessGauge.remainder],
            backgroundColor: [gauges.readinessGauge.color, 'rgba(148, 163, 184, 0.18)'],
            borderWidth: 0
          }]
        },
        options: gaugeOptions
      });
    }

    if (riskCanvas) {
      destroyChart(riskGaugeInstance);
      riskGaugeInstance = new Chart(riskCanvas, {
        type: 'doughnut',
        data: {
          datasets: [{
            data: [gauges.riskGauge.score, gauges.riskGauge.remainder],
            backgroundColor: [gauges.riskGauge.color, 'rgba(148, 163, 184, 0.18)'],
            borderWidth: 0
          }]
        },
        options: gaugeOptions
      });
    }
  }

  function renderDomainBreakdown(domainDetails) {
    if (!vizDomainListContainer) return;
    const sortedDomains = [...domainDetails].sort((a, b) => a.delta - b.delta);
    if (vizDomainCountBadge) vizDomainCountBadge.textContent = `${sortedDomains.length} Domains`;

    vizDomainListContainer.innerHTML = sortedDomains.map(d => {
      const deltaColor = d.delta >= 0 ? 'var(--accent-emerald)' : 'var(--accent-crimson)';
      const deltaSign = d.delta >= 0 ? '+' : '';
      return `
        <div style="padding: 12px 0; border-bottom: 1px solid var(--border-color);">
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 8px;">
            <div>
              <div style="font-weight: 700; color: var(--text-primary);">${escapeHtml(d.code)} - ${escapeHtml(d.name)}</div>
              <div style="font-size: 0.75rem; color: var(--text-muted);">${d.answeredControls}/${d.totalControls} controls answered · Maturity Level ${d.maturityLevel}</div>
            </div>
            <div class="mono" style="font-weight: 700; color: ${deltaColor};">${deltaSign}${d.delta}%</div>
          </div>
          <div style="height: 8px; background: rgba(148, 163, 184, 0.14); border-radius: 999px; overflow: hidden;">
            <div style="height: 100%; width: ${Math.max(0, Math.min(100, d.score))}%; background: var(--accent-amber);"></div>
          </div>
          <div style="display: flex; justify-content: space-between; margin-top: 6px; font-size: 0.72rem; color: var(--text-muted);">
            <span>Current: ${d.score}%</span>
            <span>Benchmark: ${d.benchmarkScore}% · ${d.status}</span>
          </div>
        </div>
      `;
    }).join('');
  }

  if (btnAbortTabletopRun) {
    btnAbortTabletopRun.addEventListener('click', () => {
      if (confirm('Are you sure you want to abort the current tabletop exercise? Progress will not be saved.')) {
        activeTabletopRunId = null;
        showTabletopPickerView();
      }
    });
  }

  if (btnPlayAgain) {
    btnPlayAgain.addEventListener('click', () => {
      showTabletopPickerView();
    });
  }

  // ==========================================================
  // 12. Logout Handler
  // ==========================================================
  if (logoutBtn) {
    logoutBtn.addEventListener('click', (e) => {
      e.preventDefault();
      apiClient.logout();
    });
  }

  function escapeHtml(str) {
    if (!str) return '';
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // Initial load
  loadOverviewMetrics();
  loadAssessmentsDropdown();
});
