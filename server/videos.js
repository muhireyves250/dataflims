// Admin video uploads. The browser sends the file straight to R2 in pieces; server/converter.js then makes HD, MID and LOW.
import crypto from 'node:crypto';
import { db } from './db.js';
import { sanitizeString } from './helpers.js';
import { PART_SIZE, cancelUpload, deleteFile, deleteStored, finishUpload, partUrl, r2Ready, startUpload, uploadedParts, videoLinks } from './r2.js';

const MAX_SIZE = 40 * 1024 ** 3;
const VIDEO_NAME = /\.(mp4|m4v|mov|mkv|webm|avi|ts|mts|wmv|flv|mpg|mpeg)$/i;
// A resting converter reports every 10 minutes.
const CONVERTER_QUIET_MS = 12 * 60_000;

const publicJob = (j) => j && { id: j.id, file_name: j.file_name, size: j.size, state: j.state, progress: j.progress, message: j.message || '' };

const findTarget = (movieId, partId) => (partId
  ? db.get('SELECT embed_link, quality_links FROM movie_parts WHERE id = ? AND movie_id = ?', partId, movieId)
  : db.get('SELECT embed_link, quality_links FROM movies WHERE id = ?', movieId));

// Removes a job and whatever it left in R2.
async function dropJob(job) {
  await db.run('DELETE FROM video_jobs WHERE id = ?', job.id); // a converter working on it notices and stops
  if (!r2Ready || job.state === 'done') return;
  const clear = job.state === 'uploading' ? cancelUpload(job.source_key, job.upload_id) : deleteFile(job.source_key);
  await clear.catch((err) => console.warn('Could not clear an upload:', err.message));
}

// Before a movie or part is deleted: its videos go too. Returns what to run once the row is gone.
export async function videosToDelete(movieId, partId = null) {
  const rows = partId
    ? [await findTarget(movieId, partId)]
    : [await findTarget(movieId, null), ...await db.all('SELECT embed_link, quality_links FROM movie_parts WHERE movie_id = ?', movieId)];
  const jobs = partId
    ? await db.all('SELECT * FROM video_jobs WHERE movie_id = ? AND part_id = ?', movieId, partId)
    : await db.all('SELECT * FROM video_jobs WHERE movie_id = ?', movieId);
  return async () => {
    for (const job of jobs) await dropJob(job);
    await deleteStored(rows.flatMap(videoLinks));
  };
}

