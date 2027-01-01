import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import AuthShell, { ErrorBox, PasswordField, SubmitButton, TextField } from '../components/AuthShell.jsx';
import AuthModal from '../components/AuthModal.jsx';
import useAfterSignIn from '../useAfterSignIn.js';
import { accountTabs } from '../accountTabs.js';
import { GoogleButton, OrDivider, SignInReason } from '../components/AuthCard.jsx';
import { googleError } from '../googleAuth.js';

const TITLE = 'Welcome back';

const MailIcon = (
  <svg className="w-[18px] h-[18px]" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2" /><path strokeLinecap="round" strokeLinejoin="round" d="m3 7 9 6 9-6" /></svg>
);

export function LoginForm() {
  const { refresh } = useAuth();
  const location = useLocation();
  const afterSignIn = useAfterSignIn();
  const inModal = Boolean(location.state?.background);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState(() => [googleError(location.state?.authError || new URLSearchParams(location.search).get('auth_error'))].filter(Boolean));
  const [form, setForm] = useState({ email: location.state?.email || '', password: '' });

  async function onSubmit(e) {
    e.preventDefault();
    setErrors([]);
    setBusy(true);
    try {
      await api('/api/login', { method: 'POST', body: form });
      afterSignIn(await refresh());
    } catch (err) {
      setErrors(err.data?.errors || [err.message]);
      setBusy(false);
    }
  }

  return (
    <>
      <SignInReason />
      <ErrorBox errors={errors} />
      <GoogleButton label="Continue with Google" />
      <OrDivider />
      <form onSubmit={onSubmit} className="space-y-3.5">
        <TextField
          id="login-email"
          label="Email"
          icon={MailIcon}
          type="email"
          autoComplete="email"
          required
          placeholder="you@example.com"
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
        />
        <PasswordField
          id="login-password"
          label="Password"
          autoComplete="current-password"
          value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}
          aside={(
            <Link to="/forgot-password" state={location.state} replace={inModal} className="text-[14px] font-medium text-brand-light hover:text-white transition-colors">
              Forgot password?
            </Link>
          )}
        />
        <SubmitButton busy={busy}>Sign in</SubmitButton>
      </form>
    </>
  );
}

export function LoginModal() {
  return <AuthModal split title={TITLE} tabs={accountTabs('/login')}><LoginForm /></AuthModal>;
}

export default function Login() {
  return <AuthShell split title={TITLE} tabs={accountTabs('/login')}><LoginForm /></AuthShell>;
}
