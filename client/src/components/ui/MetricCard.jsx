export default function MetricCard({ label, value, hint, icon: Icon, tone = 'default' }) {
  const tones = { default: 'text-ink', success: 'text-success', warning: 'text-warning', danger: 'text-danger' };
  return (
    <div className="card p-4">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium uppercase tracking-wide text-muted">{label}</p>
        {Icon && <Icon size={16} className="text-muted" />}
      </div>
      <p className={`mt-2 text-2xl font-semibold ${tones[tone]}`}>{value}</p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}