export function videoRoutes(app, requireAdmin) {
  const needR2 = (_req, res, next) => (r2Ready ? next() : res.status(503).json({ success: false, message: 'Video upload is not set up yet. Add the R2 keys first.' }));

  async function findJob(req, res, next) {
    req.job = await db.get('SELECT * FROM video_jobs WHERE id = ?', Number(req.params.id) || 0);
    if (!req.job) return res.status(404).json({ success: false, message: 'That upload is not there any more.' });
    next();
  }

  // The newest upload for a movie (or one of its parts), and what is ready to watch.
  app.get('/api/admin/videos', requireAdmin, async (req, res) => {
    const movieId = Number(req.query.movie_id) || 0;
    const partId = Number(req.query.part_id) || null;
    const target = await findTarget(movieId, partId);
    if (!target) return res.status(404).json({ success: false, message: 'Save this first.' });
    const job = await db.get('SELECT * FROM video_jobs WHERE movie_id = ? AND part_id IS NOT DISTINCT FROM ?::int ORDER BY id DESC LIMIT 1', movieId, partId);
    const beat = await db.get("SELECT value FROM meta WHERE key = 'converter_seen'");
    const seen = Date.parse(beat?.value) || 0;
    const stored = new Set(videoLinks(target));
    const links = target.quality_links || {};
    res.json({
      ready: r2Ready,
      converterOn: Date.now() - seen < CONVERTER_QUIET_MS,
      job: publicJob(job),
      stored: [['hd', links.hd], ['mid', target.embed_link], ['low', links.low]].filter(([, link]) => stored.has(link)).map(([id]) => ({ id, mb: links[`mb_${id}`] || null })),
    });
  });

  // Starts an upload, or picks up the same file where it stopped.
  app.post('/api/admin/videos', requireAdmin, needR2, async (req, res) => {
    const movieId = Number(req.body.movie_id) || 0;
    const partId = Number(req.body.part_id) || null;
    const name = sanitizeString(req.body.name, 200);
    const size = Number(req.body.size) || 0;
    const refuse = (message) => res.status(400).json({ success: false, message });
    if (!await findTarget(movieId, partId)) return refuse('Save this first, then upload its video.');
    if (!VIDEO_NAME.test(name)) return refuse('Choose a video file, such as .mp4 or .mkv.');
    if (!(size > 0 && size <= MAX_SIZE)) return refuse('The video must be smaller than 40 GB.');

    const old = await db.all("SELECT * FROM video_jobs WHERE movie_id = ? AND part_id IS NOT DISTINCT FROM ?::int ORDER BY id DESC", movieId, partId);
    if (old.some((j) => j.state === 'converting' || j.state === 'waiting')) return refuse('A video is already being made for this. Wait for it, or cancel it first.');
    const same = old.find((j) => j.state === 'uploading' && j.file_name === name && j.size === size);
    if (same) {
      const parts = await uploadedParts(same.source_key, same.upload_id).catch(() => null);
      if (parts) return res.json({ success: true, job: publicJob(same), partSize: PART_SIZE, have: parts.map((p) => p.number) });
    }
    for (const job of old) await dropJob(job);
    const key = `uploads/${movieId}-${crypto.randomBytes(12).toString('hex')}${name.match(VIDEO_NAME)[0].toLowerCase()}`;
    const uploadId = await startUpload(key);
    const job = await db.get('INSERT INTO video_jobs (movie_id, part_id, source_key, upload_id, file_name, size) VALUES (?, ?, ?, ?, ?, ?) RETURNING *', movieId, partId, key, uploadId, name, size);
    res.json({ success: true, job: publicJob(job), partSize: PART_SIZE, have: [] });
  });

  // Addresses the browser may send the next pieces to.
  app.get('/api/admin/videos/:id/urls', requireAdmin, needR2, findJob, async (req, res) => {
    const last = Math.ceil(req.job.size / PART_SIZE);
    const numbers = String(req.query.parts || '').split(',').map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= last).slice(0, 20);
    if (req.job.state !== 'uploading') return res.status(409).json({ success: false, message: 'This upload has already finished.' });
    res.json({ urls: Object.fromEntries(await Promise.all(numbers.map(async (n) => [n, await partUrl(req.job.source_key, req.job.upload_id, n)]))) });
  });

  app.post('/api/admin/videos/:id/finish', requireAdmin, needR2, findJob, async (req, res) => {
    const { job } = req;
    if (job.state !== 'uploading') return res.json({ success: true, job: publicJob(job) });
    const parts = await uploadedParts(job.source_key, job.upload_id);
    if (parts.reduce((sum, p) => sum + p.size, 0) !== job.size) {
      return res.status(409).json({ success: false, message: 'Some pieces of the video are missing. Choose the same file again to continue.', have: parts.map((p) => p.number) });
    }
    await finishUpload(job.source_key, job.upload_id, parts);
    const row = await db.get("UPDATE video_jobs SET state = 'waiting', updated_at = now() WHERE id = ? RETURNING *", job.id);
    res.json({ success: true, job: publicJob(row) });
  });

  app.post('/api/admin/videos/:id/retry', requireAdmin, needR2, findJob, async (req, res) => {
    await db.run("UPDATE video_jobs SET state = 'waiting', attempts = 0, progress = 0, message = NULL, updated_at = now() WHERE id = ? AND state = 'failed'", req.job.id);
    res.json({ success: true });
  });

  app.delete('/api/admin/videos/:id', requireAdmin, findJob, async (req, res) => {
    await dropJob(req.job);
    res.json({ success: true });
  });
}
