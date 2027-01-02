import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Mic, Play, Star } from 'lucide-react';
import PlayMark from './PlayMark.jsx';
import SaveButton from './SaveButton.jsx';
import { isMobile } from '../mobile.js';

const SLIDE_MS = 7000;
const SWIPE_PX = 40;
const DRAG_PX = 8;

// The fan: two posters show on each side, and a third waits unseen behind them so it can slide in.
const SHIFT = [0, 0.254, 0.447, 0.447]; // distance from the middle, in poster widths
const SCALE = [1, 0.84, 0.7, 0.6];
const LEAN = [0, 2.5, 5.5, 5.5]; // degrees outward, like a hand of cards
const SHADE = [0, 0.12, 0.28, 0.8];
const LAST = SHIFT.length - 1;

// Offset of movie i from the active one, wrapped so the fan reads as a loop: … -1, 0, +1 …
function fanOffset(i, index, count) {
  let d = (i - index + count) % count;
  if (d > count / 2) d -= count;
  return d;
}

// File-style titles such as "Kingdom.4.Return" have no spaces to wrap at, so offer a break after each separator.
function BreakableTitle({ title }) {
  return title.split(/(?<=[._-])/).map((chunk, i) => (
    <span key={i}>{i > 0 && <wbr />}{chunk}</span>
  ));
}

// 118 minutes reads as "1h 58min".
function runtime(minutes) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return [h && `${h}h`, m && `${m}min`].filter(Boolean).join(' ');
}

const pill = 'inline-flex items-center gap-1 h-8 sm:h-9 px-3.5 rounded-full bg-ink/60 border border-white/[0.18] text-[13px] sm:text-[14px] whitespace-nowrap';

const action = 'inline-flex items-center justify-center gap-2.5 h-12 px-6 rounded-xl text-[16px] font-semibold text-white transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white';

