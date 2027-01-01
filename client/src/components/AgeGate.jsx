import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ADULT } from '../genres.js';

const KEY = 'age-confirmed';
let confirmed = false; // also kept here, for browsers that block storage

function isConfirmed() {
  try {
    return confirmed || localStorage.getItem(KEY) === '1';
  } catch {
    return confirmed;
  }
}

export const isAdult = (movie) => Boolean(movie?.genres?.includes(ADULT));

// Asks the visitor's age before showing what is inside. The answer is remembered on the device.
export default function AgeGate({ children }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(isConfirmed);
  if (open) return children;

  function confirm() {
    confirmed = true;
    try { localStorage.setItem(KEY, '1'); } catch { /* asked again next visit */ }
    setOpen(true);
  }

  const button = 'h-12 rounded-xl text-[16px] font-semibold text-white transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white';
  return (
    <section className="min-h-[70dvh] grid place-items-center px-5 py-10 font-sans">
      <div className="w-full max-w-[440px] rounded-3xl border border-white/[0.18] bg-zinc-950/[0.97] p-7 sm:p-9 text-center">
        <span className="mx-auto grid place-items-center w-16 h-16 rounded-full border border-brand-light/50 bg-brand/25 text-[20px] font-bold text-white" aria-hidden="true">{ADULT}</span>
        <h1 className="mt-5 text-[26px] leading-tight font-semibold text-white">Are you 18 or older?</h1>
        <p className="mt-2 text-[16px] leading-relaxed text-zinc-300">This part of the site is for adults only.</p>
        <div className="mt-6 grid grid-cols-2 gap-3">
          <button type="button" onClick={() => navigate('/', { replace: true })} className={`${button} border border-white/30 bg-white/[0.08] hover:border-white/60`}>No, go back</button>
          <button type="button" onClick={confirm} className={`${button} bg-brand hover:bg-brand-dark`}>Yes, I am</button>
        </div>
      </div>
    </section>
  );
}
