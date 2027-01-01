import { Link } from 'react-router-dom';
import { Star } from 'lucide-react';
import PlayMark from './PlayMark.jsx';

// A poster with softly curved sides and a play mark, and the movie's name underneath.
export default function MovieCard({ movie, className = '' }) {
  const parts = movie.parts_count || 0;
  const details = [movie.year, movie.translator?.name || 'Original audio', parts > 1 && `${parts} parts`].filter(Boolean).join(' · ');
  return (
    <Link to={`/movies/${movie.id}`} className={`movie-card group block rounded-[24px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white ${className}`}>
      <span className="poster-shape relative block aspect-[2/3] bg-zinc-900">
        {movie.thumbnail && (
          <img src={movie.thumbnail} alt="" loading="lazy" className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105" />
        )}
        <PlayMark className="w-[24%] group-hover:scale-110" />
      </span>
      <span className="mt-3 block px-2 text-[14px] sm:text-[15px] font-semibold text-white truncate">{movie.title}</span>
      <span className="mt-0.5 flex items-center gap-1.5 px-2 text-[12.5px] sm:text-[13.5px] text-zinc-300">
        {movie.rating && (
          <span className="inline-flex items-center gap-1 shrink-0 font-semibold text-gold">
            <Star className="w-3 h-3 fill-current" aria-hidden="true" />{movie.rating.toFixed(1)}
          </span>
        )}
        <span className="truncate">{details}</span>
      </span>
    </Link>
  );
}
