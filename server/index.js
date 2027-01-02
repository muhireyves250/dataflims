import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import express from 'express';
import cors from 'cors';
import cookieSession from 'cookie-session';
import multer from 'multer';
import { config } from './config.js';
import { passwordResetEmail, sendEmail } from './email.js';
import { db, initDb, loadStaticMovies, upsertRows, syncIdCounters, currentUser, currentAdmin, recordPlay, isLockedOut, recordFailure, clearFailures, getMeta, setMeta } from './db.js';
import { importFromMysql } from './import-mysql.js';
import { deleteStored, fileUrl, isStored, videoLinks, viewUrl } from './r2.js';
import { videoRoutes, videosToDelete } from './videos.js';
import { renderPage, robotsTxt, sitemapXml } from './seo.js';
import {
  sanitizeString,
  sanitizeEmail,
  normalizePhone,
  validatePasswordStrength,
  verifyPassword,
  hashPassword,
  isSubscribed,
  publicUser,
  publicMovie,
  normalizeDriveEmbed,
  downloadUrl,
  checkRateLimit,
  movieWhere,
  thumbnailUrl,
  youtubeId,
  QUALITIES,
  videoQualities,
  readVideoLinks,
  canDownload,
  linkField,
  qualityFormFields,
  isVideoFile,
  isVideoLink,
} from './helpers.js';

// Postgres error code for "that value already exists".
const UNIQUE_VIOLATION = '23505';

const app = express();

// Express 4 doesn't catch errors from async routes, and one would crash the server. Send them to the error handler.
const catchErrors = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
for (const method of ['get', 'post', 'delete']) {
  const register = app[method].bind(app);
  app[method] = (route, ...handlers) => (handlers.length ? register(route, ...handlers.map(catchErrors)) : register(route));
}

// Railway sits in front of the app; without this every visitor looks like one IP to the rate limits.
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    // Only rules that can't break the player, fonts or the Tailwind script.
    'Content-Security-Policy': "frame-ancestors 'none'; base-uri 'self'; object-src 'none'",
  });
  if (config.production) res.set('Strict-Transport-Security', 'max-age=15552000');
  next();
});
const allowedOrigins = [
  `http://localhost:${config.port}`,
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  ...(config.appUrl ? [config.appUrl] : []),
];

app.use(cors({
  origin(origin, cb) {
    if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
    return cb(null, false);
  },
  credentials: true,
}));
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieSession({
  name: 'dataflims.sid',
  keys: [config.sessionSecret],
  httpOnly: true,
  sameSite: 'lax',
  secure: config.production,
  maxAge: 7 * 24 * 60 * 60 * 1000,
}));
// The uploads folders are public, so only pictures may be read from them.
app.use('/uploads', (req, res, next) => (/\.(jpe?g|png|webp|gif|avif)$/i.test(req.path) ? next() : res.status(404).end()));
// Kept by the browser for a week, so posters show at once on a reload.
app.use('/uploads', express.static(config.uploadDir, { maxAge: '7d' }));
app.use('/uploads', express.static(config.bundledUploads, { maxAge: '7d' }));
// Pictures uploaded in admin live in the database. Their names are unique, so browsers may keep them for good.
app.get('/uploads/:name', async (req, res) => {
  const file = await db.get('SELECT mime, data FROM uploaded_files WHERE name = ?', req.params.name);
  if (!file) return res.status(404).end();
  res.set({ 'Content-Type': file.mime, 'Cache-Control': 'public, max-age=31536000, immutable' });
  res.send(file.data);
});

const IMAGE_EXTENSIONS = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };
// 4 MB: Vercel refuses requests above 4.5 MB.
// Uploads are held in memory, checked, then saved to the database (see storeUpload). Railway's disk is wiped
// on every deploy, and the database is shared by every copy of the site.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 4 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok = Boolean(IMAGE_EXTENSIONS[file.mimetype]);
    cb(ok ? null : new Error('Invalid thumbnail type'), ok);
  },
});

// The browser names the file type, so also check the file's first bytes really are that kind of picture.
function looksLike(mime, data) {
  if (mime === 'image/jpeg') return data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff;
  if (mime === 'image/png') return data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (mime === 'image/webp') return data.subarray(0, 4).toString('latin1') === 'RIFF' && data.subarray(8, 12).toString('latin1') === 'WEBP';
  return false;
}

// Saves an uploaded picture and returns the name the movie or translator keeps.
async function storeUpload(file) {
  if (!looksLike(file.mimetype, file.buffer)) throw new Error('Invalid thumbnail type');
  const name = `thumb_${Date.now()}_${crypto.randomBytes(8).toString('hex')}${IMAGE_EXTENSIONS[file.mimetype]}`;
  await db.run('INSERT INTO uploaded_files (name, mime, data) VALUES (?, ?, ?)', name, file.mimetype, file.buffer);
  return name;
}

// Without a database nothing can be saved: an account or a payment would be lost at the next restart.
if (config.staticMode) {
  app.use('/api', (req, res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method) && !req.path.startsWith('/auth/')) return next();
    const message = 'Accounts, VIP and comments are not open yet. You can watch every movie for free.';
    res.status(503).json({ success: false, message, errors: [message] });
  });
}

async function requireUser(req, res, next) {
  const user = await currentUser(req);
  if (!user) return res.status(401).json({ success: false, message: 'Login required' });
  req.user = user;
  next();
}

async function requireAdmin(req, res, next) {
  const admin = await currentAdmin(req);
  if (!admin) return res.status(401).json({ success: false, message: 'Admin login required' });
  req.admin = admin;
  next();
}

// ---- Site settings (changed from the admin Settings page, stored in the meta table) ----

// Dial codes use {number} and {amount}. MTN's is the standard MoMo "send money" code;
// Airtel's can be edited in Settings in case the network uses a different menu.
const PAYMENT_DEFAULTS = [
  { id: 'mtn', label: 'MTN MoMo', enabled: true, number: config.momoNumber, name: config.momoName, code: '*182*1*1*{number}*{amount}#' },
  { id: 'airtel', label: 'Airtel Money', enabled: false, number: '', name: '', code: '*500*1*1*{number}*{amount}#' },
];

