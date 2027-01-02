import { Fragment, useEffect, useState } from 'react';
import { Check, ChevronLeft, Download, Lock, Play, Plus, Share2 } from 'lucide-react';
import { Link, useNavigate, useParams, useLocation } from 'react-router-dom';
import SiteLayout from '../layouts/SiteLayout.jsx';
import { QUALITIES } from '../quality.js';
import { toggleSaved, useSaved } from '../saved.js';
import AgeGate, { isAdult } from '../components/AgeGate.jsx';
import Blank from '../components/Blank.jsx';
import { api, load, peek, remember } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import { photoFallback } from '../avatar.js';
import { usePageNavigationType } from '../navigation.js';
import { cleanTitle, usePageTitle } from '../seo.js';

function timeAgo(sqlDate) {
  const then = new Date(`${String(sqlDate).replace(' ', 'T')}Z`).getTime();
  const s = Math.max(0, Math.round((Date.now() - then) / 1000));
  const steps = [[60, 'second'], [60, 'minute'], [24, 'hour'], [7, 'day'], [4.35, 'week'], [12, 'month']];
  let n = s;
  for (const [size, unit] of steps) {
    if (n < size) return n <= 1 && unit === 'second' ? 'just now' : `${Math.floor(n)} ${unit}${Math.floor(n) === 1 ? '' : 's'} ago`;
    n /= size;
  }
  return `${Math.floor(n)} year${Math.floor(n) === 1 ? '' : 's'} ago`;
}

function Heading({ children, count }) {
  return (
    <div className="mb-4 sm:mb-5">
      <h2 className="text-[18px] sm:text-xl font-bold text-white">
        {children}
        {count != null && <span className="ml-2 text-zinc-500 font-semibold">({count})</span>}
      </h2>
    </div>
  );
}

const commentField = 'w-full rounded-xl bg-white/[0.09] border border-white/25 px-4 text-[15px] text-white placeholder:text-zinc-500 hover:border-white/50 focus:outline-none focus:border-white/50 transition-colors';

const SendIcon = () => (
  <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M21 3 10 14M21 3l-7 18-4-7-7-4 18-7Z" /></svg>
);

// One form for new comments and replies. replyTo: the comment being answered.
function CommentForm({ movieId, replyTo, onPosted, onCancel }) {
  const { user, admin } = useAuth();
  const [name, setName] = useState('');
  const [body, setBody] = useState('');
  const [error, setError] = useState('');
  const [posting, setPosting] = useState(false);
  const asAdmin = Boolean(replyTo && admin && !user);
  const needsName = !user && !asAdmin;

  async function submit(e) {
    e.preventDefault();
    setError('');
    setPosting(true);
    try {
      const res = await api(`/api/movies/${movieId}/comments`, { method: 'POST', body: { name, body, parent_id: replyTo?.id } });
      setBody('');
      onPosted(res.comment);
    } catch (err) {
      setError(err.message);
    } finally {
      setPosting(false);
    }
  }

  return (
    <form onSubmit={submit} className={replyTo ? 'mt-3 space-y-2.5' : 'rounded-2xl border border-white/[0.16] bg-white/[0.07] p-3.5 sm:p-5 space-y-3'}>
      {!replyTo && user && <p className="text-sm text-zinc-400">Posting as <span className="font-semibold text-white">{user.username}</span></p>}
      {asAdmin && <p className="text-[13px] text-zinc-400">Replying as <span className="font-semibold text-red-400">admin</span></p>}
      {needsName && (
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name, as others will see it" maxLength={60} required className={`${commentField} ${replyTo ? 'h-10 text-[14px]' : 'h-11'}`} />
      )}
      <textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        placeholder={replyTo ? `Reply to ${replyTo.name}…` : 'What did you think of this movie?'}
        maxLength={1000}
        required
        autoFocus={Boolean(replyTo)}
        rows={replyTo ? 2 : 3}
        className={`${commentField} py-3 resize-y ${replyTo ? 'min-h-[72px] text-[14px]' : 'min-h-[96px]'}`}
      />
      <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-3">
        <p className="text-sm text-red-400" role="alert">{error}</p>
        <div className="flex gap-2">
          {onCancel && (
            <button type="button" onClick={onCancel} className="h-10 flex-1 sm:flex-none px-4 rounded-xl border border-white/25 text-sm font-semibold text-zinc-300 hover:border-white/30">Cancel</button>
          )}
          <button
            disabled={posting}
            className={`inline-flex items-center justify-center gap-2 flex-1 sm:flex-none px-5 rounded-xl bg-brand hover:bg-brand-dark border border-transparent text-white text-sm font-semibold transition-colors disabled:opacity-60 ${replyTo ? 'h-10' : 'h-11 sm:h-10 w-full sm:w-auto'}`}
          >
            <SendIcon />
            {posting ? 'Sending…' : replyTo ? 'Reply' : 'Send'}
          </button>
        </div>
      </div>
    </form>
  );
}

