import AuthArt from './AuthArt.jsx';
import BrandLogo from './BrandLogo.jsx';
import { Link, useLocation } from 'react-router-dom';

function GoogleLogo() {
  return (
    <svg className="w-5 h-5" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

export function GoogleButton({ label }) {
  const location = useLocation();
  // Return to the page under the window (or this page) after Google sends the visitor back.
  const bg = location.state?.background;
  // Anyone on the way to VIP goes on to it.
  const returnTo = location.state?.next || (bg ? `${bg.pathname}${bg.search || ''}` : '/');
  return (
    <a
      href={`/api/auth/google?returnTo=${encodeURIComponent(returnTo)}`}
      className="group/g w-full h-12 inline-flex items-center justify-center gap-3 rounded-xl bg-white text-zinc-900 text-[15px] font-semibold border border-white hover:bg-zinc-100 hover:border-white/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white transition-colors"
    >
      <GoogleLogo />
      {label}
    </a>
  );
}

// Says why the window opened, when it wasn't the visitor who asked to sign in.
export function SignInReason() {
  const next = useLocation().state?.next || '';
  if (!next) return null;
  return (
    <p role="status" className="mb-4 rounded-xl border border-brand-light/40 bg-brand/20 px-4 py-3 text-[15px] leading-snug text-white">
      {next.includes('reason=quality') ? 'HD is for VIP members. ' : ''}{next.includes('reason=download') ? 'Downloads are for VIP members. ' : ''}Sign in or create an account, then pay for VIP.
    </p>
  );
}

export function OrDivider() {
  return (
    <div className="my-4 flex items-center gap-3 text-[13px] font-medium text-zinc-400" aria-hidden="true">
      <span className="h-px flex-1 bg-white/[0.14]" />
      or
      <span className="h-px flex-1 bg-white/[0.14]" />
    </div>
  );
}

function SheetTabs({ tabs }) {
  const location = useLocation();
  return (
    <nav aria-label="Account" className="grid grid-cols-2 p-1 rounded-full border border-white/25 bg-white/[0.08]">
      {tabs.map((t) => (
        <Link
          key={t.to}
          to={t.to}
          replace
          state={location.state}
          aria-current={t.active ? 'page' : undefined}
          className={`h-10 grid place-items-center rounded-full text-[15px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-white font-semibold transition-colors ${
            t.active ? 'bg-brand text-white' : 'text-zinc-300 hover:text-white'
          }`}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

const closeIcon = (
  <svg className="w-[18px] h-[18px]" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" d="M6 6l12 12M18 6 6 18" /></svg>
);

// Signing in and creating an account: posters on one side, the form on the other.
export function AuthSplit({ title, tabs, children, onClose, sheet = false }) {
  return (
    <div
      className={`auth-card relative w-full max-w-[920px] grid md:grid-cols-[370px_minmax(0,1fr)] overflow-hidden rounded-[28px] bg-zinc-950 border border-white/[0.2] shadow-[0_50px_120px_-30px_rgba(0,0,0,1)] ${
        sheet ? 'max-sm:rounded-b-none max-sm:border-x-0 max-sm:border-b-0 max-sm:max-h-[94dvh] max-sm:overflow-y-auto max-sm:overscroll-contain' : ''
      }`}
    >
      <AuthArt />
      <div className="px-6 pt-5 pb-[calc(1.75rem+env(safe-area-inset-bottom))] md:px-10 md:py-9 md:flex md:flex-col md:justify-center">
        <h1 className="text-[28px] md:text-[32px] leading-tight font-semibold tracking-[-0.01em] text-white md:pr-10">{title}</h1>
        {tabs && <div className="mt-5"><SheetTabs tabs={tabs} /></div>}
        <div className="mt-5">{children}</div>
      </div>
      {onClose && (
        <button type="button" onClick={onClose} aria-label="Close" className="absolute top-4 right-4 grid place-items-center w-10 h-10 rounded-full border border-white/25 bg-zinc-950/60 text-white hover:border-white/60 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">
          {closeIcon}
        </button>
      )}
    </div>
  );
}

export default function AuthCard({ title, children, onClose, width = 'max-w-[460px]', sheet = false }) {
  return (
    <div
      className={`auth-card relative w-full ${width} rounded-3xl bg-zinc-950/[0.97] backdrop-blur-2xl border border-white/[0.18] ring-1 ring-black/50 shadow-[0_50px_120px_-30px_rgba(0,0,0,1)] p-6 sm:px-8 sm:py-7 ${
        sheet ? 'auth-sheet max-sm:rounded-b-none max-sm:border-b-0 max-sm:max-w-none max-sm:max-h-[92dvh] max-sm:overflow-y-auto max-sm:overscroll-contain max-sm:px-6 max-sm:pt-3 max-sm:pb-[calc(1.75rem+env(safe-area-inset-bottom))] max-sm:bg-zinc-950' : ''
      }`}
    >
      {sheet && (
        <div>
          <span className="sm:hidden block mx-auto mb-3 h-1 w-10 rounded-full bg-white/20" aria-hidden="true" />
          <div className="flex justify-center mb-3 sm:-mt-3">
            <BrandLogo className="h-11" nameClass="text-[23px]" />
          </div>
        </div>
      )}
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className={`absolute ${sheet ? 'max-sm:top-6 max-sm:right-5' : ''} top-4 right-4 grid place-items-center w-9 h-9 rounded-full border border-white/25 text-zinc-300 hover:border-white/50 hover:text-white transition-colors`}
        >
          {closeIcon}
        </button>
      )}
      <h1 className={`font-sans font-extrabold text-[24px] leading-tight tracking-[-0.02em] text-white ${sheet ? 'text-center max-sm:text-[24px] px-10' : 'pr-10'}`}>{title}</h1>
      <div className="mt-5">{children}</div>
    </div>
  );
}
