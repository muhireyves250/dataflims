import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Loader2, RotateCcw, TriangleAlert, Upload, X } from 'lucide-react';
import { api } from '../api.js';
import { sizeLabel } from '../quality.js';
import { Label } from './AdminUI.jsx';

const AT_ONCE = 3; // pieces sent side by side
const TRIES = 8;
const NAMES = { hd: 'HD', mid: 'MID', low: 'LOW' };
const pause = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
const megabytes = (bytes) => sizeLabel(Math.max(1, Math.round(bytes / 1e6)));

// Sends one piece of the file. XMLHttpRequest, because fetch can't report how much has been sent.
function sendPiece(url, piece, signal, onSent) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const stop = () => xhr.abort();
    signal.addEventListener('abort', stop);
    xhr.upload.onprogress = (e) => onSent(e.loaded);
    xhr.onloadend = () => {
      signal.removeEventListener('abort', stop);
      if (xhr.status >= 200 && xhr.status < 300) resolve();
      else reject(new Error(`Piece not accepted (${xhr.status})`));
    };
    xhr.open('PUT', url);
    xhr.send(piece);
  });
}

// Sends the whole file in pieces straight to storage, leaving out the pieces that are already there.
async function sendFile({ file, job, partSize, have }, signal, onProgress) {
  const count = Math.ceil(file.size / partSize);
  const sizeOf = (n) => Math.min(partSize, file.size - (n - 1) * partSize);
  const sent = new Map(have.map((n) => [n, sizeOf(n)]));
  const left = Array.from({ length: count }, (_, i) => i + 1).filter((n) => !sent.has(n));
  const report = () => onProgress([...sent.values()].reduce((a, b) => a + b, 0) / file.size);
  const failed = new AbortController();
  const stop = AbortSignal.any([signal, failed.signal]);
  report();

  async function worker() {
    while (left.length) {
      const n = left.shift();
      for (let attempt = 1; ; attempt += 1) {
        try {
          stop.throwIfAborted();
          const { urls } = await api(`/api/admin/videos/${job.id}/urls?parts=${n}`);
          await sendPiece(urls[n], file.slice((n - 1) * partSize, n * partSize), stop, (bytes) => { sent.set(n, bytes); report(); });
          sent.set(n, sizeOf(n));
          report();
          break;
        } catch (err) {
          sent.delete(n);
          if (stop.aborted || attempt >= TRIES || (err.status >= 400 && err.status < 500)) {
            failed.abort();
            throw err;
          }
          await pause(Math.min(30_000, 1000 * 2 ** attempt)); // the connection dropped: try this piece again
        }
      }
    }
  }
  await Promise.all(Array.from({ length: AT_ONCE }, worker));
}

function Bar({ value, label }) {
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor(value)} className="mt-3 h-2 rounded-full bg-white/10 overflow-hidden">
      <div className="h-full rounded-full bg-brand transition-[width] duration-500" style={{ width: `${value}%` }} />
    </div>
  );
}

const action = 'inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl border text-[13.5px] font-semibold transition-colors';

