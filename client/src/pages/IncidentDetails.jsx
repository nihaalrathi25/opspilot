import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { CheckSquare, Square, UserCheck } from 'lucide-react';
import PageHeader from '../components/ui/PageHeader';
import StatusBadge from '../components/ui/StatusBadge';
import Modal from '../components/ui/Modal';
import Field from '../components/ui/Field';
import ErrorState from '../components/ui/ErrorState';
import LoadingSkeleton from '../components/ui/LoadingSkeleton';
import ActivityTimeline from '../components/domain/ActivityTimeline';
import useFetch from '../hooks/useFetch';
import { useAuth } from '../context/AuthContext';
import { errorMessage, incidentsApi, runbooksApi, usersApi } from '../services/api';
import { SEVERITIES, formatDateTime, nextIncidentStatuses } from '../utils/format';

export default function IncidentDetails() {
  const { id } = useParams();
  const { user, isAdmin, canWrite } = useAuth();
  const { data, loading, error, reload } = useFetch(() => incidentsApi.get(id), [id], { pollMs: 15000 });
  const [note, setNote] = useState('');
  const [statusModal, setStatusModal] = useState(null); // target status while the modal is open
  const [statusForm, setStatusForm] = useState({ resolutionNotes: '', rootCause: '' });
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  // Engineers (for the assignee dropdown) and runbooks related to this incident's service.
  const people = useFetch(() => (canWrite ? usersApi.list() : Promise.resolve(null)), [canWrite]);
  const serviceId = data?.data?.incident?.service?._id;
  const suggestions = useFetch(() => (serviceId && canWrite ? runbooksApi.list({ relatedTo: serviceId, limit: 50 }) : Promise.resolve(null)), [serviceId, canWrite]);

  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (loading && !data) return <LoadingSkeleton rows={6} />;
  const { incident: inc, events } = data.data;
  const engineers = (people.data?.data?.users || []).filter((u) => u.role !== 'viewer');
  const attachedIds = inc.runbooks.map((r) => r.runbook?._id);
  const available = (suggestions.data?.data?.runbooks || []).filter((r) => !attachedIds.includes(r._id));
  const isActive = !['Resolved', 'Closed'].includes(inc.status);
  const mine = inc.assignedTo?._id === user.id;
  // The backend decides for real; this only hides buttons that would be rejected.
  const canAct = canWrite && (isAdmin || !inc.assignedTo || mine);

  // Run any API action, show a toast, then reload the incident (and its timeline) from MongoDB.
  const act = async (fn, success) => {
    setBusy(true);
    try {
      await fn();
      if (success) toast.success(success);
      await reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const addNote = async (e) => {
    e.preventDefault();
    if (!note.trim()) return;
    await act(() => incidentsApi.addEvent(id, { eventType: 'investigation_note', description: note.trim() }), 'Note added');
    setNote('');
  };

  const openStatus = (status) => {
    setFormError('');
    setStatusForm({ resolutionNotes: inc.resolutionNotes || '', rootCause: inc.rootCause || '' });
    if (status === 'Resolved') setStatusModal(status);
    else act(() => incidentsApi.setStatus(id, { status }), `Status changed to ${status}`);
  };

  const submitResolve = async (e) => {
    e.preventDefault();
    if (!statusForm.resolutionNotes.trim()) return setFormError('Resolution notes are required to resolve an incident');
    await act(() => incidentsApi.setStatus(id, { status: 'Resolved', ...statusForm }), 'Incident resolved');
    setStatusModal(null);
  };

  return (
    <div>
      <PageHeader
        title={inc.title}
        subtitle={`Created ${formatDateTime(inc.createdAt)}${inc.resolvedAt ? ` · Resolved ${formatDateTime(inc.resolvedAt)}` : ''} · source: ${inc.source}`}
        actions={<><StatusBadge value={inc.severity} /><StatusBadge value={inc.status} /></>}
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <section className="card p-4">
            <h2 className="mb-2 text-sm font-semibold">Details</h2>
            <p className="whitespace-pre-wrap text-sm text-muted">{inc.description || 'No description provided.'}</p>
            {(inc.rootCause || inc.resolutionNotes) && (
              <div className="mt-4 grid gap-3 border-t border-line pt-3 sm:grid-cols-2">
                <div><p className="label">Root cause</p><p className="text-sm">{inc.rootCause || '-'}</p></div>
                <div><p className="label">Resolution notes</p><p className="text-sm">{inc.resolutionNotes || '-'}</p></div>
              </div>
            )}
          </section>

          <section className="card p-4">
            <h2 className="mb-3 text-sm font-semibold">Runbooks</h2>
            {inc.runbooks.length === 0 && <p className="text-sm text-muted">No runbook attached yet.</p>}
            <div className="space-y-4">
              {inc.runbooks.map((p) => {
                const rb = p.runbook;
                if (!rb) return null;
                const done = new Set(p.completedSteps.map((s) => s.stepId));
                return (
                  <div key={rb._id} className="rounded-lg border border-line p-3">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <Link to={`/runbooks/${rb._id}`} className="text-sm font-medium hover:text-indigo-300">{rb.title}</Link>
                      <span className="text-xs text-muted">{done.size}/{rb.steps.length} steps done</span>
                    </div>
                    <ul className="space-y-1.5">
                      {rb.steps.map((s) => (
                        <li key={s._id}>
                          <button
                            className="flex w-full items-start gap-2 rounded p-1 text-left hover:bg-white/5 disabled:cursor-default"
                            disabled={!canAct || busy}
                            onClick={() => act(() => incidentsApi.toggleStep(id, rb._id, s._id, !done.has(s._id)))}
                          >
                            {done.has(s._id) ? <CheckSquare size={17} className="mt-0.5 shrink-0 text-success" /> : <Square size={17} className="mt-0.5 shrink-0 text-muted" />}
                            <span>
                              <span className={`text-sm ${done.has(s._id) ? 'text-muted line-through' : ''}`}>{s.order}. {s.title}</span>
                              {s.instruction && <span className="block text-xs text-muted">{s.instruction}</span>}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
            {canAct && available.length > 0 && (
              <div className="mt-3 flex gap-2">
                <select className="input" defaultValue="" onChange={(e) => e.target.value && act(() => incidentsApi.attachRunbook(id, e.target.value), 'Runbook attached')} aria-label="Attach runbook">
                  <option value="">Attach a runbook (suggested for this service)...</option>
                  {available.map((r) => <option key={r._id} value={r._id}>{r.title}</option>)}
                </select>
              </div>
            )}
          </section>

          <section className="card p-4">
            <h2 className="mb-4 text-sm font-semibold">Timeline</h2>
            <ActivityTimeline events={events} />
            {canAct && (
              <form onSubmit={addNote} className="mt-5 border-t border-line pt-4">
                <Field label="Add investigation note">
                  <textarea className="input" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What did you find or try?" />
                </Field>
                <div className="mt-2 flex justify-end"><button className="btn-primary" disabled={busy || !note.trim()}>Add note</button></div>
              </form>
            )}
          </section>
        </div>

        <aside className="space-y-4">
          <section className="card p-4">
            <h2 className="mb-3 text-sm font-semibold">Affected service</h2>
            <Link to={`/services/${inc.service._id}`} className="font-medium hover:text-indigo-300">{inc.service.name}</Link>
            <p className="mt-0.5 text-xs text-muted">{inc.service.environment}</p>
            <div className="mt-2"><StatusBadge value={inc.service.healthStatus} dot /></div>
            <p className="mt-2 text-xs text-muted">CPU {inc.service.cpuUsage}% · Mem {inc.service.memoryUsage}% · {inc.service.responseTime} ms (simulated)</p>
            {inc.deployment && <p className="mt-3 text-xs">Linked deployment: <Link to={`/deployments/${inc.deployment._id}`} className="text-indigo-300 hover:underline">v{inc.deployment.version} ({inc.deployment.status})</Link></p>}
          </section>

          <section className="card p-4">
            <h2 className="mb-3 text-sm font-semibold">Assignee</h2>
            <p className="text-sm">{inc.assignedTo ? inc.assignedTo.name : 'Unassigned'}</p>
            {canWrite && isActive && (
              <div className="mt-3 space-y-2">
                {!mine && (!inc.assignedTo || isAdmin) && (
                  <button className="btn-secondary w-full" disabled={busy} onClick={() => act(() => incidentsApi.assign(id, user.id), 'Assigned to you')}><UserCheck size={15} /> Assign to me</button>
                )}
                {isAdmin && (
                  <select className="input" value={inc.assignedTo?._id || ''} onChange={(e) => e.target.value && act(() => incidentsApi.assign(id, e.target.value), 'Incident assigned')} aria-label="Assign engineer">
                    <option value="">Assign to...</option>
                    {engineers.map((u) => <option key={u._id} value={u._id}>{u.name} ({u.role})</option>)}
                  </select>
                )}
              </div>
            )}
          </section>

          {canAct && (
            <section className="card p-4">
              <h2 className="mb-3 text-sm font-semibold">Update</h2>
              <Field label="Severity">
                <select className="input" value={inc.severity} disabled={busy} onChange={(e) => act(() => incidentsApi.update(id, { severity: e.target.value }), 'Severity updated')}>
                  {SEVERITIES.map((s) => <option key={s}>{s}</option>)}
                </select>
              </Field>
              <p className="label mt-4">Move to status</p>
              <div className="flex flex-wrap gap-2">
                {nextIncidentStatuses(inc.status).map((s) => (
                  <button key={s} className={s === 'Resolved' ? 'btn-primary px-3 py-1 text-xs' : 'btn-secondary px-3 py-1 text-xs'} disabled={busy} onClick={() => openStatus(s)}>{s}</button>
                ))}
                {nextIncidentStatuses(inc.status).length === 0 && <p className="text-xs text-muted">Closed incidents cannot change.</p>}
              </div>
            </section>
          )}
        </aside>
      </div>

      <Modal open={!!statusModal} onClose={() => setStatusModal(null)} title="Resolve incident">
        <form onSubmit={submitResolve} className="space-y-3" noValidate>
          <Field label="Root cause"><textarea className="input" rows={2} value={statusForm.rootCause} onChange={(e) => setStatusForm({ ...statusForm, rootCause: e.target.value })} /></Field>
          <Field label="Resolution notes *" error={formError}><textarea className="input" rows={3} value={statusForm.resolutionNotes} onChange={(e) => setStatusForm({ ...statusForm, resolutionNotes: e.target.value })} placeholder="What fixed it?" autoFocus /></Field>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn-secondary" onClick={() => setStatusModal(null)}>Cancel</button>
            <button className="btn-primary" disabled={busy}>Mark resolved</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
