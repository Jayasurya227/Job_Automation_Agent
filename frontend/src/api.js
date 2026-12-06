/**
 * Autonomous Job Automation Agent - Central API Client
 * Connects Frontend directly to FastAPI Backend endpoints.
 */

const API_BASE = import.meta.env.VITE_API_BASE_URL || '';
// Must match API_TOKEN in backend/.env. Leave unset when the backend has no API_TOKEN.
const API_TOKEN = import.meta.env.VITE_API_TOKEN || '';

// EventSource, <a href> and <iframe> cannot send headers, so the auth token goes in the query string.
export function withToken(url) {
  let result = url;
  const jwt = getAuthToken();
  if (jwt) {
    const sep = result.includes('?') ? '&' : '?';
    result = `${result}${sep}token=${encodeURIComponent(jwt)}`;
  }
  if (API_TOKEN) {
    const sep = result.includes('?') ? '&' : '?';
    result = `${result}${sep}api_token=${encodeURIComponent(API_TOKEN)}`;
  }
  return result;
}

export function getCurrentUserId() {
  try {
    const token = getAuthToken();
    if (!token) return null;
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    // Standard RFC 7519 Base64URL decoding with padding and UTF-8 normalization
    let base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    while (base64.length % 4 !== 0) {
      base64 += '=';
    }
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    );
    const payload = JSON.parse(jsonPayload);
    return payload.sub ? Number(payload.sub) : null;
  } catch {
    return null;
  }
}

export function getAuthToken() {
  try {
    return localStorage.getItem('auth_token') || '';
  } catch {
    return '';
  }
}

export function setAuthToken(token) {
  try {
    if (token) {
      localStorage.setItem('auth_token', token);
    } else {
      localStorage.removeItem('auth_token');
    }
  } catch {
    // ignore
  }
}

export function clearAuthToken() {
  setAuthToken(null);
}

function authHeaders() {
  const headers = {};
  if (API_TOKEN) {
    headers['X-API-Token'] = API_TOKEN;
  }
  const jwt = getAuthToken();
  if (jwt) {
    headers['Authorization'] = `Bearer ${jwt}`;
  }
  return headers;
}

async function request(endpoint, options = {}) {
  const url = `${API_BASE}${endpoint}`;
  const defaultHeaders = {
    'Content-Type': 'application/json',
    ...authHeaders(),
  };

  const response = await fetch(url, {
    ...options,
    headers: {
      ...defaultHeaders,
      ...options.headers,
    },
  });

  if (!response.ok) {
    if (response.status === 401) {
      // Don't broadcast auth:expired for login/register/password-reset failures (invalid credentials)
      const isAuthEndpoint = endpoint.startsWith('/api/auth/login') ||
                             endpoint.startsWith('/api/auth/register') ||
                             endpoint.startsWith('/api/auth/forgot-password');
      if (!isAuthEndpoint && getAuthToken()) {
        clearAuthToken();
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('auth:expired'));
        }
      }
    }
    let errorDetail = `Request failed with status ${response.status}`;
    let rawJson = null;
    try {
      rawJson = await response.json();
      errorDetail = rawJson.detail || rawJson.message || errorDetail;
    } catch {
      // fallback to status text
      errorDetail = response.statusText || errorDetail;
    }
    const messageStr = typeof errorDetail === 'string'
      ? errorDetail
      : (errorDetail?.message || JSON.stringify(errorDetail));
    const err = new Error(messageStr);
    err.status = response.status;
    err.detail = rawJson?.detail || errorDetail;
    throw err;
  }

  // Handle 204 No Content
  if (response.status === 204) {
    return null;
  }

  return response.json();
}