async function readJsonMeta(key, fallback) {
  try {
    const raw = await getMeta(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

async function paymentMethods() {
  const saved = await readJsonMeta('payment_methods', []);
  return PAYMENT_DEFAULTS.map((d) => ({ ...d, ...(saved.find((m) => m.id === d.id) || {}) }));
}

// The methods clients can pay with, with the dial code filled in.
async function publicPaymentMethods() {
  const amount = config.subscriptionPriceMonthly;
  return (await paymentMethods())
    .filter((m) => m.enabled && m.number)
    .map((m) => ({ id: m.id, label: m.label, number: m.number, name: m.name, ussd: m.code.replace('{number}', m.number).replace('{amount}', amount) }));
}

// Free mode: every signed-in viewer can watch and download without paying.
async function freeMode() {
  return await getMeta('free_mode') === '1';
}

async function hasAccess(user) {
  return await freeMode() || isSubscribed(user);
}

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

function signIn(req, user) {
  req.session.userId = user.id;
  req.session.userVersion = user.session_version;
}

// Base address for links in emails. APP_URL wins; otherwise only a known origin is trusted,
// so a forged Origin header can't point reset links at another site.
function siteUrl(req) {
  if (config.appUrl) return config.appUrl;
  const origin = req.get('origin');
  return origin && allowedOrigins.includes(origin) ? origin : 'http://localhost:5173';
}

app.get('/api/config', async (_req, res) => {
  res.json({
    appName: config.appName,
    staticMode: config.staticMode,
    subscriptionPriceMonthly: config.subscriptionPriceMonthly,
    subscriptionPriceWeekly: config.subscriptionPriceWeekly,
    whatsappNumber: config.whatsappNumber,
    whatsappDisplay: config.whatsappDisplay,
    paymentMethods: await publicPaymentMethods(),
    freeMode: await freeMode(),
    freeMessage: await getMeta('free_message') || '',
    contactEmail: config.contactEmail,
    social: config.social,
  });
});

app.get('/api/me', async (req, res) => {
  const user = await currentUser(req);
  const admin = await currentAdmin(req);
  res.json({
    user: publicUser(user),
    admin: admin ? { id: admin.id, username: admin.username } : null,
  });
});

app.post('/api/register', async (req, res) => {
  const ip = req.ip || 'unknown';
  if (!checkRateLimit(`register_${ip}`, 10, 600)) {
    return res.status(429).json({ success: false, errors: ['Too many registration attempts. Please try again in 10 minutes.'] });
  }
  const username = sanitizeString(req.body.username, 50);
  const email = sanitizeEmail(req.body.email);
  const phone = normalizePhone(req.body.phone);
  const password = String(req.body.password || '');
  const confirm = String(req.body.confirm || '');
  const errors = [];

  if (!username || !email || !password || !phone) errors.push('Fill in every field.');
  if (username && (username.length < 3 || username.length > 50)) {
    errors.push('Your username must be between 3 and 50 characters.');
  }
  if (!phone) errors.push('Enter a valid phone number (07XXXXXXXX).');
  if (password !== confirm) errors.push('The two passwords don’t match.');
  if (password) errors.push(...validatePasswordStrength(password));

  if (errors.length) return res.status(400).json({ success: false, errors });

  if (await db.get('SELECT id FROM users WHERE email = ?', email)) {
    return res.status(400).json({ success: false, errors: ['An account with this email already exists. Sign in instead.'] });
  }
  if (await db.get('SELECT id FROM users WHERE phone = ?', phone)) {
    return res.status(400).json({ success: false, errors: ['This phone number is already used by another account.'] });
  }
  if (await db.get('SELECT id FROM users WHERE username = ?', username)) {
    return res.status(400).json({ success: false, errors: ['That username is taken. Try another one.'] });
  }

  try {
    await db.run(
      'INSERT INTO users (username, email, phone, password, subscription_status) VALUES (?, ?, ?, ?, ?)',
      username, email, phone, hashPassword(password), 'inactive',
    );
  } catch (err) {
    // Two sign-ups at once can both pass the checks above; the database refuses the second.
    if (err.code === UNIQUE_VIOLATION) return res.status(400).json({ success: false, errors: ['An account with these details already exists. Sign in instead.'] });
    throw err;
  }
  res.json({ success: true });
});

app.post('/api/login', async (req, res) => {
  const email = sanitizeEmail(req.body.email);
  const password = String(req.body.password || '');
  if (!email || !password) {
    return res.status(400).json({ success: false, errors: ['Enter your email and password.'] });
  }
  // Only wrong passwords count. Many customers can share one mobile-network IP, so its limit is higher.
  const ipKey = `login_ip_${req.ip || 'unknown'}`;
  const accountKey = `login_email_${email}`;
  if (await isLockedOut(ipKey, 30) || await isLockedOut(accountKey, 10)) {
    return res.status(429).json({ success: false, errors: ['Too many wrong passwords. Try again in 15 minutes.'] });
  }
  const user = await db.get('SELECT * FROM users WHERE email = ?', email);
  if (!user || !verifyPassword(password, user.password)) {
    await recordFailure(ipKey, 900);
    await recordFailure(accountKey, 900);
    return res.status(400).json({ success: false, errors: ['That email and password don’t match. Check them and try again.'] });
  }
  await clearFailures(accountKey);
  signIn(req, user);
  res.json({ success: true, user: publicUser(user) });
});

// ---- Sign in with Google (OAuth 2.0 authorization code flow) ----
function googleRedirectUri(req) {
  return config.google.redirectUri || `${req.protocol}://${req.get('host')}/api/auth/google/callback`;
}

function safeReturnPath(value) {
  // Browsers read /\site.com like //site.com, which would leave for another website.
  const v = String(value || '/');
  return /^\/(?![/\\])[^\\\s]*$/.test(v) ? v.slice(0, 500) : '/';
}

app.get('/api/auth/google', async (req, res) => {
  const back = safeReturnPath(req.query.returnTo);
  if (!config.google.clientId || !config.google.clientSecret) {
    return res.redirect(`${back}${back.includes('?') ? '&' : '?'}auth_error=google_unavailable`);
  }
  const state = crypto.randomBytes(16).toString('hex');
  req.session.googleState = state;
  req.session.googleReturn = back;
  const params = new URLSearchParams({
    client_id: config.google.clientId,
    redirect_uri: googleRedirectUri(req),
    response_type: 'code',
    scope: 'openid email profile',
    state,
    prompt: 'select_account',
  });
  res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params}`);
});

app.get('/api/auth/google/callback', async (req, res) => {
  const back = safeReturnPath(req.session.googleReturn);
  const fail = (code) => res.redirect(`${back}${back.includes('?') ? '&' : '?'}auth_error=${code}`);
  const expected = req.session.googleState;
  req.session.googleState = null;
  req.session.googleReturn = null;
  if (!expected || req.query.state !== expected || !req.query.code) return fail('google_failed');
  try {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code: String(req.query.code),
        client_id: config.google.clientId,
        client_secret: config.google.clientSecret,
        redirect_uri: googleRedirectUri(req),
        grant_type: 'authorization_code',
      }),
    });
    const tokens = await tokenRes.json();
    if (!tokenRes.ok || !tokens.access_token) return fail('google_failed');
    const infoRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    const info = await infoRes.json();
    const email = sanitizeEmail(info.email);
    if (!infoRes.ok || !email || info.email_verified === false) return fail('google_failed');

    let user = await db.get('SELECT * FROM users WHERE email = ?', email);
    if (!user) {
      // New Google user: make a unique username from their name or email; they can sign in with Google only.
      const base = sanitizeString(info.name || email.split('@')[0], 40).replace(/\s+/g, '_').replace(/[^\w.-]/g, '') || 'user';
      let username = base;
      for (let n = 2; await db.get('SELECT 1 FROM users WHERE username = ?', username); n += 1) username = `${base}${n}`;
      user = await db.get(
        'INSERT INTO users (username, email, phone, password) VALUES (?, ?, NULL, ?) RETURNING *',
        username, email, hashPassword(crypto.randomBytes(24).toString('hex')),
      );
    }
    signIn(req, user);
    res.redirect(back);
  } catch {
    fail('google_failed');
  }
});

app.post('/api/logout', async (req, res) => {
  // Also ends a copy of this login stolen from the browser, so every device signs out.
  const user = await currentUser(req);
  if (user) await db.run('UPDATE users SET session_version = session_version + 1 WHERE id = ?', user.id);
  req.session = null;
  res.json({ success: true });
});

app.post('/api/forgot-password', async (req, res) => {
  if (!checkRateLimit(`forgot_${req.ip || 'unknown'}`, 5, 600)) {
    return res.status(429).json({ success: false, errors: ['Too many reset requests. Try again in 10 minutes.'] });
  }
  const email = sanitizeEmail(req.body.email);
  if (!email) return res.status(400).json({ success: false, errors: ['Enter the email you signed up with.'] });
  const user = await db.get('SELECT id, email, username FROM users WHERE email = ?', email);
  if (user) {
    const token = crypto.randomBytes(32).toString('hex');
    const expires = new Date(Date.now() + 3600 * 1000).toISOString().replace('T', ' ').slice(0, 19);
    await db.run('INSERT INTO password_resets (user_id, token, expires_at) VALUES (?, ?, ?)', user.id, hashToken(token), expires);
    const resetLink = `${siteUrl(req)}/reset-password?token=${token}`;
    const sent = await sendEmail({ to: user.email, ...passwordResetEmail({ username: user.username, resetLink }) });
    if (!sent) return res.status(502).json({ success: false, errors: ['We couldn’t send the email right now. Try again in a few minutes.'] });
  }
  // Same answer whether or not the email has an account, so it can't be used to find accounts.
  res.json({ success: true, sent: true });
});

app.post('/api/reset-password', async (req, res) => {
  const token = String(req.body.token || '');
  const password = String(req.body.password || '');
  const confirm = String(req.body.confirm_password || '');
  const row = await db.get(`
    SELECT u.* FROM password_resets pr
    JOIN users u ON pr.user_id = u.id
    WHERE pr.token = ? AND pr.expires_at > utc_now()
    LIMIT 1
  `, hashToken(token));
  if (!row) return res.status(400).json({ success: false, errors: ['This reset link has expired or was already used. Ask for a new one.'] });
  const problems = validatePasswordStrength(password);
  if (password !== confirm) problems.unshift('The two passwords don’t match.');
  if (problems.length) return res.status(400).json({ success: false, errors: problems });
  await db.run('UPDATE users SET password = ?, session_version = session_version + 1 WHERE id = ?', hashPassword(password), row.id);
  await db.run('DELETE FROM password_resets WHERE user_id = ?', row.id);
  res.json({ success: true });
});

app.get('/api/movies', async (req, res) => {
  const genre = sanitizeString(req.query.genre || '', 80);
  const q = sanitizeString(req.query.q || '', 120);
  const offset = Math.max(0, Number(req.query.offset || 0));
  const limit = Math.min(50, Math.max(1, Number(req.query.limit || 15)));
  const { sql, params } = movieWhere(genre, q, Number(req.query.translator || 0));
  const total = (await db.get(`SELECT COUNT(*) AS c FROM movie_view ${sql}`, ...params)).c;
  // sort=trending ranks by plays in the last 7 days; the default is newest first.
  // sort=year is newest release first, sort=title is A–Z.
  const orders = {
    trending: "(SELECT COUNT(*) FROM user_movie_plays p WHERE p.movie_id = movie_view.id AND p.played_at >= utc_now(-7)) DESC, year DESC NULLS LAST, LOWER(title) ASC",
    year: 'year DESC NULLS LAST, id DESC',
    title: 'LOWER(title) ASC',
  };
  const order = orders[req.query.sort] || 'id DESC';
  const movies = await db.all(`SELECT * FROM movie_view ${sql} ORDER BY ${order} LIMIT ? OFFSET ?`, ...params, limit, offset);
  res.json({
    success: true,
    movies: movies.map(publicMovie),
    total,
    hasMore: offset + movies.length < total,
    offset,
    limit,
  });
});

const ADULT = '+18';

app.get('/api/genres', async (_req, res) => {
  const [rows, { c: total }] = await Promise.all([
    db.all('SELECT tag AS genre, COUNT(*) AS count FROM movies, unnest(genre_tags(genre)) AS tag GROUP BY tag ORDER BY tag ASC'),
    db.get('SELECT COUNT(*) AS c FROM movies'),
  ]);
  // +18 always shows, at the end of the list, also while it has no movies.
  const at = rows.findIndex((r) => r.genre === ADULT);
  rows.push(at < 0 ? { genre: ADULT, count: 0 } : rows.splice(at, 1)[0]);
  const details = await Promise.all(rows.map(async (r) => {
    const posters = await db.all("SELECT thumbnail FROM movies WHERE ? = ANY(genre_tags(genre)) AND thumbnail IS NOT NULL AND thumbnail != '' ORDER BY id DESC LIMIT 3", r.genre);
    return { name: r.genre, count: r.count, posters: posters.map((p) => thumbnailUrl(p.thumbnail)) };
  }));
  res.json({ genres: rows.map((r) => r.genre), details, total });
});

app.get('/api/home', async (req, res) => {
  const genre = sanitizeString(req.query.genre || '', 80);
  const q = sanitizeString(req.query.q || '', 120);
  const { sql, params } = movieWhere(genre, q, Number(req.query.translator || 0));
  const [genreRows, featured, trending, movies, { c: total }] = await Promise.all([
    db.all('SELECT DISTINCT tag AS genre FROM movies, unnest(genre_tags(genre)) AS tag ORDER BY tag ASC'),
    db.all(`SELECT * FROM movie_view ${sql} ORDER BY id DESC LIMIT 7`, ...params),
    db.all(`SELECT * FROM movie_view ${sql} ORDER BY id DESC LIMIT 8`, ...params),
    db.all(`SELECT * FROM movie_view ${sql} ORDER BY id DESC LIMIT 15`, ...params),
    db.get(`SELECT COUNT(*) AS c FROM movie_view ${sql}`, ...params),
  ]);
  res.json({ genres: genreRows.map((r) => r.genre), featured: featured.map(publicMovie), trending: trending.map(publicMovie), movies: movies.map(publicMovie), total });
});

// Everything the home page body needs in one request: shelves of movies, translators, and a row per genre.
app.get('/api/browse', async (_req, res) => {
  const ROW = 16;
  const [recent, played, translators, genreRows] = await Promise.all([
    db.all('SELECT * FROM movie_view ORDER BY id DESC LIMIT ?', ROW),
    db.all(`
      SELECT movie_view.*, plays.c AS plays
      FROM movie_view JOIN (
        SELECT movie_id, COUNT(*) AS c FROM user_movie_plays WHERE played_at >= utc_now(-7) GROUP BY movie_id
      ) plays ON plays.movie_id = movie_view.id
      ORDER BY plays.c DESC, movie_view.id DESC LIMIT ?
    `, ROW),
    db.all(`
      SELECT translators.id, translators.name, translators.photo, COUNT(movies.id) AS movie_count
      FROM translators JOIN movies ON movies.translator_id = translators.id
      GROUP BY translators.id ORDER BY movie_count DESC, LOWER(translators.name) ASC
    `),
    db.all(`
      SELECT tag AS genre, COUNT(*) AS count FROM movies, unnest(genre_tags(genre)) AS tag
      GROUP BY tag ORDER BY count DESC, tag ASC
    `),
  ]);
  // Not enough plays yet: show the newest releases by year, so the row differs from "Recently added".
  const trending = played.length >= 4 ? played : await db.all('SELECT * FROM movie_view ORDER BY year DESC NULLS LAST, LOWER(title) ASC LIMIT ?', ROW);
  const genres = await Promise.all(genreRows.map(async (g) => ({
    name: g.genre,
    count: g.count,
    movies: (await db.all('SELECT * FROM movie_view WHERE ? = ANY(genres) ORDER BY id DESC LIMIT ?', g.genre, ROW)).map(publicMovie),
  })));
  res.json({
    trending: trending.map(publicMovie),
    recent: recent.map(publicMovie),
    translators: translators.map((t) => ({ id: t.id, name: t.name, photo: thumbnailUrl(t.photo), movie_count: t.movie_count })),
    genres,
  });
});

app.get('/api/movies/:id', async (req, res) => {
  const movie = await db.get('SELECT * FROM movie_view WHERE id = ?', Number(req.params.id));
  if (!movie) return res.status(404).json({ success: false, message: 'Movie not found.' });
  const user = await currentUser(req);
  // "subscribed" here means "may download": subscribers, or everyone while free mode is on.
  const subscribed = await hasAccess(user);
  // Links never leave the server: parts only say whether they can be downloaded.
  const rows = await db.all('SELECT id, label, embed_link, quality_links FROM movie_parts WHERE movie_id = ? ORDER BY sort_order ASC, id ASC', movie.id);
  const sources = rows.length ? rows : [movie]; // what actually plays
  const parts = rows.map((p) => ({ id: p.id, label: p.label, has_download: canDownload(p.embed_link) }));
  res.json({
    success: true,
    movie: publicMovie(movie),
    parts,
    qualities: QUALITIES.filter((q) => sources.some((x) => videoQualities(x).includes(q))),
    subscribed,
  });
});

// Find a trailer on YouTube for a movie that has none saved, then remember it.
// Needs YOUTUBE_API_KEY; without it the page offers a YouTube search instead.
const trailerLookups = new Map();
app.get('/api/movies/:id/trailer', async (req, res) => {
  const movie = await db.get('SELECT id, title, year, trailer_url FROM movies WHERE id = ?', Number(req.params.id));
  if (!movie) return res.status(404).json({ success: false });
  const saved = youtubeId(movie.trailer_url);
  if (saved) return res.json({ success: true, trailer_id: saved });
  if (!config.youtubeApiKey) return res.json({ success: true, trailer_id: '' });
  if (!trailerLookups.has(movie.id)) {
    trailerLookups.set(movie.id, (async () => {
      const params = new URLSearchParams({
        part: 'snippet', type: 'video', maxResults: '1', videoEmbeddable: 'true',
        q: `${movie.title} ${movie.year || ''} official trailer`, key: config.youtubeApiKey,
      });
      const r = await fetch(`https://www.googleapis.com/youtube/v3/search?${params}`);
      const data = await r.json();
      const id = data?.items?.[0]?.id?.videoId || '';
      if (id) await db.run('UPDATE movies SET trailer_url = ? WHERE id = ? AND (trailer_url IS NULL OR trailer_url = \'\')', `https://www.youtube.com/watch?v=${id}`, movie.id);
      return id;
    })().catch(() => '').finally(() => setTimeout(() => trailerLookups.delete(movie.id), 60_000)));
  }
  res.json({ success: true, trailer_id: await trailerLookups.get(movie.id) });
});

