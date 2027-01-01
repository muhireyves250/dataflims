import { Heart } from 'lucide-react';
import { toggleSaved, useSaved } from '../saved.js';

export default function SaveButton({ movie, className = '' }) {
  const saved = useSaved().some((m) => m.id === movie.id);
  return (
    <button
      type="button"
      onClick={() => toggleSaved(movie)}
      aria-pressed={saved}
      aria-label={`Save ${movie.title}`}
      title={saved ? 'Saved' : 'Save for later'}
      className={`grid place-items-center w-12 h-12 shrink-0 rounded-full bg-white/[0.14] hover:bg-white/20 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${saved ? 'text-brand-light' : 'text-white'} ${className}`}
    >
      <Heart className={`w-5 h-5 ${saved ? 'fill-current' : ''}`} aria-hidden="true" />
    </button>
  );
}
