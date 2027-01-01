import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Share, SquarePlus, X } from 'lucide-react';
import { canInstall, install, isInstalled, isIos, onInstallChange } from '../pwa.js';

const DISMISSED_KEY = 'install-dismissed-at';
const ASK_AGAIN_MS = 14 * 24 * 60 * 60 * 1000;
const SHOW_AFTER_MS = 3000;

function recentlyDismissed() {
  try {
    return Date.now() - Number(localStorage.getItem(DISMISSED_KEY) || 0) < ASK_AGAIN_MS;
  } catch {
    return false;
  }
}

function rememberDismissed() {
  try {
    localStorage.setItem(DISMISSED_KEY, String(Date.now()));
  } catch { /* the card simply comes back next visit */ }
}

// Floats above the bottom menu. Stays away from the player and the admin pages.
export default function InstallPrompt() {
  const { pathname } = useLocation();
  const [available, setAvailable] = useState(canInstall);
  const [ready, setReady] = useState(false);
  const [closed, setClosed] = useState(recentlyDismissed);
  const ios = !isInstalled() && isIos();

  useEffect(() => onInstallChange(() => setAvailable(canInstall())), []);

  useEffect(() => {
    const t = setTimeout(() => setReady(true), SHOW_AFTER_MS);
    return () => clearTimeout(t);
  }, []);

  const hiddenHere = pathname.startsWith('/admin') || pathname.endsWith('/play');
  if (closed || !ready || hiddenHere || isInstalled() || !(available || ios)) return null;

  function close() {
    rememberDismissed();
    setClosed(true);
  }

  async function onInstall() {
    const accepted = await install();
    if (accepted) setClosed(true);
    else close();
  }

  return (
    <aside
      aria-label="Install the app"
      className="install-card fixed z-[65] inset-x-3 bottom-[calc(6rem+env(safe-area-inset-bottom))] md:inset-x-auto md:right-6 md:bottom-6 md:w-[390px] [@media(orientation:landscape)_and_(max-height:500px)]:hidden rounded-2xl border border-white/[0.18] bg-zinc-900/95 backdrop-blur-xl shadow-[0_24px_60px_-16px_rgba(0,0,0,0.95)] p-3.5"
    >
      <span className="absolute inset-x-5 top-0 h-px bg-gradient-to-r from-transparent via-white/40 to-transparent" aria-hidden="true" />
      <button
        type="button"
        onClick={close}
        aria-label="Close"
        className="absolute top-1.5 right-1.5 grid place-items-center w-9 h-9 rounded-full text-zinc-400 hover:text-white transition-colors"
      >
        <X className="w-[18px] h-[18px]" aria-hidden="true" />
      </button>

      <div className="flex items-center gap-3 pr-7">
        <img src="/icon-192.png" alt="" className="w-12 h-12 shrink-0 rounded-xl ring-1 ring-white/20" />
        <div className="min-w-0">
          <p className="text-[15px] font-bold text-white">Install TimeBox</p>
          <p className="text-[13px] leading-snug text-zinc-400">
            {available ? 'Open your movies faster, right from your home screen.' : 'Add it to your home screen in two steps.'}
          </p>
        </div>
      </div>

      {available ? (
        <div className="mt-3 grid grid-cols-2 gap-2.5">
          <button type="button" onClick={close} className="h-10 rounded-xl border border-white/25 bg-zinc-950/[0.97] text-[14px] font-semibold text-zinc-200 hover:border-white/50 transition-colors">
            Not now
          </button>
          <button type="button" onClick={onInstall} className="h-10 rounded-xl bg-brand hover:bg-brand-dark border border-transparent text-[14px] font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] transition-colors">
            Install
          </button>
        </div>
      ) : (
        <ol className="mt-3 space-y-2 text-[13.5px] text-zinc-200">
          <li className="flex items-center gap-2.5">
            <span className="grid place-items-center w-8 h-8 shrink-0 rounded-lg bg-white/[0.14] text-brand-light"><Share className="w-4 h-4" aria-hidden="true" /></span>
            <span>Tap <span className="font-semibold text-white">Share</span> in your browser</span>
          </li>
          <li className="flex items-center gap-2.5">
            <span className="grid place-items-center w-8 h-8 shrink-0 rounded-lg bg-white/[0.14] text-brand-light"><SquarePlus className="w-4 h-4" aria-hidden="true" /></span>
            <span>Choose <span className="font-semibold text-white">Add to Home Screen</span></span>
          </li>
        </ol>
      )}
    </aside>
  );
}
