import { useState } from 'react';
import toast from 'react-hot-toast';
import { Plus, Trash2 } from 'lucide-react';
import PageHeader from '../components/ui/PageHeader';
import Field from '../components/ui/Field';
import useFetch from '../hooks/useFetch';
import { useAuth } from '../context/AuthContext';
import { authApi, errorMessage, maintenanceApi, simulationApi } from '../services/api';
import { formatDateTime } from '../utils/format';

function Profile() {
  const { user, setUser } = useAuth();
  const [name, setName] = useState(user.name);
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const submit = async (ev) => {
    ev.preventDefault();
    const e = {};
    if (!name.trim()) e.name = 'Name is required';
    if (password && (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password))) e.password = 'At least 8 characters, with a letter and a number';
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      const res = await authApi.updateMe({ name: name.trim(), ...(password ? { password } : {}) });
      setUser(res.data.user);
      setPassword('');
      toast.success('Profile updated');
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="card space-y-3 p-4">
      <h2 className="text-sm font-semibold">Profile</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Email"><input className="input opacity-60" value={user.email} disabled /></Field>
        <Field label="Role"><input className="input capitalize opacity-60" value={user.role} disabled /></Field>
      </div>
      <Field label="Name" error={errors.name}><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></Field>
      <Field label="New password (leave empty to keep current)" error={errors.password}><input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" /></Field>
      <div className="flex justify-end"><button className="btn-primary" disabled={busy}>{busy ? 'Saving...' : 'Save changes'}</button></div>
    </form>
  );
}

// Admin only: public maintenance announcements shown on /status.
function Maintenance() {
  const { data, reload } = useFetch(() => maintenanceApi.list(), []);
  const [form, setForm] = useState({ title: '', description: '', startsAt: '', endsAt: '' });
  const [error, setError] = useState('');

  const add = async (ev) => {
    ev.preventDefault();
    if (!form.title.trim() || !form.startsAt || !form.endsAt) return setError('Title, start and end are required');
    if (new Date(form.endsAt) <= new Date(form.startsAt)) return setError('End must be after start');
    setError('');
    try {
      await maintenanceApi.create({ title: form.title.trim(), description: form.description, startsAt: new Date(form.startsAt).toISOString(), endsAt: new Date(form.endsAt).toISOString() });
      toast.success('Maintenance scheduled');
      setForm({ title: '', description: '', startsAt: '', endsAt: '' });
      reload();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const remove = async (id) => {
    try {
      await maintenanceApi.remove(id);
      toast.success('Removed');
      reload();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const items = data?.data?.maintenance || [];
  return (
    <div className="card space-y-3 p-4">
      <h2 className="text-sm font-semibold">Scheduled maintenance (shown on the public status page)</h2>
      <form onSubmit={add} noValidate className="grid gap-3 sm:grid-cols-2">
        <Field label="Title"><input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
        <Field label="Description"><input className="input" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
        <Field label="Starts"><input className="input" type="datetime-local" value={form.startsAt} onChange={(e) => setForm({ ...form, startsAt: e.target.value })} /></Field>
        <Field label="Ends"><input className="input" type="datetime-local" value={form.endsAt} onChange={(e) => setForm({ ...form, endsAt: e.target.value })} /></Field>
        {error && <p className="text-xs text-danger sm:col-span-2">{error}</p>}
        <div className="sm:col-span-2"><button className="btn-primary"><Plus size={15} /> Schedule maintenance</button></div>
      </form>
      {items.length > 0 && (
        <ul className="divide-y divide-line/60 border-t border-line">
          {items.map((m) => (
            <li key={m._id} className="flex items-center justify-between gap-3 py-2 text-sm">
              <span><span className="font-medium">{m.title}</span> <span className="text-xs text-muted">{formatDateTime(m.startsAt)} to {formatDateTime(m.endsAt)}</span></span>
              <button className="rounded p-1.5 text-muted hover:bg-white/10 hover:text-danger" onClick={() => remove(m._id)} aria-label="Remove maintenance"><Trash2 size={15} /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function SimulationInfo() {
  const { data } = useFetch(() => simulationApi.status(), []);
  const s = data?.data;
  if (!s) return null;
  return (
    <div className="card p-4">
      <h2 className="mb-2 text-sm font-semibold">Simulation engine</h2>
      <p className="text-xs text-muted">{s.note}</p>
      <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
        <div><dt className="label">Status</dt><dd>{s.running ? `Running (tick every ${s.intervalMs / 1000}s)` : 'Stopped'}</dd></div>
        <div><dt className="label">Last tick</dt><dd>{s.lastTickAt ? formatDateTime(s.lastTickAt) : 'Not yet'}</dd></div>
        <div><dt className="label">Thresholds</dt><dd>CPU {s.thresholds.cpu}% · Memory {s.thresholds.memory}% · Response {s.thresholds.responseTime} ms</dd></div>
        <div><dt className="label">Active failure scenarios</dt><dd>{s.activeScenarios.length ? s.activeScenarios.map((a) => `${a.name} (${a.scenario})`).join(', ') : 'None'}</dd></div>
      </dl>
    </div>
  );
}

export default function Settings() {
  const { isAdmin, canWrite } = useAuth();
  return (
    <div className="max-w-3xl space-y-4">
      <PageHeader title="Settings" subtitle="Your profile and platform settings." />
      <Profile />
      {canWrite && <SimulationInfo />}
      {isAdmin && <Maintenance />}
    </div>
  );
}
