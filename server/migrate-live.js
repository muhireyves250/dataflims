import fs from 'node:fs';
import path from 'node:path';
import { db, initDb, setMeta, syncIdCounters } from './db.js';
import { hashPassword } from './helpers.js';

// Address of the old site to copy from, e.g. https://example.com
const BASE_URL = (process.env.OLD_SITE_URL || '').replace(/\/+$/, '');
if (!BASE_URL) {
  console.error('Set OLD_SITE_URL to the address of the old site first.');
  process.exit(1);
}
const UPLOAD_DIR = path.resolve('uploads');

async function getAuthCookie() {
  const { MIGRATION_LOGIN_EMAIL: email, MIGRATION_LOGIN_PASSWORD: password } = process.env;
  if (!email || !password) throw new Error('Set MIGRATION_LOGIN_EMAIL and MIGRATION_LOGIN_PASSWORD first.');
  const getRes = await fetch(`${BASE_URL}/login.php`);
  const sessId = getRes.headers.get('set-cookie').split(';')[0];
  const html = await getRes.text();
  const csrf = html.match(/name="csrf_token" value="([^"]+)"/)?.[1] || '';

  const params = new URLSearchParams({
    csrf_token: csrf,
    email,
    password,
  });

  const loginRes = await fetch(`${BASE_URL}/login.php`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Cookie: sessId,
    },
    body: params.toString(),
    redirect: 'manual',
  });

  const newCookie = loginRes.headers.get('set-cookie');
  return (newCookie || sessId).split(';')[0];
}

async function fetchAllMoviesFromSite() {
  const movies = [];
  let offset = 0;
  while (true) {
    const res = await fetch(`${BASE_URL}/load_more_movies.php?offset=${offset}&limit=50`);
    const data = await res.json();
    if (!data.success || !data.movies?.length) break;
    movies.push(...data.movies);
    offset += data.movies.length;
    if (offset >= data.total) break;
  }
  return movies;
}

function parseParts(html) {
  const parts = [];
  const re = /href=["'][^"']*play\.php\?id=\d+&(?:amp;)?part_id=(\d+)[^"']*["'][^>]*>([^<]+)<\/a>/g;
  let m;
  while ((m = re.exec(html)) !== null) {
    parts.push({
      id: Number(m[1]),
      label: m[2].trim(),
    });
  }
  return parts;
}

function parseDescription(html) {
  const m = html.match(/<p class="mt-4 text-gray-200 text-sm sm:text-base">([\s\S]*?)<\/p>/);
  if (!m) return '';
  return m[1].replace(/<br\s*\/?>/gi, '\n').trim();
}

function parseIframe(html) {
  const m = html.match(/<iframe[^>]+src="([^"]+)"/i);
  return m ? m[1].trim() : '';
}

async function scrapeMovieDetails(cookie, movieId, knownParts = []) {
  // 1. Fetch movie.php
  const pageRes = await fetch(`${BASE_URL}/movies/movie.php?id=${movieId}`);
  const pageHtml = await pageRes.text();
  const description = parseDescription(pageHtml);
  const parts = parseParts(pageHtml);

  // 2. Fetch main play.php for main embed_link
  let mainEmbed = '';
  try {
    const playRes = await fetch(`${BASE_URL}/movies/play.php?id=${movieId}`, {
      headers: { Cookie: cookie },
    });
    const playHtml = await playRes.text();
    mainEmbed = parseIframe(playHtml);
  } catch (err) {
    console.warn(`Failed to fetch play for movie ${movieId}:`, err.message);
  }

  // 3. For each part, fetch part embed_link
  const enrichedParts = [];
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    let partEmbed = '';
    try {
      const partRes = await fetch(`${BASE_URL}/movies/play.php?id=${movieId}&part_id=${part.id}`, {
        headers: { Cookie: cookie },
      });
      const partHtml = await partRes.text();
      partEmbed = parseIframe(partHtml);
    } catch (err) {
      console.warn(`Failed to fetch part ${part.id} for movie ${movieId}:`, err.message);
    }
    enrichedParts.push({
      id: part.id,
      movie_id: movieId,
      label: part.label,
      embed_link: partEmbed || mainEmbed,
      sort_order: i + 1,
    });
  }

  return { description, mainEmbed, parts: enrichedParts };
}