const COMMENT_FIELDS = 'id, parent_id, name, body, is_staff, created_at';

app.get('/api/movies/:id/comments', async (req, res) => {
  const movieId = Number(req.params.id);
  const comments = await db.all(`SELECT ${COMMENT_FIELDS} FROM comments WHERE movie_id = ? AND parent_id IS NULL ORDER BY id DESC LIMIT 100`, movieId);
  const replies = comments.length
    ? await db.all(`SELECT ${COMMENT_FIELDS} FROM comments WHERE parent_id IN (${comments.map(() => '?').join(',')}) ORDER BY id ASC`, ...comments.map((c) => c.id))
    : [];
  const total = (await db.get('SELECT COUNT(*) AS c FROM comments WHERE movie_id = ?', movieId)).c;
  res.json({
    success: true,
    total,
    comments: comments.map((c) => ({ ...c, is_staff: Boolean(c.is_staff), replies: replies.filter((r) => r.parent_id === c.id).map((r) => ({ ...r, is_staff: Boolean(r.is_staff) })) })),
  });
});

app.post('/api/movies/:id/comments', async (req, res) => {
  const movieId = Number(req.params.id);
  if (!await db.get('SELECT id FROM movies WHERE id = ?', movieId)) {
    return res.status(404).json({ success: false, message: 'Movie not found.' });
  }
  if (!checkRateLimit(`comment_${req.ip || 'unknown'}`, 5, 600)) {
    return res.status(429).json({ success: false, message: 'You are sending too fast. Wait a few minutes and try again.' });
  }
  const user = await currentUser(req);
  const admin = await currentAdmin(req);
  // Replies hang under a top-level comment of the same movie; replying to a reply joins that thread.
  let parentId = null;
  if (req.body?.parent_id) {
    const parent = await db.get('SELECT id, parent_id FROM comments WHERE id = ? AND movie_id = ?', Number(req.body.parent_id), movieId);
    if (!parent) return res.status(404).json({ success: false, message: 'That comment was removed.' });
    parentId = parent.parent_id || parent.id;
  }
  const isStaff = Boolean(admin && parentId);
  const name = user ? user.username : isStaff ? config.appName : sanitizeString(req.body?.name, 60);
  const body = sanitizeString(req.body?.body, 1000);
  if (!name || !body) {
    return res.status(400).json({ success: false, message: parentId ? 'Write your reply first.' : 'Add your name and what you thought of the movie.' });
  }
  const comment = await db.get(
    `INSERT INTO comments (movie_id, user_id, parent_id, name, body, is_staff) VALUES (?, ?, ?, ?, ?, ?) RETURNING ${COMMENT_FIELDS}`,
    movieId, user?.id ?? null, parentId, name, body, isStaff ? 1 : 0,
  );
  res.json({ success: true, comment: { ...comment, is_staff: Boolean(comment.is_staff), replies: [] } });
});

