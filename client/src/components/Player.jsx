import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, Lock, Maximize, Minimize, Pause, Play, RotateCcw, RotateCw, Volume2, VolumeX } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { QUALITIES, sizeLabel } from '../quality.js';
import { saveWatched, watchedTime } from '../watched.js';

const clock = (s) => {
  const t = Number.isFinite(s) ? Math.floor(s) : 0;
  return [t / 3600, (t % 3600) / 60, t % 60].map((n) => String(Math.floor(n)).padStart(2, '0')).join(':');
};

const glass = 'border border-white/25 bg-zinc-950/60 backdrop-blur-md text-white';
const skip = 'relative grid place-items-center w-12 h-12 sm:w-14 sm:h-14 rounded-full text-white hover:bg-white/15 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-white [&>span]:absolute [&>span]:text-[9px] sm:[&>span]:text-[11px] [&>span]:font-bold';
const round = 'grid place-items-center w-9 h-9 sm:w-[46px] sm:h-[46px] rounded-full hover:bg-white/15 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-white';

const choice = 'inline-flex items-center justify-center gap-2.5 h-12 sm:h-14 px-6 sm:px-8 rounded-xl text-[15px] sm:text-[17px] font-semibold text-white transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white';

// HD, MID and LOW on top of the video, with their sizes. HD opens Go VIP for everyone who isn't a member.
function QualityPill({ vip, available, sizes, value, onChange, onLocked, onMissing }) {
  return (
    <div role="group" aria-label="Picture quality" className={`flex rounded-full p-[3px] sm:p-1 portrait:col-span-3 portrait:order-6 portrait:mx-4 portrait:p-1 ${glass}`}>
      {QUALITIES.map((q) => {
        const on = value === q.id;
        const missing = !available.includes(q.id);
        const locked = q.vip && !vip;
        const size = sizes?.[q.id];
        return (
          <button
            key={q.id}
            type="button"
            aria-pressed={on}
            title={locked ? 'For VIP members' : undefined}
            onClick={() => (locked ? onLocked(missing) : missing ? onMissing(q) : onChange(q.id))}
            className={`flex flex-col items-center justify-center portrait:flex-1 min-w-[56px] sm:min-w-[96px] h-10 sm:h-[54px] portrait:h-[52px] short:!h-11 px-2 sm:px-4 rounded-full transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-white ${on ? 'bg-brand text-white' : 'hover:bg-white/15'}`}
          >
            <span className="text-[13px] sm:text-[15px] portrait:text-[15px] leading-tight font-semibold">{q.label}</span>
            <span className={`flex items-center gap-1 text-[11px] sm:text-[12px] portrait:text-[12px] leading-tight whitespace-nowrap ${on ? 'text-white' : 'text-zinc-200'}`}>
              {locked && <Lock className="w-2.5 h-2.5" aria-label="VIP" />}
              {size ? sizeLabel(size) : q.vip ? 'VIP' : 'Free'}
            </span>
          </button>
        );
      })}
    </div>
  );
}