function CommentBody({ c, small = false, onReply }) {
  return (
    <div className="flex gap-3 sm:gap-3.5">
      <span className={`grid place-items-center shrink-0 rounded-full font-bold uppercase text-white ${small ? 'w-8 h-8 text-[12px]' : 'w-10 h-10 text-sm'} ${
        c.is_staff ? 'bg-brand text-white' : 'bg-gradient-to-br from-[#2f6fc4] to-[#1c2f49]'
      }`}>
        {c.name.slice(0, 1)}
      </span>
      <div className="min-w-0 flex-1">
        <p className={small ? 'text-[14px]' : 'text-[15px]'}>
          <span className="font-semibold text-white">{c.name}</span>
          {c.is_staff && <span className="ml-2 inline-flex items-center h-5 px-1.5 rounded-md bg-brand text-[12px] font-bold uppercase tracking-wide text-white align-[1px]">Admin</span>}
          <span className="ml-2 text-[13px] text-zinc-500">{timeAgo(c.created_at)}</span>
        </p>
        <p className={`mt-1 leading-relaxed text-zinc-300 whitespace-pre-line break-words ${small ? 'text-[14px]' : 'text-[15px]'}`}>{c.body}</p>
        {onReply && (
          <button type="button" onClick={onReply} className="mt-1.5 inline-flex items-center gap-1.5 h-7 -ml-1 px-1 text-[13px] font-semibold text-zinc-400 hover:text-white transition-colors">
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M9 14 4 9l5-5" /><path strokeLinecap="round" strokeLinejoin="round" d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" /></svg>
            Reply
          </button>
        )}
      </div>
    </div>
  );
}

