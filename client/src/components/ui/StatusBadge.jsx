// One badge for every kind of status (health, incident status, severity, deployment status).
const STYLES = {
  // health
  Operational: 'bg-success/15 text-success border-success/30',
  Degraded: 'bg-warning/15 text-warning border-warning/30',
  Down: 'bg-danger/15 text-danger border-danger/30',
  Maintenance: 'bg-primary/15 text-indigo-300 border-primary/30',
  // incident status
  Open: 'bg-danger/15 text-danger border-danger/30',
  Investigating: 'bg-warning/15 text-warning border-warning/30',
  Identified: 'bg-orange-500/15 text-orange-400 border-orange-500/30',
  Monitoring: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
  Resolved: 'bg-success/15 text-success border-success/30',
  Closed: 'bg-slate-500/15 text-slate-400 border-slate-500/30',
  // severity
  'SEV-1': 'bg-danger/15 text-danger border-danger/30',
  'SEV-2': 'bg-orange-500/15 text-orange-400 border-orange-500/30',
  'SEV-3': 'bg-warning/15 text-warning border-warning/30',
  'SEV-4': 'bg-slate-500/15 text-slate-300 border-slate-500/30',
  // deployment
  Pending: 'bg-slate-500/15 text-slate-300 border-slate-500/30',
  Running: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
  Successful: 'bg-success/15 text-success border-success/30',
  Failed: 'bg-danger/15 text-danger border-danger/30',
  'Rolled Back': 'bg-warning/15 text-warning border-warning/30',
};

export default function StatusBadge({ value, dot = false }) {
  if (!value) return null;
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium ${STYLES[value] || STYLES.Closed}`}>
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" />}
      {value}
    </span>
  );
}
