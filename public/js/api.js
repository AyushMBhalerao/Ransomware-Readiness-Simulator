/**
 * API Client Utility
 * Manages JWT tokens, local storage session, and HTTP requests to the backend.
 */

const API_BASE = '/api';

const apiClient = {
  // Token Management
  getToken: () => localStorage.getItem('rra_jwt_token'),
  setToken: (token) => localStorage.setItem('rra_jwt_token', token),
  removeToken: () => localStorage.removeItem('rra_jwt_token'),

  // User Session Management
  getUser: () => {
    const raw = localStorage.getItem('rra_user');
    try {
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },
  setUser: (user) => localStorage.setItem('rra_user', JSON.stringify(user)),
  removeUser: () => localStorage.removeItem('rra_user'),

  isAuthenticated: () => !!apiClient.getToken(),

  logout: () => {
    sessionStorage.removeItem('readinessChat');
    apiClient.removeToken();
    apiClient.removeUser();
    window.location.href = '/';
  },

  /**
   * Generic HTTP Request Wrapper
   */
  request: async (endpoint, options = {}) => {
    const url = `${API_BASE}${endpoint}`;
    const token = apiClient.getToken();

    const headers = {
      'Content-Type': 'application/json',
      ...(token && { 'Authorization': `Bearer ${token}` }),
      ...options.headers
    };

    try {
      const response = await fetch(url, {
        ...options,
        headers
      });

      const data = await response.json();

      // If token expired or unauthorized, logout automatically
      if (response.status === 401 && !endpoint.includes('/auth/login') && !endpoint.includes('/auth/register')) {
        apiClient.logout();
        throw new Error('Session expired. Please log in again.');
      }

      if (!response.ok) {
        throw new Error(data.message || `Request failed with status ${response.status}`);
      }

      return data;
    } catch (error) {
      console.error(`API Error on [${options.method || 'GET'}] ${endpoint}:`, error.message);
      throw error;
    }
  },

  // Auth Endpoints (Phase 1)
  auth: {
    login: (username, password) => {
      return apiClient.request('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password })
      });
    },

    register: (userData) => {
      return apiClient.request('/auth/register', {
        method: 'POST',
        body: JSON.stringify(userData)
      });
    },

    getProfile: () => {
      return apiClient.request('/auth/me', {
        method: 'GET'
      });
    },

    getUsers: () => {
      return apiClient.request('/auth/users', {
        method: 'GET'
      });
    }
  },

  // Organizations Endpoints (Phase 2)
  organizations: {
    create: (orgData) => {
      return apiClient.request('/organizations', {
        method: 'POST',
        body: JSON.stringify(orgData)
      });
    },

    list: () => {
      return apiClient.request('/organizations', {
        method: 'GET'
      });
    },

    get: (id) => {
      return apiClient.request(`/organizations/${id}`, {
        method: 'GET'
      });
    }
  },

  // Assessments Endpoints (Phase 2 & Phase 3)
  assessments: {
    create: (assessmentData) => {
      return apiClient.request('/assessments', {
        method: 'POST',
        body: JSON.stringify(assessmentData)
      });
    },

    list: () => {
      return apiClient.request('/assessments', {
        method: 'GET'
      });
    },

    get: (id) => {
      return apiClient.request(`/assessments/${id}`, {
        method: 'GET'
      });
    },

    saveAnswers: (id, answers) => {
      return apiClient.request(`/assessments/${id}/answers`, {
        method: 'POST',
        body: JSON.stringify({ answers })
      });
    },

    getDomains: () => {
      return apiClient.request('/assessments/domains', {
        method: 'GET'
      });
    },

    calculate: (id) => {
      return apiClient.request(`/assessments/${id}/calculate`, {
        method: 'POST'
      });
    },

    getResults: (id) => {
      return apiClient.request(`/assessments/${id}/results`, {
        method: 'GET'
      });
    }
  },

  // Detection & Sandbox Telemetry Endpoints (Phase 4)
  detection: {
    getEvents: (limit = 50) => {
      return apiClient.request(`/detection/events?limit=${limit}`, {
        method: 'GET'
      });
    },

    getAlerts: () => {
      return apiClient.request('/detection/alerts', {
        method: 'GET'
      });
    },

    getStatus: () => {
      return apiClient.request('/detection/status', {
        method: 'GET'
      });
    },

    clearLogs: () => {
      return apiClient.request('/detection/clear', {
        method: 'POST'
      });
    },

    resetSandbox: () => {
      return apiClient.request('/detection/reset', {
        method: 'POST'
      });
    },

    simulateAttack: () => {
      return apiClient.request('/detection/simulate', {
        method: 'POST'
      });
    }
  },

  // What-If Ransomware Simulator Endpoints (Phase 5)
  simulator: {
    getScenarios: () => {
      return apiClient.request('/simulator/scenarios', {
        method: 'GET'
      });
    },

    run: (assessmentId, scenarioId, exposureLevel = 50) => {
      return apiClient.request('/simulator/run', {
        method: 'POST',
        body: JSON.stringify({
          assessment_id: assessmentId,
          scenario_id: scenarioId,
          exposure_level: exposureLevel
        })
      });
    },

    getRuns: (assessmentId) => {
      return apiClient.request(`/simulator/runs/${assessmentId}`, {
        method: 'GET'
      });
    }
  },

  // Prioritized Recommendations Engine Endpoints (Phase 6)
  recommendations: {
    getForAssessment: (assessmentId, refresh = false) => {
      return apiClient.request(`/recommendations/assessment/${assessmentId}${refresh ? '?refresh=true' : ''}`, {
        method: 'GET'
      });
    },

    generate: (assessmentId, forceRefresh = true) => {
      return apiClient.request('/recommendations/generate', {
        method: 'POST',
        body: JSON.stringify({
          assessment_id: assessmentId,
          force_refresh: forceRefresh
        })
      });
    },

    updateStatus: (recommendationId, status) => {
      return apiClient.request(`/recommendations/${recommendationId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status })
      });
    },

    getTemplates: () => {
      return apiClient.request('/recommendations/templates', {
        method: 'GET'
      });
    }
  },

  // Data Visualization & Interactive Radar Charts Endpoints (Phase 7)
  visualization: {
    getData: (assessmentId, benchmark = null) => {
      const query = benchmark ? `?benchmark=${encodeURIComponent(benchmark)}` : '';
      return apiClient.request(`/visualization/assessment/${assessmentId}${query}`, {
        method: 'GET'
      });
    },

    getBenchmarks: () => {
      return apiClient.request('/visualization/benchmarks', {
        method: 'GET'
      });
    }
  },

  // Executive & Technical PDF Reports Endpoints (Phase 8)
  reports: {
    getExecutiveReportUrl: (assessmentId) => `/api/reports/${assessmentId}/executive`,
    getTechnicalReportUrl: (assessmentId) => `/api/reports/${assessmentId}/technical`,
    downloadReport: async (assessmentId, type = 'executive') => {
      const token = apiClient.getToken();
      const url = `/api/reports/${assessmentId}/${type}`;
      const response = await fetch(url, {
        headers: {
          ...(token && { 'Authorization': `Bearer ${token}` })
        }
      });

      if (!response.ok) {
        let errMessage = `Report generation failed (Status ${response.status})`;
        try {
          const json = await response.json();
          if (json.message) errMessage = json.message;
        } catch (_) {}
        throw new Error(errMessage);
      }

      const blob = await response.blob();
      const downloadUrl = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = downloadUrl;
      a.download = `${type}-report-assessment-${assessmentId}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(downloadUrl);
    }
  },

  // Incident Response Tabletop Simulator Endpoints (Phase 9)
  tabletop: {
    getScenarios: () => {
      return apiClient.request('/tabletop/scenarios', {
        method: 'GET'
      });
    },

    startRun: (assessmentId, scenarioId) => {
      return apiClient.request('/tabletop/runs', {
        method: 'POST',
        body: JSON.stringify({
          assessment_id: assessmentId,
          scenario_id: scenarioId
        })
      });
    },

    getNode: (nodeId) => {
      return apiClient.request(`/tabletop/node/${nodeId}`, {
        method: 'GET'
      });
    },

    submitChoice: (runId, choiceId) => {
      return apiClient.request('/tabletop/choice', {
        method: 'POST',
        body: JSON.stringify({
          run_id: runId,
          choice_id: choiceId
        })
      });
    },

    getRunHistory: (assessmentId) => {
      return apiClient.request(`/tabletop/runs/${assessmentId}`, {
        method: 'GET'
      });
    },

    getRunSummary: (runId) => {
      return apiClient.request(`/tabletop/runs/${runId}/summary`, {
        method: 'GET'
      });
    }
  },

  // Health Endpoint
  health: {
    check: () => {
      return apiClient.request('/health', {
        method: 'GET'
      });
    }
  }
};
