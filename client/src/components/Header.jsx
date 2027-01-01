import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../AuthContext.jsx';
import { api, load, peek } from '../api.js';
import GenreDrawer from './GenreDrawer.jsx';
import MobileSidebar from './MobileSidebar.jsx';
import { ADULT, STANDARD_GENRES } from '../genres.js';
import BrandLogo from './BrandLogo.jsx';
import VipLink from './VipLink.jsx';

function lastAccountState() {
  try {
    return localStorage.getItem('account-state') || '';
  } catch {
    return '';
  }
}

function SearchIcon({ className = 'w-4 h-4' }) {
  return (
    <svg className={className} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="11" cy="11" r="7" />
      <path strokeLinecap="round" d="m20 20-3.5-3.5" />
    </svg>
  );
}

// A main menu entry: a link, or a button when it opens a panel.
function NavItem({ active, children, ...props }) {
  const As = props.to ? Link : 'button';
  return (
    <As
      {...props}
      {...(props.to ? {} : { type: 'button' })}
      aria-current={active ? 'page' : undefined}
      className={`inline-flex items-center gap-2 h-11 text-[16px] font-medium whitespace-nowrap rounded transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white ${
        active ? 'text-white' : 'text-zinc-200 hover:text-white'
      }`}
    >
      {children}
    </As>
  );
}

const boxButton = 'hidden lg:inline-flex items-center justify-center h-[46px] rounded-xl text-[16px] font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white';
const quietButton = 'bg-white/[0.12] border border-white/[0.18] text-white hover:bg-white/[0.16]';