// Upload one good video; the converter makes HD, MID and LOW from it.
// prepare(): saves the movie or part first and returns { movie_id, part_id }, or null when the form isn't complete.
// onBusy(true) while a file is being sent, so the window isn't closed by accident. onReady(): the new video is in use.
export default function VideoUpload({ movieId, partId = null, prepare, onBusy, onReady }) {
  const [info, setInfo] = useState(null);
  const [sending, setSending] = useState(null); // { name, size, done } while this page sends a file
  const [error, setError] = useState('');
  const picker = useRef(null);
  const stop = useRef(null);
  const hooks = useRef({});
  hooks.current = { onBusy, onReady };
  const working = useRef(false); // a video was being made the last time we looked

  const look = useCallback(async () => {
    if (!movieId) return;
    const res = await api(`/api/admin/videos?${new URLSearchParams({ movie_id: movieId, ...(partId && { part_id: partId }) })}`);
    setInfo(res);
    const state = res.job?.state;
    if (working.current && state === 'done') hooks.current.onReady?.();
    working.current = state === 'waiting' || state === 'converting';
  }, [movieId, partId]);

  useEffect(() => {
    setInfo(null);
    setError('');
    working.current = false;
    look().catch(() => {});
    const timer = setInterval(() => { if (working.current) look().catch(() => {}); }, 4000);
    return () => clearInterval(timer);
  }, [look]);

  useEffect(() => () => { stop.current?.abort(); hooks.current.onBusy?.(false); }, []);

  // Leaving the page while sending asks first.
  const busy = Boolean(sending);
  useEffect(() => {
    if (!busy) return undefined;
    const ask = (e) => e.preventDefault();
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, [busy]);

  async function start(file) {
    setError('');
    const control = new AbortController();
    stop.current = control;
    setSending({ name: file.name, size: file.size, done: 0 });
    onBusy?.(true);
    try {
      const target = await prepare();
      if (!target) return;
      const begun = await api('/api/admin/videos', { method: 'POST', body: { ...target, name: file.name, size: file.size } });
      control.signal.throwIfAborted();
      await sendFile({ file, ...begun }, control.signal, (done) => setSending((s) => s && { ...s, done: done * 100 }));
      stop.current = null; // everything has arrived, so there is nothing left to stop
      await api(`/api/admin/videos/${begun.job.id}/finish`, { method: 'POST' });
      working.current = true;
    } catch (err) {
      if (!control.signal.aborted) setError(err.status ? err.message : 'The upload stopped. Check the internet, then choose the same file to continue where it stopped.');
    } finally {
      setSending(null);
      hooks.current.onBusy?.(false);
      look().catch(() => {});
    }
  }

  async function act(path, options) {
    setError('');
    try {
      await api(`/api/admin/videos/${info.job.id}${path}`, options);
    } catch (err) {
      setError(err.message);
    }
    await look().catch(() => {});
  }

  const job = info?.job;
  const making = job?.state === 'waiting' || job?.state === 'converting';
  const setUp = !info || info.ready;

  return (
    <div className="rounded-xl border border-white/10 p-4">
      <Label htmlFor="video-file">Upload the video</Label>
      <input
        id="video-file"
        ref={picker}
        type="file"
        accept="video/*,.mkv"
        className="sr-only"
        tabIndex={-1}
        disabled={busy || making || !setUp}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = ''; // the same file can be chosen again
          if (file) start(file);
        }}
      />

      {info?.stored.length > 0 && (
        <p className="mb-3 flex flex-wrap items-center gap-2 text-[13px] text-zinc-300">
          <Check className="w-4 h-4 text-emerald-400" aria-hidden="true" /> On the site:
          {info.stored.map((s) => (
            <span key={s.id} className="px-2.5 h-6 inline-flex items-center rounded-full bg-white/[0.07] text-[12px] font-semibold text-white">{NAMES[s.id]}{s.mb ? ` ${sizeLabel(s.mb)}` : ''}</span>
          ))}
        </p>
      )}

      {sending ? (
        <div>
          <div className="flex items-center justify-between gap-3">
            <p className="min-w-0 text-[13.5px] text-zinc-200"><span className="block truncate font-semibold text-white">{sending.name}</span>Uploading {Math.floor(sending.done)}% of {megabytes(sending.size)}. Keep this page open.</p>
            <button type="button" onClick={() => stop.current?.abort()} className={`${action} shrink-0 border-white/15 text-zinc-200 hover:border-red-600/60`}><X className="w-4 h-4" aria-hidden="true" /> Stop</button>
          </div>
          <Bar value={sending.done} label="Upload" />
        </div>
      ) : making ? (
        <div>
          <div className="flex items-center justify-between gap-3">
            <p className="min-w-0 text-[13.5px] text-zinc-200" role="status">
              <span className="flex items-center gap-2 font-semibold text-white"><Loader2 className="w-4 h-4 shrink-0 animate-spin" aria-hidden="true" /><span className="truncate">{job.state === 'waiting' ? 'Waiting to start' : `Converting ${job.progress}%`}</span></span>
              Making HD, MID and LOW. You can close this page.
            </p>
            <button type="button" onClick={() => act('', { method: 'DELETE' })} className={`${action} shrink-0 border-white/15 text-zinc-200 hover:border-red-600/60`}><X className="w-4 h-4" aria-hidden="true" /> Cancel</button>
          </div>
          <Bar value={job.progress} label="Making the sizes" />
          {!info.converterOn && <p className="mt-3 text-[13px] text-amber-300">The video converter is off. It starts with the site on your computer.</p>}
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" disabled={!setUp} onClick={() => picker.current?.click()} className={`${action} border-transparent bg-brand text-white hover:bg-brand-dark disabled:opacity-50`}>
            <Upload className="w-4 h-4" aria-hidden="true" /> {info?.stored.length ? 'Replace the video' : 'Choose a video'}
          </button>
          {job?.state === 'failed' && (
            <button type="button" onClick={() => act('/retry', { method: 'POST' })} className={`${action} border-white/15 text-zinc-200 hover:border-red-600/60`}><RotateCcw className="w-4 h-4" aria-hidden="true" /> Try again</button>
          )}
          {job?.state === 'uploading' && (
            <button type="button" onClick={() => act('', { method: 'DELETE' })} className={`${action} border-white/15 text-zinc-200 hover:border-red-600/60`}><X className="w-4 h-4" aria-hidden="true" /> Forget it</button>
          )}
          <p className="basis-full text-[12.5px] leading-relaxed text-zinc-400">
            {!setUp ? 'Video upload is not set up yet. Until then, use a link below.'
              : job?.state === 'uploading' ? `“${job.file_name}” is only partly uploaded. Choose the same file to continue where it stopped.`
                : 'One file in the best quality you have. HD, MID and LOW are made from it.'}
          </p>
        </div>
      )}
      {(error || (!sending && job?.state === 'failed')) && (
        <p role="alert" className="mt-3 flex items-start gap-2 text-[13px] text-red-300"><TriangleAlert className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" /> {error || job.message}</p>
      )}
    </div>
  );
}
