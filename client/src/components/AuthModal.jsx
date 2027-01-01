import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import AuthCard, { AuthSplit } from './AuthCard.jsx';
import useCloseAuth from '../useCloseAuth.js';

export default function AuthModal({ title, children, width = 'max-w-[460px]', split = false, tabs = null }) {
  const close = useCloseAuth();
  const panelRef = useRef(null);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [close]);

  useEffect(() => {
    // On a phone this would open the keyboard over the form before it has been seen.
    if (window.matchMedia('(hover: hover)').matches) panelRef.current?.querySelector('input')?.focus({ preventScroll: true });
  }, [title]);

  return createPortal(
    <div className="fixed inset-0 z-[80] overflow-y-auto overscroll-contain" role="dialog" aria-modal="true" aria-label={title}>
      <div className="auth-backdrop fixed inset-0 bg-ink/75 backdrop-blur-md" onClick={close} aria-hidden="true" />
      {/* Phones: a sheet anchored to the bottom. Larger screens: a centred window. */}
      <div className="relative min-h-full flex items-end sm:grid sm:place-items-center pt-16 sm:px-4 sm:py-10 pointer-events-none">
        <div ref={panelRef} className={`pointer-events-auto w-full ${split ? 'max-w-[920px]' : width}`}>
          {split
            ? <AuthSplit title={title} onClose={close} tabs={tabs} sheet>{children}</AuthSplit>
            : <AuthCard title={title} onClose={close} width={width} sheet>{children}</AuthCard>}
        </div>
      </div>
    </div>,
    document.body,
  );
}
