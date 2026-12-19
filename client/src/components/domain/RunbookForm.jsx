import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Plus, Trash2 } from 'lucide-react';
import Modal from '../ui/Modal';
import Field from '../ui/Field';
import useServiceOptions from '../../hooks/useServiceOptions';
import { runbooksApi, errorMessage } from '../../services/api';
import { SEVERITIES } from '../../utils/format';

const empty = { title: '', description: '', category: 'General', severity: 'SEV-3', service: '', steps: [{ title: '', instruction: '' }] };

export default function RunbookForm({ open, runbook, onClose, onSaved }) {
  const services = useServiceOptions();
  const [form, setForm] = useState(empty);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setForm(
      runbook
        ? { ...empty, ...runbook, service: runbook.service?._id || '', steps: runbook.steps.length ? runbook.steps : empty.steps }
        : empty
    );
  }, [open, runbook]);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const setStep = (i, k, v) => setForm({ ...form, steps: form.steps.map((s, idx) => (idx === i ? { ...s, [k]: v } : s)) });
  const addStep = () => setForm({ ...form, steps: [...form.steps, { title: '', instruction: '' }] });
  const removeStep = (i) => setForm({ ...form, steps: form.steps.filter((_, idx) => idx !== i) });

  const submit = async (ev) => {
    ev.preventDefault();
    const e = {};
    if (!form.title.trim()) e.title = 'Title is required';
    const steps = form.steps.filter((s) => s.title.trim());
    if (!steps.length) e.steps = 'Add at least one troubleshooting step';
    setErrors(e);
    if (Object.keys(e).length) return;
    setSaving(true);
    const body = {
      title: form.title.trim(),
      description: form.description,
      category: form.category || 'General',
      severity: form.severity,
      service: form.service || null,
      // Existing steps keep their _id so incident progress is not lost when editing.
      steps: steps.map((s) => ({ ...(s._id ? { _id: s._id } : {}), title: s.title.trim(), instruction: s.instruction || '' })),
    };
    try {
      const res = runbook ? await runbooksApi.update(runbook._id, body) : await runbooksApi.create(body);
      toast.success(runbook ? 'Runbook updated' : 'Runbook created');
      onSaved(res.data.runbook);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={runbook ? 'Edit runbook' : 'Create runbook'} wide>
      <form onSubmit={submit} className="space-y-3" noValidate>
        <Field label="Title *" error={errors.title}>
          <input className="input" value={form.title} onChange={set('title')} autoFocus />
        </Field>
        <Field label="Description"><textarea className="input" rows={2} value={form.description} onChange={set('description')} /></Field>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Category"><input className="input" value={form.category} onChange={set('category')} /></Field>
          <Field label="Severity">
            <select className="input" value={form.severity} onChange={set('severity')}>{SEVERITIES.map((s) => <option key={s}>{s}</option>)}</select>
          </Field>
          <Field label="Related service">
            <select className="input" value={form.service} onChange={set('service')}>
              <option value="">General (any service)</option>
              {services.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
            </select>
          </Field>
        </div>
        <div>
          <div className="mb-1 flex items-center justify-between">
            <span className="label mb-0">Troubleshooting steps *</span>
            <button type="button" className="btn-secondary px-2 py-1 text-xs" onClick={addStep}><Plus size={14} /> Add step</button>
          </div>
          {errors.steps && <p className="mb-1 text-xs text-danger">{errors.steps}</p>}
          <div className="space-y-2">
            {form.steps.map((s, i) => (
              <div key={s._id || i} className="flex gap-2 rounded-lg border border-line p-2">
                <span className="mt-2 w-5 text-xs text-muted">{i + 1}.</span>
                <div className="flex-1 space-y-1.5">
                  <input className="input" placeholder="Step title" value={s.title} onChange={(e) => setStep(i, 'title', e.target.value)} />
                  <textarea className="input" rows={2} placeholder="Instructions (optional)" value={s.instruction || ''} onChange={(e) => setStep(i, 'instruction', e.target.value)} />
                </div>
                <button type="button" className="self-start rounded p-1.5 text-muted hover:bg-white/10 hover:text-danger" onClick={() => removeStep(i)} aria-label="Remove step">
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn-primary" disabled={saving}>{saving ? 'Saving...' : runbook ? 'Save changes' : 'Create runbook'}</button>
        </div>
      </form>
    </Modal>
  );
}
