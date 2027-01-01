import { useEffect, useState } from 'react';
import { Link, Navigate, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { CreditCard, ExternalLink, Film, LayoutDashboard, LogOut, Menu, Mic, Settings, Users, X } from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';

const NAV = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/movies', label: 'Movies', icon: Film },
  { to: '/admin/translators', label: 'Translators', icon: Mic },
  { to: '/admin/payments', label: 'Payments', icon: CreditCard, badge: 'pending_payments', hint: 'waiting for approval' },
  { to: '/admin/users', label: 'Users', icon: Users, badge: 'new_users', hint: 'new since you last looked' },
  { to: '/admin/settings', label: 'Settings', icon: Settings },
];

const SEEN_KEY = 'dataflims_admin_seen_user';
const BADGE_EVENT = 'admin:badges';

// Ask the menu to refresh its counts, e.g. right after approving a payment.
export function refreshAdminBadges() {
  window.dispatchEvent(new Event(BADGE_EVENT));
}

function readSeen() {
  try {
    return Number(localStorage.getItem(SEEN_KEY) || 0);
  } catch {
    return 0;
  }
}

function writeSeen(id) {
  try {
    localStorage.setItem(SEEN_KEY, String(id));
  } catch {
    // Storage blocked: the Users badge just stays at zero.
  }
}

