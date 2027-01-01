import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import { db } from './db.js';
import { thumbnailUrl } from './helpers.js';

// Search engines and link previews (WhatsApp, Facebook, X) read the HTML before any script runs,
// so the server writes each page's title, description and picture into index.html.

const BRAND = 'Agasobanuye Dataflims';
const HOME_TITLE = `${BRAND} – Filime z'agasobanuye | Translated movies in Kinyarwanda`;
const HOME_DESCRIPTION = "Reba filime z'agasobanuye mu Kinyarwanda. Watch and download agasobanuye movies translated by your favourite VJs, like VJ Steppin: action, adventure, animation, TV series and more.";
// File-style names such as "Checkered.Ninja." read better, and match searches, with spaces.
const cleanTitle = (title) => String(title || '').replace(/[._]+/g, ' ').replace(/\s+/g, ' ').trim();
// Pages that only make sense for one visitor, or that hold nothing to find.
const PRIVATE = /^\/(admin|login|register|forgot-password|reset-password|subscribe)(\/|$)/;

const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// JSON inside <script> must not be able to close the tag.
const safeJson = (value) => JSON.stringify(value).replace(/</g, '\\u003c');

function shorten(text, max = 158) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  return `${cut.slice(0, cut.lastIndexOf(' ') > 80 ? cut.lastIndexOf(' ') : cut.length)}…`;
}

export function siteUrl(req) {
  return config.appUrl || `${req.protocol}://${req.get('host')}`;
}

