import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { useAuth } from '../AuthContext.jsx';

export default function GenreDrawer({ open, onClose, genres, total, activeGenre, whatsappHref, whatsappDisplay }) {
  const { config } = useAuth();
  const panelRef = useRef(null);

  // No scroll lock: hiding the page scrollbar would shift the whole layout sideways.
  useEffect(() => {
    if (!open) return undefined;
    panelRef.current?.querySelector('a, button')?.focus({ preventScroll: true });
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);


  return createPortal(
    <div className={`fixed inset-0 z-[70] ${open ? '' : 'pointer-events-none'}`} style={{ position: 'fixed', inset: 0, visibility: open ? 'visible' : 'hidden', transition: `visibility 0s linear ${open ? '0s' : '300ms'}` }} inert={!open}>
      <div
        className={`absolute inset-0 bg-ink/70 backdrop-blur-sm transition-opacity duration-300 ${open ? 'opacity-100' : 'opacity-0'}`}
        onClick={onClose}
      />
      <aside
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Browse by genre"
        // The green free-mode bar pushes the header down, so the window starts lower too.
        style={config.freeMode ? { marginTop: 30, maxHeight: 'calc(100dvh - 130px)' } : undefined}
        className={`absolute top-[84px] lg:top-[96px] left-3 sm:left-6 lg:left-[max(2rem,calc((100vw-1520px)/2+2rem))] w-[min(300px,calc(100vw-1.5rem))] md:w-[300px] max-h-[calc(100dvh-100px)] flex flex-col panel-blue overflow-hidden rounded-[22px] shadow-[0_40px_100px_-20px_rgba(0,0,0,0.95)] origin-top-left transition-all duration-300 ease-out ${
          open ? 'opacity-100 translate-y-0 scale-100' : 'opacity-0 -translate-y-2 scale-[0.97]'
        }`}
      >
        <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-white/[0.16] shrink-0">
          <div>
            <p className="font-display font-extrabold text-xl text-white leading-tight">Genres</p>
            <p className="text-[13px] text-zinc-400 mt-0.5">
              {genres.length} genres{total != null ? `, ${total} ${total === 1 ? 'movie' : 'movies'}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close genres"
            className="grid place-items-center w-10 h-10 rounded-xl bg-white/[0.12] text-white hover:bg-white/20 transition-colors"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
        </div>

        <nav className="flex-1 min-h-0 overflow-y-auto scrollbar-hide px-2 py-2" aria-label="Genres">
          <ul>
            {genres.map((g) => {
              const active = activeGenre === g.name;
              return (
                <li key={g.name}>
                  <Link
                    to={`/?genre=${encodeURIComponent(g.name)}`}
                    onClick={onClose}
                    aria-current={active ? 'page' : undefined}
                    className={`group flex items-center gap-3 px-3 py-2.5 rounded-xl border transition-colors ${
                      active ? 'bg-brand border-brand' : 'border-transparent hover:bg-white/[0.1]'
                    }`}
                  >
                    <span className={`flex-1 text-[15px] font-medium ${active ? 'text-white' : g.count === 0 ? 'text-zinc-500 group-hover:text-zinc-200' : 'text-zinc-100 group-hover:text-white'}`}>
                      {g.name}
                    </span>
                    {g.count != null && <span className="text-[13px] tabular-nums text-zinc-300">{g.count}</span>}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <a
          href={whatsappHref}
          target="_blank"
          rel="noopener noreferrer"
          className="mx-3 mb-3 flex items-center gap-3 px-3 py-2.5 rounded-xl border border-white/[0.18] hover:border-[#25d366]/60 transition-colors shrink-0"
        >
          <span className="grid place-items-center w-8 h-8 shrink-0 rounded-full bg-[#25d366]/15 text-[#25d366]" aria-hidden="true">
            <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor"><path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38a9.9 9.9 0 0 0 4.74 1.21c5.46 0 9.91-4.45 9.91-9.91S17.5 2 12.04 2Z" /></svg>
          </span>
          <span className="leading-tight">
            <span className="block text-sm font-semibold text-white">Can't find a movie?</span>
            <span className="block text-[13px] text-zinc-400">WhatsApp {whatsappDisplay}</span>
          </span>
        </a>
      </aside>
    </div>,
    document.body,
  );
}