export const api = {
  // Health
  checkHealth: () => request('/api/health'),

  // Multi-Tenant Authentication & Account Management
  register: (fullName, email, password) =>
    request('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ full_name: fullName, email, password }),
    }),

  login: (email, password) =>
    request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  getMe: () => request('/api/auth/me'),

  requestPasswordResetOtp: (email) =>
    request('/api/auth/forgot-password/request-otp', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),

  verifyOtpOnly: (email, otp) =>
    request('/api/auth/forgot-password/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ email, otp }),
    }),

  setNewPassword: (email, resetToken, newPassword) =>
    request('/api/auth/forgot-password/set-new-password', {
      method: 'POST',
      body: JSON.stringify({ email, reset_token: resetToken, new_password: newPassword }),
    }),

  verifyOtpAndResetPassword: (email, otp, newPassword) =>
    request('/api/auth/forgot-password/verify-reset', {
      method: 'POST',
      body: JSON.stringify({ email, otp, new_password: newPassword }),
    }),

  // Pipeline Metrics
  getMetrics: () => request('/api/metrics'),

  // Jobs
  getJobs: (status = null, daysLimit = 7) => {
    const params = new URLSearchParams();
    if (status) params.append('status', status);
    if (daysLimit !== null && daysLimit !== undefined) params.append('days_limit', daysLimit);
    const query = params.toString() ? `?${params.toString()}` : '';
    return request(`/api/jobs${query}`);
  },

  getJobsHistory: (year = null, month = null) => {
    const params = new URLSearchParams();
    if (year) params.append('year', year);
    if (month) params.append('month', month);
    const query = params.toString() ? `?${params.toString()}` : '';
    return request(`/api/jobs/history${query}`);
  },

  getJobDetail: (jobId) => request(`/api/jobs/${jobId}`),

  getJobResume: (jobId) => request(`/api/jobs/${jobId}/resume`),

  analyzeJob: (payload) => request('/api/analyze', {
    method: 'POST',
    body: JSON.stringify(payload),
  }),

  updateJobStatus: (jobId, newStatus, notes = '') => request(`/api/jobs/${jobId}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status: newStatus, notes }),
  }),

  deleteJob: (jobId) => request(`/api/jobs/${jobId}`, {
    method: 'DELETE',
  }),

  // Profile
  getProfile: () => request('/api/profile'),

  updateProfile: (profileData) => request('/api/profile', {
    method: 'PUT',
    body: JSON.stringify(profileData),
  }),

  spellCheckPreferences: (targetRoles = [], preferredLocations = []) => request('/api/profile/spell-check', {
    method: 'POST',
    body: JSON.stringify({ target_roles: targetRoles, preferred_locations: preferredLocations }),
  }),

  uploadResume: async (file) => {
    const formData = new FormData();
    formData.append('file', file);
    const response = await fetch(`${API_BASE}/api/profile/upload-resume`, {
      method: 'POST',
      headers: authHeaders(),
      body: formData,
    });
    if (!response.ok) {
      if (response.status === 401) {
        clearAuthToken();
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('auth:expired'));
        }
      }
      let errDetail = 'Failed to upload resume';
      try {
        const errJson = await response.json();
        errDetail = errJson.detail || errDetail;
      } catch {}
      throw new Error(errDetail);
    }
    return response.json();
  },

  downloadMasterResumePdfUrl: () => withToken(`${API_BASE}/api/profile/download-resume-pdf`),
  downloadUploadedResumeUrl: () => withToken(`${API_BASE}/api/profile/download-uploaded-resume`),
  downloadTailoredResumePdfUrl: (jobId) => withToken(`${API_BASE}/api/jobs/${jobId}/tailored-resume-pdf`),

  // Autonomous Discovery (Phase 3)
  discoverJobs: (params = {}) => request('/api/discover', {
    method: 'POST',
    body: JSON.stringify(params),
  }),

  // Application Workflow (Phase 4)
  triggerApply: (jobId, mode = 'assisted', portalName = 'Naukri 1-Click Apply') => request('/api/workflow/apply', {
    method: 'POST',
    body: JSON.stringify({ job_id: jobId, mode, portal_name: portalName }),
  }),

  resumeWorkflow: (threadId, approved = true, reason = '') => request(`/api/workflow/${threadId}/resume`, {
    method: 'POST',
    body: JSON.stringify({ approved, reason }),
  }),

  getQABank: () => request('/api/workflow/qa'),

  saveQAItem: (question, answer, category = 'General') => request('/api/workflow/qa', {
    method: 'POST',
    body: JSON.stringify({ question, answer, category }),
  }),

  // Sub-Phase 5.4: Account Connection Settings
  getSettings: () => request('/api/settings'),

  updateSettings: (payload) => request('/api/settings', {
    method: 'PUT',
    body: JSON.stringify(payload),
  }),

  // Auto-Pilot Autonomous Background Engine
  getAutopilotStatus: () => request('/api/autopilot/status'),
  toggleAutopilot: () => request('/api/autopilot/toggle', { method: 'POST' }),
  runAutopilotNow: () => request('/api/autopilot/run-now', { method: 'POST' }),
  boostProfile: () => request('/api/autopilot/boost-profile', { method: 'POST' }),
  getBoostStatus: () => request('/api/autopilot/boost-status'),

  // Portal Persistent Session (Naukri Safe OTP Login)
  getNaukriSessionStatus: () => request('/api/portals/naukri/session-status'),
  disconnectNaukriSession: () => request('/api/portals/naukri/disconnect', { method: 'POST' }),
  launchNaukriSession: () => request('/api/portals/naukri/launch-session', { method: 'POST' }),
  connectNaukriMobile: (data) => request('/api/portals/naukri/connect-mobile', {
    method: 'POST',
    body: JSON.stringify(data),
  }),
  verifyNaukriMobileOtp: (data) => request('/api/portals/naukri/verify-otp', {
    method: 'POST',
    body: JSON.stringify(data),
  }),
  cancelNaukriMobileSession: (sessionId) => request('/api/portals/naukri/cancel-mobile', {
    method: 'POST',
    body: JSON.stringify({ session_id: sessionId }),
  }),

  // Portal Persistent Session (Indeed Safe Login & Mobile OTP)
  getIndeedSessionStatus: () => request('/api/portals/indeed/session-status'),
  launchIndeedSession: () => request('/api/portals/indeed/launch-session', { method: 'POST' }),
  connectIndeedMobile: (data) => request('/api/portals/indeed/connect-mobile', {
    method: 'POST',
    body: JSON.stringify(data),
  }),
  verifyIndeedMobileOtp: (data) => request('/api/portals/indeed/verify-otp', {
    method: 'POST',
    body: JSON.stringify(data),
  }),
  cancelIndeedMobileSession: (sessionId) => request('/api/portals/indeed/cancel-mobile', {
    method: 'POST',
    body: JSON.stringify({ session_id: sessionId }),
  }),

  // Naukri Recruiter Actions & Status Tracking (Phase 1 Closed Loop)
  getNaukriStats: () => request('/api/naukri/stats'),
  getNaukriNotifications: (limit = 50) => request(`/api/naukri/notifications?limit=${limit}`),
  markNaukriNotificationsRead: () => request('/api/naukri/notifications/mark-read', { method: 'POST' }),
  markNaukriNotificationReadSingle: (notificationId) =>
    request(`/api/naukri/notifications/${notificationId}/mark-read`, { method: 'POST' }),
  syncNaukriStatus: () => request('/api/naukri/sync-status', { method: 'POST' }),

  // Feature 2: Market Demand Intelligence & Skill-Gap Rejection Radar
  getMarketRadarInsights: () => request('/api/analytics/market-radar'),

  // Feedback & Wall of Love Testimonials
  submitFeedback: (payload) => request('/api/feedback', {
    method: 'POST',
    body: JSON.stringify(payload),
  }),
  getFeedbackSummary: () => request('/api/feedback/summary'),
  getAllFeedbacksAdmin: (skip = 0, limit = 50) => request(`/api/feedback/all?skip=${skip}&limit=${limit}`),
  deleteFeedback: (feedbackId) => request(`/api/feedback/${feedbackId}`, { method: 'DELETE' }),

  // JAI's Private Beta Admin Portal
  getAdminStats: () => request('/api/admin/stats'),
  getAdminUsers: (filterStatus = 'all', search = '') =>
    request(`/api/admin/users?filter_status=${filterStatus}${search ? `&search=${encodeURIComponent(search)}` : ''}`),
  approveAdminUser: (userId) =>
    request(`/api/admin/users/${userId}/approve`, { method: 'POST' }),
  revokeAdminUser: (userId) =>
    request(`/api/admin/users/${userId}/revoke`, { method: 'POST' }),
  deleteAdminUser: (userId) =>
    request(`/api/admin/users/${userId}`, { method: 'DELETE' }),
  resendWelcomeEmail: (userId) =>
    request(`/api/admin/users/${userId}/send-welcome-email`, { method: 'POST' }),

  // Sub-Phase 5.1: Server-Sent Events (SSE) Real-Time Subscription
  subscribeToEvents: (topic = 'all', onEvent, onError) => {
    const url = withToken(`${API_BASE}/api/events/stream?topic=${encodeURIComponent(topic)}`);
    const eventSource = new EventSource(url);

    eventSource.onmessage = (e) => {
      try {
        const data = JSON.parse(e.data);
        if (onEvent) onEvent(data, e.type || 'message');
      } catch (err) {
        // Heartbeat comments or non-JSON
      }
    };

    const eventTypes = ['workflow_step', 'discovery_progress', 'system_event', 'quota_reached'];
    eventTypes.forEach((type) => {
      eventSource.addEventListener(type, (e) => {
        try {
          const data = JSON.parse(e.data);
          if (onEvent) onEvent(data, type);
        } catch (err) {
          console.debug(`SSE error parsing ${type}:`, err);
        }
      });
    });

    eventSource.onerror = (err) => {
      if (onError) onError(err);
    };

    return () => {
      eventSource.close();
    };
  },
};
