import bcrypt from 'bcryptjs';
import { isStored } from './r2.js';

export function e(value) {
  return String(value ?? '');
}

export function sanitizeString(input, maxLength = 1000) {
  return String(input ?? '').trim().slice(0, maxLength);
}

export function sanitizeEmail(email) {
  const value = String(email ?? '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return null;
  return value;
}

export function normalizePhone(phone) {
  let digits = String(phone ?? '').replace(/\D+/g, '');
  if (!digits) return null;
  if (digits.length === 12 && digits.startsWith('2507')) {
    digits = '0' + digits.slice(3);
  }
  if (!/^07[0-9]{8}$/.test(digits)) return null;
  return digits;
}

export function validatePasswordStrength(password) {
  const errors = [];
  if (password.length < 8) errors.push('Password must be at least 8 characters long');
  if (!/[A-Z]/.test(password)) errors.push('Password must contain at least one uppercase letter');
  if (!/[a-z]/.test(password)) errors.push('Password must contain at least one lowercase letter');
  if (!/[0-9]/.test(password)) errors.push('Password must contain at least one number');
  return errors;
}

export function verifyPassword(plain, hash) {
  if (!plain || !hash) return false;
  const normalized = String(hash).replace(/^\$2y\$/, '$2a$');
  try {
    return bcrypt.compareSync(plain, normalized);
  } catch {
    return false;
  }
}

export function hashPassword(plain) {
  return bcrypt.hashSync(plain, 10);
}

export function isSubscribed(user) {
  if (!user) return false;
  if (user.subscription_status !== 'active') return false;
  if (!user.subscription_expiry) return false;
  return new Date(user.subscription_expiry).getTime() > Date.now();
}

export function thumbnailUrl(thumbnail) {
  if (!thumbnail) return '';
  if (String(thumbnail).startsWith('http')) return thumbnail;
  return `/uploads/${thumbnail}`;
}

export function publicUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    phone: user.phone || '',
    subscription_status: user.subscription_status,
    subscription_expiry: user.subscription_expiry,
    subscribed: isSubscribed(user),
  };
}

