import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Plus, Search } from 'lucide-react';
import PageHeader, { SimulatedTag } from '../components/ui/PageHeader';
import ServiceCard from '../components/domain/ServiceCard';
import ServiceForm from '../components/domain/ServiceForm';
import LoadingSkeleton from '../components/ui/LoadingSkeleton';
import ErrorState from '../components/ui/ErrorState';
import EmptyState from '../components/ui/EmptyState';
import Pagination from '../components/ui/Pagination';
import useFetch from '../hooks/useFetch';
import useDebounce from '../hooks/useDebounce';
import { useAuth } from '../context/AuthContext';
import { useEnvironment } from '../context/EnvContext';
import { servicesApi } from '../services/api';
import { ENVIRONMENTS } from '../utils/format';

export default function Services() {
  const { canWrite } = useAuth();
  const { environment: globalEnv } = useEnvironment();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [env, setEnv] = useState(globalEnv);
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(params.get('new') === '1');
  const debounced = useDebounce(search);

  useEffect(() => setEnv(globalEnv), [globalEnv]); // follow the top-bar environment selector
  useEffect(() => setPage(1), [debounced, env]);

  const { data, loading, error, reload } = useFetch(
    () => servicesApi.list({ page, limit: 12, search: debounced || undefined, environment: env || undefined }),
    [page, debounced, env]
  );

  const closeForm = () => {
    setCreating(false);
    if (params.get('new')) setParams({});
  };

  return (
    <div>
      <PageHeader
        title="Service registry"
        subtitle="All registered services and their simulated health."
        actions={<><SimulatedTag />{canWrite && <button className="btn-primary" onClick={() => setCreating(true)}><Plus size={16} /> Register service</button>}</>}
      />
      <div className="mb-4 flex flex-wrap gap-3">
        <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
          <Search size={15} className="absolute left-3 top-2.5 text-muted" />
          <input className="input pl-9" placeholder="Search by name..." value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search services" />
        </div>
        <select className="input w-auto" value={env} onChange={(e) => setEnv(e.target.value)} aria-label="Environment filter">
          <option value="">All environments</option>
          {ENVIRONMENTS.map((e) => <option key={e}>{e}</option>)}
        </select>
      </div>

      {error ? <ErrorState message={error} onRetry={reload} /> : loading && !data ? <LoadingSkeleton cards rows={6} /> : !data.data.services.length ? (
        <EmptyState title="No services found" description="Adjust the filters or register a new service." />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {data.data.services.map((s) => <ServiceCard key={s._id} service={s} />)}
          </div>
          <Pagination pagination={data.pagination} onPage={setPage} />
        </>
      )}

      <ServiceForm open={creating} onClose={closeForm} onSaved={(s) => { closeForm(); navigate(`/services/${s._id}`); }} />
    </div>
  );
}
