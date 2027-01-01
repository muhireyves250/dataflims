import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';

export function SectionTitle({ title, moreTo, moreLabel = 'See all' }) {
  return (
    <div className="flex items-baseline justify-between gap-4 mb-4">
      <h2 className="text-[20px] sm:text-[24px] font-semibold text-white">{title}</h2>
      {moreTo && (
        <Link to={moreTo} aria-label={`${moreLabel}: ${title}`} className="text-[14px] text-zinc-400 hover:text-white transition-colors">{moreLabel}</Link>
      )}
    </div>
  );
}

function ScrollButton({ dir, onClick, visible }) {
  return (
    <button
      type="button"
      onClick={onClick}
      tabIndex={-1}
      aria-hidden="true"
      className={`hidden md:grid absolute top-1/2 -translate-y-1/2 z-10 place-items-center w-11 h-11 rounded-full bg-black/80 backdrop-blur border border-white/30 text-white hover:border-white/50 hover:text-white transition-all ${
        dir === 'left' ? '-left-4' : '-right-4'
      } ${visible ? 'opacity-0 group-hover/shelf:opacity-100' : 'opacity-0 pointer-events-none'}`}
    >
      <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d={dir === 'left' ? 'm15 18-6-6 6-6' : 'm9 6 6 6-6 6'} />
      </svg>
    </button>
  );
}

// A titled, sideways-scrolling row. Children are the items; each should set its own width.
export default function Shelf({ title, moreTo, moreLabel, children }) {
  const trackRef = useRef(null);
  const [edges, setEdges] = useState({ start: true, end: false });

  function update() {
    const el = trackRef.current;
    if (!el) return;
    setEdges({ start: el.scrollLeft <= 4, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 4 });
  }

  useEffect(() => {
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [children]);

  function scroll(dir) {
    // Move exactly one row of cards: the visible width plus one gap.
    const el = trackRef.current;
    const cs = getComputedStyle(el);
    const page = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) + parseFloat(cs.columnGap || 0);
    el.scrollBy({ left: (dir === 'left' ? -1 : 1) * page, behavior: 'smooth' });
  }

  return (
    <section className="mb-9 sm:mb-12">
      <SectionTitle title={title} moreTo={moreTo} moreLabel={moreLabel} />
      <div className="group/shelf relative">
        <ScrollButton dir="left" onClick={() => scroll('left')} visible={!edges.start} />
        <div
          ref={trackRef}
          onScroll={update}
          className="shelf-track flex overflow-x-auto scrollbar-hide snap-x snap-mandatory scroll-px-2 -mx-2 px-2 pt-1 pb-3 -mt-1 -mb-3 max-sm:-mr-5"
        >
          {children}
        </div>
        <ScrollButton dir="right" onClick={() => scroll('right')} visible={!edges.end} />
      </div>
    </section>
  );
}
