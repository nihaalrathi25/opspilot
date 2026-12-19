import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ListChecks, Plus, Search } from 'lucide-react';
import PageHeader from '../components/ui/PageHeader';
import StatusBadge from '../components/ui/StatusBadge';
import RunbookForm from '../components/domain/RunbookForm';
import LoadingSkeleton from '../components/ui/LoadingSkeleton';
import ErrorState from '../components/ui/ErrorState';
import EmptyState from '../components/ui/EmptyState';
import Pagination from '../components/ui/Pagination';
import useFetch from '../hooks/useFetch';
import useDebounce from '../hooks/useDebounce';
import { useAuth } from '../context/AuthContext';
import { runbooksApi } from '../services/api';

export default function Runbooks() {
  const { canWrite } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(params.get('new') === '1');
  const debounced = useDebounce(search);
  useEffect(() => setPage(1), [debounced]);

  const { data, loading, error, reload } = useFetch(() => runbooksApi.list({ page, limit: 12, search: debounced || undefined }), [page, debounced]);

  const closeForm = () => {
    setCreating(false);
    if (params.get('new')) setParams({});
  };

  return (
    <div>
      <PageHeader
        title="Runbooks"
        subtitle="Documented procedures for troubleshooting recurring operational issues."
        actions={canWrite && <button className="btn-primary" onClick={() => setCreating(true)}><Plus size={16} /> Create runbook</button>}
      />
      <div className="relative mb-4 max-w-xs">
        <Search size={15} className="absolute left-3 top-2.5 text-muted" />
        <input className="input pl-9" placeholder="Search by title..." value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search runbooks" />
      </div>

      {error ? <ErrorState message={error} onRetry={reload} /> : loading && !data ? <LoadingSkeleton cards rows={6} /> : !data.data.runbooks.length ? (
        <EmptyState title="No runbooks found" description="Create a runbook so engineers have a documented procedure to follow." />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {data.data.runbooks.map((r) => (
              <Link key={r._id} to={`/runbooks/${r._id}`} className="card block p-4 transition-colors hover:border-primary/60">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-semibold">{r.title}</h3>
                  <StatusBadge value={r.severity} />
                </div>
                <p className="mt-2 line-clamp-2 min-h-[2rem] text-xs text-muted">{r.description || 'No description'}</p>
                <div className="mt-3 flex items-center justify-between border-t border-line pt-3 text-xs text-muted">
                  <span>{r.category}{r.service ? ` · ${r.service.name}` : ''}</span>
                  <span className="flex items-center gap-1"><ListChecks size={13} /> {r.steps.length} steps</span>
                </div>
              </Link>
            ))}
          </div>
          <Pagination pagination={data.pagination} onPage={setPage} />
        </>
      )}
      <RunbookForm open={creating} onClose={closeForm} onSaved={(r) => { closeForm(); navigate(`/runbooks/${r._id}`); }} />
    </div>
  );
}
