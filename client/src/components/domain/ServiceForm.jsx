import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import Modal from '../ui/Modal';
import Field from '../ui/Field';
import { servicesApi, errorMessage } from '../../services/api';
import { ENVIRONMENTS } from '../../utils/format';

const empty = { name: '', description: '', environment: 'Production', serviceUrl: '', owner: '', healthCheckInterval: 60, isPublic: true };

// Create (no `service` prop) or edit (pass `service`) a service.
export default function ServiceForm({ open, service, onClose, onSaved }) {
  const [form, setForm] = useState(empty);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setForm(service ? { ...empty, ...service } : empty);
      setErrors({});
    }
  }, [open, service]);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  const validate = () => {
    const e = {};
    if (!form.name.trim()) e.name = 'Name is required';
    if (form.serviceUrl && !/^https?:\/\/\S+$/i.test(form.serviceUrl)) e.serviceUrl = 'Enter a URL starting with http:// or https://';
    if (Number(form.healthCheckInterval) < 5) e.healthCheckInterval = 'Minimum is 5 seconds';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async (ev) => {
    ev.preventDefault();
    if (!validate()) return;
    setSaving(true);
    const body = {
      name: form.name.trim(),
      description: form.description,
      environment: form.environment,
      serviceUrl: form.serviceUrl,
      owner: form.owner,
      healthCheckInterval: Number(form.healthCheckInterval),
      isPublic: form.isPublic,
    };
    try {
      const res = service ? await servicesApi.update(service._id, body) : await servicesApi.create(body);
      toast.success(service ? 'Service updated' : 'Service registered');
      onSaved(res.data.service);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={service ? 'Edit service' : 'Register service'}>
      <form onSubmit={submit} className="space-y-3" noValidate>
        <Field label="Name *" error={errors.name}>
          <input className="input" value={form.name} onChange={set('name')} placeholder="e.g. Billing API" autoFocus />
        </Field>
        <Field label="Description">
          <textarea className="input" rows={2} value={form.description} onChange={set('description')} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Environment">
            <select className="input" value={form.environment} onChange={set('environment')}>
              {ENVIRONMENTS.map((e) => <option key={e}>{e}</option>)}
            </select>
          </Field>
          <Field label="Owner / team">
            <input className="input" value={form.owner} onChange={set('owner')} placeholder="Platform Team" />
          </Field>
        </div>
        <Field label="Service URL" error={errors.serviceUrl}>
          <input className="input" value={form.serviceUrl} onChange={set('serviceUrl')} placeholder="https://api.example.com" />
        </Field>
        <Field label="Health check interval (seconds)" error={errors.healthCheckInterval}>
          <input className="input" type="number" min="5" value={form.healthCheckInterval} onChange={set('healthCheckInterval')} />
        </Field>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={form.isPublic} onChange={set('isPublic')} />
          Show on the public status page
        </label>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn-primary" disabled={saving}>{saving ? 'Saving...' : service ? 'Save changes' : 'Register service'}</button>
        </div>
      </form>
    </Modal>
  );
}