// current / setCurrent live in the page, which also paints its background from the current movie.
export default function Hero({ movies, current, setCurrent }) {
  const [paused, setPaused] = useState(false);
  const fanRef = useRef(null);
  const dragged = useRef(false);
  const [moved, setMoved] = useState(false); // the words fade in only after the first slide change
  const count = movies.length;
  const index = count ? current % count : 0;
  const go = (i) => {
    setMoved(true);
    setCurrent(((i % count) + count) % count);
  };

  useEffect(() => {
    if (paused || count < 2) return undefined;
    const timer = setTimeout(() => go(index + 1), SLIDE_MS);
    return () => clearTimeout(timer);
  }, [index, paused, count]);

  if (!count) return null;
  const active = movies[index];
  const parts = active.parts_count || 0;

  // Dragging works the same with a finger and a mouse: the posters follow, and letting go changes the slide.
  function onPointerDown(e) {
    // A swipe on a phone is not followed by a click, so the mark from the last drag is cleared here.
    dragged.current = false;
    if (e.button !== 0 || count < 2) return;
    const startX = e.clientX;
    const startY = e.clientY;
    const fan = fanRef.current;
    let dragging = false;
    setPaused(true);

    function finish(change) {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      fan.style.transition = 'transform 250ms ease-out';
      fan.style.transform = '';
      setPaused(false);
      if (change) go(index + change);
    }
    function onMove(ev) {
      const dx = ev.clientX - startX;
      if (!dragging && Math.abs(dx) > DRAG_PX && Math.abs(dx) > Math.abs(ev.clientY - startY)) dragging = true;
      if (!dragging) return;
      dragged.current = true;
      fan.style.transition = 'none';
      fan.style.transform = `translateX(${dx * 0.5}px)`;
    }
    function onUp(ev) {
      const dx = ev.clientX - startX;
      finish(dragging && Math.abs(dx) >= SWIPE_PX ? (dx < 0 ? 1 : -1) : 0);
    }
    // The browser took over, usually because the visitor is scrolling the page.
    const onCancel = () => finish(0);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
  }

  // Letting go after a drag must not also open whatever was under the pointer.
  function onClickCapture(e) {
    if (!dragged.current) return;
    dragged.current = false;
    e.preventDefault();
    e.stopPropagation();
  }

  return (
    <section
      className="relative overflow-hidden touch-pan-y select-none px-5 sm:px-6 lg:px-8 pt-3 lg:pt-7 pb-2 lg:pb-2"
      aria-roledescription="carousel"
      aria-label="Featured movies"
      onFocus={(e) => e.target.matches(':focus-visible') && setPaused(true)}
      onBlur={() => setPaused(false)}
      onPointerDown={onPointerDown}
      onClickCapture={onClickCapture}
      onDragStart={(e) => e.preventDefault()}
    >
      {/* Phones: posters, words, dots. Computers: words on the left, posters with their dots on the right. */}
      <div className="max-w-[1456px] mx-auto lg:grid lg:grid-cols-2 lg:gap-x-12 lg:items-center">
      <div ref={fanRef} className="fan relative mx-auto lg:col-start-2 lg:row-start-1">
        {movies.map((m, i) => {
          const d = fanOffset(i, index, count);
          const depth = Math.min(Math.abs(d), LAST);
          const hidden = depth === LAST;
          const style = {
            zIndex: 20 - depth,
            opacity: hidden ? 0 : 1,
            '--x': Math.sign(d) * SHIFT[depth],
            '--s': SCALE[depth],
            '--lean': `${Math.sign(d) * LEAN[depth]}deg`,
          };
          const inner = (
            <span className="poster-shape absolute inset-0 block bg-zinc-900">
              <img src={m.thumbnail} alt="" className="w-full h-full object-cover" />
              <span className="absolute inset-0 bg-ink transition-opacity duration-500" style={{ opacity: SHADE[depth] }} aria-hidden="true" />
              {d === 0 && <PlayMark className="w-[24%]" />}
            </span>
          );
          const cls = 'fan-card absolute inset-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white';
          return d === 0 ? (
            <Link
              key={m.id}
              to={isMobile() ? `/movies/${m.id}` : `/movies/${m.id}/play`}
              aria-label={isMobile() ? `Open ${m.title}` : `Play ${m.title}`}
              className={`${cls} shadow-[0_34px_60px_-24px_rgba(0,0,0,0.85)]`}
              style={style}
            >
              {inner}
            </Link>
          ) : (
            <button
              key={m.id}
              type="button"
              onClick={() => go(i)}
              tabIndex={hidden ? -1 : 0}
              aria-hidden={hidden || undefined}
              aria-label={`Show ${m.title}`}
              className={`${cls} ${hidden ? 'pointer-events-none' : ''}`}
              style={style}
            >
              {inner}
            </button>
          );
        })}
      </div>

      <div key={active.id} className={`hero-copy ${moved ? 'is-change' : ''} mt-4 lg:mt-0 flex flex-col items-center text-center lg:items-start lg:text-left lg:col-start-1 lg:row-start-1 lg:row-span-2`}>
        <p className="h-6 text-[15px] lg:text-[17px] font-medium text-zinc-200">{active.year}</p>
        <h1 className="mt-0.5 max-w-[24ch] lg:max-w-[18ch] text-[32px] sm:text-[38px] lg:text-[52px] xl:text-[66px] leading-[1.1] lg:leading-[1.04] font-semibold text-white text-balance line-clamp-2 [overflow-wrap:anywhere]">
          <Link to={`/movies/${active.id}`} className="rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"><BreakableTitle title={active.title} /></Link>
        </h1>
        {active.description && (
          <p className="hidden lg:block mt-3 max-w-[56ch] text-[17px] leading-relaxed text-zinc-200 line-clamp-3">{active.description}</p>
        )}
        <div className="mt-3 lg:mt-4 flex flex-wrap justify-center lg:justify-start gap-1.5 lg:gap-2">
          {active.genre && (
            <Link to={`/?genre=${encodeURIComponent(active.genre)}`} className={`${pill} text-white hover:bg-white/[0.16] transition-colors`}>{active.genre}</Link>
          )}
          <span className={`${pill} text-white`}>{active.duration ? runtime(active.duration) : parts > 0 ? `${parts} ${parts === 1 ? 'part' : 'parts'}` : 'Full movie'}</span>
          {/* No rating saved yet: the gold pill names the translator instead. */}
          {active.rating ? (
            <span className={`${pill} font-semibold text-gold`} aria-label={`Rated ${active.rating} out of 10`}>
              <Star className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
              {active.rating.toFixed(1)}
            </span>
          ) : active.translator && (
            <Link to={`/?translator=${active.translator.id}`} className={`${pill} font-semibold text-brand-light hover:bg-white/[0.16] transition-colors`} title={`Translated by ${active.translator.name}`}>
              <Mic className="w-3.5 h-3.5" strokeWidth={2.5} aria-hidden="true" />
              {active.translator.name}
            </Link>
          )}
        </div>
        {/* Phones: two equal buttons side by side. Computers also get the heart. */}
        <div className="mt-4 lg:mt-6 max-lg:w-full max-lg:max-w-[360px] max-lg:grid max-lg:grid-cols-2 lg:flex items-center gap-3">
          <Link to={`/movies/${active.id}/play`} className={`${action} bg-brand hover:bg-brand-dark`}>
            <Play className="w-[18px] h-[18px] fill-current" aria-hidden="true" />
            <span>Play<span className="max-lg:hidden"> movie</span></span>
          </Link>
          <Link to={`/movies/${active.id}`} className={`${action} border border-white/30 bg-ink/60 hover:border-white/60`}>Details</Link>
          <span className="hidden lg:contents"><SaveButton movie={active} /></span>
        </div>
      </div>

      {count > 1 && (
        <ol className="mt-2 lg:mt-5 lg:col-start-2 lg:row-start-2 flex items-center justify-center">
          {movies.map((m, i) => (
            <li key={m.id}>
              <button
                type="button"
                onClick={() => go(i)}
                aria-label={`Show ${m.title}`}
                aria-current={i === index}
                className="grid place-items-center w-4 h-6 rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
              >
                <span className={`block rounded-full transition-all duration-300 ${i === index ? 'w-[7px] h-[7px] bg-brand-light' : 'w-1 h-1 bg-white/50'}`} />
              </button>
            </li>
          ))}
        </ol>
      )}
      </div>
    </section>
  );
}
