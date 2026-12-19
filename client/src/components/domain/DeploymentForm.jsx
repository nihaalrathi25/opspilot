import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import Modal from '../ui/Modal';
import Field from '../ui/Field';
import useServiceOptions from '../../hooks/useServiceOptions';
import { deploymentsApi, simulationApi, errorMessage } from '../../services/api';

const empty = { service: '', version: '', branch: 'main', commitHash: '', notes: '', outcome: 'random' };

// Creates a SIMULATED deployment record. The backend then moves it Pending -> Running -> result.
export default function DeploymentForm({ open, defaultService = '', onClose, onSaved }) {
  const services = useServiceOptions();
  const [form, setForm] = useState({ ...empty, service: defaultService });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setForm({ ...empty, service: defaultService });
      setErrors({});
    }
  }, [open, defaultService]);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (ev) => {
    ev.preventDefault();
    const e = {};
    if (!form.service) e.service = 'Choose a service';
    if (!form.version.trim()) e.version = 'Version is required';
    setErrors(e);
    if (Object.keys(e).length) return;
    setSaving(true);
    try {
      const body = { service: form.service, version: form.version.trim(), branch: form.branch, commitHash: form.commitHash, notes: form.notes };
      // "random" uses the normal endpoint; a forced outcome uses the simulation endpoint (admin/engineer).
      const res =
        form.outcome === 'random'
          ? await deploymentsApi.create(body)
          : await simulationApi.deployment({ ...body, serviceId: form.service, outcome: form.outcome });
      toast.success('Simulated deployment started');
      onSaved(res.data.deployment);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="New deployment (simulated)">
      <form onSubmit={submit} className="space-y-3" noValidate>
        <p className="rounded-lg border border-primary/30 bg-primary/10 p-2 text-xs text-indigo-200">
          This creates a deployment <strong>record</strong>. No real code is deployed anywhere.
        </p>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Service *" error={errors.service}>
            <select className="input" value={form.service} onChange={set('service')}>
              <option value="">Select...</option>
              {services.map((s) => <option key={s._id} value={s._id}>{s.name} ({s.environment})</option>)}
            </select>
          </Field>
          <Field label="Version *" error={errors.version}>
            <input className="input" value={form.version} onChange={set('version')} placeholder="2.1.0" />
          </Field>
          <Field label="Branch"><input className="input" value={form.branch} onChange={set('branch')} /></Field>
          <Field label="Commit hash"><input className="input" value={form.commitHash} onChange={set('commitHash')} placeholder="a41c9e2" /></Field>
        </div>
        <Field label="Simulated outcome">
          <select className="input" value={form.outcome} onChange={set('outcome')}>
            <option value="random">Random (about 20% fail)</option>
            <option value="success">Always succeed</option>
            <option value="failure">Always fail (demo)</option>
          </select>
        </Field>
        <Field label="Notes"><textarea className="input" rows={2} value={form.notes} onChange={set('notes')} /></Field>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn-primary" disabled={saving}>{saving ? 'Starting...' : 'Start deployment'}</button>
        </div>
      </form>
    </Modal>
  );
}
