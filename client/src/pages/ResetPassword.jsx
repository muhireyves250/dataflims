import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import AuthShell, { ErrorBox, PasswordField, PrimaryLink, SubmitButton } from '../components/AuthShell.jsx';

// Opened from the link in the reset email, so it is always a full page.
export default function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const [form, setForm] = useState({ password: '', confirm_password: '' });
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState([]);
  const [done, setDone] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setErrors([]);
    setBusy(true);
    try {
      await api('/api/reset-password', { method: 'POST', body: { ...form, token } });
      setDone(true);
    } catch (err) {
      setErrors(err.data?.errors || [err.message]);
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <AuthShell title="Password updated">
        <p className="-mt-2 mb-6 text-[15px] leading-relaxed text-zinc-400">Your new password is ready. Sign in with it to keep watching.</p>
        <PrimaryLink to="/login">Sign in</PrimaryLink>
      </AuthShell>
    );
  }

  if (!token) {
    return (
      <AuthShell title="This link doesn’t work">
        <p className="-mt-2 mb-6 text-[15px] leading-relaxed text-zinc-400">The reset link is incomplete. Ask for a new one and use the newest email we send.</p>
        <PrimaryLink to="/forgot-password">Get a new link</PrimaryLink>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Choose a new password">
      <p className="-mt-2 mb-6 text-[15px] leading-relaxed text-zinc-400">
        Use at least 8 characters with an uppercase letter, a lowercase letter and a number.
      </p>
      <ErrorBox errors={errors} />
      <form onSubmit={onSubmit} className="space-y-5">
        <PasswordField
          id="reset-password"
          label="New password"
          autoComplete="new-password"
          value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}
        />
        <PasswordField
          id="reset-confirm"
          label="Confirm new password"
          autoComplete="new-password"
          value={form.confirm_password}
          onChange={(e) => setForm({ ...form, confirm_password: e.target.value })}
        />
        <SubmitButton busy={busy}>Save new password</SubmitButton>
      </form>
      {errors.some((e) => e.includes('expired')) && (
        <p className="mt-5 text-center text-[14px] text-zinc-400">
          <Link to="/forgot-password" className="font-semibold text-brand-light hover:text-white">Get a new reset link</Link>
        </p>
      )}
    </AuthShell>
  );
}
