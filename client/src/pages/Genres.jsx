import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronLeft } from 'lucide-react';
import SiteLayout from '../layouts/SiteLayout.jsx';
import { load, peek } from '../api.js';
import { usePageTitle } from '../seo.js';

// All genres as poster tiles; the phone version of the genre sidebar.
export default function Genres() {
  const navigate = useNavigate();
  usePageTitle('Movie genres');
  const [genres, setGenres] = useState(() => peek('/api/genres')?.details ?? null);
  const [total, setTotal] = useState(() => peek('/api/genres')?.total ?? 0);

  // Desktop and tablets use the genre sidebar: go home and open it instead of this page.
  useEffect(() => {
    const wide = window.matchMedia('(min-width: 768px)');
    const toSidebar = () => {
      if (!wide.matches) return;
      navigate('/', { replace: true });
      setTimeout(() => window.dispatchEvent(new Event('dataflims:open-genres')), 50);
    };
    toSidebar();
    wide.addEventListener('change', toSidebar);
    return () => wide.removeEventListener('change', toSidebar);
  }, [navigate]);

  useEffect(() => {
    window.scrollTo(0, 0);
    load('/api/genres').then((res) => { setGenres(res.details || []); setTotal(res.total || 0); }).catch(() => setGenres([]));
  }, []);

  return (
    <SiteLayout>
      <div className="max-w-[1520px] mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-8">
        <button
          type="button"
          onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/'))}
          className="group/back mb-5 inline-flex items-center gap-3 text-[15px] font-bold text-zinc-300 hover:text-white transition-colors"
        >
          <span className="grid place-items-center w-9 h-9 rounded-full border border-white/30 group-hover/back:border-white/50 transition-colors">
            <ChevronLeft className="w-[18px] h-[18px]" />
          </span>
          Back
        </button>

        <h1 className="text-[28px] sm:text-[36px] font-extrabold tracking-tight text-white">Genres</h1>
        <p className="mt-3 text-[14px] text-zinc-400">
          {genres ? `${genres.length} genres · ${total} ${total === 1 ? 'movie' : 'movies'}` : '\u00a0'}
        </p>

        <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
          {genres && (
              <>
                <Tile to="/" name="All movies" count={total} posters={genres.flatMap((g) => g.posters || []).slice(0, 3)} />
                {genres.map((g) => (
                  <Tile key={g.name} to={`/?genre=${encodeURIComponent(g.name)}`} name={g.name} count={g.count} posters={g.posters || []} />
                ))}
              </>
            )}
        </div>
      </div>
    </SiteLayout>
  );
}

function Tile({ to, name, count, posters }) {
  return (
    <Link
      to={to}
      className="group relative isolate block aspect-[4/3] overflow-hidden rounded-2xl border border-white/[0.18] bg-zinc-900 active:scale-[0.98] hover:border-white/50 transition"
    >
      <span className="absolute inset-0 -z-10 flex" aria-hidden="true">
        {(posters.length ? posters : [null]).slice(0, 3).map((src, i) => (
          src
            ? <img key={src} src={src} alt="" className="h-full flex-1 min-w-0 object-cover" style={{ opacity: 1 - i * 0.15 }} />
            : <span key={i} className="h-full flex-1 bg-white/[0.08]" />
        ))}
      </span>
      <span className="absolute inset-0 -z-10 bg-gradient-to-t from-black via-black/55 to-black/10" aria-hidden="true" />
      <span className="absolute inset-x-0 bottom-0 p-3 sm:p-4">
        <span className="block text-[16px] sm:text-[18px] font-extrabold text-white leading-tight group-hover:text-white transition-colors">{name}</span>
        {count != null && (
          <span className="mt-0.5 block text-[12px] font-medium text-zinc-300">{count === 0 ? 'No movies yet' : `${count} ${count === 1 ? 'movie' : 'movies'}`}</span>
        )}
      </span>
    </Link>
  );
}
