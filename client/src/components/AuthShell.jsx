import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../AuthContext.jsx';
import { load } from '../api.js';
import AuthCard, { AuthSplit } from './AuthCard.jsx';
import BrandLogo from './BrandLogo.jsx';

// A slow wall of the library's own posters behind the floating card.
function PosterWall() {
  const [posters, setPosters] = useState([]);

  useEffect(() => {
    load('/api/browse')
      .then((res) => {
        const all = [...(res.recent || []), ...(res.genres || []).flatMap((g) => g.movies)]
          .map((m) => m.thumbnail)
          .filter(Boolean);
        setPosters([...new Set(all)]);
      })
      .catch(() => {});
  }, []);

  if (posters.length === 0) return null;
  const columns = Array.from({ length: 7 }, (_, c) =>
    Array.from({ length: 6 }, (_, r) => posters[(c * 5 + r * 3) % posters.length]),
  );

  return (
    <div className="absolute inset-0 overflow-hidden" aria-hidden="true">
      <div className="absolute -inset-[20%] flex gap-4 justify-center -rotate-[10deg]">
        {columns.map((col, c) => (
          <div key={c} className={`auth-wall-col flex flex-col gap-4 w-[150px] sm:w-[180px] shrink-0 ${c % 2 ? 'auth-wall-down' : ''}`} style={{ animationDuration: `${60 + c * 7}s` }}>
            {[...col, ...col].map((src, r) => (
              <img key={r} src={src} alt="" className="w-full aspect-[2/3] object-cover rounded-xl opacity-60" />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function AuthShell({ title, children, split = false, tabs = null }) {
  const navigate = useNavigate();
  const { config } = useAuth();

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') navigate('/'); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navigate]);

  return (
    <div className="relative isolate min-h-[100dvh] bg-ink text-white font-sans overflow-hidden">
      {!split && <PosterWall />}
      <div className={`absolute inset-0 ${split ? 'bg-[radial-gradient(ellipse_at_50%_0%,#1d3a60_0%,#0b1018_65%)]' : 'bg-[radial-gradient(ellipse_at_center,rgba(11,16,24,0.55)_0%,rgba(11,16,24,0.92)_55%,#0b1018_100%)]'}`} aria-hidden="true" />

      <div className="relative z-10 flex items-center justify-between max-w-[1520px] mx-auto px-4 sm:px-6 lg:px-8 h-[72px] lg:h-[84px]">
        <Link to="/" className="flex items-center gap-2.5" aria-label={`${config.appName} home`}>
          <BrandLogo className="h-10 lg:h-12" nameClass="text-[21px] lg:text-[25px]" />
        </Link>
        <Link
          to="/"
          aria-label="Close"
          className="grid place-items-center w-10 h-10 rounded-full border border-white/30 bg-ink/50 backdrop-blur text-zinc-200 hover:border-white/50 hover:text-white transition-colors"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" d="M6 6l12 12M18 6 6 18" /></svg>
        </Link>
      </div>

      <main className="relative z-10 grid place-items-center px-4 pt-6 pb-16 min-h-[calc(100dvh-72px)] lg:min-h-[calc(100dvh-84px)]">
        {split ? <AuthSplit title={title} tabs={tabs}>{children}</AuthSplit> : <AuthCard title={title}>{children}</AuthCard>}
      </main>
    </div>
  );
}

export const fieldCls =
  'w-full h-12 rounded-xl bg-white/[0.07] border border-white/25 pl-11 pr-4 text-[16px] text-white placeholder:text-zinc-400 hover:border-white/50 focus:outline-none focus:border-brand-light focus:ring-2 focus:ring-brand-light/40 transition-[border-color,box-shadow]';

export function FieldIcon({ children }) {
  return <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-zinc-400" aria-hidden="true">{children}</span>;
}

export function ErrorBox({ errors }) {
  if (!errors.length) return null;
  return (
    <div role="alert" className="mb-5 flex gap-3 rounded-xl border border-red-500/40 bg-red-700/10 px-4 py-3 text-[14px] text-red-200">
      <svg className="w-5 h-5 shrink-0 text-brand-light" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path strokeLinecap="round" d="M12 8v4m0 4h.01" /></svg>
      <ul className="space-y-1">{errors.map((e) => <li key={e}>{e}</li>)}</ul>
    </div>
  );
}

// One look for every main action on the account forms: a <button>, or a link when `to` is given.
export const primaryButtonCls =
  'group/primary relative w-full h-12 inline-flex items-center justify-center gap-2.5 rounded-xl overflow-hidden ' +
  'bg-brand hover:bg-brand-dark border border-transparent text-white text-[16px] font-semibold ' +
  ' hover:-translate-y-px ' +
  'active:translate-y-0  ' +
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ' +
  'transition-all duration-200 disabled:opacity-70 disabled:hover:translate-y-0 disabled:cursor-wait';

function ButtonInner({ busy, children }) {
  return (
    <>
      <span className="relative">{children}</span>
      {busy ? (
        <span className="relative w-4 h-4 rounded-full border-2 border-white/40 border-t-white animate-spin" aria-hidden="true" />
      ) : (
        <svg className="relative w-4 h-4 transition-transform duration-200 group-hover/primary:translate-x-1" fill="none" stroke="currentColor" strokeWidth="2.4" viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M5 12h14m-6-6 6 6-6 6" />
        </svg>
      )}
    </>
  );
}

export function SubmitButton({ busy, children }) {
  return (
    <button disabled={busy} aria-busy={busy || undefined} className={primaryButtonCls}>
      <ButtonInner busy={busy}>{children}</ButtonInner>
    </button>
  );
}

export function PrimaryLink({ to, children }) {
  return (
    <Link to={to} className={primaryButtonCls}>
      <ButtonInner>{children}</ButtonInner>
    </Link>
  );
}

export function PasswordField({ id, label, value, onChange, autoComplete, aside }) {
  const [show, setShow] = useState(false);
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 mb-1.5">
        <label htmlFor={id} className="block text-[14px] font-medium text-zinc-200 whitespace-nowrap">{label}</label>
        {aside}
      </div>
      <div className="relative">
        <FieldIcon>
          <svg className="w-[18px] h-[18px]" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
        </FieldIcon>
        <input id={id} type={show ? 'text' : 'password'} autoComplete={autoComplete} required className={`${fieldCls} pr-12`} value={value} onChange={onChange} />
        <button
          type="button"
          onClick={() => setShow((v) => !v)}
          aria-label={show ? 'Hide password' : 'Show password'}
          aria-pressed={show}
          className="absolute right-1.5 top-1/2 -translate-y-1/2 grid place-items-center w-9 h-9 rounded-lg text-zinc-400 hover:text-white transition-colors"
        >
          {show ? (
            <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.1A9.8 9.8 0 0 1 12 5c5 0 9 4.5 10 7-.4 1-1.2 2.3-2.4 3.5M6.6 6.6C4.4 8 2.8 10.2 2 12c1 2.5 5 7 10 7 1.7 0 3.3-.5 4.6-1.3" /></svg>
          ) : (
            <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M2 12c1-2.5 5-7 10-7s9 4.5 10 7c-1 2.5-5 7-10 7S3 14.5 2 12Z" /><circle cx="12" cy="12" r="3" /></svg>
          )}
        </button>
      </div>
    </div>
  );
}

export function TextField({ id, label, icon, ...props }) {
  return (
    <div>
      <label htmlFor={id} className="block text-[14px] font-medium text-zinc-200 mb-1.5">{label}</label>
      <div className="relative">
        <FieldIcon>{icon}</FieldIcon>
        <input id={id} className={fieldCls} {...props} />
      </div>
    </div>
  );
}
