import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation } from 'react-router-dom';
import VipLink from './VipLink.jsx';
import { ChevronRight, CircleUserRound, Clapperboard, Flame, Heart, House, Info, LayoutGrid, LogOut, X } from 'lucide-react';
import { useAuth } from '../AuthContext.jsx';
import BrandLogo from './BrandLogo.jsx';
import Icon from './BrandIcon.jsx';
import { SOCIALS } from '../socials.js';

const PAGES = [
  ['/', 'Home', House],
  ['/genres', 'Genres', LayoutGrid],
  ['/?list=trending', 'For you', Flame],
  ['/?list=recent', 'Recently added', Clapperboard],
  ['/saved', 'Saved', Heart],
  ['/about', 'About us', Info],
];

const YEAR = new Date().getFullYear();

const heading = 'px-3 mb-2 text-[13px] font-semibold tracking-normal text-zinc-400';

function Section({ title, children }) {
  return (
    <section className="px-4 pt-5">
      <h3 className={heading}>{title}</h3>
      <ul>{children}</ul>
    </section>
  );
}

const rowCls = 'group/s flex items-center gap-3.5 w-full h-[46px] px-3 rounded-xl text-[16px] font-medium text-zinc-100 hover:bg-white/[0.09] hover:text-white active:bg-white/[0.12] transition-colors';
const rowIcon = 'w-5 h-5 shrink-0 text-brand-light group-hover/s:text-white transition-colors';
const rowActive = 'bg-brand text-white hover:bg-brand';

// Phone sidebar: navigation plus everything the footer shows on larger screens.
export default function MobileSidebar({ open, onClose, onLogout }) {
  const { user, config } = useAuth();
  const location = useLocation();
  const here = location.pathname + location.search;
  const panelRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    panelRef.current?.querySelector('button, a')?.focus({ preventScroll: true });
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const phoneIntl = `+${String(config.whatsappNumber).replace(/^(\d{3})(\d{3})(\d{3})(\d{3})$/, '$1 $2 $3 $4')}`;

  // The Genres page is the phone version; wider screens keep the genre panel.
  function openGenres(e) {
    onClose();
    if (!window.matchMedia('(min-width: 768px)').matches) return;
    e.preventDefault();
    window.dispatchEvent(new Event('dataflims:open-genres'));
  }

  return createPortal(
    <div className={`fixed inset-0 z-[70] lg:hidden ${open ? '' : 'pointer-events-none'}`} style={{ position: 'fixed', inset: 0, visibility: open ? 'visible' : 'hidden', transition: `visibility 0s linear ${open ? '0s' : '300ms'}` }} inert={!open}>
      <div className={`absolute inset-0 bg-ink/70 backdrop-blur-sm transition-opacity duration-300 ${open ? 'opacity-100' : 'opacity-0'}`} onClick={onClose} aria-hidden="true" />
      <aside
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Menu"
        className={`panel-blue absolute inset-y-3 right-3 w-[min(330px,calc(100vw-3.5rem))] flex flex-col overflow-hidden rounded-[22px] shadow-[-20px_0_80px_-10px_rgba(0,0,0,0.9)] transition-transform duration-300 ease-out ${open ? 'translate-x-0' : 'translate-x-[110%]'}`}
      >
        <div className="flex items-center justify-between pl-5 pr-3 h-[66px] shrink-0 border-b border-white/[0.16]">
          <BrandLogo className="h-9" />
          <button type="button" onClick={onClose} aria-label="Close menu" className="grid place-items-center w-11 h-11 rounded-xl bg-white/[0.12] text-white hover:bg-white/20 hover:text-white transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain pb-6">
          {/* Account */}
          <div className="px-4 pt-4">
            {user ? (
              <div className="flex items-center gap-3 rounded-2xl border border-white/[0.18] bg-white/[0.08] p-3">
                <span className="grid place-items-center w-11 h-11 shrink-0 rounded-full bg-gradient-to-br from-[#2f6fc4] to-[#1c2f49] text-[17px] font-bold uppercase text-white">{user.username.slice(0, 1)}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold text-white truncate">{user.username}</span>
                  <span className={`block text-[12px] ${user.subscribed ? 'text-emerald-400' : 'text-zinc-400'}`}>{user.subscribed ? 'VIP active' : 'Free plan'}</span>
                </span>
                {!user.subscribed && (
                  <VipLink size="sm" onClick={onClose} />
                )}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5">
              <Link to="/login" state={{ background: location }} onClick={onClose} className="flex items-center justify-center gap-2 h-[46px] rounded-xl bg-white/[0.12] hover:bg-white/20 border border-white/25 text-white text-[15px] font-semibold transition-colors">
                <CircleUserRound className="w-5 h-5" /> Login
              </Link>
              <VipLink onClick={onClose} />
              </div>
            )}
          </div>

          <Section title="Browse">
            {PAGES.map(([to, label, PageIcon]) => {
              const active = here === to;
              return (
                <li key={to}>
                  <Link to={to} onClick={to === '/genres' ? openGenres : onClose} aria-current={active ? 'page' : undefined} className={`${rowCls} ${active ? rowActive : ''}`}>
                    <PageIcon className={active ? 'w-5 h-5 shrink-0 text-white' : rowIcon} />
                    {label}
                    <ChevronRight className="ml-auto w-4 h-4 text-zinc-500" />
                  </Link>
                </li>
              );
            })}
          </Section>

          <section className="px-4 pt-5">
            <h3 className={heading}>Follow us</h3>
            <ul className="flex gap-2.5 px-3">
              {SOCIALS.map(([key, label]) => {
                const url = config.social?.[key];
                const round = 'grid place-items-center w-11 h-11 rounded-full border transition-colors';
                return (
                  <li key={key}>
                    {url ? (
                      <a href={url} target="_blank" rel="noopener noreferrer" aria-label={label} className={`${round} border-white/30 bg-white/[0.1] text-white hover:border-brand-light`}><Icon name={key} className="w-5 h-5" /></a>
                    ) : (
                      <span role="img" aria-label={label} title={label} className={`${round} border-white/30 text-zinc-200`}><Icon name={key} className="w-5 h-5" /></span>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>

          <Section title="Contact">
            <li><a href={`tel:+${config.whatsappNumber}`} className={rowCls}><Icon name="phone" className={rowIcon} />{phoneIntl}</a></li>
            <li><a href={`https://wa.me/${config.whatsappNumber}`} target="_blank" rel="noopener noreferrer" className={rowCls}><Icon name="whatsapp" className="w-5 h-5 shrink-0 text-[#25d366]" />WhatsApp us</a></li>
            {config.contactEmail && <li><a href={`mailto:${config.contactEmail}`} className={rowCls}><Icon name="mail" className={rowIcon} />{config.contactEmail}</a></li>}
          </Section>

          {user && (
            <div className="px-4 pt-5">
              <button type="button" onClick={onLogout} className="flex items-center justify-center gap-2 w-full h-12 rounded-xl border border-white/25 text-[15px] font-semibold text-zinc-200 hover:border-white/50 hover:text-white transition-colors">
                <LogOut className="w-[18px] h-[18px]" /> Log out
              </button>
            </div>
          )}

          <p className="px-5 pt-6 text-center text-[12px] leading-relaxed text-zinc-500">
            © {YEAR} Agasobanuye {config.appName}. All rights reserved.
            <br />
            Made by{' '}
            <a href="https://yves-mu.vercel.app/" target="_blank" rel="noopener noreferrer" className="font-semibold text-zinc-300 hover:text-white">YvesStack</a>
          </p>
        </div>
      </aside>
    </div>,
    document.body,
  );
}
