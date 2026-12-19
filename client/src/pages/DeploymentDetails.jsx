import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { RotateCcw, ShieldAlert } from 'lucide-react';
import PageHeader, { SimulatedTag } from '../components/ui/PageHeader';
import StatusBadge from '../components/ui/StatusBadge';
import ConfirmationDialog from '../components/ui/ConfirmationDialog';
import ErrorState from '../components/ui/ErrorState';
import LoadingSkeleton from '../components/ui/LoadingSkeleton';
import useFetch from '../hooks/useFetch';
import { useAuth } from '../context/AuthContext';
import { deploymentsApi, errorMessage } from '../services/api';
import { formatDateTime } from '../utils/format';

const Row = ({ label, children }) => (
  <div><p className="label">{label}</p><div className="text-sm">{children || '-'}</div></div>
);

export default function DeploymentDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { canWrite } = useAuth();
  // Poll while the backend worker is still moving the deployment forward.
  const { data, loading, error, reload } = useFetch(() => deploymentsApi.get(id), [id], { pollMs: 3000 });
  const [confirmRollback, setConfirmRollback] = useState(false);

  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (loading && !data) return <LoadingSkeleton rows={5} />;
  const { deployment: d, previous, incidents } = data.data;

  const createIncident = async () => {
    try {
      const res = await deploymentsApi.createIncident(id);
      toast.success(res.message);
      navigate(`/incidents/${res.data.incident._id}`);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const rollback = async () => {
    try {
      await deploymentsApi.rollback(id);
      toast.success('Rollback recorded');
      setConfirmRollback(false);
      reload();
    } catch (err) {
      toast.error(errorMessage(err));
      setConfirmRollback(false);
    }
  };

  return (
    <div>
      <PageHeader
        title={`${d.service.name} v${d.version}`}
        subtitle={`${d.environment} · branch ${d.branch}${d.commitHash ? ` · ${d.commitHash}` : ''}`}
        actions={
          <>
            <StatusBadge value={d.status} dot /><SimulatedTag />
            {canWrite && d.status === 'Failed' && (
              <>
                <button className="btn-secondary" onClick={createIncident}><ShieldAlert size={15} /> Create incident</button>
                <button className="btn-danger" onClick={() => setConfirmRollback(true)}><RotateCcw size={15} /> Record rollback</button>
              </>
            )}
            {canWrite && d.status === 'Rolled Back' && incidents.length === 0 && (
              <button className="btn-secondary" onClick={createIncident}><ShieldAlert size={15} /> Create incident</button>
            )}
          </>
        }
      />
      {['Pending', 'Running'].includes(d.status) && <p className="mb-4 rounded-lg border border-sky-500/30 bg-sky-500/10 p-3 text-sm text-sky-300">This simulated deployment is being advanced by the backend. The page refreshes automatically.</p>}
      {d.status === 'Failed' && <p className="mb-4 rounded-lg border border-danger/30 bg-danger/10 p-3 text-sm text-red-300">{d.failureReason}</p>}

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="card p-4 lg:col-span-2">
          <h2 className="mb-3 text-sm font-semibold">Details</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <Row label="Service"><Link to={`/services/${d.service._id}`} className="text-indigo-300 hover:underline">{d.service.name}</Link></Row>
            <Row label="Triggered by">{d.triggeredBy?.name}</Row>
            <Row label="Started">{d.startedAt && formatDateTime(d.startedAt)}</Row>
            <Row label="Completed">{d.completedAt && formatDateTime(d.completedAt)}</Row>
            <Row label="Rolled back">{d.rolledBackAt && formatDateTime(d.rolledBackAt)}</Row>
            <Row label="Notes">{d.notes}</Row>
          </div>
          <h2 className="mb-3 mt-6 text-sm font-semibold">Deployment events</h2>
          <ol className="space-y-2">
            {d.events.map((e, i) => (
              <li key={i} className="flex gap-3 text-sm">
                <span className="w-28 shrink-0 text-xs text-muted">{formatDateTime(e.at)}</span>
                <span>{e.message}</span>
              </li>
            ))}
          </ol>
        </section>

        <aside className="space-y-4">
          <section className="card p-4">
            <h2 className="mb-2 text-sm font-semibold">Compared with previous release</h2>
            {previous ? (
              <div className="text-sm">
                <p><Link to={`/deployments/${previous._id}`} className="text-indigo-300 hover:underline">v{previous.version}</Link> <StatusBadge value={previous.status} /></p>
                <p className="mt-2 text-xs text-muted">{formatDateTime(previous.createdAt)} · branch {previous.branch}</p>
                <p className="mt-2 text-xs text-muted">Current: v{d.version} on {d.branch}</p>
              </div>
            ) : <p className="text-sm text-muted">No earlier deployment of this service.</p>}
          </section>
          <section className="card p-4">
            <h2 className="mb-2 text-sm font-semibold">Linked incidents</h2>
            {incidents.length === 0 ? <p className="text-sm text-muted">None.</p> : (
              <ul className="space-y-2">
                {incidents.map((i) => (
                  <li key={i._id} className="text-sm"><Link to={`/incidents/${i._id}`} className="hover:text-indigo-300">{i.title}</Link><div className="mt-1 flex gap-1.5"><StatusBadge value={i.severity} /><StatusBadge value={i.status} /></div></li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>

      <ConfirmationDialog
        open={confirmRollback}
        title="Record rollback?"
        message="This records that the failed deployment was rolled back. It is a simulated record only; no infrastructure is changed."
        confirmLabel="Record rollback"
        onConfirm={rollback}
        onClose={() => setConfirmRollback(false)}
      />
    </div>
  );
}