// Counts for the menu: waiting payments, and users who joined since the Users page was last opened.
function useBadges(enabled) {
  const { pathname } = useLocation();
  const onUsers = pathname.startsWith('/admin/users');
  const [counts, setCounts] = useState({});

  useEffect(() => {
    if (!enabled) return undefined;
    let alive = true;
    async function load() {
      try {
        const seen = readSeen();
        const res = await api(`/api/admin/badges?since=${seen}`);
        // First visit, or looking at the Users page now: everyone so far counts as seen.
        if (!seen || onUsers) writeSeen(res.latest_user_id);
        if (alive) setCounts({ ...res, new_users: !seen || onUsers ? 0 : res.new_users });
      } catch {
        // Keep the last counts; the next tick tries again.
      }
    }
    load();
    const timer = setInterval(load, 30000);
    const onFocus = () => document.visibilityState === 'visible' && load();
    window.addEventListener(BADGE_EVENT, load);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      alive = false;
      clearInterval(timer);
      window.removeEventListener(BADGE_EVENT, load);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [enabled, onUsers]);

  return counts;
}

function Badge({ n, tone }) {
  if (!n) return null;
  return (
    <span className={`ml-auto min-w-[22px] h-[22px] px-1.5 inline-grid place-items-center rounded-full text-[11.5px] font-bold tabular-nums ${
      tone === 'alert' ? 'bg-red-600 text-white shadow-[0_0_12px_rgba(220,38,38,0.6)]' : 'bg-white text-zinc-950'
    }`}>
      {n > 99 ? '99+' : n}
    </span>
  );
}

function NavItems({ onPick, counts = {} }) {
  return (
    <ul className="space-y-1">
      {NAV.map(({ to, label, icon: Icon, end, badge, hint }) => (
        <li key={to}>
          <NavLink
            to={to}
            end={end}
            onClick={onPick}
            aria-label={badge && counts[badge] ? `${label}, ${counts[badge]} ${hint}` : undefined}
            className={({ isActive }) => `group flex items-center gap-3 h-11 px-3 rounded-xl text-[14.5px] font-medium transition-colors ${
              isActive ? 'bg-red-700/15 text-red-400 ring-1 ring-inset ring-red-600/50' : 'text-zinc-300 hover:bg-white/[0.05] hover:text-white'
            }`}
          >
            <Icon className="w-[18px] h-[18px]" aria-hidden="true" />
            {label}
            {badge && <Badge n={counts[badge]} tone={badge === 'pending_payments' ? 'alert' : 'info'} />}
          </NavLink>
        </li>
      ))}
    </ul>
  );
}

// Shown while the site checks who is signed in, so nobody sees the dashboard before that is known.
export function AdminChecking() {
  return (
    <div className="min-h-screen grid place-items-center bg-ink" role="status" aria-label="Checking your sign-in">
      <div className="flex flex-col items-center gap-4">
        <img src="/brand-logo.png" alt="" className="h-16 w-auto object-contain" />
        <span className="w-9 h-9 rounded-full border-[3px] border-white/15 border-t-red-600 animate-spin" aria-hidden="true" />
      </div>
    </div>
  );
}

// Shell for admin pages: sidebar on desktop, top bar with a slide-out menu on phones.
// fill: on large screens the page is exactly one screen tall and children share the leftover height.
export default function AdminLayout({ title, actions, children, fill = false }) {
  const { admin, loading, refresh, setAdmin } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const counts = useBadges(Boolean(admin));
  const total = (counts.pending_payments || 0) + (counts.new_users || 0);

  async function logout() {
    await api('/api/admin/logout', { method: 'POST', body: {} });
    navigate('/admin/login', { replace: true });
    setAdmin(null);
    await refresh();
  }

  // Nothing of the dashboard is drawn until the visitor is known to be an admin.
  // Signed out: straight to the sign-in page, which brings them back here afterwards.
  if (loading) return <AdminChecking />;
  if (!admin) return <Navigate to="/admin/login" replace state={{ from: location.pathname + location.search }} />;

  const side = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between h-[72px] px-5 border-b border-white/[0.06] shrink-0">
        <Link to="/admin" className="flex items-center gap-2.5">
          <img src="/brand-logo.png" alt="" className="h-11 w-auto object-contain" />
          <span className="px-2 h-6 inline-flex items-center rounded-full border border-red-600/50 bg-red-700/10 text-[11px] font-bold text-red-400">Admin</span>
        </Link>
        <button type="button" onClick={() => setOpen(false)} aria-label="Close menu" className="lg:hidden grid place-items-center w-9 h-9 rounded-full border border-white/15 text-zinc-300">
          <X className="w-[18px] h-[18px]" />
        </button>
      </div>
      <nav className="flex-1 overflow-y-auto p-3" aria-label="Admin">
        <NavItems onPick={() => setOpen(false)} counts={counts} />
      </nav>
      <div className="p-3 border-t border-white/[0.06] space-y-1 shrink-0">
        <a href="/" target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 h-11 px-3 rounded-xl text-[14px] text-zinc-400 hover:bg-white/[0.05] hover:text-white transition-colors">
          <ExternalLink className="w-[18px] h-[18px]" aria-hidden="true" /> View site
        </a>
        <button type="button" onClick={logout} className="w-full flex items-center gap-3 h-11 px-3 rounded-xl text-[14px] text-zinc-400 hover:bg-red-700/10 hover:text-red-400 transition-colors">
          <LogOut className="w-[18px] h-[18px]" aria-hidden="true" /> Log out{admin ? ` ${admin.username}` : ''}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-ink text-gray-100 font-sans">
      <aside className="hidden lg:block fixed inset-y-0 left-0 w-64 bg-zinc-950/80 border-r border-white/[0.06]">{side}</aside>

      {/* Phones and tablets */}
      <header className="lg:hidden sticky top-0 z-40 flex items-center justify-between h-16 px-4 bg-ink/90 backdrop-blur-xl border-b border-white/[0.06]">
        <Link to="/admin" className="flex items-center gap-2">
          <img src="/brand-logo.png" alt="" className="h-10 w-auto object-contain" />
          <span className="px-2 h-6 inline-flex items-center rounded-full border border-red-600/50 bg-red-700/10 text-[11px] font-bold text-red-400">Admin</span>
        </Link>
        <button type="button" onClick={() => setOpen(true)} aria-label={total ? `Open menu, ${total} updates` : 'Open menu'} className="relative grid place-items-center w-10 h-10 rounded-xl border border-white/20 bg-white/[0.05]">
          <Menu className="w-5 h-5" />
          {total > 0 && (
            <span className="absolute -top-1.5 -right-1.5 min-w-5 h-5 px-1 grid place-items-center rounded-full bg-red-600 text-[11px] font-bold text-white ring-2 ring-ink">{total > 99 ? '99+' : total}</span>
          )}
        </button>
      </header>
      <div className={`lg:hidden fixed inset-0 z-50 ${open ? '' : 'pointer-events-none'}`} inert={!open}>
        <div className={`absolute inset-0 bg-black/60 backdrop-blur-sm transition-opacity ${open ? 'opacity-100' : 'opacity-0'}`} onClick={() => setOpen(false)} aria-hidden="true" />
        <aside className={`absolute inset-y-0 left-0 w-[min(280px,85vw)] bg-ink border-r border-white/10 transition-transform duration-300 ${open ? 'translate-x-0' : '-translate-x-full'}`}>{side}</aside>
      </div>

      <main className={`lg:pl-64 ${fill ? 'lg:h-[100dvh] lg:flex lg:flex-col' : ''}`}>
        <div className={`w-full max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 py-5 lg:py-6 ${fill ? 'lg:flex-1 lg:min-h-0 lg:flex lg:flex-col' : ''}`}>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
            <div>
              <h1 className="text-[24px] sm:text-[26px] font-extrabold tracking-tight text-white">{title}</h1>
              <span className="block mt-1.5 h-[3px] w-12 rounded-full bg-red-600" aria-hidden="true" />
            </div>
            {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
