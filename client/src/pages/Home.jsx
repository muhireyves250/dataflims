import { Fragment, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { usePageNavigationType } from '../navigation.js';
import { api, load, peek, remember } from '../api.js';
import SiteLayout from '../layouts/SiteLayout.jsx';
import { ADULT } from '../genres.js';
import AgeGate from '../components/AgeGate.jsx';
import Backdrop from '../components/Backdrop.jsx';
import Categories from '../components/Categories.jsx';
import Hero from '../components/Hero.jsx';
import MovieCard from '../components/MovieCard.jsx';
import Shelf, { SectionTitle } from '../components/Shelf.jsx';
import { photoFallback } from '../avatar.js';
import Blank from '../components/Blank.jsx';
import { usePageTitle } from '../seo.js';

const SHELF_CARD = 'shelf-card';

const toResults = (res) => ({ movies: res.movies || [], total: res.total || 0, loading: false });

function TranslatorItem({ t }) {
  return (
    <Link to={`/?translator=${t.id}`} className="group w-[92px] sm:w-[100px] shrink-0 snap-start flex flex-col items-center text-center">
      <span className="block w-[76px] h-[76px] sm:w-[84px] sm:h-[84px] rounded-full p-[2px] bg-brand-light/40 group-hover:bg-brand-light transition-colors">
        {t.photo ? (
          <img src={t.photo} alt="" loading="lazy" onError={photoFallback(t.name)} className="w-full h-full rounded-full object-cover ring-2 ring-ink" />
        ) : (
          <span className="grid place-items-center w-full h-full rounded-full bg-zinc-800 text-xl font-bold text-white ring-2 ring-ink">{t.name.slice(0, 1)}</span>
        )}
      </span>
      <span className="mt-2 text-[13px] font-semibold text-white leading-snug line-clamp-2 group-hover:text-white transition-colors">{t.name}</span>
      <span className="mt-1 inline-flex items-center gap-1 px-2 py-px rounded-full bg-brand text-white text-[12px] font-semibold">
        <svg className="w-2.5 h-2.5" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M7 4v16M17 4v16" /></svg>
        {t.movie_count} {t.movie_count === 1 ? 'movie' : 'movies'}
      </span>
    </Link>
  );
}

const SORTS = [['', 'Newest added'], ['year', 'Newest release'], ['title', 'A–Z']];

// Top of a genre page: its name, how many movies it has, and sorting.
function GenreHeader({ genre, total, sort, onSort }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-[26px] sm:text-[34px] leading-tight font-semibold text-white">{genre}</h1>
        <p className="mt-1 text-[14px] text-zinc-400">{total == null ? '\u00a0' : `${total} ${total === 1 ? 'movie' : 'movies'}`}</p>
      </div>
      <div className="flex items-center gap-1 p-1 rounded-full bg-white/[0.1]" role="radiogroup" aria-label="Sort by">
        {SORTS.map(([value, label]) => (
          <button
            key={label}
            type="button"
            role="radio"
            aria-checked={sort === value}
            onClick={() => onSort(value)}
            className={`h-8 px-3 sm:px-3.5 rounded-full text-[12px] sm:text-[13px] font-medium transition-colors ${sort === value ? 'bg-brand text-white' : 'text-zinc-400 hover:text-white'}`}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function Home() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const selectedGenre = params.get('genre') || '';
  const searchQuery = params.get('q') || '';
  const translatorId = Number(params.get('translator') || 0);
  const list = ['recent', 'trending'].includes(params.get('list')) ? params.get('list') : '';
  const sort = ['year', 'title'].includes(params.get('sort')) ? params.get('sort') : '';
  const filtered = Boolean(selectedGenre || searchQuery || translatorId || list);
  const browsing = !searchQuery && !translatorId;
  const Gate = selectedGenre === ADULT ? AgeGate : Fragment;

  const navigationType = usePageNavigationType();
  const filterQuery = `genre=${encodeURIComponent(selectedGenre)}&q=${encodeURIComponent(searchQuery)}&translator=${translatorId || ''}&sort=${list === 'trending' ? 'trending' : sort}`;
  const firstPage = `/api/movies?offset=0&limit=24&${filterQuery}`;

  const [featured, setFeatured] = useState(() => peek('/api/home')?.featured ?? null);
  const [browse, setBrowse] = useState(() => peek('/api/browse') ?? null);
  const [results, setResults] = useState(() => {
    const seen = filtered && peek(firstPage);
    return seen ? toResults(seen) : { movies: [], total: 0, loading: true };
  });
  const [slide, setSlide] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);

  // Hero and the shelves always show unfiltered picks; filters only change the results grid.
  useEffect(() => {
    load('/api/home').then((res) => setFeatured(res.featured || [])).catch(() => setFeatured([]));
    load('/api/browse').then(setBrowse).catch(() => setBrowse({ trending: [], recent: [], translators: [], genres: [] }));
  }, []);

  // A "see all" page starts at the top, unless the visitor came back to it.
  useEffect(() => {
    if (filtered && navigationType !== 'POP') window.scrollTo(0, 0);
  }, [filtered, filterQuery]);

  function goBack() {
    if (window.history.state?.idx > 0) navigate(-1);
    else navigate('/');
  }

  useEffect(() => {
    if (!filtered) return;
    const seen = peek(firstPage);
    setResults(seen ? toResults(seen) : { movies: [], total: 0, loading: true });
    let current = true;
    load(firstPage)
      .then((res) => current && setResults(toResults(res)))
      .catch(() => current && !seen && setResults({ movies: [], total: 0, loading: false }));
    return () => { current = false; };
  }, [filtered, firstPage]);

  async function loadMore() {
    if (loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await api(`/api/movies?offset=${results.movies.length}&limit=24&${filterQuery}`);
      const movies = [...results.movies, ...res.movies];
      setResults((r) => ({ ...r, movies, total: res.total }));
      remember(firstPage, { movies, total: res.total });  // Coming back keeps everything already loaded.
    } finally {
      setLoadingMore(false);
    }
  }

  const translatorName = browse?.translators.find((t) => t.id === translatorId)?.name || results.movies[0]?.translator?.name;
  const resultsTitle = list === 'trending'
    ? 'For you'
    : list === 'recent'
      ? 'Recently added'
      : selectedGenre
    ? `${selectedGenre} movies`
    : translatorId
      ? `Translated by ${translatorName || 'this VJ'}`
      : `Results for "${searchQuery}"`;

  usePageTitle(!filtered ? '' : searchQuery ? `Search: ${searchQuery}` : selectedGenre && !translatorId ? `${selectedGenre} movies – Agasobanuye` : resultsTitle);

  return (
    <SiteLayout>
      {!filtered && featured?.length > 0 && <Backdrop movies={featured} index={slide % featured.length} />}
      {browsing && <Categories current={selectedGenre} />}
      {!filtered && featured === null && <Blank />}
      {!filtered && featured?.length > 0 && <Hero movies={featured} current={slide} setCurrent={setSlide} />}

      <div id="all-movies" className="max-w-[1520px] mx-auto px-5 sm:px-6 lg:px-8 py-6 md:py-10 scroll-mt-24">
        {filtered ? (
          <Gate>
          <section>
            {!selectedGenre && <button
              type="button"
              onClick={goBack}
              className="group/back mb-6 inline-flex items-center gap-3 font-sans text-[15px] font-semibold text-white hover:text-white transition-colors"
            >
              <span className="grid place-items-center w-9 h-9 rounded-full border border-white/30 group-hover/back:border-white/50 transition-colors">
                <svg className="w-[18px] h-[18px]" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="m15 18-6-6 6-6" /></svg>
              </span>
              Back
            </button>}
            {selectedGenre && !searchQuery && !translatorId ? (
              <GenreHeader
                genre={selectedGenre}
                total={results.loading ? null : results.total}
                sort={sort}
                onSort={(v) => {
                  const next = new URLSearchParams(params);
                  if (v) next.set('sort', v); else next.delete('sort');
                  navigate(`/?${next}`, { replace: true });
                }}
              />
            ) : (
              <div className="flex items-end justify-between gap-4">
                <SectionTitle title={resultsTitle} />
                {!browsing && <Link to="/" className="mb-4 text-[14px] text-zinc-400 hover:text-white transition-colors">Clear</Link>}
              </div>
            )}
            {results.loading ? (
              <Blank />
            ) : results.movies.length === 0 ? (
              selectedGenre === ADULT && browsing ? <p className="text-zinc-400">No +18 movies yet.</p> : <p className="text-zinc-400">
                No movies match that. Try another title or <Link to="/" className="text-white underline underline-offset-4 hover:text-white">browse everything</Link>.
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-x-4 gap-y-6 lg:gap-x-5">
                {results.movies.map((m) => <MovieCard key={m.id} movie={m} />)}
              </div>
            )}
            {results.movies.length < results.total && (
              <div className="mt-10 text-center">
                <button
                  onClick={loadMore}
                  disabled={loadingMore}
                  className="inline-flex items-center justify-center h-12 px-8 rounded-xl border border-white/30 bg-zinc-950 text-white font-semibold hover:border-white/50 hover:text-white transition-colors disabled:opacity-60"
                >
                  Load more
                </button>
              </div>
            )}
          </section>
          </Gate>
        ) : !browse ? (
          <Blank />
        ) : (
          <>
            {browse?.trending.length > 0 && (
              <Shelf title="For you" moreTo="/?list=trending">
                {browse.trending.map((m) => <MovieCard key={m.id} movie={m} className={SHELF_CARD} />)}
              </Shelf>
            )}

            {browse?.recent.length > 0 && (
              <Shelf title="Recently added" moreTo="/?list=recent">
                {browse.recent.map((m) => <MovieCard key={m.id} movie={m} className={SHELF_CARD} />)}
              </Shelf>
            )}

            {browse?.translators.length > 0 && (
              <Shelf title="Translators">
                {browse.translators.map((t) => <TranslatorItem key={t.id} t={t} />)}
              </Shelf>
            )}

            {browse?.genres.map((g) => (
              <Shelf key={g.name} title={g.name} moreTo={`/?genre=${encodeURIComponent(g.name)}`}>
                {g.movies.map((m) => <MovieCard key={m.id} movie={m} className={SHELF_CARD} />)}
              </Shelf>
            ))}

            {browse && browse.recent.length === 0 && (
              <p className="text-zinc-400">No movies yet. Add some from the admin panel and they'll appear here.</p>
            )}
          </>
        )}
      </div>
    </SiteLayout>
  );
}
