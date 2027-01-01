import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ShieldCheck, UserRound } from 'lucide-react';
import { api } from '../../api.js';
import { useAuth } from '../../AuthContext.jsx';
import AuthShell, { ErrorBox, PasswordField, SubmitButton, TextField } from '../../components/AuthShell.jsx';
import { AdminChecking } from '../../components/AdminLayout.jsx';

export default function AdminLogin() {
  const { admin, loading, refresh } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  // The admin page they asked for before being sent here; only admin pages count.
  const from = typeof location.state?.from === 'string' && location.state.from.startsWith('/admin') && !location.state.from.startsWith('/admin/login') ? location.state.from : '/admin';
  const [form, setForm] = useState({ username: '', password: '' });
  const [errors, setErrors] = useState([]);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setErrors([]);
    setBusy(true);
    try {
      await api('/api/admin/login', { method: 'POST', body: form });
      await refresh();
      navigate(from, { replace: true });
    } catch (err) {
      setErrors(err.data?.errors || [err.message]);
      setBusy(false);
    }
  }

  // Already signed in as admin: straight to the dashboard, without showing the form first.
  if (loading) return <AdminChecking />;
  if (admin && !busy) return <Navigate to={from} replace />;

  return (
    <AuthShell title="Admin sign in">
      <div className="-mt-1 mb-5 flex">
        <span className="inline-flex items-center gap-1.5 h-7 px-3 rounded-full border border-red-600/50 bg-red-700/10 text-[12px] font-semibold text-red-400">
          <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
          Staff only
        </span>
      </div>
      <ErrorBox errors={errors} />
      <form onSubmit={onSubmit} className="space-y-3.5">
        <TextField
          id="admin-username"
          label="Username"
          icon={<UserRound className="w-[18px] h-[18px]" />}
          required
          autoFocus
          autoComplete="username"
          value={form.username}
          onChange={(e) => setForm({ ...form, username: e.target.value })}
        />
        <PasswordField
          id="admin-password"
          label="Password"
          autoComplete="current-password"
          value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}
        />
        <SubmitButton busy={busy}>Sign in to dashboard</SubmitButton>
      </form>
      <div className="mt-4 pt-4 border-t border-white/[0.08] text-center text-[14px] text-zinc-400">
        Not an admin?{' '}
        <Link to="/" className="font-semibold text-white hover:text-red-500 transition-colors">Back to the site</Link>
      </div>
    </AuthShell>
  );
}
