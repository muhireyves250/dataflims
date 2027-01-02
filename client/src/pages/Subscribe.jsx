import { useEffect, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { Check, Copy, Smartphone } from 'lucide-react';
import SiteLayout from '../layouts/SiteLayout.jsx';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import AuthModal from '../components/AuthModal.jsx';

const rwf = (n) => `RWF ${Number(n).toLocaleString()}`;

function formatDate(value) {
  if (!value) return '';
  const d = new Date(String(value).replace(' ', 'T'));
  return Number.isNaN(d.getTime()) ? String(value) : d.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
}

const WhatsAppIcon = ({ className = 'w-5 h-5' }) => (
  <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38a9.9 9.9 0 0 0 4.74 1.21c5.46 0 9.91-4.45 9.91-9.91S17.5 2 12.04 2Zm4.52 11.99c-.25-.12-1.47-.72-1.69-.81-.23-.08-.39-.12-.56.13-.17.24-.64.8-.78.97-.15.16-.29.18-.54.06-.25-.13-1.05-.39-1.99-1.23-.74-.66-1.23-1.47-1.38-1.72-.14-.25-.01-.38.11-.5.11-.11.25-.29.37-.43.13-.15.17-.25.25-.42.08-.16.04-.31-.02-.43-.06-.13-.56-1.35-.77-1.84-.2-.48-.4-.42-.56-.43h-.48c-.16 0-.43.06-.66.31-.22.25-.86.85-.86 2.07 0 1.22.89 2.4 1.01 2.56.12.17 1.75 2.67 4.23 3.74 2.48 1.07 2.48.71 2.93.67.45-.04 1.47-.6 1.67-1.18.21-.58.21-1.07.15-1.18-.06-.1-.23-.17-.48-.29Z" /></svg>
);

function Notice({ tone = 'info', title, children }) {
  const tones = {
    info: 'border-white/[0.18] bg-white/[0.08]',
    warn: 'border-red-500/40 bg-red-700/10',
    ok: 'border-emerald-500/40 bg-emerald-500/10',
  };
  const dot = { info: 'bg-zinc-400', warn: 'bg-red-500', ok: 'bg-emerald-400' };
  return (
    <div className={`flex items-start gap-3 rounded-xl border px-4 py-2.5 text-[14px] leading-relaxed ${tones[tone]}`} role={tone === 'warn' ? 'alert' : 'status'}>
      <span className={`mt-[7px] w-2 h-2 shrink-0 rounded-full ${dot[tone]}`} aria-hidden="true" />
      <p className="text-zinc-300"><span className="font-semibold text-white">{title}</span>{children ? <> · {children}</> : null}</p>
    </div>
  );
}

const field = 'w-full h-10 rounded-xl bg-white/[0.09] border border-white/25 px-4 text-[15px] text-white placeholder:text-zinc-500 hover:border-white/50 focus:outline-none focus:border-white/50 transition-colors';

const OFFERS = [
  { name: 'Free', points: ['Watch every movie', 'MID and LOW quality', 'No account needed'] },
  { name: 'VIP', vip: true, points: ['Everything in Free', 'HD, where a movie has it', 'Download movies'] },
];

// What a visitor sees before signing in: what is free, what VIP adds, and how to get it.
// open: false while the site runs without a database, so nobody can have an account yet.
function GuestOffer({ price, open }) {
  const location = useLocation();
  // Signing in or creating an account leads back here, to the payment.
  const state = { ...location.state, next: `/subscribe${location.search}` };
  const button = 'h-12 inline-flex items-center justify-center rounded-xl border text-[15px] font-semibold text-white transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white';
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        {OFFERS.map((o) => (
          <section key={o.name} className={`rounded-2xl px-3.5 sm:px-4 py-4 ${o.vip ? 'vip-card' : 'border border-white/[0.18] bg-white/[0.07]'}`}>
            <h2 className="text-[15px] font-semibold text-white">{o.name}</h2>
            <p className="mt-0.5 text-[18px] sm:text-[20px] leading-tight font-extrabold text-white"><span className="whitespace-nowrap">{o.vip ? price : 'RWF 0'}</span>{o.vip && <>{' '}<span className="inline-block text-[13px] font-medium text-white/90">/ month</span></>}</p>
            <ul className="mt-3 space-y-2">
              {o.points.map((point) => (
                <li key={point} className="flex items-start gap-2 text-[13.5px] leading-snug text-zinc-100"><Check className="w-4 h-4 mt-px shrink-0" aria-hidden="true" />{point}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      {open ? (
        <>
          <div className="grid sm:grid-cols-2 gap-3">
            <Link to="/register" replace state={state} className={`${button} border-transparent bg-brand hover:bg-brand-dark`}>Create account</Link>
            <Link to="/login" replace state={state} className={`${button} border-white/25 bg-white/[0.08] hover:border-white/50`}>Sign in</Link>
          </div>
          <p className="text-center text-[13px] leading-relaxed text-zinc-400">Next, you pay {price} with Mobile Money. We check the payment and turn on your VIP.</p>
        </>
      ) : (
        <p role="status" className="rounded-xl border border-brand-light/40 bg-brand/20 px-4 py-3 text-center text-[14.5px] leading-relaxed text-white">VIP opens soon. Until then, watch for free in MID and LOW, without an account.</p>
      )}
    </div>
  );
}

// The plan form, shared by the floating window and the full page.
function SubscribeBody() {
  const { user, config, loading, refresh } = useAuth();
  const [params] = useSearchParams();
  const reason = params.get('reason') || '';
  const [status, setStatus] = useState(null);
  const [errors, setErrors] = useState([]);
  const [busy, setBusy] = useState(false);
  const [waLink, setWaLink] = useState('');
  const [copied, setCopied] = useState(false);
  const [methodId, setMethodId] = useState('');
  const [form, setForm] = useState({ full_name: '', phone: '', email: '', provider: '', plan: 'monthly', note: '' });
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  useEffect(() => {
    if (!user) return;
    setForm((f) => ({
      ...f,
      full_name: f.full_name || user.username || '',
      phone: f.phone || user.phone || '',
      email: f.email || user.email || '',
    }));
    api('/api/subscription').then(setStatus).catch(() => setStatus({}));
  }, [user]);

  const monthly = Number(config.subscriptionPriceMonthly);
  const planName = 'Monthly';
  // Payment numbers come from the admin Settings page (MTN MoMo and/or Airtel Money).
  // Opening the code as a tel: link puts it in the phone's dialer; the client then enters their PIN.
  const methods = config.paymentMethods || [];
  const method = methods.find((m) => m.id === methodId) || methods[0];
  const ussd = method?.ussd || '';
  const dialHref = `tel:${ussd.replace(/#/g, '%23')}`;
  const momoDisplay = String(method?.number || '').replace(/^(\d{4})(\d{3})(\d{3})$/, '$1 $2 $3');

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(ussd);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked: the code stays visible to copy by hand.
    }
  }

  function whatsappUrl() {
    const lines = [
      `Hello ${config.appName}, I paid for VIP with ${method?.label || 'Mobile Money'}.`,
      `Plan: ${planName} (${rwf(monthly)})`,
      `Names: ${form.full_name}`,
      `Paid from: ${form.phone}`,
    ];
    if (form.provider) lines.push(`Network: ${form.provider}`);
    if (form.note) lines.push(`Note: ${form.note}`);
    return `https://wa.me/${config.whatsappNumber}?text=${encodeURIComponent(lines.join('\n'))}`;
  }

  async function onSubmit(e) {
    e.preventDefault();
    setErrors([]);
    setBusy(true);
    try {
      const res = await api('/api/subscribe', { method: 'POST', body: { ...form, provider: method?.label || '' } });
      const url = whatsappUrl();
      setWaLink(url);
      setStatus((s) => ({ ...s, request: res.request }));
      await refresh();
    } catch (err) {
      setErrors(err.data?.errors || [err.message]);
    } finally {
      setBusy(false);
    }
  }

  const request = status?.request;
  const subscribed = status?.subscribed ?? user?.subscribed;
  // Only the most important message shows, so the page fits on one screen.
  let notice = null;
  if (config.freeMode) {
    notice = (
      <Notice tone="ok" title="Movies are free right now">
        {config.freeMessage || 'watch and download everything without paying.'}{' '}
        <Link to="/" className="font-semibold text-white underline underline-offset-4 hover:text-white">Browse movies</Link>
      </Notice>
    );
  } else if (subscribed) {
    notice = (
      <Notice tone="ok" title="Your VIP is active">
        {status?.expiry ? <>runs until <span className="font-semibold text-white">{formatDate(status.expiry)}</span>. </> : null}
        <Link to="/" className="font-semibold text-white underline underline-offset-4 hover:text-white">Browse movies</Link>
      </Notice>
    );
  } else if (request?.status === 'pending') {
    notice = null; // The waiting card below says it.
  } else if (request?.status === 'rejected') {
    notice = <Notice tone="warn" title="Your last request wasn’t approved">check the payment with us on WhatsApp, or send a new request.</Notice>;
  } else if (reason === 'quality') {
    notice = <Notice title="HD is for VIP members">{params.get('hd') === 'none' ? 'this movie doesn’t have HD yet, but VIP gives you HD on every movie that has it.' : 'go VIP to watch in HD. MID and LOW stay free.'}</Notice>;
  } else if (reason === 'download') {
    notice = <Notice tone="warn" title="Downloads are for VIP members">go VIP to download any movie.</Notice>;
  } else {
    notice = <Notice title="Watching is free">VIP adds HD, where a movie has it, and downloads.</Notice>;
  }

  const price = rwf(monthly);
  const label = (id, text, optional) => (
    <label htmlFor={id} className="block text-[13px] font-semibold text-zinc-200 mb-1.5">
      {text}{optional && <span className="font-normal text-zinc-500"> (optional)</span>}
    </label>
  );

  return (
    <>
      {notice && <div className="-mt-1 mb-4">{notice}</div>}
        {!loading && !user ? (!config.freeMode && <GuestOffer price={price} open={!config.staticMode} />) : status === null ? (
          <div className="min-h-[280px]" aria-busy="true" />
        ) : subscribed || config.freeMode ? null : request?.status === 'pending' ? (
          // One payment at a time: no new request until this one is handled.
          <div className="rounded-2xl border border-white/[0.18] bg-white/[0.07] p-4 text-center">
            <span className="mx-auto grid place-items-center w-12 h-12 rounded-full bg-amber-500/10 ring-1 ring-amber-500/40">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400 animate-pulse" aria-hidden="true" />
            </span>
            <p className="mt-3 text-[16px] font-bold text-white">Request sent, waiting for approval</p>
            <p className="mt-1 text-[13.5px] leading-relaxed text-zinc-400">
              Paid from {request.phone} · sent {formatDate(request.created_at)}. We check the payment and turn on your access. Don’t pay again.
            </p>
            <a
              href={waLink || whatsappUrl()}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 w-full h-11 inline-flex items-center justify-center gap-2.5 rounded-xl border border-white/25 bg-white/[0.08] text-white text-[14px] font-semibold hover:border-emerald-500/60 transition-colors"
            >
              <WhatsAppIcon className="w-[18px] h-[18px] text-emerald-400" /> Taking long? Message us on WhatsApp
            </a>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="space-y-4">
            <div className="flex items-center justify-between gap-3 rounded-2xl vip-card px-4 py-3.5">
              <span className="flex items-center gap-2.5 text-[14px] font-semibold text-white">
                VIP monthly
              </span>
              <span className="text-[15px] font-extrabold text-white">{price}<span className="text-[13px] font-medium text-white/90"> / month</span></span>
            </div>
              {errors.length > 0 && (
                <div className="mb-3 rounded-xl border border-red-500/40 bg-red-700/10 px-4 py-2.5 text-[14px] text-red-200" role="alert">
                  <ul className="space-y-1">{errors.map((er) => <li key={er}>{er}</li>)}</ul>
                </div>
              )}
            {/* Step 1: pay with MoMo */}
            <div className="rounded-2xl border border-white/[0.18] bg-white/[0.07] p-4">
              <p className="flex items-center gap-2.5 text-[14px] font-bold text-white">
                <span className="grid place-items-center w-6 h-6 rounded-full bg-brand text-white text-[12px]">1</span>
                Pay {price} with {methods.length > 1 ? 'Mobile Money' : method?.label}
              </p>
              {methods.length > 1 && (
                <div className="mt-3 grid grid-cols-2 gap-2" role="radiogroup" aria-label="Pay with">
                  {methods.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      role="radio"
                      aria-checked={m.id === method.id}
                      onClick={() => setMethodId(m.id)}
                      className={`h-11 inline-flex items-center justify-center gap-2 rounded-xl border text-[14px] font-semibold transition-colors ${
                        m.id === method.id ? 'border-amber-400 bg-amber-400/10 text-white' : 'border-white/25 text-zinc-300 hover:border-white/30'
                      }`}
                    >
                      <span className={`w-2.5 h-2.5 rounded-full ${m.id === 'airtel' ? 'bg-red-500' : 'bg-amber-400'}`} aria-hidden="true" />
                      {m.label}
                    </button>
                  ))}
                </div>
              )}
              <div className="mt-3 flex items-center gap-2 rounded-xl border border-dashed border-amber-400/40 bg-amber-400/[0.06] pl-3 sm:pl-4 pr-1.5 min-h-14 py-1.5">
                <code className="flex-1 min-w-0 whitespace-nowrap overflow-x-auto scrollbar-hide font-mono text-[clamp(11.5px,3.15vw,19px)] font-bold sm:tracking-wide text-amber-200" aria-label="MoMo code">{ussd}</code>
                <button type="button" onClick={copyCode} aria-label="Copy code" className="shrink-0 inline-flex items-center justify-center gap-1.5 h-10 w-10 sm:w-auto sm:px-3 rounded-lg border border-white/25 text-[13px] font-semibold text-zinc-200 hover:border-white/30">
                  {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />} <span className="max-sm:sr-only">{copied ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <p className="mt-2 text-[12.5px] text-zinc-400">
                Sends {price} to <span className="font-semibold text-zinc-200">{method?.name ? `${method.name} · ` : ''}{momoDisplay}</span>
              </p>
              <a
                href={dialHref}
                className="mt-3 w-full h-12 inline-flex items-center justify-center gap-2.5 rounded-xl bg-gradient-to-b from-amber-400 to-amber-500 border border-amber-600 text-zinc-950 text-[15px] font-bold hover:from-amber-300 hover:to-amber-400 transition-colors"
              >
                <Smartphone className="w-5 h-5" aria-hidden="true" /> Pay {price}
              </a>
              <p className="mt-2 text-center text-[12px] text-zinc-500">
                Your phone opens the code: press call, then enter your PIN. On a computer, dial the code on your phone.
              </p>
            </div>

            {/* Step 2: tell us, then wait for access */}
            <div className="rounded-2xl border border-white/[0.18] bg-white/[0.07] p-4 space-y-3">
              <p className="flex items-center gap-2.5 text-[14px] font-bold text-white">
                <span className="grid place-items-center w-6 h-6 rounded-full bg-brand text-white text-[12px]">2</span>
                After paying, send your request
              </p>
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  {label('sub-name', 'Full name')}
                  <input id="sub-name" required autoComplete="name" className={field} value={form.full_name} onChange={set('full_name')} />
                </div>
                <div>
                  {label('sub-phone', 'Number you paid from')}
                  <input id="sub-phone" required type="tel" inputMode="numeric" autoComplete="tel" placeholder="07XXXXXXXX" pattern="^07[0-9]{8}$" title="Like 07XXXXXXXX" className={field} value={form.phone} onChange={set('phone')} />
                </div>
              </div>
              <button
                disabled={busy}
                className="w-full h-12 inline-flex items-center justify-center gap-2.5 rounded-xl bg-brand hover:bg-brand-dark border border-transparent text-white text-[15px] font-semibold  focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white transition-colors disabled:opacity-70"
              >
                {busy ? <span className="w-4 h-4 rounded-full border-2 border-white/40 border-t-white animate-spin" aria-hidden="true" /> : <Check className="w-5 h-5" aria-hidden="true" />}
                {busy ? 'Sending…' : 'I’ve paid, send request'}
              </button>
              <p className="text-center text-[12px] text-zinc-500">We check your payment, then turn on your access.</p>
            </div>
          </form>
        )}
    </>
  );
}

export function SubscribeModal() {
  return (
    <AuthModal title="Go VIP" width="max-w-[600px]">
      <SubscribeBody />
    </AuthModal>
  );
}

export default function Subscribe() {
  const { user } = useAuth();
  const wrap = 'max-w-[1520px] mx-auto px-4 sm:px-6 lg:px-8';
  return (
    <SiteLayout>
      {/* The page body fills exactly one screen under the header; the footer follows below. */}
      <div className={`${wrap} py-4 lg:py-5 min-h-[calc(100dvh-72px)] lg:min-h-[calc(100dvh-84px)] flex flex-col justify-center`}>
        <div className="w-full max-w-[600px] mx-auto rounded-3xl bg-zinc-950/[0.97] border border-white/[0.18] p-7 sm:p-9">
          <h1 className="text-[28px] leading-tight font-extrabold tracking-[-0.02em] text-white">{user?.subscribed ? 'My VIP' : 'Go VIP'}</h1>
          <span className="block mb-5" aria-hidden="true" />
          <SubscribeBody />
        </div>
      </div>
    </SiteLayout>
  );
}
