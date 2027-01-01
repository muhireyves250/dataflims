import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import AuthShell, { ErrorBox, PasswordField, SubmitButton, TextField } from '../components/AuthShell.jsx';
import AuthModal from '../components/AuthModal.jsx';
import useAfterSignIn from '../useAfterSignIn.js';
import { accountTabs } from '../accountTabs.js';
import { GoogleButton, OrDivider, SignInReason } from '../components/AuthCard.jsx';

const TITLE = 'Create your account';

const icons = {
  user: <svg className="w-[18px] h-[18px]" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><circle cx="12" cy="8" r="4" /><path strokeLinecap="round" d="M4 21a8 8 0 0 1 16 0" /></svg>,
  mail: <svg className="w-[18px] h-[18px]" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2" /><path strokeLinecap="round" strokeLinejoin="round" d="m3 7 9 6 9-6" /></svg>,
  phone: <svg className="w-[18px] h-[18px]" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><rect x="7" y="2" width="10" height="20" rx="2" /><path strokeLinecap="round" d="M11 18h2" /></svg>,
};

export function RegisterForm() {
  const { refresh } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const afterSignIn = useAfterSignIn();
  const inModal = Boolean(location.state?.background);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState([]);
  const [form, setForm] = useState({ username: '', email: '', phone: '', password: '', confirm: '' });
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  async function onSubmit(e) {
    e.preventDefault();
    setErrors([]);
    setBusy(true);
    try {
      await api('/api/register', { method: 'POST', body: form });
    } catch (err) {
      setErrors(err.data?.errors || [err.message]);
      setBusy(false);
      return;
    }
    // The account exists now: sign straight in instead of sending people to a second form.
    try {
      await api('/api/login', { method: 'POST', body: { email: form.email, password: form.password } });
      afterSignIn(await refresh());
    } catch {
      navigate('/login', { replace: inModal, state: { ...location.state, email: form.email } });
    }
  }

  return (
    <>
      <SignInReason />
      <ErrorBox errors={errors} />
      <GoogleButton label="Sign up with Google" />
      <OrDivider />
      <form onSubmit={onSubmit} className="space-y-3.5">
        <TextField id="reg-username" label="Username" icon={icons.user} required autoComplete="username" value={form.username} onChange={set('username')} />
        <div className="grid sm:grid-cols-2 gap-3">
          <TextField id="reg-email" label="Email" icon={icons.mail} type="email" required autoComplete="email" placeholder="you@example.com" value={form.email} onChange={set('email')} />
          <TextField
            id="reg-phone"
            label="Phone number"
            icon={icons.phone}
            type="tel"
            required
            autoComplete="tel"
            inputMode="numeric"
            placeholder="07XXXXXXXX"
            pattern="^07[0-9]{8}$"
            value={form.phone}
            onChange={set('phone')}
          />
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          <PasswordField id="reg-password" label="Password" autoComplete="new-password" value={form.password} onChange={set('password')} />
          <PasswordField id="reg-confirm" label="Confirm password" autoComplete="new-password" value={form.confirm} onChange={set('confirm')} />
        </div>
        <SubmitButton busy={busy}>Create account</SubmitButton>
      </form>
    </>
  );
}

export function RegisterModal() {
  return <AuthModal split title={TITLE} tabs={accountTabs('/register')}><RegisterForm /></AuthModal>;
}

export default function Register() {
  return <AuthShell split title={TITLE} tabs={accountTabs('/register')}><RegisterForm /></AuthShell>;
}
