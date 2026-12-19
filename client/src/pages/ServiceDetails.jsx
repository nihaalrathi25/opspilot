import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Edit3, ExternalLink, Plus, Rocket, Trash2 } from 'lucide-react';
import PageHeader, { SimulatedTag } from '../components/ui/PageHeader';
import StatusBadge from '../components/ui/StatusBadge';
import MetricCard from '../components/ui/MetricCard';
import ConfirmationDialog from '../components/ui/ConfirmationDialog';
import ErrorState from '../components/ui/ErrorState';
import LoadingSkeleton from '../components/ui/LoadingSkeleton';
import IncidentTable from '../components/domain/IncidentTable';
import DeploymentTable from '../components/domain/DeploymentTable';
import ServiceForm from '../components/domain/ServiceForm';
import IncidentForm from '../components/domain/IncidentForm';
import DeploymentForm from '../components/domain/DeploymentForm';
import useFetch from '../hooks/useFetch';
import { useAuth } from '../context/AuthContext';
import { errorMessage, servicesApi } from '../services/api';
import { HEALTH, formatDateTime, timeAgo } from '../utils/format';

export default function ServiceDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { isAdmin, canWrite, user } = useAuth();
  const { data, loading, error, reload } = useFetch(() => servicesApi.get(id), [id], { pollMs: 15000 });
  const [modal, setModal] = useState(null); // 'edit' | 'incident' | 'deploy' | 'delete'

  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (loading && !data) return <LoadingSkeleton rows={5} />;
  const { service: s, incidents, deployments } = data.data;
  // Admins manage everything; engineers only services they maintain. (Backend enforces this too.)
  const canManage = isAdmin || (user.role === 'engineer' && s.maintainers?.includes(user.id));

  const setHealth = async (status) => {
    try {
      await servicesApi.setHealth(s._id, status);
      toast.success(`Health set to ${status} (simulated)`);
      reload();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const remove = async () => {
    try {
      await servicesApi.remove(s._id);
      toast.success('Service archived');
      navigate('/services');
    } catch (err) {
      toast.error(errorMessage(err));
      setModal(null);
    }
  };

  return (
    <div>
      <PageHeader
        title={s.name}
        subtitle={`${s.environment}${s.owner ? ` · ${s.owner}` : ''}`}
        actions={
          <>
            <StatusBadge value={s.healthStatus} dot />
            <SimulatedTag />
            {canManage && <button className="btn-secondary" onClick={() => setModal('edit')}><Edit3 size={15} /> Edit</button>}
            {isAdmin && <button className="btn-secondary text-danger" onClick={() => setModal('delete')}><Trash2 size={15} /> Delete</button>}
          </>
        }
      />
      {s.description && <p className="-mt-3 mb-5 text-sm text-muted">{s.description}</p>}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <MetricCard label="CPU" value={`${s.cpuUsage}%`} tone={s.cpuUsage >= 85 ? 'warning' : 'default'} />
        <MetricCard label="Memory" value={`${s.memoryUsage}%`} tone={s.memoryUsage >= 90 ? 'warning' : 'default'} />
        <MetricCard label="Response time" value={`${s.responseTime} ms`} />
        <MetricCard label="Last check" value={timeAgo(s.lastHealthCheck)} hint={`Every ${s.healthCheckInterval}s`} />
      </div>

      <div className="card mt-4 grid gap-3 p-4 text-sm sm:grid-cols-3">
        <div><p className="label">Service URL</p>{s.serviceUrl ? <a className="inline-flex items-center gap-1 text-indigo-300 hover:underline" href={s.serviceUrl} target="_blank" rel="noreferrer">{s.serviceUrl} <ExternalLink size={12} /></a> : '-'}</div>
        <div><p className="label">Created</p>{formatDateTime(s.createdAt)}</div>
        <div><p className="label">Updated</p>{formatDateTime(s.updatedAt)}</div>
      </div>

      {canManage && (
        <div className="card mt-4 flex flex-wrap items-center gap-2 p-4">
          <p className="mr-auto text-sm font-medium">Set health manually <span className="text-xs font-normal text-muted">(simulation override)</span></p>
          {HEALTH.map((h) => (
            <button key={h} className="btn-secondary px-3 py-1 text-xs" disabled={s.healthStatus === h} onClick={() => setHealth(h)}>{h}</button>
          ))}
        </div>
      )}

      <section className="card mt-6 p-4">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-sm font-semibold">Incidents</h2>
          {canWrite && <button className="btn-secondary px-2.5 py-1 text-xs" onClick={() => setModal('incident')}><Plus size={14} /> Incident</button>}
        </div>
        <IncidentTable incidents={incidents} showService={false} />
      </section>

      <section className="card mt-4 p-4">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-sm font-semibold">Deployment history</h2>
          {canWrite && <button className="btn-secondary px-2.5 py-1 text-xs" onClick={() => setModal('deploy')}><Rocket size={14} /> Deploy</button>}
        </div>
        <DeploymentTable deployments={deployments} showService={false} />
      </section>

      <ServiceForm open={modal === 'edit'} service={s} onClose={() => setModal(null)} onSaved={() => { setModal(null); reload(); }} />
      <IncidentForm open={modal === 'incident'} defaultService={s._id} onClose={() => setModal(null)} onSaved={(i) => navigate(`/incidents/${i._id}`)} />
      <DeploymentForm open={modal === 'deploy'} defaultService={s._id} onClose={() => setModal(null)} onSaved={(d) => navigate(`/deployments/${d._id}`)} />
      <ConfirmationDialog
        open={modal === 'delete'}
        title="Archive this service?"
        message="The service is hidden from lists and the public status page, but its incident and deployment history is kept. This is blocked while it has active incidents or running deployments."
        confirmLabel="Archive service"
        onConfirm={remove}
        onClose={() => setModal(null)}
      />
    </div>
  );
}
