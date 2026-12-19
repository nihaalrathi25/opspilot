import { Link } from 'react-router-dom';
import { CheckCircle2, AlertTriangle, XCircle, Wrench } from 'lucide-react';
import StatusBadge from '../components/ui/StatusBadge';
import ErrorState from '../components/ui/ErrorState';
import LoadingSkeleton from '../components/ui/LoadingSkeleton';
import useFetch from '../hooks/useFetch';
import { publicApi } from '../services/api';
import { formatDateTime } from '../utils/format';

const BANNER = {
  operational: { cls: 'border-success/40 bg-success/10 text-success', icon: CheckCircle2 },
  partial_outage: { cls: 'border-warning/40 bg-warning/10 text-warning', icon: AlertTriangle },
  major_outage: { cls: 'border-danger/40 bg-danger/10 text-danger', icon: XCircle },
  maintenance: { cls: 'border-primary/40 bg-primary/10 text-indigo-300', icon: Wrench },
};

// PUBLIC page: no login. It only calls /api/public/status, which returns an allow-listed set of fields.
export default function StatusPage() {
  const { data, loading, error, reload } = useFetch(() => publicApi.status(), [], { pollMs: 30000 });
  const s = data?.data;
  const banner = s && BANNER[s.overall.code];

  return (
    <div className="mx-auto min-h-full max-w-3xl px-4 py-10">
      <header className="mb-8 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary font-bold">O</div>
          <span className="text-lg font-semibold">OpsPilot Status</span>
        </div>
        <Link to="/login" className="text-sm text-muted hover:text-ink">Team login</Link>
      </header>

      {error ? <ErrorState message={error} onRetry={reload} /> : loading && !s ? <LoadingSkeleton rows={5} /> : (
        <>
          <div className={`flex items-center gap-3 rounded-xl border p-5 ${banner.cls}`}>
            <banner.icon size={26} />
            <div>
              <p className="text-lg font-semibold">{s.overall.label}</p>
              <p className="text-xs opacity-80">Updated {formatDateTime(s.updatedAt)}</p>
            </div>
          </div>
          <p className="mt-2 text-xs text-muted">{s.notice}</p>

          <section className="mt-8">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted">Services</h2>
            {s.services.length === 0 ? <p className="text-sm text-muted">No public services.</p> : (
              <div className="card divide-y divide-line">
                {s.services.map((svc) => (
                  <div key={svc.id} className="flex items-center justify-between gap-3 p-4">
                    <div className="min-w-0">
                      <p className="text-sm font-medium">{svc.name} <span className="text-xs font-normal text-muted">{svc.environment}</span></p>
                      {svc.description && <p className="truncate text-xs text-muted">{svc.description}</p>}
                    </div>
                    <StatusBadge value={svc.status} dot />
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="mt-8">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted">Active incidents</h2>
            {s.activeIncidents.length === 0 ? <p className="text-sm text-muted">No active incidents.</p> : (
              <div className="space-y-2">
                {s.activeIncidents.map((i) => (
                  <div key={i.id} className="card p-4">
                    <div className="flex flex-wrap items-center gap-2"><p className="text-sm font-medium">{i.title}</p><StatusBadge value={i.status} /></div>
                    <p className="mt-1 text-xs text-muted">{i.serviceName} · started {formatDateTime(i.createdAt)}</p>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="mt-8">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted">Scheduled maintenance</h2>
            {s.maintenance.length === 0 ? <p className="text-sm text-muted">No maintenance scheduled.</p> : (
              <div className="space-y-2">
                {s.maintenance.map((m) => (
                  <div key={m.id} className="card p-4">
                    <p className="text-sm font-medium">{m.title}</p>
                    {m.description && <p className="mt-0.5 text-xs text-muted">{m.description}</p>}
                    <p className="mt-1 text-xs text-muted">{formatDateTime(m.startsAt)} to {formatDateTime(m.endsAt)}{m.services.length ? ` · ${m.services.join(', ')}` : ''}</p>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="mt-8">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted">Recently resolved (30 days)</h2>
            {s.recentlyResolvedIncidents.length === 0 ? <p className="text-sm text-muted">Nothing resolved recently.</p> : (
              <div className="card divide-y divide-line">
                {s.recentlyResolvedIncidents.map((i) => (
                  <div key={i.id} className="flex items-center justify-between gap-3 p-4">
                    <div><p className="text-sm">{i.title}</p><p className="text-xs text-muted">{i.serviceName} · resolved {formatDateTime(i.resolvedAt)}</p></div>
                    <StatusBadge value={i.status} />
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
