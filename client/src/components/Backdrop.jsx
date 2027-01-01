// The page background: the hero's current poster, blurred, fading to the next one as the slides change.
// It stays still while the page scrolls.
export default function Backdrop({ movies, index }) {
  const count = movies.length;
  return (
    <div className="fixed inset-0 -z-10 overflow-hidden bg-ink" aria-hidden="true">
      {movies.map((m, i) => {
        // Only this poster and its neighbours load, so the next one is ready to fade in.
        const away = Math.min((i - index + count) % count, (index - i + count) % count);
        return away <= 1 && m.thumbnail && (
          <img key={m.id} src={m.thumbnail} alt="" decoding="async" className={`backdrop-poster ${i === index ? 'opacity-100' : 'opacity-0'}`} />
        );
      })}
      <div className="absolute inset-0 bg-gradient-to-b from-ink/60 via-ink/70 to-ink/85" />
    </div>
  );
}
