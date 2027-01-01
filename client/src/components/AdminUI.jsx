import { useCallback, useEffect, useRef, useState } from 'react';
import { Trash2, X } from 'lucide-react';

export const field = 'w-full h-11 rounded-xl bg-white/[0.05] border border-white/15 px-3.5 text-[14.5px] text-white placeholder:text-zinc-500 hover:border-red-600/50 focus:outline-none focus:border-red-600 transition-colors';

export function Label({ htmlFor, children, optional }) {
  return (
    <label htmlFor={htmlFor} className="block text-[13px] font-semibold text-zinc-200 mb-1.5">
      {children}{optional && <span className="font-normal text-zinc-500"> (optional)</span>}
    </label>
  );
}

export function ErrorList({ errors }) {
  if (!errors?.length) return null;
  return (
    <div className="rounded-xl border border-red-600/40 bg-red-700/10 px-4 py-2.5 text-[14px] text-red-200" role="alert">
      <ul className="space-y-1">{errors.map((er) => <li key={er}>{er}</li>)}</ul>
    </div>
  );
}

// Escape closes, and the page behind stops scrolling while a window is open.
function useWindowBehaviour(open, onClose) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && onClose();
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);
}

// Floating window: centred on desktop, a bottom sheet on phones.
// With onSubmit the window is a <form> and footer holds its buttons.
export function Modal({ open, onClose, title, onSubmit, footer, children, width = 'sm:max-w-[680px]' }) {
  useWindowBehaviour(open, onClose);
  const Box = onSubmit ? 'form' : 'div';
  return (
    <div className={`fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-6 ${open ? '' : 'pointer-events-none'}`} inert={!open}>
      <div className={`absolute inset-0 bg-black/60 backdrop-blur-sm transition-opacity ${open ? 'opacity-100' : 'opacity-0'}`} onClick={onClose} aria-hidden="true" />
      <Box
        onSubmit={onSubmit}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`relative w-full ${width} max-h-[92dvh] sm:max-h-[min(880px,calc(100dvh-48px))] flex flex-col bg-zinc-950 border border-white/10 rounded-t-3xl sm:rounded-3xl shadow-[0_40px_120px_-20px_rgba(0,0,0,0.95)] transition-all duration-300 ${
          open ? 'opacity-100 translate-y-0 sm:scale-100' : 'opacity-0 translate-y-full sm:translate-y-4 sm:scale-95'
        }`}
      >
        <span className="sm:hidden mx-auto mt-2.5 h-1 w-10 rounded-full bg-white/20" aria-hidden="true" />
        <div className="flex items-center justify-between px-5 sm:px-6 h-14 sm:h-16 shrink-0 border-b border-white/[0.06]">
          <p className="text-[18px] font-extrabold text-white truncate">{title}</p>
          <button type="button" onClick={onClose} aria-label="Close" className="grid place-items-center w-9 h-9 shrink-0 rounded-full border border-white/15 text-zinc-300 hover:border-red-600 hover:text-red-500">
            <X className="w-[18px] h-[18px]" />
          </button>
        </div>
        <div className="admin-scroll flex-1 min-h-0 overflow-y-auto px-5 sm:px-6 py-5 space-y-4">{children}</div>
        {footer && <div className="flex gap-3 px-5 sm:px-6 py-4 shrink-0 border-t border-white/[0.06]">{footer}</div>}
      </Box>
    </div>
  );
}

export function ModalButtons({ onCancel, busy, children }) {
  return (
    <>
      <button type="button" onClick={onCancel} className="h-11 px-5 rounded-xl border border-white/15 text-[14px] font-semibold text-zinc-200 hover:border-red-600/60">Cancel</button>
      <button disabled={busy} className="flex-1 h-11 rounded-xl bg-red-700 border border-red-800 text-[14px] font-semibold text-white hover:bg-red-600 disabled:opacity-70">
        {busy ? 'Saving…' : children}
      </button>
    </>
  );
}

