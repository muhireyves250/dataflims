// Turns every uploaded video into HD, MID and LOW. Runs beside the site (npm run dev starts it, or npm run converter)
// on a computer that stays on; the site itself only hands out links. Needs the same .env as the site.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { setTimeout as wait } from 'node:timers/promises';
import { config } from './config.js';
import { db, setMeta } from './db.js';
import {
  PART_SIZE, cancelUpload, deleteFile, deleteStored, finishUpload, partUrl, r2Ready, readUrl, startUpload, storedLink, uploadedParts, videoLinks,
} from './r2.js';

const WORK = path.join(config.rootDir, 'data', 'video-work');
const BEAT_MS = 5000;
// With nothing to do for a while it looks less often, so an online database can go to sleep.
const ALERT_MS = 10 * 60_000;
const RESTING_MS = 10 * 60_000;
const MAX_ATTEMPTS = 3;
const PIECE_MS = 20 * 60_000; // one piece may take long on a slow connection

// width and height are the largest the picture may be; a smaller video is never enlarged.
const VERSIONS = [
  { id: 'hd', width: 1280, height: 720, crf: 22, video: 1600, audio: 128 },
  { id: 'mid', width: 854, height: 480, crf: 23, video: 800, audio: 96 },
  { id: 'low', width: 640, height: 360, crf: 25, video: 380, audio: 64 },
];

// A reason the admin should read, as opposed to a technical failure worth trying again.
class Refused extends Error {}

async function ffmpegPath() {
  if (process.env.FFMPEG_PATH) return process.env.FFMPEG_PATH;
  const bundled = await import('ffmpeg-static').then((m) => m.default, () => null);
  return bundled && fs.existsSync(bundled) ? bundled : 'ffmpeg';
}