app.get('/api/movies/:id/play', async (req, res) => {
  const movie = await db.get('SELECT * FROM movie_view WHERE id = ?', Number(req.params.id));
  if (!movie) return res.status(404).json({ success: false, message: 'Movie not found.' });
  // Anyone may watch in MID or LOW, with or without an account. HD is for VIP members (or everyone in free mode).
  const user = await currentUser(req);
  const subscribed = await hasAccess(user);
  if (user) await recordPlay(user.id, movie.id);
  const allParts = await db.all('SELECT id, label, embed_link, quality_links FROM movie_parts WHERE movie_id = ? ORDER BY sort_order ASC, id ASC', movie.id);
  // Play the chosen part; with none chosen, a movie in parts starts from the first one.
  const partId = Number(req.query.part_id || 0);
  const part = allParts.find((p) => p.id === partId) || allParts[0];
  const source = part || movie;
  const links = source.quality_links || {};
  const qualities = videoQualities(source);
  // Checked here, so the HD link is never sent to someone without VIP. Anything else gets MID.
  const asked = req.query.quality;
  const quality = qualities.includes(asked) && (asked !== 'hd' || subscribed) ? asked : 'mid';
  const saved = quality === 'mid' ? source.embed_link : links[quality];
  const opened = isStored(saved) ? await viewUrl(saved) : saved;
  const link = isVideoLink(opened) ? opened : ''; // no usable link: the player says the video is coming soon
  const file = isVideoFile(link);
  const parts = allParts.map((p) => ({ id: p.id, label: p.label, has_download: canDownload(p.embed_link) }));
  res.set('Cache-Control', 'no-store');
  res.json({
    success: true,
    movie: publicMovie(movie),
    embed: file ? '' : normalizeDriveEmbed(link),
    video: file ? link : '',
    qualities,
    sizes: Object.fromEntries(QUALITIES.map((q) => [q, links[`mb_${q}`] || null])),
    quality,
    partLabel: part?.label ?? null,
    partId: part?.id ?? null,
    parts,
    subscribed,
  });
});