export default function Header() {
  const { user, config, loading, setUser } = useAuth();
  // Until the account arrives, go by what it was last time, so "Login" never flashes for someone signed in.
  const expected = !user && loading ? lastAccountState() : '';
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const [genreData, setGenreData] = useState(() => peek('/api/genres') ?? null);
  const [query, setQuery] = useState(params.get('q') || '');
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  // On computers the search box takes the menu's place while it is open; phones always show it.
  const [searchOpen, setSearchOpen] = useState(false);
  const [genresOpen, setGenresOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const searchRef = useRef(null);
  const accountRef = useRef(null);
  const activeGenre = params.get('genre') || '';

  useEffect(() => {
    load('/api/genres').then(setGenreData).catch(() => {});
  }, []);

  useEffect(() => {
    setQuery(params.get('q') || '');
  }, [params]);

  useEffect(() => {
    setMenuOpen(false);
    setGenresOpen(false);
    setAccountOpen(false);
  }, [location.pathname, location.search, location.hash]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (searchOpen) searchRef.current?.focus();
  }, [searchOpen]);

  useEffect(() => {
    function onKey(e) {
      const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName);
      if (e.key === '/' && !typing) {
        e.preventDefault();
        setSearchOpen(true);
        searchRef.current?.focus();
      }
      if (e.key === 'Escape') {
        setSearchOpen(false);
        setGenresOpen(false);
        setAccountOpen(false);
        setMenuOpen(false);
          }
    }
    function onClick(e) {
      if (accountRef.current && !accountRef.current.contains(e.target)) setAccountOpen(false);
    }
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onClick);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onClick);
    };
  }, []);

  // The mobile bottom bar opens the genre panel and the account menu through these events.
  useEffect(() => {
    const openGenres = () => { setMenuOpen(false); setGenresOpen(true); };
    const toggleMenu = () => setMenuOpen((v) => !v);
    window.addEventListener('dataflims:open-genres', openGenres);
    window.addEventListener('dataflims:toggle-menu', toggleMenu);
    return () => {
      window.removeEventListener('dataflims:open-genres', openGenres);
      window.removeEventListener('dataflims:toggle-menu', toggleMenu);
    };
  }, []);

  useEffect(() => {
    document.body.style.overflow = menuOpen ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [menuOpen]);

  function submitSearch(e) {
    e.preventDefault();
    const q = query.trim();
    navigate(q ? `/?q=${encodeURIComponent(q)}` : '/');
    searchRef.current?.blur();
  }

  async function logout() {
    // Stay on the current page; pages that need an account open the sign-in window themselves.
    await api('/api/logout', { method: 'POST', body: {} });
    setUser(null);
    setAccountOpen(false);
    setMenuOpen(false);
  }

  // Only genres that have movies; the standard list shows until the real one arrives.
  const genreDetails = useMemo(() => {
    if (genreData?.details) return genreData.details;
    return [...STANDARD_GENRES, ADULT].map((name) => ({ name, count: null, posters: [] }));
  }, [genreData]);

  const closeMenu = useCallback(() => setMenuOpen(false), []);
  const closeGenres = useCallback(() => setGenresOpen(false), []);
  const onHome = location.pathname === '/';
  const list = params.get('list');
  const plainHome = onHome && !activeGenre && !params.get('q') && !params.get('translator');
  const whatsappHref = `https://wa.me/${config.whatsappNumber}`;

  return (
    <header
      className="sticky top-[var(--freebar,0px)] inset-x-0 z-50 pt-3 px-3 sm:px-6 lg:px-8"
    >
      <div
        className={`max-w-[1456px] mx-auto h-[62px] lg:h-[72px] pl-3.5 pr-2 sm:pl-5 lg:pl-6 lg:pr-3 flex lg:grid lg:grid-cols-[1fr_auto_1fr] items-center gap-3 lg:gap-6 rounded-[18px] border backdrop-blur-xl transition-colors duration-300 ${
          scrolled ? 'header-blue is-scrolled' : 'header-blue'
        }`}
      >
        <Link to="/" className="flex shrink-0 justify-self-start rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white" aria-label="Home">
          <BrandLogo className="h-9" nameClass="max-sm:sr-only text-[21px]" />
        </Link>

        <div className="flex-1 min-w-0">
          <nav aria-label="Site" className={`hidden ${searchOpen ? '' : 'lg:flex'} items-center gap-9 xl:gap-12`}>
            <NavItem to="/" active={plainHome && list !== 'recent'}>Home</NavItem>
            <NavItem to="/?list=recent" active={plainHome && list === 'recent'}>New</NavItem>
            <NavItem to="/about" active={location.pathname === '/about'}>About us</NavItem>
            <NavItem to="/saved" active={location.pathname === '/saved'}>Saved</NavItem>
          </nav>

          <form onSubmit={submitSearch} className={`${searchOpen ? 'lg:block lg:w-[min(440px,36vw)]' : 'lg:hidden'}`} role="search">
            <label className="group/search relative block">
              <span className="sr-only">Search movies or translators</span>
              <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-[18px] h-[18px] text-zinc-400 group-focus-within/search:text-white transition-colors" />
              <input
                ref={searchRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onBlur={() => setSearchOpen(false)}
                placeholder="Movies or VJs"
                className="w-full h-11 rounded-xl bg-white/[0.12] border border-transparent pl-10 pr-4 text-[15px] text-white placeholder:text-zinc-400 focus:outline-none hover:bg-white/[0.16] focus:bg-white/[0.16] focus:border-white/40 transition-colors"
              />
            </label>
          </form>
        </div>

        <div className="flex items-center gap-2 shrink-0 justify-self-end">
          <button type="button" onClick={() => setSearchOpen(true)} aria-label="Search" title="Search (press /)" className={`${boxButton} ${searchOpen ? 'invisible' : ''} w-[46px] text-zinc-300 hover:text-white hover:bg-white/[0.12]`}>
            <SearchIcon className="w-5 h-5" />
          </button>

          {user ? (
            <div className="relative hidden lg:block" ref={accountRef}>
              <button
                type="button"
                onClick={() => setAccountOpen((v) => !v)}
                aria-expanded={accountOpen}
                aria-haspopup="true"
                className="flex items-center gap-2.5 h-[46px] pl-1.5 pr-3.5 rounded-xl bg-white/[0.12] hover:border-white/50 transition-colors"
              >
                <span className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#2f6fc4] to-[#1c2f49] grid place-items-center text-sm font-bold uppercase text-white">
                  {user.username.slice(0, 1)}
                </span>
                <span className="text-sm font-semibold text-white max-w-[120px] truncate">{user.username}</span>
                <svg className={`w-3.5 h-3.5 text-zinc-400 transition-transform ${accountOpen ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="m6 9 6 6 6-6" /></svg>
              </button>
              {accountOpen && (
                <div className="account-menu absolute right-0 top-full mt-3 w-[300px] rounded-2xl bg-zinc-950/95 backdrop-blur-xl border border-white/[0.18] shadow-[0_30px_70px_-20px_rgba(0,0,0,0.95)] p-2" role="menu">
                  <div className="flex items-center gap-3 px-3 pt-3 pb-4">
                    <span className="grid place-items-center w-11 h-11 shrink-0 rounded-full bg-gradient-to-br from-[#2f6fc4] to-[#1c2f49] text-[17px] font-bold uppercase text-white ring-2 ring-white/30 ring-offset-2 ring-offset-zinc-950">
                      {user.username.slice(0, 1)}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[15px] font-semibold text-white truncate">{user.username}</span>
                      {user.email && <span className="block text-[13px] text-zinc-400 truncate">{user.email}</span>}
                    </span>
                  </div>

                  {user.subscribed ? (
                    <div className="mx-1 mb-2 flex items-center gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-3">
                      <span className="w-2 h-2 shrink-0 rounded-full bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.8)]" aria-hidden="true" />
                      <span className="min-w-0">
                        <span className="block text-[14px] font-semibold text-white">VIP active</span>
                        {user.subscription_expiry && (
                          <span className="block text-[12px] text-emerald-200/80">
                            Until {new Date(String(user.subscription_expiry).replace(' ', 'T')).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}
                          </span>
                        )}
                      </span>
                    </div>
                  ) : (
                    <div className="mx-1 mb-2 flex items-center gap-3 rounded-xl border border-white/[0.18] bg-white/[0.08] px-3.5 py-3">
                      <span className="min-w-0 flex-1">
                        <span className="block text-[14px] font-semibold text-white">Free plan</span>
                        <span className="block text-[12px] text-zinc-400">Free account</span>
                      </span>
                      <VipLink size="sm" role="menuitem" />
                    </div>
                  )}

                  <div className="h-px bg-white/[0.12] mx-2 my-1" />
                  <Link
                    to="/subscribe"
                    state={{ background: location }}
                    role="menuitem"
                    className="group/item flex items-center gap-3 px-3 h-11 rounded-xl text-[14px] font-medium text-zinc-200 hover:bg-white/[0.1] hover:text-white transition-colors"
                  >
                    <svg className="w-[18px] h-[18px] text-zinc-400 group-hover/item:text-white transition-colors" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2.5" /><path strokeLinecap="round" d="M3 10h18M7 15h3" /></svg>
                    My VIP
                  </Link>
                  <button
                    onClick={logout}
                    role="menuitem"
                    className="group/item w-full flex items-center gap-3 px-3 h-11 rounded-xl text-[14px] font-medium text-zinc-200 hover:bg-red-700/10 hover:text-white transition-colors"
                  >
                    <svg className="w-[18px] h-[18px] text-zinc-400 group-hover/item:text-white transition-colors" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H4" /></svg>
                    Log out
                  </button>
                </div>
              )}
            </div>
          ) : (
            <Link to="/login" state={{ background: location }} className={`${boxButton} ${quietButton} px-5 ${expected ? 'invisible' : ''}`}>Login</Link>
          )}

          <VipLink member={user?.subscribed || expected === 'subscribed'} className="max-lg:hidden" />

          <button
            type="button"
            className="lg:hidden grid place-items-center w-11 h-11 rounded-xl bg-white/[0.12] text-white hover:border-white/50"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((v) => !v)}
          >
            {menuOpen ? (
              <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" d="M6 6l12 12M18 6 6 18" /></svg>
            ) : (
              <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" d="M4 7h16M4 12h16M4 17h10" /></svg>
            )}
          </button>
        </div>
      </div>


      <MobileSidebar
        open={menuOpen}
        onClose={closeMenu}
        onLogout={logout}
      />
      <GenreDrawer
        open={genresOpen}
        onClose={closeGenres}
        genres={genreDetails}
        total={genreData?.total ?? null}
        activeGenre={activeGenre}
        whatsappHref={whatsappHref}
        whatsappDisplay={config.whatsappDisplay}
      />
    </header>
  );
}
