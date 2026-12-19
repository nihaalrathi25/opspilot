import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Plus } from 'lucide-react';
import PageHeader, { SimulatedTag } from '../components/ui/PageHeader';
import DeploymentTable from '../components/domain/DeploymentTable';
import DeploymentForm from '../components/domain/DeploymentForm';
import LoadingSkeleton from '../components/ui/LoadingSkeleton';
import ErrorState from '../components/ui/ErrorState';
import Pagination from '../components/ui/Pagination';
import useFetch from '../hooks/useFetch';
import { useAuth } from '../context/AuthContext';
import { useEnvironment } from '../context/EnvContext';
import { deploymentsApi } from '../services/api';
import { DEPLOYMENT_STATUSES, ENVIRONMENTS } from '../utils/format';

export default function Deployments() {
  const { canWrite } = useAuth();
  const { environment: globalEnv } = useEnvironment();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [env, setEnv] = useState(globalEnv);
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(params.get('new') === '1');

  useEffect(() => setEnv(globalEnv), [globalEnv]);
  useEffect(() => setPage(1), [env, status]);

  // Polls so a deployment visibly moves Pending -> Running -> Successful/Failed (done by the backend worker).
  const { data, loading, error, reload } = useFetch(
    () => deploymentsApi.list({ page, limit: 10, environment: env || undefined, status: status || undefined }),
    [page, env, status],
    { pollMs: 4000 }
  );

  const closeForm = () => {
    setCreating(false);
    if (params.get('new')) setParams({});
  };

  return (
    <div>
      <PageHeader
        title="Deployments"
        subtitle="Deployment history. Deployments are simulated records; no real code is deployed."
        actions={<><SimulatedTag />{canWrite && <button className="btn-primary" onClick={() => setCreating(true)}><Plus size={16} /> New deployment</button>}</>}
      />
      <div className="mb-4 flex flex-wrap gap-3">
        <select className="input w-auto" value={env} onChange={(e) => setEnv(e.target.value)} aria-label="Environment filter">
          <option value="">All environments</option>
          {ENVIRONMENTS.map((e) => <option key={e}>{e}</option>)}
        </select>
        <select className="input w-auto" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status filter">
          <option value="">All statuses</option>
          {DEPLOYMENT_STATUSES.map((s) => <option key={s}>{s}</option>)}
        </select>
      </div>
      <div className="card p-2">
        {error ? <ErrorState message={error} onRetry={reload} /> : loading && !data ? <div className="p-2"><LoadingSkeleton rows={5} /></div> : <DeploymentTable deployments={data.data.deployments} />}
      </div>
      {data && <Pagination pagination={data.pagination} onPage={setPage} />}

      <DeploymentForm open={creating} onClose={closeForm} onSaved={(d) => { closeForm(); navigate(`/deployments/${d._id}`); }} />
    </div>
  );
}