const absolute = (site, url) => (!url ? '' : /^https?:\/\//.test(url) ? url : `${site}${url}`);

async function pageInfo(req) {
  const site = siteUrl(req);
  const { path: p, query } = req;
  const base = { title: HOME_TITLE, description: HOME_DESCRIPTION, image: `${site}/og-image.jpg`, url: `${site}${p}`, type: 'website', robots: 'index, follow', status: 200, jsonLd: [] };

  if (PRIVATE.test(p)) return { ...base, title: BRAND, robots: 'noindex, nofollow' };

  const movieMatch = p.match(/^\/movies\/(\d+)(\/play)?\/?$/);
  if (movieMatch) {
    const movie = await db.get('SELECT * FROM movie_view WHERE id = ?', Number(movieMatch[1]));
    if (!movie) return { ...base, title: `Movie not found | ${BRAND}`, robots: 'noindex, follow', status: 404 };
    const url = `${site}/movies/${movie.id}`;
    const name = cleanTitle(movie.title);
    const genre = movie.genres?.[0] || movie.genre || '';
    const by = movie.translator_name ? ` by ${movie.translator_name}` : '';
    const title = `${name}${movie.year ? ` (${movie.year})` : ''} – Agasobanuye${by} | ${BRAND}`;
    // Starts with what people type into Google: "<film> agasobanuye", then the story.
    const description = shorten(`${name} agasobanuye mu Kinyarwanda${by}. ${movie.description
      || `Watch the ${genre ? `${genre.toLowerCase()} ` : ''}movie${movie.year ? ` (${movie.year})` : ''} online or download it on ${BRAND}.`}`);
    const image = absolute(site, thumbnailUrl(movie.thumbnail)) || base.image;
    return {
      ...base,
      title,
      description,
      image,
      url,
      type: 'video.movie',
      // The player page is the same movie; send search engines to the movie page instead.
      robots: movieMatch[2] ? 'noindex, follow' : 'index, follow',
      jsonLd: [{
        '@context': 'https://schema.org',
        '@type': 'Movie',
        name,
        alternateName: `${name} agasobanuye`,
        url,
        image,
        description: shorten(movie.description || description, 500),
        ...(movie.year ? { dateCreated: String(movie.year) } : {}),
        ...(movie.genres?.length ? { genre: movie.genres } : genre ? { genre } : {}),
        inLanguage: 'rw',
        ...(movie.translator_name ? { contributor: { '@type': 'Person', name: movie.translator_name } } : {}),
      }],
    };
  }

  if (p === '/genres') {
    return { ...base, title: `Movie genres – Filime z'agasobanuye | ${BRAND}`, description: "Browse filime z'agasobanuye by genre: action, adventure, animation, drama, horror, romance, sci-fi, TV series and more, translated into Kinyarwanda." };
  }

  if (p === '/about') {
    return { ...base, title: `About us | ${BRAND}`, description: `What ${BRAND} is, the VJs who translate the movies into Kinyarwanda, how VIP works, and how to reach us.` };
  }

  if (p === '/saved') return { ...base, title: `Saved movies | ${BRAND}`, robots: 'noindex, follow' };

  if (p === '/') {
    const genre = typeof query.genre === 'string' ? query.genre.slice(0, 80) : '';
    const translatorId = Number(query.translator || 0);
    if (query.q) return { ...base, title: `Search | ${BRAND}`, robots: 'noindex, follow', url: `${site}/` };
    if (genre) {
      return { ...base, title: `${genre} movies – Agasobanuye | ${BRAND}`, description: `${genre} agasobanuye: watch and download ${genre.toLowerCase()} movies translated into Kinyarwanda by your favourite VJs on ${BRAND}.`, url: `${site}/?genre=${encodeURIComponent(genre)}` };
    }
    if (translatorId) {
      const t = await db.get('SELECT name FROM translators WHERE id = ?', translatorId);
      if (t) return { ...base, title: `${t.name} – Filime z'agasobanuye | ${BRAND}`, description: `Every agasobanuye movie translated by ${t.name} into Kinyarwanda, ready to watch and download on ${BRAND}.`, url: `${site}/?translator=${translatorId}` };
    }
    if (query.list === 'trending') return { ...base, title: `Hot this week | ${BRAND}`, url: `${site}/?list=trending` };
    if (query.list === 'recent') return { ...base, title: `Recently added movies | ${BRAND}`, url: `${site}/?list=recent` };
    return {
      ...base,
      url: `${site}/`,
      jsonLd: [{
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: BRAND,
        alternateName: 'Dataflims',
        url: `${site}/`,
        inLanguage: 'rw',
        potentialAction: { '@type': 'SearchAction', target: `${site}/?q={search_term_string}`, 'query-input': 'required name=search_term_string' },
      }, {
        '@context': 'https://schema.org',
        '@type': 'Organization',
        name: BRAND,
        url: `${site}/`,
        logo: `${site}/icon-512.png`,
      }],
    };
  }

  return { ...base, title: `Page not found | ${BRAND}`, robots: 'noindex, follow', status: 404 };
}

function tags(info) {
  const t = escapeHtml(info.title);
  const d = escapeHtml(info.description);
  const lines = [
    `<meta name="description" content="${d}" />`,
    `<meta name="robots" content="${info.robots}" />`,
    `<link rel="canonical" href="${escapeHtml(info.url)}" />`,
    `<meta property="og:site_name" content="${BRAND}" />`,
    `<meta property="og:type" content="${info.type}" />`,
    `<meta property="og:title" content="${t}" />`,
    `<meta property="og:description" content="${d}" />`,
    `<meta property="og:url" content="${escapeHtml(info.url)}" />`,
    `<meta property="og:image" content="${escapeHtml(info.image)}" />`,
    '<meta property="og:locale" content="en_US" />',
    '<meta name="twitter:card" content="summary_large_image" />',
    `<meta name="twitter:title" content="${t}" />`,
    `<meta name="twitter:description" content="${d}" />`,
    `<meta name="twitter:image" content="${escapeHtml(info.image)}" />`,
    ...info.jsonLd.map((data) => `<script type="application/ld+json">${safeJson(data)}</script>`),
  ];
  return lines.map((line) => `    ${line}`).join('\n');
}

let template = null;
function indexHtml() {
  if (template === null || !config.production) template = fs.readFileSync(path.join(config.clientDist, 'index.html'), 'utf8');
  return template;
}

export async function renderPage(req, res) {
  const info = await pageInfo(req);
  const html = indexHtml()
    .replace(/<title>[^<]*<\/title>/, `<title>${escapeHtml(info.title)}</title>`)
    .replace('<!-- seo -->', tags(info));
  res.status(info.status).set('Cache-Control', 'no-cache').type('html').send(html);
}

export function robotsTxt(req, res) {
  const site = siteUrl(req);
  res.type('text/plain').send([
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin',
    'Disallow: /api/',
    'Disallow: /login',
    'Disallow: /register',
    'Disallow: /forgot-password',
    'Disallow: /reset-password',
    'Disallow: /subscribe',
    'Disallow: /*/play',
    '',
    `Sitemap: ${site}/sitemap.xml`,
    '',
  ].join('\n'));
}

export async function sitemapXml(req, res) {
  const site = siteUrl(req);
  const movies = await db.all('SELECT id, title, thumbnail, created_at FROM movies ORDER BY id DESC');
  const genres = await db.all('SELECT DISTINCT tag AS genre FROM movies, unnest(genre_tags(genre)) AS tag ORDER BY tag ASC');
  // Posters are listed with their movie, so they can show up in Google Images.
  const url = (loc, lastmod, priority, image) => `  <url><loc>${escapeHtml(loc)}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ''}<priority>${priority}</priority>${image ? `<image:image><image:loc>${escapeHtml(image)}</image:loc></image:image>` : ''}</url>`;
  const day = (value) => (value ? String(value).slice(0, 10) : '');
  res.type('application/xml').set('Cache-Control', 'public, max-age=3600').send([
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">',
    url(`${site}/`, day(movies[0]?.created_at), '1.0', `${site}/og-image.jpg`),
    url(`${site}/genres`, '', '0.6'),
    ...genres.map((g) => url(`${site}/?genre=${encodeURIComponent(g.genre)}`, '', '0.6')),
    ...movies.map((m) => url(`${site}/movies/${m.id}`, day(m.created_at), '0.8', absolute(site, thumbnailUrl(m.thumbnail)))),
    '</urlset>',
    '',
  ].join('\n'));
}