// Downloads go through here so the link is only handed out to viewers who may download.
// It is opened as a normal link, so it answers with redirects rather than JSON.
app.get('/api/movies/:id/download', async (req, res) => {
  const movie = await db.get('SELECT id, title, embed_link, download_link FROM movies WHERE id = ?', Number(req.params.id));
  if (!movie) return res.redirect('/');
  const user = await currentUser(req);
  if (!await hasAccess(user)) return res.redirect(user ? '/subscribe?reason=download' : '/login?reason=login_required');
  const partId = Number(req.query.part_id || 0);
  const part = partId ? await db.get('SELECT id, label, embed_link FROM movie_parts WHERE id = ? AND movie_id = ?', partId, movie.id) : null;
  const open = (saved, name) => (isStored(saved) ? fileUrl(saved, name) : downloadUrl(saved));
  const link = part ? await open(part.embed_link, `${movie.title} - ${part.label}`) : downloadUrl(movie.download_link) || await open(movie.embed_link, movie.title);
  if (!link) return res.redirect(`/movies/${movie.id}`);
  await db.run('INSERT INTO downloads (movie_id, part_id, user_id) VALUES (?, ?, ?)', movie.id, part?.id ?? null, user?.id ?? null);
  // Google answers with a web page instead of the file when it sees the visitor came from another site.
  res.set('Referrer-Policy', 'no-referrer');
  res.redirect(link);
});

// The signed-in user's plan status and their latest payment request, for the Subscribe page.
app.get('/api/subscription', requireUser, async (req, res) => {
  const latest = await db.get('SELECT id, plan, phone, provider, status, created_at FROM payment_requests WHERE user_id = ? ORDER BY id DESC LIMIT 1', req.user.id);
  res.json({
    success: true,
    subscribed: isSubscribed(req.user),
    expiry: isSubscribed(req.user) ? req.user.subscription_expiry : null,
    request: latest || null,
    freeMode: await freeMode(),
  });
});

app.post('/api/subscribe', requireUser, async (req, res) => {
  const errors = [];
  const fullName = sanitizeString(req.body.full_name, 100);
  const phone = normalizePhone(req.body.phone);
  const emailRaw = String(req.body.email || '').trim();
  let email = null;
  const plan = 'monthly'; // Only the monthly plan is offered.
  const provider = sanitizeString(req.body.provider, 20) || 'MoMo';
  const note = sanitizeString(req.body.note, 255);

  if (!fullName) errors.push('Please enter your names.');
  if (!phone) errors.push('Please enter a valid Rwandan phone number (format 07XXXXXXXX).');
  if (emailRaw) {
    email = sanitizeEmail(emailRaw);
    if (!email) errors.push('Please enter a valid email address or leave it empty.');
  }
  if (errors.length) return res.status(400).json({ success: false, errors });

  // No paying twice: a subscriber, or someone whose request is still waiting, can't send another.
  if (isSubscribed(req.user)) {
    return res.status(409).json({ success: false, errors: ['Your VIP is already active. You can renew after it ends.'] });
  }
  const pending = await db.get("SELECT id FROM payment_requests WHERE user_id = ? AND status = 'pending'", req.user.id);
  if (pending) {
    return res.status(409).json({ success: false, errors: ['You already sent a request. Wait for it to be approved before paying again.'] });
  }
  await db.run('UPDATE users SET phone = ?, email = COALESCE(?, email) WHERE id = ?', phone, email, req.user.id);
  let request;
  try {
    request = await db.get(
      'INSERT INTO payment_requests (user_id, plan, phone, provider, note) VALUES (?, ?, ?, ?, ?) RETURNING id, plan, phone, provider, status, created_at',
      req.user.id, plan, phone, provider || null, note || null,
    );
  } catch (err) {
    // A double tap: the one_pending_payment index allows only the first.
    if (err.code === UNIQUE_VIOLATION) return res.status(409).json({ success: false, errors: ['You already sent a request. Wait for it to be approved before paying again.'] });
    throw err;
  }
  res.json({
    success: true,
    message: 'Your payment request has been submitted. Please contact us on WhatsApp to complete payment and activation.',
    request,
  });
});

app.post('/api/admin/login', async (req, res) => {
  const username = sanitizeString(req.body.username, 50);
  const password = String(req.body.password || '');
  if (!username || !password) {
    return res.status(400).json({ success: false, errors: ['Username and password required'] });
  }
  const ipKey = `admin_ip_${req.ip || 'unknown'}`;
  const nameKey = `admin_name_${username.toLowerCase()}`;
  if (await isLockedOut(ipKey, 5) || await isLockedOut(nameKey, 10)) {
    return res.status(429).json({ success: false, errors: ['Too many wrong passwords. Try again in 15 minutes.'] });
  }
  const admin = await db.get('SELECT * FROM admins WHERE username = ?', username);
  if (!admin || !verifyPassword(password, admin.password)) {
    await recordFailure(ipKey, 900);
    await recordFailure(nameKey, 900);
    return res.status(400).json({ success: false, errors: ['Invalid admin credentials'] });
  }
  await clearFailures(ipKey);
  await clearFailures(nameKey);
  req.session.adminId = admin.id;
  req.session.adminVersion = admin.session_version;
  res.json({ success: true, admin: { id: admin.id, username: admin.username } });
});

