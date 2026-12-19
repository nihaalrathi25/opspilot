export const ENVIRONMENTS = ['Development', 'Staging', 'Production'];
export const HEALTH = ['Operational', 'Degraded', 'Down', 'Maintenance'];
export const SEVERITIES = ['SEV-1', 'SEV-2', 'SEV-3', 'SEV-4'];
export const SEVERITY_LABELS = { 'SEV-1': 'Critical', 'SEV-2': 'High', 'SEV-3': 'Medium', 'SEV-4': 'Low' };
export const INCIDENT_STATUSES = ['Open', 'Investigating', 'Identified', 'Monitoring', 'Resolved', 'Closed'];
export const DEPLOYMENT_STATUSES = ['Pending', 'Running', 'Successful', 'Failed', 'Rolled Back'];
export const SCENARIOS = [
  { value: 'down', label: 'Service down' },
  { value: 'high-cpu', label: 'High CPU' },
  { value: 'high-memory', label: 'High memory' },
  { value: 'slow-response', label: 'Slow responses' },
];

// Which statuses an incident may move to next (mirrors the backend rules).
export function nextIncidentStatuses(current) {
  if (current === 'Closed') return [];
  if (current === 'Resolved') return ['Investigating', 'Closed'];
  return INCIDENT_STATUSES.slice(INCIDENT_STATUSES.indexOf(current) + 1);
}

export const formatDateTime = (d) =>
  d ? new Date(d).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-';
export const formatDate = (d) => (d ? new Date(d).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '-');

export function timeAgo(d) {
  if (!d) return '-';
  const s = Math.max(0, Math.floor((Date.now() - new Date(d).getTime()) / 1000));
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

export function formatDuration(minutes) {
  if (minutes === null || minutes === undefined) return '-';
  if (minutes < 60) return `${Math.round(minutes)} min`;
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return m ? `${h}h ${m}m` : `${h}h`;
}

export const pct = (v, digits = 1) => (v === null || v === undefined ? 'No data' : `${Number(v).toFixed(digits)}%`);

// Colour tokens shared by charts and badges.
export const HEALTH_COLORS = { Operational: '#10B981', Degraded: '#F59E0B', Down: '#EF4444', Maintenance: '#6366F1' };
export const SEVERITY_COLORS = { 'SEV-1': '#EF4444', 'SEV-2': '#F97316', 'SEV-3': '#F59E0B', 'SEV-4': '#94A3B8' };