// The movie player. Held sideways or on a computer, the controls lie over the video and fade away.
// On an upright phone they sit around the video instead, always in reach and never covering it.
// Direct video files get all the controls; a Google Drive video keeps Google's own
// play button and time line, so only Back, quality and full screen are laid over it.
export default function Player({ title, parts = [], poster, backTo, video, embed, attempt = 0, onBroken, loading, videoKey, vip, available, sizes, quality, onQuality, onPrefer, onLocked, onEnded }) {
  const box = useRef(null);
  const media = useRef(null);
  const resume = useRef({ key: '', time: 0, paused: false }); // where to carry on after a quality change
  const savedAt = useRef(0); // when the place in the movie was last written down
  const hideTimer = useRef(0);
  const [notice, setNotice] = useState('');
  useEffect(() => {
    if (!notice) return undefined;
    const timer = setTimeout(() => setNotice(''), 4000);
    return () => clearTimeout(timer);
  }, [notice]);
  const tap = useRef({ timer: 0, side: 0, at: 0 }); // the last tap, to tell one tap from two
  const [jump, setJump] = useState(0); // -1 or 1 while a double tap shows its mark
  const location = useLocation();
  const navigate = useNavigate();
  const [playing, setPlaying] = useState(false);
  const [waiting, setWaiting] = useState(true);
  const [failed, setFailed] = useState('');
  const [time, setTime] = useState(0);
  const [length, setLength] = useState(0);
  const [muted, setMuted] = useState(false);
  const [full, setFull] = useState(false);
  const [awake, setAwake] = useState(true);
  const [stoppedAt, setStoppedAt] = useState(0); // above 0 while asking to continue or start over

  const current = parts.find((p) => p.on);
  const empty = !loading && !video && (!embed || embed === 'about:blank');
  const isFile = !embed || empty; // the time line also shows while there is nothing to play yet
  const playingNow = `${attempt} ${video}`; // a new attempt loads the video afresh, at the same place
  const broken = Boolean(video) && failed === playingNow;
  const message = empty ? 'This movie’s video is coming soon' : broken ? 'This video can’t play right now' : '';
  const canFull = document.fullscreenEnabled || Boolean(video); // an iPhone can enlarge a video file, not a Drive player
  const shown = awake || (isFile && !playing);

  const wake = useCallback(() => {
    setAwake(true);
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setAwake(false), 3500);
  }, []);
  useEffect(() => {
    wake();
    return () => clearTimeout(hideTimer.current);
  }, [wake, video, embed]);
  useEffect(() => () => clearTimeout(tap.current.timer), []);

  const toggle = useCallback(() => {
    const v = media.current;
    if (!v) return;
    if (v.paused) v.play().catch(() => {});
    else v.pause();
  }, []);

  const seek = useCallback((to) => {
    const v = media.current;
    if (!v || !Number.isFinite(v.duration)) return;
    setStoppedAt(0);
    v.currentTime = Math.min(Math.max(to, 0), v.duration);
    setTime(v.currentTime);
  }, []);

  function startOver() {
    seek(0);
    media.current?.play().catch(() => {});
  }

  const toggleFull = useCallback(() => {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (box.current?.requestFullscreen) {
      // Phones turn to landscape by themselves; computers don't support the lock and ignore it.
      box.current.requestFullscreen().then(() => window.screen.orientation?.lock?.('landscape')).catch(() => {});
    }
    else media.current?.webkitEnterFullscreen?.(); // iPhone can only enlarge the video itself
  }, []);

  useEffect(() => {
    const onFull = () => setFull(document.fullscreenElement === box.current);
    document.addEventListener('fullscreenchange', onFull);
    return () => document.removeEventListener('fullscreenchange', onFull);
  }, []);

  useEffect(() => {
    function onKey(e) {
      if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, textarea, select, button, a') || document.querySelector('[aria-modal="true"]')) return;
      const act = {
        ' ': toggle, k: toggle, f: toggleFull, m: () => setMuted((x) => !x),
        ArrowLeft: () => seek((media.current?.currentTime || 0) - 10),
        ArrowRight: () => seek((media.current?.currentTime || 0) + 10),
      }[e.key];
      if (!act || (!media.current && e.key !== 'f')) return;
      e.preventDefault();
      wake();
      act();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggle, toggleFull, seek, wake]);

  async function goVip(missing) {
    onLocked?.();
    media.current?.pause();
    if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
    navigate(`/subscribe?reason=quality${missing ? '&hd=none' : ''}`, { state: { background: location } });
  }

  // A mouse click plays or pauses. On a phone, one tap shows or hides the controls, and two taps
  // on the left or right of the video skip 10 seconds; each further tap skips 10 more.
  function onSurface(e) {
    if (stoppedAt) return; // the question is waiting for an answer
    if (e.nativeEvent.pointerType !== 'touch') {
      toggle();
      return;
    }
    const area = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - area.left) / area.width;
    const side = x < 0.35 ? -1 : x > 0.65 ? 1 : 0;
    const again = side !== 0 && side === tap.current.side && e.timeStamp - tap.current.at < (jump ? 700 : 300);
    clearTimeout(tap.current.timer);
    tap.current.side = side;
    tap.current.at = e.timeStamp;
    if (again) {
      seek((media.current?.currentTime || 0) + side * 10);
      setJump(side);
      tap.current.timer = setTimeout(() => setJump(0), 650);
      return;
    }
    setJump(0);
    const single = () => {
      if (shown && playing) setAwake(false);
      else wake();
    };
    if (side) tap.current.timer = setTimeout(single, 300);
    else single();
  }

  const fade = `transition-opacity duration-300 ${shown ? 'opacity-100' : isFile ? 'opacity-0 pointer-events-none focus-within:opacity-100' : 'opacity-40 hover:opacity-100 focus-within:opacity-100'}`;

  return (
    <section
      ref={box}
      aria-label={`Player: ${title}`}
      onPointerMove={(e) => { if (e.pointerType === 'mouse') wake(); }}
      onFocus={wake}
      className={`relative isolate overflow-hidden bg-black select-none w-full h-full portrait:grid portrait:grid-cols-[auto_minmax(0,1fr)_auto] portrait:grid-rows-[auto_minmax(0,1fr)] portrait:items-center portrait:pt-[max(0.75rem,env(safe-area-inset-top))] portrait:pb-[max(1.5rem,env(safe-area-inset-bottom))] ${shown || !isFile ? '' : 'cursor-none'}`}
    >
      {poster && (
        <div aria-hidden="true" className="absolute inset-0 -z-10">
          <img src={poster} alt="" className="absolute inset-0 w-full h-full object-cover opacity-70 blur-2xl scale-110" />
          <div className="absolute inset-0 portrait:bg-black/50 landscape:bg-gradient-to-r from-black/60 via-black/15 to-transparent" />
        </div>
      )}

      {/* The video's place: the whole window, or on an upright phone a wide screen in the middle of it. */}
      <div className="absolute inset-0 portrait:relative portrait:inset-auto portrait:order-4 portrait:col-span-3 portrait:aspect-video portrait:overflow-hidden portrait:bg-black">
      {/* The poster stands in until the movie starts. */}
      {poster && <img src={poster} alt="" className={`player-poster absolute inset-0 w-full h-full object-cover object-[50%_22%] landscape:left-auto landscape:right-[8%] landscape:w-auto landscape:max-w-none transition-opacity duration-500 ${video && length > 0 ? 'opacity-0' : ''}`} />}

      {video && !loading && (
        <video
          key={playingNow}
          ref={media}
          src={video}
          muted={muted}
          playsInline
          className="absolute inset-0 w-full h-full"
          onLoadStart={() => { setWaiting(true); setPlaying(false); if (resume.current.key !== videoKey) { setTime(0); setLength(0); setStoppedAt(0); } }}
          onLoadedMetadata={(e) => {
            const v = e.currentTarget;
            setLength(v.duration);
            const same = resume.current.key === videoKey;
            if (same) v.currentTime = resume.current.time;
            const left = same ? 0 : watchedTime(videoKey);
            if (left > 0 && left < v.duration) {
              v.currentTime = left; // shows the picture where they stopped
              setStoppedAt(left);
              return;
            }
            if (!same || !resume.current.paused) v.play().catch(() => setWaiting(false));
          }}
          onDurationChange={(e) => setLength(e.currentTarget.duration)}
          onTimeUpdate={(e) => {
            const v = e.currentTarget;
            setTime(v.currentTime);
            resume.current = { key: videoKey, time: v.currentTime, paused: v.paused };
            if (!v.paused && Date.now() - savedAt.current > 3000) {
              savedAt.current = Date.now();
              saveWatched(videoKey, v.currentTime, v.duration);
            }
          }}
          onPlay={() => { setStoppedAt(0); setPlaying(true); resume.current.paused = false; wake(); }}
          onPause={(e) => { setPlaying(false); resume.current.paused = true; saveWatched(videoKey, e.currentTarget.currentTime, e.currentTarget.duration); }}
          onWaiting={() => setWaiting(true)}
          onPlaying={() => setWaiting(false)}
          onCanPlay={() => setWaiting(false)}
          onEnded={onEnded}
          onError={() => {
            setPlaying(false);
            if (onBroken?.()) setWaiting(true);
            else setFailed(playingNow);
          }}
        />
      )}
      {!video && !empty && !loading && (
        <iframe
          key={embed}
          src={embed}
          title={title}
          className="absolute inset-0 w-full h-full border-0"
          allow="autoplay; encrypted-media; fullscreen; picture-in-picture; accelerometer; gyroscope"
          allowFullScreen
          referrerPolicy="no-referrer-when-downgrade"
        />
      )}

      {video && !loading && !broken && <div className="absolute inset-0" onClick={onSurface} />}
      {isFile && <div aria-hidden="true" className={`absolute inset-0 pointer-events-none bg-gradient-to-b from-black/50 via-transparent to-black/60 portrait:bg-none portrait:bg-black/35 ${fade}`} />}

      <div className="absolute inset-0 grid place-items-center pointer-events-none">
        {message ? (
          <p role="status" className={`rounded-full px-5 py-2.5 text-[13px] sm:text-[16px] font-semibold ${glass}`}>{message}</p>
        ) : loading || (video && waiting) ? (
          <span role="status" aria-label="Loading the video" className="w-10 h-10 sm:w-12 sm:h-12 rounded-full border-[3px] border-white/25 border-t-brand-light animate-spin" />
        ) : stoppedAt > 0 ? (
          <div role="group" aria-label="You stopped watching here" className="pointer-events-auto grid gap-2.5 sm:gap-3 w-max max-w-[92%]">
            <button type="button" onClick={toggle} className={`${choice} border border-transparent bg-brand hover:bg-brand-dark`}>
              <Play className="w-[18px] h-[18px] shrink-0 fill-current" aria-hidden="true" />
              Continue watching
              <span className="font-medium tabular-nums">{clock(stoppedAt)}</span>
            </button>
            <button type="button" onClick={startOver} className={`${choice} ${glass} hover:bg-zinc-800/80`}>
              <RotateCcw className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
              Start over
            </button>
          </div>
        ) : video ? (
          <div className={`flex items-center gap-6 sm:gap-10 portrait:gap-8 ${shown ? '[&>*]:pointer-events-auto' : ''} ${fade}`}>
            <button type="button" onClick={() => seek(time - 10)} aria-label="Back 10 seconds" className={skip}><RotateCcw className="w-8 h-8 sm:w-10 sm:h-10" strokeWidth={1.6} aria-hidden="true" /><span aria-hidden="true">10</span></button>
            <button type="button" onClick={toggle} aria-label={playing ? 'Pause' : 'Play'} className={`grid place-items-center w-16 h-16 sm:w-[84px] sm:h-[84px] short:!w-16 short:!h-16 rounded-full hover:bg-brand transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-white ${glass}`}>
              {playing ? <Pause className="w-7 h-7 sm:w-9 sm:h-9 fill-current" strokeWidth={1} aria-hidden="true" /> : <Play className="w-7 h-7 sm:w-9 sm:h-9 fill-current translate-x-[2px]" aria-hidden="true" />}
            </button>
            <button type="button" onClick={() => seek(time + 10)} aria-label="Forward 10 seconds" className={skip}><RotateCw className="w-8 h-8 sm:w-10 sm:h-10" strokeWidth={1.6} aria-hidden="true" /><span aria-hidden="true">10</span></button>
          </div>
        ) : null}
      </div>
      {notice && (
        <p role="status" className={`absolute left-1/2 -translate-x-1/2 bottom-3 landscape:bottom-[24%] w-max max-w-[92%] rounded-full px-5 py-2.5 text-center text-[14px] sm:text-[16px] font-medium pointer-events-none ${glass}`}>{notice}</p>
      )}
      {jump !== 0 && (
        <div role="status" className={`absolute inset-y-0 w-[35%] grid place-items-center bg-white/15 pointer-events-none text-[15px] font-semibold text-white ${jump < 0 ? 'left-0 rounded-r-[50%]' : 'right-0 rounded-l-[50%]'}`}>
          {jump < 0 ? '−10 sec' : '+10 sec'}
        </div>
      )}
      </div>

      {/* Back, quality, sound and full screen */}
      <div className={`absolute inset-x-0 top-0 grid grid-cols-[1fr_auto_1fr] items-center gap-2 px-3 pt-3 sm:px-8 sm:pt-6 lg:px-14 short:!pt-3 portrait:contents pointer-events-none portrait:[&>*]:pointer-events-auto ${shown || !isFile ? '[&>*]:pointer-events-auto' : ''} ${fade}`}>
        <Link to={backTo} aria-label="Back to the movie" className={`${round} ${glass} justify-self-start portrait:order-1 portrait:ml-4 portrait:w-11 portrait:h-11`}>
          <ChevronLeft className="w-5 h-5 sm:w-6 sm:h-6" aria-hidden="true" />
        </Link>
        <QualityPill vip={vip} available={available} sizes={sizes} value={quality} onChange={onQuality} onLocked={goVip} onMissing={(q) => { onPrefer(q.id); setNotice(`This movie has no ${q.label} video yet.${empty ? '' : ' MID keeps playing.'}`); }} />
        <div className={`flex rounded-full justify-self-end portrait:order-3 portrait:mr-4 portrait:[&>button]:w-11 portrait:[&>button]:h-11 ${glass}`}>
          {isFile && (
            <button type="button" onClick={() => setMuted(!muted)} aria-label={muted ? 'Turn sound on' : 'Turn sound off'} className={round}>
              {muted ? <VolumeX className="w-[18px] h-[18px] sm:w-[22px] sm:h-[22px]" aria-hidden="true" /> : <Volume2 className="w-[18px] h-[18px] sm:w-[22px] sm:h-[22px]" aria-hidden="true" />}
            </button>
          )}
          {canFull && (
            <button type="button" onClick={toggleFull} aria-label={full ? 'Leave full screen' : 'Full screen'} className={round}>
              {full ? <Minimize className="w-[18px] h-[18px] sm:w-[22px] sm:h-[22px]" aria-hidden="true" /> : <Maximize className="w-[18px] h-[18px] sm:w-[22px] sm:h-[22px]" aria-hidden="true" />}
            </button>
          )}
        </div>
        {parts.length > 0 && (
          <nav aria-label="Parts" className="col-span-3 justify-self-center max-w-full flex gap-1.5 portrait:order-7 portrait:mt-3 portrait:px-4 overflow-x-auto p-0.5 [scrollbar-width:none]">
            {parts.map((p) => (
              <Link
                key={p.id}
                to={p.to}
                replace
                aria-current={p.on ? 'true' : undefined}
                ref={p.on ? (el) => { if (el) el.parentElement.scrollLeft = el.offsetLeft - el.parentElement.offsetLeft - 60; } : undefined}
                className={`shrink-0 inline-flex items-center h-9 portrait:h-11 px-4 portrait:px-5 rounded-full border text-[13px] sm:text-[14px] font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-white ${p.on ? 'bg-white border-white text-zinc-950' : 'border-white/25 bg-zinc-950/60 text-white hover:bg-white/15'}`}
              >
                {p.label}
              </Link>
            ))}
          </nav>
        )}
      </div>

      {/* Name and time line */}
      <div className={`absolute inset-x-0 bottom-0 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-8 sm:pb-8 lg:px-14 lg:pb-12 short:!pb-4 portrait:contents ${isFile ? '' : 'landscape:hidden'} ${fade}`}>
        <h1 className="mb-1 sm:mb-3 short:!mb-0 text-[18px] sm:text-[28px] short:!text-[20px] leading-tight font-semibold text-white line-clamp-2 portrait:order-2 portrait:mb-0 portrait:px-3 portrait:text-[17px] portrait:text-center">
          {title}{current && <span className="ml-3 text-[14px] sm:text-[18px] font-medium text-zinc-200 portrait:block portrait:ml-0 portrait:mt-0.5 portrait:text-[13px]">{current.label}</span>}
        </h1>
        {isFile && (
          <div className="flex items-center gap-3 sm:gap-8 portrait:pointer-events-auto portrait:order-5 portrait:col-span-3 portrait:mx-4 portrait:mb-4 portrait:grid portrait:grid-cols-2 portrait:gap-x-0 portrait:gap-y-1">
            <span className="text-[12px] sm:text-[19px] portrait:text-[14px] portrait:order-2 font-medium text-white tabular-nums">{clock(time)}</span>
          <input
            type="range"
            min="0"
            max={Number.isFinite(length) && length > 0 ? length : 1}
            step="any"
            value={time}
            disabled={!video || broken}
            onChange={(e) => seek(Number(e.target.value))}
            onKeyDown={(e) => {
              const by = { ArrowLeft: -10, ArrowRight: 10 }[e.key];
              if (by) { e.preventDefault(); seek(time + by); }
            }}
            aria-label="Time"
            aria-valuetext={`${clock(time)} of ${clock(length)}`}
            className="player-time flex-1 min-w-0 portrait:order-1 portrait:col-span-2 portrait:w-full"
            style={{ '--done': `${length > 0 ? (time / length) * 100 : 0}%` }}
          />
            <span className="text-[12px] sm:text-[19px] portrait:text-[14px] portrait:order-3 portrait:text-right font-medium text-zinc-200 tabular-nums">{clock(length)}</span>
          </div>
        )}
      </div>
    </section>
  );
}
