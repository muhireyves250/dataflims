import { Fragment, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import Player from '../components/Player.jsx';
import AgeGate, { isAdult } from '../components/AgeGate.jsx';
import { api } from '../api.js';
import { savedQuality, saveQuality } from '../quality.js';
import { useAuth } from '../AuthContext.jsx';
import { usePageTitle } from '../seo.js';

// Watching: the player fills the whole window and nothing else is on the page.
export default function Play() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const partId = params.get('part_id') || '';
  const { user, loading, config } = useAuth();
  const [data, setData] = useState(null);
  const [quality, setQuality] = useState(savedQuality);
  const shownMovie = useRef(null);
  const wantsHd = useRef(false); // chose HD before signing in
  usePageTitle(data?.movie ? `Watching ${data.movie.title}` : '');

  useEffect(() => {
    if (loading) return;
    // Changing part or quality keeps the player on screen; a different movie starts fresh.
    if (shownMovie.current !== id) {
      shownMovie.current = id;
      setData(null);
      window.scrollTo(0, 0);
    }
    let latest = true;
    api(`/api/movies/${id}/play?${new URLSearchParams({ quality, ...(partId && { part_id: partId }) })}`)
      .then((res) => {
        if (!latest) return;
        setData({ ...res, asked: quality });
        // Signing in turned out to be all that was missing: give them the HD they chose.
        if (wantsHd.current && res.subscribed) {
          wantsHd.current = false;
          if (res.qualities.includes('hd')) setQuality('hd');
        }
      })
      .catch(() => {
        if (latest) setData({ missing: true });
      });
    return () => { latest = false; };
  }, [id, partId, quality, user, loading, config.freeMode]);

  if (data?.missing) {
    return (
      <main className="min-h-[100dvh] bg-ink grid place-content-center px-5 text-center font-sans">
        <h1 className="text-2xl font-bold text-white">This movie isn’t here anymore</h1>
        <p className="mt-2 text-zinc-300">It may have been removed. Find something else to watch.</p>
        <Link to="/" className="mt-6 mx-auto inline-flex h-11 items-center px-5 rounded-xl bg-brand hover:bg-brand-dark text-white font-semibold">Browse movies</Link>
      </main>
    );
  }
  if (!data) return <main className="h-[100dvh] bg-black" aria-busy="true" />;

  const { movie, parts } = data;
  const Gate = isAdult(movie) ? AgeGate : Fragment;
  // The part in the address is the one chosen; it shows as current straight away, before its video has arrived.
  const activePart = partId || String(data.partId);
  const index = parts.findIndex((p) => String(p.id) === activePart);
  const switching = (partId && String(data.partId) !== activePart) || data.asked !== quality;
  const partUrl = (p) => `/movies/${movie.id}/play?part_id=${p.id}`;
  const next = index >= 0 ? parts[index + 1] : null;

  return (
    <main className="h-[100dvh] bg-black font-sans">
      <Gate>
      <Player
        title={movie.title}
        parts={parts.length > 1 ? parts.map((p, i) => ({ id: p.id, label: p.label, to: partUrl(p), on: i === index })) : []}
        poster={movie.thumbnail}
        backTo={`/movies/${movie.id}`}
        video={data.video}
        embed={data.embed}
        loading={switching}
        videoKey={`${movie.id}-${data.partId}`}
        vip={data.subscribed}
        available={data.qualities}
        sizes={data.sizes}
        quality={switching ? quality : data.quality}
        onQuality={(q) => { saveQuality(q); setQuality(q); }}
        onPrefer={saveQuality} // remembered for movies that do have it
        onLocked={() => { wantsHd.current = true; }}
        onEnded={next ? () => navigate(partUrl(next), { replace: true }) : undefined}
      />
      </Gate>
    </main>
  );
}
