import { Link } from 'react-router-dom';
import StatusBadge from '../ui/StatusBadge';
import { timeAgo } from '../../utils/format';

function Meter({ label, value, unit = '%', warnAt = 85 }) {
  const pctWidth = unit === '%' ? Math.min(100, value) : Math.min(100, (value / 2000) * 100);
  const color = value >= warnAt && unit === '%' ? 'bg-warning' : 'bg-primary';
  return (
    <div>
      <div className="flex justify-between text-[11px] text-muted">
        <span>{label}</span>
        <span className="text-ink">
          {value}
          {unit}
        </span>
      </div>
      <div className="mt-1 h-1.5 rounded-full bg-line">
        <div className={`h-1.5 rounded-full ${color}`} style={{ width: `${pctWidth}%` }} />
      </div>
    </div>
  );
}

export default function ServiceCard({ service }) {
  return (
    <Link to={`/services/${service._id}`} className="card block p-4 transition-colors hover:border-primary/60">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold">{service.name}</h3>
          <p className="text-xs text-muted">{service.environment}</p>
        </div>
        <StatusBadge value={service.healthStatus} dot />
      </div>
      <p className="mt-2 line-clamp-2 min-h-[2rem] text-xs text-muted">{service.description || 'No description'}</p>
      <div className="mt-3 space-y-2">
        <Meter label="CPU" value={service.cpuUsage} />
        <Meter label="Memory" value={service.memoryUsage} />
        <Meter label="Response time" value={service.responseTime} unit=" ms" />
      </div>
      <div className="mt-3 flex items-center justify-between border-t border-line pt-3 text-[11px] text-muted">
        <span>Checked {timeAgo(service.lastHealthCheck)}</span>
        <span className={service.activeIncidentCount ? 'font-medium text-danger' : ''}>
          {service.activeIncidentCount || 0} active incident{service.activeIncidentCount === 1 ? '' : 's'}
        </span>
      </div>
    </Link>
  );
}