async function runMigration() {
  await initDb();
  console.log('--- Starting Migration from Live Site ---');
  const cookie = await getAuthCookie();
  console.log('Obtained auth cookie:', cookie);

  console.log('Fetching movie list...');
  const movies = await fetchAllMoviesFromSite();
  console.log(`Found ${movies.length} movies to migrate.`);

  const insertMovie = (...values) => db.run(`
    INSERT INTO movies (id, title, description, genre, year, thumbnail, embed_link, download_link)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title, description = EXCLUDED.description, genre = EXCLUDED.genre,
      year = EXCLUDED.year, thumbnail = EXCLUDED.thumbnail, embed_link = EXCLUDED.embed_link, download_link = EXCLUDED.download_link
  `, ...values);

  const insertPart = (...values) => db.run(`
    INSERT INTO movie_parts (id, movie_id, label, embed_link, sort_order)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT (id) DO UPDATE SET movie_id = EXCLUDED.movie_id, label = EXCLUDED.label,
      embed_link = EXCLUDED.embed_link, sort_order = EXCLUDED.sort_order
  `, ...values);

  let count = 0;
  for (const m of movies) {
    count++;
    let thumb = m.thumbnail || '';
    if (thumb.startsWith('/uploads/')) thumb = thumb.replace('/uploads/', '');
    else if (thumb.startsWith('uploads/')) thumb = thumb.replace('uploads/', '');

    // Check if thumbnail exists locally, if not download it
    if (thumb && !fs.existsSync(path.join(UPLOAD_DIR, thumb))) {
      try {
        const tRes = await fetch(`${BASE_URL}/uploads/${thumb}`);
        if (tRes.ok) {
          const buffer = Buffer.from(await tRes.arrayBuffer());
          fs.writeFileSync(path.join(UPLOAD_DIR, thumb), buffer);
          console.log(`Downloaded missing thumbnail: ${thumb}`);
        }
      } catch (e) {
        console.warn(`Could not download thumbnail ${thumb}:`, e.message);
      }
    }

    process.stdout.write(`[${count}/${movies.length}] Migrating movie #${m.id}: "${m.title}"... `);
    const details = await scrapeMovieDetails(cookie, m.id);

    const desc = m.description || details.description || '';
    const embed = details.mainEmbed || m.download_link || '';

    await insertMovie(
      m.id,
      m.title,
      desc,
      m.genre || 'Action',
      Number(m.year) || 2024,
      thumb,
      embed,
      m.download_link || ''
    );

    for (const p of details.parts) {
      await insertPart(p.id, p.movie_id, p.label, p.embed_link, p.sort_order);
    }

    console.log(`Done (${details.parts.length} parts)`);
  }

  // 4. Import users from email_log.txt
  console.log('Importing users from email_log.txt...');
  if (fs.existsSync('uploads/email_log.txt')) {
    const text = fs.readFileSync('uploads/email_log.txt', 'utf8');
    const entries = text.split(/(?=\[\d{4}-\d{2}-\d{2})/);
    const users = new Map();
    for (const entry of entries) {
      const mEmail = entry.match(/To:\s*([^\r\n]+)/);
      const mUser = entry.match(/Hello\s+([^,\r\n]+),/);
      if (mEmail && mUser) {
        const email = mEmail[1].trim().toLowerCase();
        const username = mUser[1].trim();
        if (!users.has(email)) {
          users.set(email, username);
        }
      }
    }

    const migrationPassword = process.env.MIGRATED_USER_PASSWORD;
    if (!migrationPassword) {
      throw new Error('Set MIGRATED_USER_PASSWORD before importing legacy users.');
    }
    const defaultPasswordHash = hashPassword(migrationPassword);
    const insertUser = (...values) => db.run(`
      INSERT INTO users (username, email, phone, password, subscription_status)
      VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING
    `, ...values);

    let uCount = 0;
    for (const [email, username] of users.entries()) {
      try {
        await insertUser(username, email, null, defaultPasswordHash, 'active');
        uCount++;
      } catch (err) {
        // Ignored if duplicate username/email
      }
    }
    console.log(`Imported ${uCount} users into users table.`);
  }

  // Export dump to data/mysql-export.json
  const tables = ['admins', 'users', 'movies', 'movie_parts', 'user_movie_plays', 'payment_requests', 'password_resets'];
  const dump = { tables: {} };
  for (const t of tables) {
    try {
      dump.tables[t] = await db.all(`SELECT * FROM ${t}`);
    } catch {
      dump.tables[t] = [];
    }
  }
  fs.mkdirSync('data', { recursive: true });
  fs.writeFileSync(path.resolve('data', 'mysql-export.json'), JSON.stringify(dump, null, 2));
  console.log('Saved backup data to data/mysql-export.json');

  await syncIdCounters();
  await setMeta('migration_completed_at', new Date().toISOString());
  console.log('--- Migration Complete! ---');
}

runMigration().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
