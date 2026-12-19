import { useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { errorMessage } from '../services/api';
import Field from '../components/ui/Field';

// One page for both Login and Registration.
export default function AuthPage({ mode }) {
  const isLogin = mode === 'login';
  const { login, register } = useAuth();
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (ev) => {
    ev.preventDefault();
    const e = {};
    if (!isLogin && !form.name.trim()) e.name = 'Name is required';
    if (!/^\S+@\S+\.\S+$/.test(form.email)) e.email = 'Enter a valid email';
    if (!form.password) e.password = 'Password is required';
    else if (!isLogin) {
      if (form.password.length < 8) e.password = 'At least 8 characters';
      else if (!/[A-Za-z]/.test(form.password) || !/\d/.test(form.password)) e.password = 'Include at least one letter and one number';
    }
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      if (isLogin) await login(form.email, form.password);
      else await register(form.name.trim(), form.email, form.password);
      toast.success(isLogin ? 'Welcome back' : 'Account created');
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-full items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-primary text-xl font-bold">O</div>
          <h1 className="text-2xl font-semibold">OpsPilot</h1>
          <p className="mt-1 text-sm text-muted">One command center for your cloud operations.</p>
        </div>
        <form onSubmit={submit} noValidate className="card space-y-4 p-5">
          <h2 className="text-base font-semibold">{isLogin ? 'Log in' : 'Create your account'}</h2>
          {!isLogin && (
            <Field label="Name" error={errors.name}>
              <input className="input" value={form.name} onChange={set('name')} autoComplete="name" />
            </Field>
          )}
          <Field label="Email" error={errors.email}>
            <input className="input" type="email" value={form.email} onChange={set('email')} autoComplete="email" />
          </Field>
          <Field label="Password" error={errors.password}>
            <input className="input" type="password" value={form.password} onChange={set('password')} autoComplete={isLogin ? 'current-password' : 'new-password'} />
          </Field>
          <button className="btn-primary w-full" disabled={busy}>{busy ? 'Please wait...' : isLogin ? 'Log in' : 'Sign up'}</button>
          {!isLogin && <p className="text-xs text-muted">New accounts start as Viewers. An admin can grant more access.</p>}
        </form>
        <p className="mt-4 text-center text-sm text-muted">
          {isLogin ? (<>No account? <Link to="/register" className="text-indigo-300 hover:underline">Sign up</Link></>) : (<>Already registered? <Link to="/login" className="text-indigo-300 hover:underline">Log in</Link></>)}
        </p>
        <p className="mt-2 text-center text-sm"><Link to="/status" className="text-muted hover:text-ink">View public status page</Link></p>
      </div>
    </div>
  );
}