function Comments({ movieId }) {
  const path = `/api/movies/${movieId}/comments`;
  const [list, setList] = useState(() => peek(path) ?? { comments: [], total: 0 });
  const [replyingTo, setReplyingTo] = useState(null);

  useEffect(() => {
    load(path).then(setList).catch(() => {});
  }, [path]);

  function keep(next) {
    setList(next);
    remember(path, next);
  }

  function addComment(comment) {
    keep({ comments: [comment, ...list.comments], total: list.total + 1 });
  }

  function addReply(reply) {
    keep({
      total: list.total + 1,
      comments: list.comments.map((c) => (c.id === reply.parent_id ? { ...c, replies: [...(c.replies || []), reply] } : c)),
    });
    setReplyingTo(null);
  }

  return (
    <section className="mt-9 sm:mt-12">
      <Heading count={list.total}>Viewers' talk</Heading>
      <CommentForm movieId={movieId} onPosted={addComment} />

      {list.comments.length === 0 ? (
        <p className="mt-4 sm:mt-6 text-center sm:text-left text-[13.5px] sm:text-base text-zinc-500">Nobody has talked about this movie yet. Start the conversation.</p>
      ) : (
        <ul className="mt-6 divide-y divide-white/[0.14]">
          {list.comments.map((c) => (
            <li key={c.id} className="py-4">
              <CommentBody c={c} onReply={() => setReplyingTo(replyingTo?.id === c.id ? null : c)} />
              {(c.replies?.length > 0 || replyingTo?.id === c.id) && (
                <div className="mt-3 ml-5 sm:ml-[54px] pl-4 border-l-2 border-white/[0.16] space-y-3.5">
                  {c.replies?.map((r) => (
                    <CommentBody key={r.id} c={r} small onReply={() => setReplyingTo({ ...r, id: c.id, name: r.name })} />
                  ))}
                  {replyingTo?.id === c.id && (
                    <CommentForm movieId={movieId} replyTo={replyingTo} onPosted={addReply} onCancel={() => setReplyingTo(null)} />
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const action = 'inline-flex items-center justify-center gap-2.5 h-12 lg:h-[54px] px-5 lg:px-7 rounded-full text-[15px] lg:text-[16px] font-semibold text-white transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white';
const glass = 'border border-white/25 bg-zinc-950/60 hover:bg-white/15 hover:border-white/50';
const circle = `grid place-items-center w-[46px] h-[46px] rounded-full text-white transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-white ${glass}`;
const icon = 'w-[18px] h-[18px]';

// 118 minutes reads as "1h 58min".
function runtime(minutes) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return [h && `${h}h`, m && `${m}min`].filter(Boolean).join(' ');
}

function VjPhoto({ vj, className }) {
  return vj.photo
    ? <img src={vj.photo} alt="" onError={photoFallback(vj.name)} className={`rounded-full object-cover ring-2 ring-brand-light/60 ${className}`} />
    : <span className={`rounded-full bg-zinc-700 ${className}`} aria-hidden="true" />;
}

// Named "Episode 1", "Ep 1" or "S1 E1" in admin: a series. Anything else is a movie cut in parts.
const isSeries = (parts) => parts.some((p) => /^(ep|s\d)/i.test(p.label.trim()));

// A series' episodes, or the parts of a long movie: press one to watch it.
function Episodes({ movie, parts, subscribed }) {
  const location = useLocation();
  const title = isSeries(parts) ? 'Episodes' : 'Parts';
  const side = 'grid place-items-center w-12 self-stretch border-l border-white/[0.16] text-zinc-200 hover:bg-white/15 hover:text-white transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white';
  return (
    <section id="parts" className="mt-7 scroll-mt-24 lg:max-w-[min(720px,52vw)]">
      <h2 className="text-[18px] font-semibold text-white">{title} <span className="ml-1 font-normal text-zinc-300">{parts.length}</span></h2>
      {/* A long series scrolls inside its own box on computers, so the details below stay close. */}
      <ul className="mt-3 grid grid-cols-1 min-[420px]:grid-cols-2 xl:grid-cols-3 gap-2.5 lg:max-h-[252px] lg:overflow-y-auto [scrollbar-width:thin]">
        {parts.map((p, i) => (
          <li key={p.id} className={`flex items-center min-w-0 rounded-2xl overflow-hidden transition-colors ${glass}`}>
            <Link to={`/movies/${movie.id}/play?part_id=${p.id}`} aria-label={`Play ${p.label}`} className="group/ep flex-1 min-w-0 flex items-center gap-3 h-14 pl-2.5 pr-3 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white rounded-2xl">
              <span className="grid place-items-center w-9 h-9 shrink-0 rounded-full bg-white/15 text-[14px] font-semibold text-white group-hover/ep:bg-brand transition-colors">
                <span className="group-hover/ep:hidden">{i + 1}</span>
                <Play className="hidden group-hover/ep:block w-4 h-4 fill-current translate-x-px" aria-hidden="true" />
              </span>
              <span className="truncate text-[15px] font-medium text-white">{p.label}</span>
            </Link>
            {p.has_download && (subscribed
              ? <a href={`/api/movies/${movie.id}/download?part_id=${p.id}`} referrerPolicy="no-referrer" aria-label={`Download ${p.label}`} className={side}><Download className={icon} aria-hidden="true" /></a>
              : <Link to="/subscribe?reason=download" state={{ background: location }} aria-label={`Download ${p.label}, for VIP members`} title="Go VIP to download" className={side}><Lock className={icon} aria-hidden="true" /></Link>)}
          </li>
        ))}
      </ul>
    </section>
  );
}

// The first screen of a movie: its picture, its name, what you can do with it, and its facts.
function Stage({ movie, parts, qualities, subscribed, onBack }) {
  const location = useLocation();
  const saved = useSaved().some((m) => m.id === movie.id);
  const [copied, setCopied] = useState(false);
  const vj = movie.translator;
  const genres = movie.genres?.length ? movie.genres : [movie.genre].filter(Boolean);
  const long = movie.title.length > 16;
  const kind = isSeries(parts) ? 'Series' : 'Movie';
  const line = [kind, movie.year, movie.duration && runtime(movie.duration), genres.join(' · ')].filter(Boolean);
  const facts = [
    ['Category', kind === 'Movie' && parts.length > 1 ? `Movie in ${parts.length} parts` : kind],
    ['Genre', genres.join(', ')],
    ['Year', movie.year],
    ['Quality', QUALITIES.filter((q) => qualities.includes(q.id)).map((q) => q.label).join(', ')],
    ['VJ', vj && <Link to={`/?translator=${vj.id}`} className="inline-flex items-center gap-2.5 hover:text-brand-light transition-colors"><VjPhoto vj={vj} className="w-7 h-7" />{vj.name}</Link>],
  ].filter(([, value]) => value);

  async function share() {
    const url = window.location.href;
    if (navigator.share) {
      navigator.share({ title: movie.title, url }).catch(() => {});
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { /* copying is blocked: the address bar still has the link */ }
  }

  let download;
  if (parts.some((p) => p.has_download) && !movie.has_folder) {
    // Each episode has its own download. On a phone this button, beside Play, goes down to them.
    download = <button type="button" onClick={() => document.getElementById('parts')?.scrollIntoView({ behavior: 'smooth' })} className={`${action} ${glass} sm:hidden`}><Download className={icon} aria-hidden="true" />Download</button>;
  } else if (!movie.has_download || (parts.length > 0 && !movie.has_folder)) {
    download = <button type="button" disabled title="This one has no download yet" className={`${action} ${parts.length > 0 ? 'sm:hidden' : ''} border border-dashed border-white/25 bg-zinc-950/60 !text-zinc-400 cursor-not-allowed`}><Download className={icon} aria-hidden="true" />Download</button>;
  } else if (subscribed) {
    download = <a href={`/api/movies/${movie.id}/download`} referrerPolicy="no-referrer" className={`${action} ${glass}`}><Download className={icon} aria-hidden="true" />{parts.length > 0 ? 'Download all' : 'Download'}</a>;
  } else {
    download = <Link to="/subscribe?reason=download" state={{ background: location }} title="Go VIP to download" className={`${action} ${glass}`}><Lock className={icon} aria-hidden="true" />{parts.length > 0 ? 'Download all' : 'Download'}</Link>;
  }

  return (
    <section className="relative isolate lg:min-h-[calc(100dvh-84px)] flex flex-col">
      {movie.thumbnail && (
        <div aria-hidden="true" className="absolute inset-x-0 -top-[100px] bottom-0 -z-10 overflow-hidden">
          <img src={movie.thumbnail} alt="" className="absolute inset-0 w-full h-full object-cover blur-3xl scale-125 opacity-35" />
          <img src={movie.thumbnail} alt="" className="stage-art absolute top-0 right-0 w-full h-[560px] lg:h-full lg:w-[52%] lg:right-[3%] object-cover object-top" />
          <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/20 to-transparent" />
          <div className="absolute inset-0 max-lg:hidden bg-gradient-to-r from-ink/90 via-ink/40 to-transparent" />
        </div>
      )}

      <div className="w-full max-w-[1520px] mx-auto px-5 sm:px-6 lg:px-14 pt-4 lg:pt-5 flex justify-between">
        <button type="button" onClick={onBack} aria-label="Back" className={circle}><ChevronLeft className="w-6 h-6" aria-hidden="true" /></button>
        <button type="button" onClick={share} aria-label="Share this movie" className={circle}><Share2 className={icon} aria-hidden="true" /></button>
      </div>

      <div className="w-full max-w-[1520px] mx-auto px-5 sm:px-6 lg:px-14 max-lg:pt-[250px] lg:py-6 flex-1 flex flex-col justify-center">
        <h1 className={`max-w-[15ch] lg:max-w-[min(720px,52vw)] font-extrabold uppercase text-white leading-[0.98] tracking-[-0.01em] text-balance [overflow-wrap:anywhere] ${long ? 'text-[36px] sm:text-[48px] lg:text-[clamp(44px,4.6vw,76px)]' : 'text-[48px] sm:text-[68px] lg:text-[clamp(60px,7vw,120px)]'}`}>{movie.title}</h1>

        <p className="mt-4 lg:mt-6 flex flex-wrap items-center gap-y-1 text-[15px] lg:text-[16px] font-medium text-white">
          {line.map((text, i) => <span key={text} className={i ? 'ml-4 pl-4 border-l border-white/30' : ''}>{text}</span>)}
        </p>

        {vj && (
          <Link to={`/?translator=${vj.id}`} className={`self-start mt-4 inline-flex items-center gap-3 pl-1.5 pr-4 py-1.5 rounded-full text-[15px] font-semibold text-white transition-colors ${glass}`}>
            <VjPhoto vj={vj} className="w-8 h-8" />
            {vj.name}
            <span className="text-[14px] font-normal text-zinc-300">Translator</span>
          </Link>
        )}

        {movie.description && <p className="mt-4 lg:mt-5 max-w-[62ch] lg:max-w-[min(62ch,46vw)] text-[16px] lg:text-[17px] leading-relaxed text-zinc-200 whitespace-pre-line">{movie.description}</p>}

        {/* Phones: two buttons a row, Play and Download first. */}
        <div className="mt-6 lg:mt-7 grid grid-cols-2 sm:flex sm:flex-wrap gap-2.5 lg:gap-3 max-sm:[&>*]:px-2">
          <Link to={`/movies/${movie.id}/play`} className={`${action} lg:!px-10 bg-brand hover:bg-brand-dark`}><Play className={`${icon} fill-current`} aria-hidden="true" />Play</Link>
          <button type="button" aria-pressed={saved} onClick={() => toggleSaved(movie)} className={`${action} ${glass} max-sm:order-1`}>{saved ? <Check className={icon} aria-hidden="true" /> : <Plus className={icon} aria-hidden="true" />}{saved ? 'Saved' : 'Watch later'}</button>
          {download}
          <button type="button" onClick={share} className={`${action} ${glass} max-sm:order-2`}>{copied ? <Check className={icon} aria-hidden="true" /> : <Share2 className={icon} aria-hidden="true" />}<span aria-live="polite">{copied ? 'Link copied' : 'Share'}</span></button>
        </div>

        {parts.length > 0 && <Episodes movie={movie} parts={parts} subscribed={subscribed} />}
      </div>

      <div className="w-full max-w-[1520px] mx-auto px-5 sm:px-6 lg:px-14 pt-8 lg:pt-2 lg:pb-8">
        <dl className="grid grid-cols-2 lg:flex rounded-[22px] border border-white/[0.18] bg-zinc-950/70 overflow-hidden">
          {facts.map(([name, value], i) => (
            <div key={name} className={`lg:flex-1 min-w-0 px-5 py-4 lg:py-5 border-white/[0.14] ${i ? 'lg:border-l' : ''} ${i % 2 ? 'max-lg:border-l' : ''} ${i > 1 ? 'max-lg:border-t' : ''} ${i === facts.length - 1 && i % 2 === 0 ? 'max-lg:col-span-2' : ''}`}>
              <dt className="text-[13px] text-zinc-400">{name}</dt>
              <dd className="mt-1.5 min-h-[28px] flex items-center text-[16px] lg:text-[18px] font-semibold text-white">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

export default function Movie() {
  const { config } = useAuth();
  const { id } = useParams();
  const navigate = useNavigate();
  const navigationType = usePageNavigationType();
  const [data, setData] = useState(() => peek(`/api/movies/${id}`) ?? null);
  const [missing, setMissing] = useState(false);
  const loaded = data?.movie;
  usePageTitle(missing ? 'Movie not found' : loaded ? `${cleanTitle(loaded.title)}${loaded.year ? ` (${loaded.year})` : ''} – Agasobanuye${loaded.translator ? ` by ${loaded.translator.name}` : ''}` : '');

  useEffect(() => {
    const path = `/api/movies/${id}`;
    setData(peek(path) ?? null);
    setMissing(false);
    if (navigationType !== 'POP') window.scrollTo(0, 0);
    let current = true;
    load(path)
      .then((res) => current && setData(res))
      .catch(() => current && setMissing(true));
    return () => { current = false; };
  }, [id]);

  function goBack() {
    if (window.history.state?.idx > 0) navigate(-1);
    else navigate('/');
  }

  const wrap = 'max-w-[1520px] mx-auto px-4 sm:px-6 lg:px-8';

  if (missing) {
    return (
      <SiteLayout>
        <div className={`${wrap} py-20 text-center`}>
          <h1 className="text-2xl font-bold text-white">This movie isn't here anymore</h1>
          <p className="mt-2 text-zinc-400">It may have been removed. Find something else to watch.</p>
          <Link to="/" className="mt-6 inline-flex h-11 items-center px-5 rounded-xl bg-brand hover:bg-brand-dark text-white font-semibold">Browse movies</Link>
        </div>
      </SiteLayout>
    );
  }

  if (!data) {
    return (
      <SiteLayout>
        <Blank />
      </SiteLayout>
    );
  }

  const { movie, parts = [], qualities = [], subscribed } = data;
  const Gate = isAdult(movie) ? AgeGate : Fragment;
  return (
    <SiteLayout>
      <Gate>
      <Stage key={movie.id} movie={movie} parts={parts} qualities={qualities} subscribed={subscribed} onBack={goBack} />

      <div className="max-w-[1520px] mx-auto px-5 sm:px-6 lg:px-14 pb-12">
        {!config.staticMode && <div className="max-w-[1000px]"><Comments movieId={movie.id} /></div>}
      </div>
      </Gate>
    </SiteLayout>
  );
}
