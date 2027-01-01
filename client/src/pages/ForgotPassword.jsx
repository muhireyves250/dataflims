import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { api } from '../api.js';
import AuthShell, { ErrorBox, SubmitButton, TextField } from '../components/AuthShell.jsx';
import AuthModal from '../components/AuthModal.jsx';

export const FORGOT_TITLE = 'Reset your password';

const MailIcon = (
  <svg className="w-[18px] h-[18px]" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2" /><path strokeLinecap="round" strokeLinejoin="round" d="m3 7 9 6 9-6" /></svg>
);

export function ForgotForm() {
  const location = useLocation();
  const inModal = Boolean(location.state?.background);
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState([]);
  const [sentTo, setSentTo] = useState('');

  async function onSubmit(e) {
    e.preventDefault();
    setErrors([]);
    setBusy(true);
    try {
      await api('/api/forgot-password', { method: 'POST', body: { email } });
      setSentTo(email);
    } catch (err) {
      setErrors(err.data?.errors || [err.data?.error || err.message]);
    } finally {
      setBusy(false);
    }
  }

  const backToSignIn = (
    <div className="mt-4 pt-4 border-t border-white/[0.16] text-center text-[14px] text-zinc-400">
      Remembered it?{' '}
      <Link to="/login" state={location.state} replace={inModal} className="font-semibold text-white hover:text-white transition-colors">Back to sign in</Link>
    </div>
  );

  if (sentTo) {
    return (
      <>
        <div className="flex flex-col items-center text-center">
          <span className="grid place-items-center w-16 h-16 rounded-full bg-white/[0.14] ring-1 ring-white/30 text-brand-light">
            <svg className="w-7 h-7" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" /><path strokeLinecap="round" strokeLinejoin="round" d="m3 7 9 6 9-6" /></svg>
          </span>
          <p className="mt-5 text-[17px] font-semibold text-white">Check your email</p>
          <p className="mt-2 text-[15px] leading-relaxed text-zinc-400">
            If an account uses <span className="font-semibold text-zinc-200 break-all">{sentTo}</span>, we’ve sent it a link to choose a new password. The link works for 1 hour.
          </p>
          <button
            type="button"
            onClick={() => setSentTo('')}
            className="mt-5 text-[14px] font-semibold text-brand-light hover:text-white transition-colors"
          >
            Use a different email
          </button>
        </div>
        {backToSignIn}
      </>
    );
  }

  return (
    <>
      <p className="-mt-1 mb-4 text-center text-[14px] leading-relaxed text-zinc-400">
        Enter the email you signed up with and we’ll send you a link to choose a new password.
      </p>
      <ErrorBox errors={errors} />
      <form onSubmit={onSubmit} className="space-y-3.5">
        <TextField
          id="forgot-email"
          label="Email"
          icon={MailIcon}
          type="email"
          autoComplete="email"
          required
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <SubmitButton busy={busy}>Send reset link</SubmitButton>
      </form>
      {backToSignIn}
    </>
  );
}

export function ForgotModal() {
  return <AuthModal title={FORGOT_TITLE}><ForgotForm /></AuthModal>;
}

export default function ForgotPassword() {
  return <AuthShell title={FORGOT_TITLE}><ForgotForm /></AuthShell>;
}
