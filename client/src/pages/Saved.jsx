import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import SiteLayout from '../layouts/SiteLayout.jsx';
import MovieCard from '../components/MovieCard.jsx';
import { useSaved } from '../saved.js';
import { usePageTitle } from '../seo.js';

export default function Saved() {
  const movies = useSaved();
  usePageTitle('Saved movies');
  useEffect(() => { window.scrollTo(0, 0); }, []);

  return (
    <SiteLayout>
      <div className="max-w-[1520px] mx-auto px-5 sm:px-6 lg:px-8 py-6 sm:py-10">
        <h1 className="text-[26px] sm:text-[34px] font-semibold text-white">Saved</h1>
        {movies.length === 0 ? (
          <p className="mt-3 max-w-[46ch] text-zinc-400">
            Nothing saved yet. Open a movie and tap the heart to keep it here. <Link to="/" className="text-white underline underline-offset-4">Browse movies</Link>
          </p>
        ) : (
          <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-x-4 gap-y-6 lg:gap-x-5">
            {movies.map((m) => <MovieCard key={m.id} movie={m} />)}
          </div>
        )}
      </div>
    </SiteLayout>
  );
}
