import axios from 'axios';

// One Axios instance for the whole app.
//  - baseURL: '/api' in dev (Vite proxy), or VITE_API_URL in production.
//  - request interceptor: adds "Authorization: Bearer <token>" to every call.
//  - response interceptor: a 401 means the token is missing/expired, so log the user out.
const TOKEN_KEY = 'opspilot_token';

const api = axios.create({ baseURL: import.meta.env.VITE_API_URL || '/api' });

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

api.interceptors.request.use((config) => {
  const token = tokenStore.get();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    const isLogin = err.config?.url?.includes('/auth/login');
    if (err.response?.status === 401 && !isLogin && tokenStore.get()) {
      tokenStore.clear();
      window.dispatchEvent(new Event('opspilot:logout'));
    }
    return Promise.reject(err);
  }
);

// Pull a readable message out of any error.
export const errorMessage = (err) =>
  err?.response?.data?.message || (err?.request ? 'Cannot reach the server. Is the API running?' : err?.message) || 'Something went wrong';

const d = (res) => res.data; // unwrap Axios -> our { success, data, pagination } body

export const authApi = {
  login: (body) => api.post('/auth/login', body).then(d),
  register: (body) => api.post('/auth/register', body).then(d),
  me: () => api.get('/auth/me').then(d),
  updateMe: (body) => api.put('/auth/me', body).then(d),
};
export const usersApi = {
  list: (params) => api.get('/users', { params }).then(d),
  setRole: (id, role) => api.patch(`/users/${id}/role`, { role }).then(d),
};
export const dashboardApi = {
  overview: (params) => api.get('/dashboard/overview', { params }).then(d),
  serviceHealth: (params) => api.get('/dashboard/service-health', { params }).then(d),
  recentIncidents: () => api.get('/dashboard/recent-incidents').then(d),
  deploymentSummary: () => api.get('/dashboard/deployment-summary').then(d),
  responseTrend: () => api.get('/dashboard/response-trend').then(d),
};
export const servicesApi = {
  list: (params) => api.get('/services', { params }).then(d),
  get: (id) => api.get(`/services/${id}`).then(d),
  create: (body) => api.post('/services', body).then(d),
  update: (id, body) => api.put(`/services/${id}`, body).then(d),
  remove: (id) => api.delete(`/services/${id}`).then(d),
  setHealth: (id, healthStatus) => api.patch(`/services/${id}/health`, { healthStatus }).then(d),
};
export const incidentsApi = {
  list: (params) => api.get('/incidents', { params }).then(d),
  get: (id) => api.get(`/incidents/${id}`).then(d),
  create: (body) => api.post('/incidents', body).then(d),
  update: (id, body) => api.put(`/incidents/${id}`, body).then(d),
  setStatus: (id, body) => api.patch(`/incidents/${id}/status`, body).then(d),
  assign: (id, assignedTo) => api.patch(`/incidents/${id}/assign`, { assignedTo }).then(d),
  addEvent: (id, body) => api.post(`/incidents/${id}/events`, body).then(d),
  attachRunbook: (id, runbookId) => api.post(`/incidents/${id}/runbooks`, { runbookId }).then(d),
  toggleStep: (id, runbookId, stepId, completed) =>
    api.patch(`/incidents/${id}/runbooks/${runbookId}/steps/${stepId}`, { completed }).then(d),
};
export const deploymentsApi = {
  list: (params) => api.get('/deployments', { params }).then(d),
  get: (id) => api.get(`/deployments/${id}`).then(d),
  create: (body) => api.post('/deployments', body).then(d),
  setStatus: (id, status) => api.patch(`/deployments/${id}/status`, { status }).then(d),
  rollback: (id) => api.post(`/deployments/${id}/rollback`).then(d),
  createIncident: (id) => api.post(`/deployments/${id}/incident`).then(d),
};
export const runbooksApi = {
  list: (params) => api.get('/runbooks', { params }).then(d),
  get: (id) => api.get(`/runbooks/${id}`).then(d),
  create: (body) => api.post('/runbooks', body).then(d),
  update: (id, body) => api.put(`/runbooks/${id}`, body).then(d),
  remove: (id) => api.delete(`/runbooks/${id}`).then(d),
};
export const analyticsApi = {
  incidents: () => api.get('/analytics/incidents').then(d),
  deployments: () => api.get('/analytics/deployments').then(d),
  availability: (params) => api.get('/analytics/availability', { params }).then(d),
  overview: () => api.get('/analytics/overview').then(d),
};
export const simulationApi = {
  status: () => api.get('/simulation/status').then(d),
  failure: (serviceId, scenario) => api.post('/simulation/failure', { serviceId, scenario }).then(d),
  recovery: (serviceId) => api.post('/simulation/recovery', { serviceId }).then(d),
  deployment: (body) => api.post('/simulation/deployment', body).then(d),
  tick: () => api.post('/simulation/tick').then(d),
};
export const maintenanceApi = {
  list: () => api.get('/maintenance').then(d),
  create: (body) => api.post('/maintenance', body).then(d),
  remove: (id) => api.delete(`/maintenance/${id}`).then(d),
};
export const publicApi = {
  status: () => api.get('/public/status').then(d),
};

export default api;