const TONES = {
  danger: { ring: 'bg-red-700/15 ring-red-600/40 text-red-500', glow: 'bg-red-600/20', button: 'bg-red-700 border-red-800 hover:bg-red-600' },
  success: { ring: 'bg-emerald-500/15 ring-emerald-500/40 text-emerald-400', glow: 'bg-emerald-500/20', button: 'bg-emerald-600 border-emerald-700 hover:bg-emerald-500' },
};

// Confirmation window. Use with useConfirm():
// ask({ title, message, name, image, confirmLabel, onConfirm, tone: 'danger' | 'success', icon, blocked }).
// blocked: only explains why the action can't happen, with a single close button.
function ConfirmDialog({ open, req, onClose }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const cancelRef = useRef(null);
  const close = useCallback(() => !busy && onClose(), [busy, onClose]);
  useWindowBehaviour(open, close);

  useEffect(() => {
    if (open) {
      setBusy(false);
      setError('');
      setTimeout(() => cancelRef.current?.focus(), 50);
    }
  }, [open]);

  const tone = TONES[req?.tone] || TONES.danger;
  const Icon = req?.icon || Trash2;

  async function confirm() {
    setBusy(true);
    setError('');
    try {
      await req.onConfirm();
      onClose();
    } catch (err) {
      setError(err.data?.message || err.message || 'Could not delete. Try again.');
      setBusy(false);
    }
  }

  return (
    <div className={`fixed inset-0 z-[60] flex items-end sm:items-center justify-center sm:p-6 ${open ? '' : 'pointer-events-none'}`} inert={!open}>
      <div className={`absolute inset-0 bg-black/70 backdrop-blur-sm transition-opacity ${open ? 'opacity-100' : 'opacity-0'}`} onClick={close} aria-hidden="true" />
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby="confirm-message"
        className={`relative w-full sm:max-w-[420px] bg-zinc-950 border border-white/10 rounded-t-3xl sm:rounded-3xl shadow-[0_40px_120px_-20px_rgba(0,0,0,0.95)] p-6 pt-7 text-center transition-all duration-200 ${
          open ? 'opacity-100 translate-y-0 sm:scale-100' : 'opacity-0 translate-y-full sm:translate-y-3 sm:scale-95'
        }`}
      >
        <span className={`relative mx-auto grid place-items-center w-14 h-14 rounded-full ring-1 ${tone.ring}`}>
          <span className={`absolute inset-0 rounded-full blur-xl ${tone.glow}`} aria-hidden="true" />
          <Icon className="relative w-6 h-6" aria-hidden="true" />
        </span>
        <p id="confirm-title" className="mt-4 text-[19px] font-extrabold text-white">{req?.title || 'Delete this?'}</p>
        {req?.name && (
          <div className="mt-4 mx-auto flex items-center gap-3 max-w-full w-fit rounded-xl border border-white/10 bg-white/[0.04] p-2 pr-4 text-left">
            {req.image !== undefined && (req.image
              ? <img src={req.image} alt="" className={`object-cover shrink-0 ${req.round ? 'w-10 h-10 rounded-full' : 'w-9 h-12 rounded-md'}`} />
              : <span className={`shrink-0 bg-white/[0.06] ${req.round ? 'w-10 h-10 rounded-full' : 'w-9 h-12 rounded-md'}`} />)}
            <span className="min-w-0 text-[14.5px] font-semibold text-white truncate">{req.name}</span>
          </div>
        )}
        <p id="confirm-message" className="mt-3 text-[14px] leading-relaxed text-zinc-400">{req?.message || 'This cannot be undone.'}</p>
        {error && <p className="mt-3 text-[13.5px] text-red-300" role="alert">{error}</p>}
        <div className="mt-6 flex gap-3">
          <button ref={cancelRef} type="button" onClick={close} className="flex-1 h-11 rounded-xl border border-white/15 text-[14px] font-semibold text-zinc-200 hover:border-white/30">
            {req?.blocked ? 'Got it' : 'Cancel'}
          </button>
          {!req?.blocked && (
            <button type="button" onClick={confirm} disabled={busy} className={`flex-1 inline-flex items-center justify-center gap-2 h-11 rounded-xl border text-[14px] font-semibold text-white disabled:opacity-70 ${tone.button}`}>
              <Icon className="w-4 h-4" aria-hidden="true" /> {busy ? 'Working…' : (req?.confirmLabel || 'Delete')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function useConfirm() {
  const [req, setReq] = useState(null);
  const [open, setOpen] = useState(false);
  const ask = useCallback((r) => {
    setReq(r);
    setOpen(true);
  }, []);
  const onClose = useCallback(() => setOpen(false), []);
  return [ask, <ConfirmDialog key="confirm" open={open} req={req} onClose={onClose} />];
}

// Row action button used in admin lists.
export function IconButton({ title, onClick, danger = false, children, ...rest }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className={`grid place-items-center w-9 h-9 rounded-xl border border-white/10 bg-white/[0.03] transition-colors ${
        danger ? 'text-zinc-400 hover:border-red-600/60 hover:bg-red-700/15 hover:text-red-400' : 'text-zinc-300 hover:border-white/30 hover:text-white'
      }`}
      {...rest}
    >
      {children}
    </button>
  );
}

// Segmented filter tabs with counts.
export function Tabs({ value, onChange, items, label }) {
  return (
    <div className="flex items-center gap-1 p-1 rounded-xl border border-white/10 bg-white/[0.03] overflow-x-auto scrollbar-hide" role="tablist" aria-label={label}>
      {items.map((it) => (
        <button
          key={it.value}
          type="button"
          role="tab"
          aria-selected={value === it.value}
          onClick={() => onChange(it.value)}
          className={`shrink-0 inline-flex items-center gap-2 h-9 px-3.5 rounded-lg text-[13.5px] font-semibold transition-colors ${
            value === it.value ? 'bg-white text-zinc-950' : 'text-zinc-400 hover:text-white'
          }`}
        >
          {it.label}
          {it.count !== undefined && (
            <span className={`min-w-5 h-5 px-1.5 inline-grid place-items-center rounded-full text-[11px] tabular-nums ${
              value === it.value ? 'bg-zinc-950/10 text-zinc-700' : it.alert && it.count ? 'bg-red-700 text-white' : 'bg-white/[0.08] text-zinc-400'
            }`}>{it.count}</span>
          )}
        </button>
      ))}
    </div>
  );
}

export function SearchBox({ value, onChange, placeholder }) {
  return (
    <label className="relative flex-1 max-w-md">
      <span className="sr-only">{placeholder}</span>
      <svg className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path strokeLinecap="round" d="m20 20-3.5-3.5" /></svg>
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className={`${field} pl-10`} />
    </label>
  );
}

export function EmptyState({ icon: Icon, title, children, action }) {
  return (
    <div className="flex-1 grid place-items-center px-4 py-14 text-center">
      <div>
        <span className="mx-auto grid place-items-center w-14 h-14 rounded-full bg-red-700/15 ring-1 ring-red-600/40 text-red-500">
          <Icon className="w-6 h-6" aria-hidden="true" />
        </span>
        <p className="mt-4 text-[16px] font-bold text-white">{title}</p>
        {children && <p className="mt-1 text-[14px] text-zinc-400 max-w-sm mx-auto">{children}</p>}
        {action && <div className="mt-5">{action}</div>}
      </div>
    </div>
  );
}

export function sqlDate(value, withTime = false) {
  if (!value) return '';
  const d = new Date(`${String(value).replace(' ', 'T')}Z`);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleString(undefined, withTime
    ? { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }
    : { day: 'numeric', month: 'short', year: 'numeric' });
}

export function timeAgo(value) {
  const then = new Date(`${String(value).replace(' ', 'T')}Z`).getTime();
  const m = Math.max(0, Math.round((Date.now() - then) / 60000));
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const days = Math.round(h / 24);
  return `${days} day${days === 1 ? '' : 's'} ago`;
}
