import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { load, peek } from '../api.js';

// The ::after area makes the small buttons easy to tap without making them look bigger.
const chip = 'relative inline-flex items-center h-7 px-3 rounded-full border text-[12.5px] font-medium whitespace-nowrap transition-colors after:absolute after:-inset-y-2 after:inset-x-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white';

// Movie categories as a row of buttons right under the header, with the current one lit.
export default function Categories({ current = '' }) {
  const [names, setNames] = useState(() => peek('/api/genres')?.genres ?? []);
  const rowRef = useRef(null);

  useEffect(() => {
    load('/api/genres').then((res) => setNames(res.genres || [])).catch(() => {});
  }, []);

  // Keep the current category in view when it sits off the edge.
  useEffect(() => {
    const row = rowRef.current;
    const el = row?.querySelector('[aria-current]');
    if (el) row.scrollTo({ left: el.offsetLeft - (row.clientWidth - el.offsetWidth) / 2 });
  }, [current, names]);

  return (
    <nav aria-label="Categories" className="max-w-[1520px] mx-auto pt-2">
      <div ref={rowRef} className="relative h-11 flex items-center overflow-x-auto scrollbar-hide">
        <ul className="flex w-max min-w-full lg:justify-center gap-1.5 px-4 sm:px-6 lg:px-8">
          {names.map((name) => (
            <li key={name}>
              <Link
                to={`/?genre=${encodeURIComponent(name)}`}
                aria-current={name === current ? 'page' : undefined}
                className={`${chip} ${name === current ? 'border-brand bg-brand text-white' : 'border-white/25 bg-ink/60 text-white hover:border-white/40 hover:text-white'}`}
              >
                {name}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </nav>
  );
}
