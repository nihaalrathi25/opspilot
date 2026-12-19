import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Edit3, Trash2 } from 'lucide-react';
import PageHeader from '../components/ui/PageHeader';
import StatusBadge from '../components/ui/StatusBadge';
import ConfirmationDialog from '../components/ui/ConfirmationDialog';
import ErrorState from '../components/ui/ErrorState';
import LoadingSkeleton from '../components/ui/LoadingSkeleton';
import RunbookForm from '../components/domain/RunbookForm';
import useFetch from '../hooks/useFetch';
import { useAuth } from '../context/AuthContext';
import { errorMessage, runbooksApi } from '../services/api';
import { formatDateTime } from '../utils/format';

export default function RunbookDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, isAdmin, canWrite } = useAuth();
  const { data, loading, error, reload } = useFetch(() => runbooksApi.get(id), [id]);
  const [modal, setModal] = useState(null);

  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (loading && !data) return <LoadingSkeleton rows={5} />;
  const rb = data.data.runbook;
  const canEdit = canWrite && (isAdmin || rb.createdBy?._id === user.id);

  const remove = async () => {
    try {
      await runbooksApi.remove(id);
      toast.success('Runbook deleted');
      navigate('/runbooks');
    } catch (err) {
      toast.error(errorMessage(err));
      setModal(null);
    }
  };

  return (
    <div>
      <PageHeader
        title={rb.title}
        subtitle={`${rb.category}${rb.service ? ` · ${rb.service.name}` : ' · General'} · by ${rb.createdBy?.name || 'unknown'} · updated ${formatDateTime(rb.updatedAt)}`}
        actions={
          <>
            <StatusBadge value={rb.severity} />
            {canEdit && <button className="btn-secondary" onClick={() => setModal('edit')}><Edit3 size={15} /> Edit</button>}
            {canEdit && <button className="btn-secondary text-danger" onClick={() => setModal('delete')}><Trash2 size={15} /> Delete</button>}
          </>
        }
      />
      {rb.description && <p className="-mt-3 mb-5 text-sm text-muted">{rb.description}</p>}
      <section className="card p-4">
        <h2 className="mb-3 text-sm font-semibold">Troubleshooting steps</h2>
        <ol className="space-y-3">
          {rb.steps.map((s) => (
            <li key={s._id} className="flex gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/20 text-xs font-semibold text-indigo-200">{s.order}</span>
              <div>
                <p className="text-sm font-medium">{s.title}</p>
                {s.instruction && <p className="mt-0.5 text-sm text-muted">{s.instruction}</p>}
              </div>
            </li>
          ))}
        </ol>
        <p className="mt-5 border-t border-line pt-3 text-xs text-muted">To track progress on these steps, attach this runbook to an incident.</p>
      </section>
      <RunbookForm open={modal === 'edit'} runbook={rb} onClose={() => setModal(null)} onSaved={() => { setModal(null); reload(); }} />
      <ConfirmationDialog open={modal === 'delete'} title="Delete runbook?" message="This permanently deletes the runbook." confirmLabel="Delete runbook" onConfirm={remove} onClose={() => setModal(null)} />
    </div>
  );
}