let child = null; // the ffmpeg at work, so it can be stopped
function ffmpeg(bin, args, onLine = () => {}) {
  return new Promise((resolve, reject) => {
    child = spawn(bin, ['-hide_banner', '-nostdin', ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
    // Lets the rest of the computer go first.
    try { os.setPriority(child.pid, 10); } catch { /* not allowed here: it simply runs at normal speed */ }
    let log = '';
    child.stdout.on('data', (d) => String(d).split('\n').forEach(onLine));
    child.stderr.on('data', (d) => { log = (log + d).slice(-20_000); });
    child.on('error', reject);
    child.on('close', (code) => { child = null; resolve({ code, log }); });
  });
}

async function inspect(bin, file) {
  const { log } = await ffmpeg(bin, ['-i', file]);
  const time = log.match(/Duration: (\d+):(\d+):(\d+\.?\d*)/);
  const size = log.split('\n').find((l) => /Stream #.*Video:/.test(l) && !/attached pic/.test(l))?.match(/, (\d{2,5})x(\d{2,5})/);
  if (!time || !size) throw new Refused('This file is not a video we can read. Try another file.');
  return { seconds: Number(time[1]) * 3600 + Number(time[2]) * 60 + Number(time[3]), width: Number(size[1]), height: Number(size[2]) };
}

async function again(task, signal, tries = 8) {
  for (let n = 1; ; n += 1) {
    try {
      signal.throwIfAborted();
      return await task(AbortSignal.any([signal, AbortSignal.timeout(PIECE_MS)]));
    } catch (err) {
      if (signal.aborted || n >= tries) throw err;
      await wait(Math.min(30_000, 1000 * 2 ** n), undefined, { signal });
    }
  }
}

// In pieces, so a dropped connection repeats one piece and not the whole film.
async function download(key, size, file, signal, onPart) {
  const url = await readUrl(key);
  const out = await fs.promises.open(file, 'w');
  try {
    for (let from = 0; from < size; from += PART_SIZE) {
      const to = Math.min(from + PART_SIZE, size) - 1;
      const piece = await again(async (limit) => {
        const res = await fetch(url, { headers: { Range: `bytes=${from}-${to}` }, signal: limit });
        if (!res.ok) throw new Error(`R2 answered ${res.status}`);
        const data = Buffer.from(await res.arrayBuffer());
        if (data.length !== to - from + 1) throw new Error('A piece arrived incomplete');
        return data;
      }, signal);
      await out.write(piece, 0, piece.length, from);
      onPart((to + 1) / size);
    }
  } finally {
    await out.close();
  }
}

async function upload(key, file, signal, onPart) {
  const uploadId = await again(() => startUpload(key, 'video/mp4'), signal);
  try {
    const blob = await fs.openAsBlob(file);
    const count = Math.ceil(blob.size / PART_SIZE);
    for (let n = 1; n <= count; n += 1) {
      await again(async (limit) => {
        const body = blob.slice((n - 1) * PART_SIZE, n * PART_SIZE);
        const res = await fetch(await partUrl(key, uploadId, n), { method: 'PUT', body, signal: limit });
        if (!res.ok) throw new Error(`R2 answered ${res.status}`);
      }, signal);
      onPart(n / count);
    }
    await finishUpload(key, uploadId, await uploadedParts(key, uploadId));
    return blob.size;
  } catch (err) {
    await cancelUpload(key, uploadId).catch(() => {});
    throw err;
  }
}

// Links the finished files to the movie or part. Returns the links they replace, or null when it was deleted meanwhile.
function publish(job, made, info) {
  const table = job.part_id ? 'movie_parts' : 'movies';
  return db.transaction(async (tx) => {
    if (!await tx.get("SELECT id FROM video_jobs WHERE id = ? AND state = 'converting' FOR UPDATE", job.id)) return null;
    const row = await tx.get(`SELECT embed_link, quality_links FROM ${table} WHERE id = ? FOR UPDATE`, job.part_id || job.movie_id);
    if (!row) return null;
    const links = Object.fromEntries(made.flatMap((m) => [...(m.id === 'mid' ? [] : [[m.id, storedLink(m.key)]]), [`mb_${m.id}`, Math.max(1, Math.round(m.size / 1e6))]]));
    await tx.run(`UPDATE ${table} SET embed_link = ?, quality_links = ? WHERE id = ?`, storedLink(made.find((m) => m.id === 'mid').key), JSON.stringify(links), job.part_id || job.movie_id);
    if (!job.part_id) await tx.run('UPDATE movies SET duration = ? WHERE id = ? AND duration IS NULL', Math.max(1, Math.round(info.seconds / 60)), job.movie_id);
    await tx.run("UPDATE video_jobs SET state = 'done', progress = 100, message = NULL, updated_at = now() WHERE id = ?", job.id);
    return videoLinks(row);
  });
}

const quit = new AbortController();
async function convert(job, bin, stop) {
  const signal = AbortSignal.any([quit.signal, stop.signal]);
  signal.addEventListener('abort', () => child?.kill('SIGKILL'));
  let progress = 0;
  // Says "still working", and notices when the admin cancels.
  const beat = async () => {
    const { changes } = await db.run("UPDATE video_jobs SET progress = ?, updated_at = now() WHERE id = ? AND state = 'converting'", Math.round(progress), job.id);
    await setMeta('converter_seen', new Date().toISOString());
    if (!changes) stop.abort();
  };
  const timer = setInterval(() => beat().catch(() => {}), BEAT_MS);
  const dir = path.join(WORK, String(job.id));
  const made = [];
  try {
    await fs.promises.rm(dir, { recursive: true, force: true });
    await fs.promises.mkdir(dir, { recursive: true });
    const disk = await fs.promises.statfs(dir);
    if (disk.bavail * disk.bsize < job.size * 2 + 1e9) throw new Refused('The computer that makes the videos has too little free space.');

    const source = path.join(dir, 'source');
    await download(job.source_key, job.size, source, signal, (done) => { progress = done * 10; });
    const info = await inspect(bin, source);
    // HD is only made when it would look better than MID.
    const versions = VERSIONS.filter((v) => v.id !== 'hd' || info.width > 854 || info.height > 480);
    const outputs = versions.flatMap((v) => [
      '-map', '0:v:0', '-map', '0:a:0?', '-sn', '-dn', '-map_metadata', '-1', '-map_chapters', '-1',
      '-vf', `scale=w='min(${v.width},iw)':h='min(${v.height},ih)':force_original_aspect_ratio=decrease:force_divisible_by=2,setsar=1`,
      '-c:v', 'libx264', '-preset', 'veryfast', '-profile:v', 'high', '-pix_fmt', 'yuv420p',
      '-crf', String(v.crf), '-maxrate', `${v.video}k`, '-bufsize', `${v.video * 2}k`,
      '-c:a', 'aac', '-ac', '2', '-b:a', `${v.audio}k`, '-movflags', '+faststart', '-y', path.join(dir, `${v.id}.mp4`),
    ]);
    const { code, log } = await ffmpeg(bin, ['-progress', 'pipe:1', '-nostats', '-i', source, ...outputs], (line) => {
      const us = Number(line.match(/^out_time_us=(\d+)/)?.[1]);
      if (us) progress = 10 + Math.min(1, us / 1e6 / info.seconds) * 75;
    });
    signal.throwIfAborted();
    if (code !== 0) {
      console.warn(`Video ${job.id}: ffmpeg stopped.\n${log.slice(-1500)}`);
      throw new Refused('This video could not be converted. The file may be damaged.');
    }
    const result = await inspect(bin, path.join(dir, 'mid.mp4'));
    if (result.seconds < info.seconds * 0.97 - 2) throw new Refused('The video stops before its end. The file may be damaged.');

    const tag = crypto.randomBytes(12).toString('hex');
    for (const [i, v] of versions.entries()) {
      const key = `videos/${job.movie_id}/${tag}-${crypto.randomBytes(8).toString('hex')}-${v.id}.mp4`;
      const size = await upload(key, path.join(dir, `${v.id}.mp4`), signal, (done) => { progress = 85 + ((i + done) / versions.length) * 14; });
      made.push({ id: v.id, key, size });
    }
    const replaced = await publish(job, made, info);
    if (!replaced) return stop.abort();
    made.length = 0; // in use now
    await deleteFile(job.source_key).catch((err) => console.warn('Could not delete the original:', err.message));
    await deleteStored(replaced);
    console.log(`Video ${job.id} (${job.file_name}) is ready: ${versions.map((v) => v.id.toUpperCase()).join(', ')}`);
  } finally {
    clearInterval(timer);
    await fs.promises.rm(dir, { recursive: true, force: true });
    for (const m of made) await deleteFile(m.key).catch(() => {});
  }
}

// One video at a time. A video whose converter went quiet (computer switched off) is taken up again.
const claim = () => db.get(`
  UPDATE video_jobs SET state = 'converting', attempts = attempts + 1, progress = 0, message = NULL, updated_at = now()
  WHERE id = (
    SELECT id FROM video_jobs WHERE state = 'waiting' OR (state = 'converting' AND updated_at < now() - interval '2 minutes')
    ORDER BY id FOR UPDATE SKIP LOCKED LIMIT 1
  ) RETURNING *`);

async function work(bin) {
  await setMeta('converter_seen', new Date().toISOString());
  const job = await claim();
  // An upload on its way means work is coming, so keep looking often.
  if (!job) return Boolean(await db.get("SELECT 1 FROM video_jobs WHERE state = 'uploading' AND updated_at > now() - interval '1 day' LIMIT 1")) && 'soon';
  const finish = (state, message) => db.run("UPDATE video_jobs SET state = ?, message = ?, progress = 0, updated_at = now() WHERE id = ? AND state = 'converting'", state, message, job.id);
  if (job.attempts > MAX_ATTEMPTS) {
    await finish('failed', 'The converter stopped several times on this video. Try a different file.');
    return true;
  }
  console.log(`Video ${job.id} (${job.file_name}): converting`);
  const stop = new AbortController();
  try {
    await convert(job, bin, stop);
  } catch (err) {
    if (quit.signal.aborted) await db.run("UPDATE video_jobs SET state = 'waiting', attempts = attempts - 1, progress = 0, updated_at = now() WHERE id = ? AND state = 'converting'", job.id);
    else if (err instanceof Refused) await finish('failed', err.message);
    else if (!stop.signal.aborted) {
      console.warn(`Video ${job.id}:`, err.message);
      if (job.attempts >= MAX_ATTEMPTS) await finish('failed', 'The video could not be finished. Check the internet connection and try again.');
      else await finish('waiting', null);
    }
  }
  return true;
}

for (const name of ['SIGINT', 'SIGTERM']) process.on(name, () => quit.abort());

const active = r2Ready && !config.staticMode;
if (!active) console.log(`Video converter: nothing to do until ${r2Ready ? 'DATABASE_URL is' : 'the R2 keys are'} in .env.`);
const bin = await ffmpegPath();
let alertUntil = Date.now() + ALERT_MS;
while (!quit.signal.aborted) {
  const found = active && await work(bin).catch((err) => { console.warn('Video converter:', err.message); return false; });
  if (found) alertUntil = Date.now() + ALERT_MS;
  if (found !== true) await wait(active && Date.now() < alertUntil ? BEAT_MS : RESTING_MS, undefined, { signal: quit.signal }).catch(() => {});
}
await db.close();
process.exit(0);