app.post('/api/admin/logout', async (req, res) => {
  const admin = await currentAdmin(req);
  if (admin) await db.run('UPDATE admins SET session_version = session_version + 1 WHERE id = ?', admin.id);
  if (req.session) {
    delete req.session.adminId;
    delete req.session.adminVersion;
  }
  res.json({ success: true });
});

app.get('/api/admin/stats', requireAdmin, async (_req, res) => {
  const [counts, pending, recent_users, top_movies] = await Promise.all([
    db.get(`
      SELECT
        (SELECT COUNT(*) FROM movies) AS movies,
        (SELECT COUNT(*) FROM users) AS users,
        (SELECT COUNT(*) FROM payment_requests WHERE status = 'pending') AS pending_payments,
        (SELECT COUNT(*) FROM translators) AS translators,
        (SELECT COUNT(*) FROM users WHERE subscription_status = 'active' AND subscription_expiry > utc_now()) AS subscribers,
        (SELECT COUNT(*) FROM user_movie_plays WHERE played_at >= utc_now(-7)) AS plays_week,
        (SELECT COUNT(*) FROM comments) AS comments,
        (SELECT COUNT(*) FROM downloads WHERE created_at >= utc_now(-7)) AS downloads_week,
        (SELECT COUNT(*) FROM users WHERE created_at >= utc_now(-7)) AS new_users_week,
        (SELECT COUNT(*) FROM movies WHERE trailer_url IS NULL OR trailer_url = '') AS missing_trailer,
        (SELECT COUNT(*) FROM movies WHERE translator_id IS NULL) AS missing_translator
    `),
    db.all(`
      SELECT p.id, p.plan, p.phone, p.created_at, u.username
      FROM payment_requests p JOIN users u ON u.id = p.user_id
      WHERE p.status = 'pending' ORDER BY p.id DESC LIMIT 5
    `),
    db.all('SELECT id, username, email, created_at FROM users ORDER BY id DESC LIMIT 5'),
    db.all(`
      SELECT m.id, m.title, m.thumbnail, COUNT(p.id) AS plays
      FROM user_movie_plays p JOIN movies m ON m.id = p.movie_id
      WHERE p.played_at >= utc_now(-7)
      GROUP BY m.id ORDER BY plays DESC LIMIT 5
    `),
  ]);
  res.json({ ...counts, pending, recent_users, top_movies: top_movies.map((m) => ({ ...m, thumbnail: thumbnailUrl(m.thumbnail) })) });
});

app.get('/api/admin/settings', requireAdmin, async (_req, res) => {
  res.json({
    free_mode: await freeMode(),
    free_message: await getMeta('free_message') || '',
    price: config.subscriptionPriceMonthly,
    payment_methods: await paymentMethods(),
  });
});