// Returns the 11-character YouTube video id from any common YouTube link, or '' if it isn't one.
export function youtubeId(url) {
  const value = String(url ?? '').trim();
  const m = value.match(/(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/|v\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);
  return m ? m[1] : '';
}

export function publicMovie(movie) {
  if (!movie) return null;
  return {
    id: movie.id,
    title: movie.title,
    description: movie.description || '',
    // Clean categories; the first is the main one. The text saved in the database stays as it was typed.
    genre: movie.genres?.[0] || movie.genre || '',
    genres: movie.genres || [],
    year: movie.year,
    duration: movie.duration || null,
    rating: movie.rating || null,
    thumbnail: thumbnailUrl(movie.thumbnail),
    // The link itself stays on the server; /api/movies/:id/download checks access and redirects.
    has_download: canDownload(movie.download_link) || canDownload(movie.embed_link),
    // A Drive folder holding every part of the movie.
    has_folder: /drive\.google\.com\/drive\/folders\//.test(movie.download_link || ''),
    trailer_id: youtubeId(movie.trailer_url),
    translator: movie.translator_name
      ? { id: movie.translator_id, name: movie.translator_name, photo: thumbnailUrl(movie.translator_photo) }
      : null,
    ...(movie.parts_count != null ? { parts_count: movie.parts_count } : {}),
  };
}

export function normalizeDriveEmbed(url) {
  const value = String(url ?? '').trim();
  if (!value) return value;
  const patterns = [
    /drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/,
    /drive\.google\.com\/open\?id=([a-zA-Z0-9_-]+)/,
    /drive\.google\.com\/uc\?export=download&id=([a-zA-Z0-9_-]+)/,
    /docs\.google\.com\/uc\?id=([a-zA-Z0-9_-]+)/,
  ];
  for (const re of patterns) {
    const m = value.match(re);
    // autoplay=1 starts the video as soon as the player opens.
    if (m) return `https://drive.google.com/file/d/${m[1]}/preview?autoplay=1`;
  }
  return value;
}

// A link that downloads the file: Google Drive links become Drive's direct-download address,
// other http(s) links are used as they are. Returns '' when there is nothing to download.
export function downloadUrl(url) {
  const value = String(url ?? '').trim();
  const id = value.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/)?.[1]
    || value.match(/[?&]id=([a-zA-Z0-9_-]+)/)?.[1];
  // Big files stop at a virus-scan warning on the usual uc?export=download address; this one starts the file.
  if (id && /(drive|docs)\.google\.com/.test(value)) return `https://drive.usercontent.google.com/download?id=${id}&export=download&confirm=t`;
  // A folder of parts has no single file to download, so it opens in Drive.
  if (/drive\.google\.com\/drive\/folders\//.test(value)) return value;
  return /^https?:\/\//.test(value) && !/(drive|docs)\.google\.com/.test(value) ? value : '';
}

// An uploaded video can be downloaded too; its link is signed at that moment.
export const canDownload = (link) => isStored(link) || Boolean(downloadUrl(link));

export function getDriveDirectLink(url) {
  const value = String(url ?? '').trim();
  if (!value) return value;
  const patterns = [
    /drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/,
    /drive\.google\.com\/open\?id=([a-zA-Z0-9_-]+)/,
    /drive\.google\.com\/uc\?export=download&id=([a-zA-Z0-9_-]+)/,
    /docs\.google\.com\/uc\?id=([a-zA-Z0-9_-]+)/,
  ];
  for (const re of patterns) {
    const m = value.match(re);
    if (m) return `https://drive.google.com/file/d/${m[1]}/view`;
  }
  return value;
}

const rateBuckets = new Map();

export function checkRateLimit(key, maxAttempts = 5, timeWindow = 300) {
  const now = Date.now();
  // Keys come from visitors, so old ones must not pile up in memory.
  if (rateBuckets.size > 10000) {
    for (const [k, v] of rateBuckets) if (now > v.resetTime) rateBuckets.delete(k);
  }
  const current = rateBuckets.get(key);
  if (!current || now > current.resetTime) {
    rateBuckets.set(key, { attempts: 1, resetTime: now + timeWindow * 1000 });
    return true;
  }
  if (current.attempts >= maxAttempts) return false;
  current.attempts += 1;
  return true;
}

export function movieWhere(genre, q, translatorId = 0) {
  const where = [];
  const params = [];
  if (translatorId > 0) {
    where.push('translator_id = ?');
    params.push(translatorId);
  }
  if (genre) {
    where.push('? = ANY(genres)');
    params.push(genre);
  }
  if (q) {
    // Matches a movie title or its translator's name; callers query movie_view, which has translator_name.
    where.push('(title ILIKE ? OR translator_name ILIKE ?)');
    params.push(`%${q}%`, `%${q}%`);
  }
  return {
    sql: where.length ? `WHERE ${where.join(' AND ')}` : '',
    params,
  };
}

// The versions of a video. MID is the main link (embed_link); HD is for VIP members. The ids match client/src/quality.js.
export const QUALITIES = ['hd', 'mid', 'low'];
const EXTRA = ['hd', 'low'];

// Reads the extra links and the sizes (in MB) from an admin form. Blank ones are left out.
export function readQualityLinks(body) {
  const links = {};
  for (const q of EXTRA) {
    const link = sanitizeString(body[`link_${q}`], 1000);
    if (!link) continue;
    if (!/^https?:\/\//i.test(link)) return { error: `The ${q.toUpperCase()} link must start with https://` };
    links[q] = link;
  }
  for (const q of QUALITIES) {
    const mb = Math.round(Number(body[`mb_${q}`]));
    if (mb > 0 && mb < 100000) links[`mb_${q}`] = mb;
  }
  return { links };
}

// Uploaded videos have no address to show or edit, and about:blank means "no video yet": both are an empty field.
export const linkField = (link) => (isStored(link) || link === 'about:blank' ? '' : link || '');

// The same values as form fields again, for the admin editor.
export const qualityFormFields = (links) => Object.fromEntries([
  ...EXTRA.map((q) => [`link_${q}`, linkField(links?.[q])]),
  ...QUALITIES.map((q) => [`mb_${q}`, links?.[`mb_${q}`] || '']),
]);

export const videoQualities = (source) => QUALITIES.filter((q) => q === 'mid' || source.quality_links?.[q]);

// A direct video file plays in the site's own player; anything else opens in its host's player.
export const isVideoFile = (url) => /^https?:\/\/[^?#]+\.(mp4|webm)([?#]|$)/i.test(String(url ?? ''));

// A video address the player can open. Anything else (a typing mistake, an empty placeholder) would
// make the browser show this site's own pages inside the player.
export const isVideoLink = (url) => /^https?:\/\/[^\s/]+\.[^\s/]+/i.test(normalizeDriveEmbed(url) ?? '');

// For the admin forms: what is wrong with a main video link, if anything. about:blank means "no video yet".
export const videoLinkError = (url) => (url === 'about:blank' || isVideoLink(url) ? '' : 'The video link is not a real link. Paste the full address, starting with https://');

// Reads every video link of an admin form. current: the saved row, when editing.
// Uploaded videos show as empty fields, so an empty field keeps them; pasting a new main link replaces them all.
export function readVideoLinks(body, current) {
  const typed = sanitizeString(body.embed_link, 1000);
  const linkError = typed && videoLinkError(typed);
  if (linkError) return { error: linkError };
  const { links, error } = readQualityLinks(body);
  if (error) return { error };
  const keep = !typed && isStored(current?.embed_link);
  if (keep) {
    for (const q of EXTRA) if (!links[q] && isStored(current.quality_links?.[q])) links[q] = current.quality_links[q];
  }
  return { embed_link: keep ? current.embed_link : typed || 'about:blank', links };
}
