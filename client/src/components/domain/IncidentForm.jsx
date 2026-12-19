import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import Modal from '../ui/Modal';
import Field from '../ui/Field';
import useServiceOptions from '../../hooks/useServiceOptions';
import { incidentsApi, errorMessage } from '../../services/api';
import { SEVERITIES, SEVERITY_LABELS } from '../../utils/format';

export default function IncidentForm({ open, defaultService = '', onClose, onSaved }) {
  const services = useServiceOptions();
  const [form, setForm] = useState({ title: '', description: '', service: defaultService, severity: 'SEV-3' });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setForm({ title: '', description: '', service: defaultService, severity: 'SEV-3' });
      setErrors({});
    }
  }, [open, defaultService]);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (ev) => {
    ev.preventDefault();
    const e = {};
    if (!form.title.trim()) e.title = 'Title is required';
    if (!form.service) e.service = 'Choose the affected service';
    setErrors(e);
    if (Object.keys(e).length) return;
    setSaving(true);
    try {
      const res = await incidentsApi.create({ ...form, title: form.title.trim() });
      toast.success('Incident created');
      onSaved(res.data.incident);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Create incident">
      <form onSubmit={submit} className="space-y-3" noValidate>
        <Field label="Title *" error={errors.title}>
          <input className="input" value={form.title} onChange={set('title')} placeholder="What is going wrong?" autoFocus />
        </Field>
        <Field label="Description">
          <textarea className="input" rows={3} value={form.description} onChange={set('description')} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Affected service *" error={errors.service}>
            <select className="input" value={form.service} onChange={set('service')}>
              <option value="">Select...</option>
              {services.map((s) => <option key={s._id} value={s._id}>{s.name} ({s.environment})</option>)}
            </select>
          </Field>
          <Field label="Severity">
            <select className="input" value={form.severity} onChange={set('severity')}>
              {SEVERITIES.map((s) => <option key={s} value={s}>{s} - {SEVERITY_LABELS[s]}</option>)}
            </select>
          </Field>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn-primary" disabled={saving}>{saving ? 'Creating...' : 'Create incident'}</button>
        </div>
      </form>
    </Modal>
  );
}