app.post('/api/admin/settings', requireAdmin, async (req, res) => {
  const errors = [];
  const methods = PAYMENT_DEFAULTS.map((d) => {
    const m = (Array.isArray(req.body.payment_methods) ? req.body.payment_methods : []).find((x) => x?.id === d.id) || {};
    const number = String(m.number || '').replace(/\D/g, '');
    const code = String(m.code || d.code).replace(/\s/g, '');
    const enabled = Boolean(m.enabled);
    if (number && !/^07\d{8}$/.test(number)) errors.push(`${d.label}: enter the number like 07XXXXXXXX.`);
    if (enabled && !number) errors.push(`${d.label}: add a number before turning it on.`);
    if (!/^[*#0-9]*(\{number\}[*#0-9]*)(\{amount\}[*#0-9]*)$/.test(code) || !code.endsWith('#')) {
      errors.push(`${d.label}: the dial code must contain {number} then {amount} and end with #.`);
    }
    return { id: d.id, enabled, number, name: sanitizeString(m.name, 60), code };
  });
  if (!methods.some((m) => m.enabled)) errors.push('Turn on at least one payment method.');
  if (errors.length) return res.status(400).json({ success: false, errors });
  await setMeta('payment_methods', JSON.stringify(methods));
  await setMeta('free_mode', req.body.free_mode ? '1' : '0');
  await setMeta('free_message', sanitizeString(req.body.free_message, 160));
  res.json({ success: true });
});

// Small counts for the admin menu badges. since = the newest user id the admin has already seen.
app.get('/api/admin/badges', requireAdmin, async (req, res) => {
  const since = Number(req.query.since || 0);
  res.json({
    pending_payments: (await db.get("SELECT COUNT(DISTINCT user_id) AS c FROM payment_requests WHERE status = 'pending'")).c,
    new_users: since ? (await db.get('SELECT COUNT(*) AS c FROM users WHERE id > ?', since)).c : 0,
    latest_user_id: (await db.get('SELECT COALESCE(MAX(id), 0) AS id FROM users')).id,
  });
});

app.get('/api/admin/movies', requireAdmin, async (_req, res) => {
  const movies = await db.all('SELECT * FROM movie_view ORDER BY id DESC');
  res.json({ movies: movies.map((m) => ({ ...publicMovie(m), embed_link: linkField(m.embed_link), uploaded: isStored(m.embed_link), download_link: m.download_link || '', thumbnail_raw: m.thumbnail })) });
});

app.get('/api/admin/movies/:id', requireAdmin, async (req, res) => {
  const movie = await db.get('SELECT * FROM movie_view WHERE id = ?', Number(req.params.id));
  if (!movie) return res.status(404).json({ success: false, message: 'Movie not found' });
  res.json({ movie: { ...publicMovie(movie), genre: movie.genre || '', embed_link: linkField(movie.embed_link), uploaded: isStored(movie.embed_link), download_link: movie.download_link || '', thumbnail_raw: movie.thumbnail, trailer_url: movie.trailer_url || '', ...qualityFormFields(movie.quality_links) } });
});

app.post('/api/admin/movies', requireAdmin, upload.single('thumbnail'), async (req, res) => {
  const id = Number(req.body.id || 0);
  const title = sanitizeString(req.body.title, 255);
  const description = sanitizeString(req.body.description, 5000);
  let genre = sanitizeString(req.body.genre, 80);
  const customGenre = sanitizeString(req.body.custom_genre, 80);
  if (genre === 'Custom' && customGenre) genre = customGenre;
  genre = genre.replaceAll(ADULT, '').trim();
  if (genre && req.body.adult === 'true') genre += ` ${ADULT}`;
  const year = Number(req.body.year || 0);
  const download_link = sanitizeString(req.body.download_link, 1000);
  const translator_id = Number(req.body.translator_id || 0) || null; // Optional: imported movies have none yet.
  const trailer_url = sanitizeString(req.body.trailer_url, 500);
  if (trailer_url && !youtubeId(trailer_url)) {
    return res.status(400).json({ success: false, errors: ['The trailer link must be a YouTube link'] });
  }
  const duration = Number(req.body.duration || 0) || null;
  const rating = Number(req.body.rating || 0) || null;
  if (duration !== null && !(Number.isInteger(duration) && duration > 0 && duration <= 1000)) {
    return res.status(400).json({ success: false, errors: ['Running time must be in whole minutes, up to 1000'] });
  }
  if (rating !== null && !(rating > 0 && rating <= 10)) {
    return res.status(400).json({ success: false, errors: ['The rating must be between 0 and 10'] });
  }
  if (!title || !genre || !year) {
    return res.status(400).json({ success: false, errors: ['Title, Genre and Year are required'] });
  }
  if (translator_id && !await db.get('SELECT id FROM translators WHERE id = ?', translator_id)) {
    return res.status(400).json({ success: false, errors: ['Choose a translator from the list'] });
  }
  const current = id > 0 ? await db.get('SELECT embed_link, quality_links FROM movies WHERE id = ?', id) : null;
  if (id > 0 && !current) return res.status(404).json({ success: false, errors: ['This movie was deleted'] });
  const { embed_link, links, error } = readVideoLinks(req.body, current);
  if (error) return res.status(400).json({ success: false, errors: [error] });
  const quality_links = JSON.stringify(links);
  const thumb = req.file ? await storeUpload(req.file) : null;
  if (id > 0) {
    if (thumb) {
      await db.run('UPDATE movies SET title=?, description=?, genre=?, year=?, thumbnail=?, embed_link=?, download_link=?, translator_id=?, trailer_url=?, duration=?, rating=?, quality_links=? WHERE id=?', title, description, genre, year, thumb, embed_link, download_link, translator_id, trailer_url, duration, rating, quality_links, id);
    } else {
      await db.run('UPDATE movies SET title=?, description=?, genre=?, year=?, embed_link=?, download_link=?, translator_id=?, trailer_url=?, duration=?, rating=?, quality_links=? WHERE id=?', title, description, genre, year, embed_link, download_link, translator_id, trailer_url, duration, rating, quality_links, id);
    }
    await deleteStored(videoLinks(current).filter((link) => !videoLinks({ embed_link, quality_links: links }).includes(link)));
    res.json({ success: true, id });
  } else {
    const movie = await db.get('INSERT INTO movies (title, description, genre, year, thumbnail, embed_link, download_link, translator_id, trailer_url, duration, rating, quality_links) VALUES (?,?,?,?,?,?,?,?,?,?,?,?) RETURNING id', title, description, genre, year, thumb, embed_link, download_link, translator_id, trailer_url, duration, rating, quality_links);
    res.json({ success: true, id: movie.id });
  }
});

app.get('/api/admin/translators', requireAdmin, async (_req, res) => {
  const rows = await db.all(`
    SELECT translators.*, (SELECT COUNT(*) FROM movies WHERE movies.translator_id = translators.id) AS movie_count
    FROM translators ORDER BY LOWER(name) ASC
  `);
  res.json({ translators: rows.map((t) => ({ id: t.id, name: t.name, photo: thumbnailUrl(t.photo), movie_count: t.movie_count })) });
});

app.post('/api/admin/translators', requireAdmin, upload.single('photo'), async (req, res) => {
  const id = Number(req.body.id || 0);
  const name = sanitizeString(req.body.name, 120);
  let photo = null;
  const reject = async (message) => {
    if (photo) await db.run('DELETE FROM uploaded_files WHERE name = ?', photo);
    return res.status(400).json({ success: false, errors: [message] });
  };
  if (!name) return reject('Name is required');
  const clash = await db.get('SELECT id FROM translators WHERE LOWER(name) = LOWER(?) AND id != ?', name, id);
  if (clash) return reject(`${name} is already in the list`);
  if (!id && !req.file) return reject('Add a photo of the translator');
  if (req.file) photo = await storeUpload(req.file);
  try {
    if (id > 0) {
      if (photo) await db.run('UPDATE translators SET name = ?, photo = ? WHERE id = ?', name, photo, id);
      else await db.run('UPDATE translators SET name = ? WHERE id = ?', name, id);
    } else {
      if (!photo) return reject('Add a photo of the translator');
      await db.run('INSERT INTO translators (name, photo) VALUES (?, ?)', name, photo);
    }
  } catch (err) {
    if (err.code === UNIQUE_VIOLATION) return reject(`${name} is already in the list`);
    throw err;
  }
  res.json({ success: true });
});

app.delete('/api/admin/translators/:id', requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  const used = (await db.get('SELECT COUNT(*) AS c FROM movies WHERE translator_id = ?', id)).c;
  if (used > 0) return res.status(400).json({ success: false, message: `This translator is on ${used} movie${used === 1 ? '' : 's'}. Move those movies to another translator first.` });
  await db.run('DELETE FROM translators WHERE id = ?', id);
  res.json({ success: true });
});

app.delete('/api/admin/movies/:id', requireAdmin, async (req, res) => {
  // Its parts, comments and download records go with it (ON DELETE CASCADE).
  const id = Number(req.params.id);
  const deleteVideos = await videosToDelete(id);
  await db.run('DELETE FROM movies WHERE id = ?', id);
  await deleteVideos();
  res.json({ success: true });
});

app.get('/api/admin/parts/:movieId', requireAdmin, async (req, res) => {
  const movie = await db.get('SELECT id, title, year, genre, thumbnail FROM movies WHERE id = ?', Number(req.params.movieId));
  if (!movie) return res.status(404).json({ success: false, message: 'Movie not found' });
  const parts = await db.all('SELECT * FROM movie_parts WHERE movie_id = ? ORDER BY sort_order ASC, id ASC', movie.id);
  res.json({ movie: { ...movie, thumbnail: thumbnailUrl(movie.thumbnail) }, parts: parts.map(({ quality_links, ...p }) => ({ ...p, embed_link: linkField(p.embed_link), uploaded: isStored(p.embed_link), ...qualityFormFields(quality_links) })) });
});

app.post('/api/admin/parts', requireAdmin, async (req, res) => {
  const movie_id = Number(req.body.movie_id || 0);
  const id = Number(req.body.id || 0);
  const label = sanitizeString(req.body.label, 120);
  const sort_order = Number(req.body.sort_order || 1);
  if (!movie_id || !label) {
    return res.status(400).json({ success: false, errors: ['The name of the part is required'] });
  }
  const current = id > 0 ? await db.get('SELECT embed_link, quality_links FROM movie_parts WHERE id = ? AND movie_id = ?', id, movie_id) : null;
  if (id > 0 && !current) return res.status(404).json({ success: false, errors: ['This part was deleted'] });
  const { embed_link, links, error } = readVideoLinks(req.body, current);
  if (error) return res.status(400).json({ success: false, errors: [error] });
  const quality_links = JSON.stringify(links);
  if (id > 0) {
    await db.run('UPDATE movie_parts SET label=?, embed_link=?, sort_order=?, quality_links=? WHERE id=? AND movie_id=?', label, embed_link, sort_order, quality_links, id, movie_id);
    await deleteStored(videoLinks(current).filter((link) => !videoLinks({ embed_link, quality_links: links }).includes(link)));
    res.json({ success: true, id });
  } else {
    const part = await db.get('INSERT INTO movie_parts (movie_id, label, embed_link, sort_order, quality_links) VALUES (?,?,?,?,?) RETURNING id', movie_id, label, embed_link, sort_order, quality_links);
    res.json({ success: true, id: part.id });
  }
});

