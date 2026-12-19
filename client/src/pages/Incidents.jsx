import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Plus, Search } from 'lucide-react';
import PageHeader from '../components/ui/PageHeader';
import IncidentTable from '../components/domain/IncidentTable';
import IncidentForm from '../components/domain/IncidentForm';
import LoadingSkeleton from '../components/ui/LoadingSkeleton';
import ErrorState from '../components/ui/ErrorState';
import Pagination from '../components/ui/Pagination';
import useFetch from '../hooks/useFetch';
import useDebounce from '../hooks/useDebounce';
import { useAuth } from '../context/AuthContext';
import { incidentsApi } from '../services/api';
import { INCIDENT_STATUSES, SEVERITIES, SEVERITY_LABELS } from '../utils/format';

export default function Incidents() {
  const { canWrite } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get('search') || '');
  const [status, setStatus] = useState('');
  const [severity, setSeverity] = useState('');
  const [activeOnly, setActiveOnly] = useState(params.get('active') === 'true');
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(params.get('new') === '1');
  const debounced = useDebounce(search);

  // The top-bar search and bell link arrive as URL params; keep the filters in sync with them.
  useEffect(() => {
    setSearch(params.get('search') || '');
    setActiveOnly(params.get('active') === 'true');
  }, [params]);
  useEffect(() => setPage(1), [debounced, status, severity, activeOnly]);

  const { data, loading, error, reload } = useFetch(
    () => incidentsApi.list({ page, limit: 10, search: debounced || undefined, status: status || undefined, severity: severity || undefined, active: activeOnly ? 'true' : undefined }),
    [page, debounced, status, severity, activeOnly],
    { pollMs: 20000 }
  );

  const closeForm = () => {
    setCreating(false);
    if (params.get('new')) setParams({});
  };

  return (
    <div>
      <PageHeader
        title="Incidents"
        subtitle="Track, investigate and resolve operational incidents."
        actions={canWrite && <button className="btn-primary" onClick={() => setCreating(true)}><Plus size={16} /> Create incident</button>}
      />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
          <Search size={15} className="absolute left-3 top-2.5 text-muted" />
          <input className="input pl-9" placeholder="Search incidents..." value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search incidents" />
        </div>
        <select className="input w-auto" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status filter">
          <option value="">All statuses</option>
          {INCIDENT_STATUSES.map((s) => <option key={s}>{s}</option>)}
        </select>
        <select className="input w-auto" value={severity} onChange={(e) => setSeverity(e.target.value)} aria-label="Severity filter">
          <option value="">All severities</option>
          {SEVERITIES.map((s) => <option key={s} value={s}>{s} - {SEVERITY_LABELS[s]}</option>)}
        </select>
        <label className="flex items-center gap-2 text-sm text-muted">
          <input type="checkbox" checked={activeOnly} onChange={(e) => setActiveOnly(e.target.checked)} /> Active only
        </label>
      </div>

      <div className="card p-2">
        {error ? <ErrorState message={error} onRetry={reload} /> : loading && !data ? <div className="p-2"><LoadingSkeleton rows={5} /></div> : <IncidentTable incidents={data.data.incidents} />}
      </div>
      {data && <Pagination pagination={data.pagination} onPage={setPage} />}

      <IncidentForm open={creating} onClose={closeForm} onSaved={(i) => { closeForm(); navigate(`/incidents/${i._id}`); }} />
    </div>
  );
}