app.delete('/api/admin/parts/:id', requireAdmin, async (req, res) => {
  const movie_id = Number(req.query.movie_id || 0);
  const id = Number(req.params.id) || 0;
  const deleteVideos = await videosToDelete(movie_id, id);
  await db.run('DELETE FROM movie_parts WHERE id = ? AND movie_id = ?', id, movie_id);
  await deleteVideos();
  res.json({ success: true });
});

videoRoutes(app, requireAdmin);

app.get('/api/admin/users', requireAdmin, async (_req, res) => {
  const users = await db.all(`
    SELECT u.id, u.username, u.email, u.phone, u.subscription_status, u.subscription_expiry, u.created_at,
      (u.subscription_status = 'active' AND u.subscription_expiry > utc_now()) AS subscribed,
      (SELECT COUNT(*) FROM user_movie_plays p WHERE p.user_id = u.id) AS plays
    FROM users u ORDER BY u.id DESC
  `);
  res.json({ users: users.map((u) => ({ ...u, subscribed: Boolean(u.subscribed) })) });
});

app.post('/api/admin/users/:id/toggle', requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  const row = await db.get("SELECT (subscription_status = 'active' AND subscription_expiry > utc_now()) AS subscribed FROM users WHERE id=?", id);
  if (!row) return res.status(404).json({ success: false });
  // An expired subscription counts as inactive, so the button turns it back on.
  const next = row.subscribed ? 'inactive' : 'active';
  const expiry = next === 'active'
    ? new Date(Date.now() + 30 * 86400 * 1000).toISOString().replace('T', ' ').slice(0, 19)
    : null;
  await db.run('UPDATE users SET subscription_status=?, subscription_expiry=? WHERE id=?', next, expiry, id);
  res.json({ success: true });
});

app.get('/api/admin/payments', requireAdmin, async (_req, res) => {
  const payments = await db.all(`
    SELECT pr.*, u.username, u.email
    FROM payment_requests pr
    JOIN users u ON pr.user_id = u.id
    ORDER BY CASE WHEN pr.status = 'pending' THEN 0 ELSE 1 END, pr.created_at DESC
  `);
  res.json({ payments });
});

app.post('/api/admin/payments/:id/:action', requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  const action = req.params.action;
  const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const request = await db.get('SELECT id FROM payment_requests WHERE id = ?', id);
  if (!request) return res.status(404).json({ success: false });

  if (action === 'approve') {
    await db.transaction(async (tx) => {
      // Only the request that actually moves from pending counts, so a double click can't add the time twice.
      const claimed = await tx.get("UPDATE payment_requests SET status = 'approved', handled_at = ? WHERE id = ? AND status = 'pending' RETURNING user_id, plan", now, id);
      if (!claimed) return;
      const user = await tx.get('SELECT subscription_expiry FROM users WHERE id = ? FOR UPDATE', claimed.user_id);
      let currentExpiry = user?.subscription_expiry ? new Date(`${user.subscription_expiry.replace(' ', 'T')}Z`).getTime() : Date.now();
      if (currentExpiry < Date.now()) currentExpiry = Date.now();
      const days = claimed.plan === 'weekly' ? 7 : 30;
      const newExpiry = new Date(currentExpiry + days * 86400 * 1000).toISOString().replace('T', ' ').slice(0, 19);
      await tx.run("UPDATE users SET subscription_status = 'active', subscription_expiry = ? WHERE id = ?", newExpiry, claimed.user_id);
      // Only one payment counts: the user's other waiting requests are closed.
      await tx.run("UPDATE payment_requests SET status = 'closed', handled_at = ? WHERE user_id = ? AND status = 'pending' AND id != ?", now, claimed.user_id, id);
    });
  } else if (action === 'reject') {
    await db.run("UPDATE payment_requests SET status = 'rejected', handled_at = ? WHERE id = ? AND status = 'pending'", now, id);
  }
  res.json({ success: true });
});

app.get('/robots.txt', robotsTxt);
app.get('/sitemap.xml', sitemapXml);

if (fs.existsSync(config.clientDist)) {
  // index: false, so the home page also goes through renderPage and gets its title and preview tags.
  // Built files and fonts never change under the same name, so browsers may keep them for good.
  for (const dir of ['assets', 'fonts']) {
    app.use(`/${dir}`, express.static(path.join(config.clientDist, dir), { maxAge: '365d', immutable: true }));
  }
  app.use(express.static(config.clientDist, { index: false }));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) return next();
    return renderPage(req, res);
  });
}

// Anything a route throws ends up here instead of crashing the server.
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err instanceof multer.MulterError || err.message === 'Invalid thumbnail type') {
    return res.status(400).json({ success: false, errors: [err.message] });
  }
  // A bad id in the address, like /api/movies/abc, isn't a valid number for Postgres.
  if (['22P02', '22003'].includes(err.code)) return res.status(404).json({ success: false, message: 'Not found.' });
  console.error(`${req.method} ${req.path}:`, err);
  res.status(500).json({ success: false, message: 'Something went wrong. Try again.', errors: ['Something went wrong. Try again.'] });
});

async function boot() {
  if (config.production && !config.staticMode) {
    for (const name of ['SESSION_SECRET', 'RESEND_API_KEY', 'APP_URL']) {
      if (!process.env[name]) console.warn(`${name} is not set. Add it to the hosting variables.`);
    }
  }
  await initDb();
  const { c: movieCount } = await db.get('SELECT COUNT(*) AS c FROM movies');
  if (movieCount === 0) {
    const jsonPath = path.resolve('data', 'mysql-export.json');
    if (fs.existsSync(jsonPath)) {
      try {
        const dump = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
        for (const [table, rows] of Object.entries(dump.tables || dump)) {
          if (!Array.isArray(rows) || !rows.length) continue;
          await upsertRows(table, rows);
          console.log(`Auto-imported ${rows.length} rows into ${table}`);
        }
        await syncIdCounters();
      } catch (err) {
        console.warn('Auto-import from json failed:', err.message);
      }
    } else if (!await getMeta('movies_loaded')) {
      // A brand-new database starts with the movies that ship with the code. Only once, so movies deleted in Admin stay deleted.
      await loadStaticMovies();
      await setMeta('movies_loaded', '1');
    }
  }
  await setMeta('booted_at', new Date().toISOString());
  app.listen(config.port, () => {
    console.log(`Dataflims running on http://localhost:${config.port}`);
  });
}

boot().catch((err) => {
  console.error('Could not start:', err.message || err.errors?.[0]?.message || err.code);
  process.exit(1);
});
