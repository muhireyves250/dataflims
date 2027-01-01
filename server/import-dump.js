// One-time move of the old live site's phpMyAdmin dump into Neon:
//   npm run import:dump -- /path/to/dataflims.sql
// Refuses to run if the database already has users or movies, so it can't overwrite live data.
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { config } from './config.js';
import { db, createSchema, ensureDefaultAdmin, syncIdCounters, upsertRows } from './db.js';
import { hashPassword } from './helpers.js';

const TABLES = ['admins', 'users', 'movies', 'movie_parts', 'user_movie_plays', 'payment_requests'];
const LEFT_OUT_USER = 'migrator_bot_01@'; // Start of its email. Scraping account; its password is in the repo history.

// Reads `INSERT INTO `table` (cols) VALUES (...), (...);` statements, honouring quotes and backslash escapes.
function parseDump(sql) {
  const out = Object.fromEntries(TABLES.map((t) => [t, []]));
  const head = /INSERT INTO `(\w+)` \(([^)]*)\) VALUES\s*/g;
  const escapes = { n: '\n', r: '\r', t: '\t', 0: '\0' };
  for (let m = head.exec(sql); m; m = head.exec(sql)) {
    const cols = m[2].split(',').map((c) => c.trim().replace(/`/g, ''));
    let i = head.lastIndex;
    while (sql[i] === '(') {
      i += 1;
      const values = [];
      for (;;) {
        while (sql[i] === ' ') i += 1;
        if (sql[i] === "'") {
          let text = '';
          i += 1;
          while (sql[i] !== "'" || sql[i + 1] === "'") {
            if (sql[i] === '\\') { i += 1; text += escapes[sql[i]] ?? sql[i]; } else if (sql[i] === "'") { i += 1; text += "'"; } else text += sql[i];
            i += 1;
          }
          i += 1;
          values.push(text);
        } else {
          const end = sql.slice(i).search(/[,)]/) + i;
          const raw = sql.slice(i, end).trim();
          values.push(raw === 'NULL' ? null : Number(raw));
          i = end;
        }
        if (sql[i] === ',') i += 1;
        else break;
      }
      i += 1; // closing bracket
      if (out[m[1]]) out[m[1]].push(Object.fromEntries(cols.map((c, n) => [c, values[n]])));
      while (sql[i] === ',' || sql[i] === '\n' || sql[i] === ' ' || sql[i] === '\r') i += 1;
    }
    head.lastIndex = i;
  }
  return out;
}

const isVideoFile = (link) => /drive\.google\.com\/file\/d\//.test(link || '');

function clean(data) {
  const notes = [];
  const utcNow = new Date().toISOString().replace('T', ' ').slice(0, 19);

  // Emails are compared in lower case at sign-in; MySQL ignored case but Postgres doesn't.
  const users = data.users.filter((u) => !String(u.email).startsWith(LEFT_OUT_USER));
  notes.push(`Left out ${data.users.length - users.length} scraping account(s)`);
  let lowered = 0;
  const names = new Set();
  let renamed = 0;
  for (const u of users) {
    const email = u.email.trim().toLowerCase();
    if (email !== u.email) lowered += 1;
    u.email = email;
    // MySQL allowed two people the same display name; here usernames are unique.
    if (names.has(u.username)) {
      u.username = `${u.username}_${u.id}`;
      renamed += 1;
    }
    names.add(u.username);
  }
  notes.push(`Lower-cased ${lowered} email(s), renamed ${renamed} duplicate username(s)`);

  // A few movies have the video and download links the wrong way round.
  let swapped = 0;
  for (const m of data.movies) {
    if (!isVideoFile(m.embed_link) && isVideoFile(m.download_link)) {
      [m.embed_link, m.download_link] = [m.download_link, m.embed_link];
      swapped += 1;
    }
  }
  notes.push(`Swapped video/download links on ${swapped} movie(s)`);

  // One waiting payment per client: keep the newest, the older ones become closed.
  const newestPending = new Map();
  for (const p of data.payment_requests) {
    if (p.status === 'pending' && p.id > (newestPending.get(p.user_id) ?? 0)) newestPending.set(p.user_id, p.id);
  }
  let closed = 0;
  for (const p of data.payment_requests) {
    if (p.status === 'pending' && newestPending.get(p.user_id) !== p.id) {
      p.status = 'closed';
      p.handled_at = utcNow;
      closed += 1;
    }
  }
  notes.push(`Closed ${closed} duplicate waiting request(s); ${newestPending.size} remain waiting`);
  return { ...data, users, notes };
}

// Payment numbers saved on the local Settings page. Free mode is deliberately not copied.
function localPaymentMethods() {
  try {
    const row = new DatabaseSync(config.dbPath, { readOnly: true }).prepare("SELECT value FROM meta WHERE key = 'payment_methods'").get();
    return row?.value ?? null;
  } catch {
    return null;
  }
}

async function main() {
  const file = process.argv[2];
  if (!file || !fs.existsSync(file)) throw new Error('Give the path to the .sql file: npm run import:dump -- /path/to/dataflims.sql');
  await createSchema();
  const { c: existing } = await db.get('SELECT (SELECT COUNT(*) FROM users) + (SELECT COUNT(*) FROM movies) AS c');
  if (existing > 0) throw new Error(`The database already has ${existing} users/movies. Nothing was changed.`);

  const data = clean(parseDump(fs.readFileSync(file, 'utf8')));
  const methods = localPaymentMethods();
  await db.transaction(async (tx) => {
    await tx.run('DELETE FROM admins'); // Only ever an auto-created admin at this point.
    for (const table of TABLES) await upsertRows(table, data[table], tx);
    await syncIdCounters(tx);
    if (methods) await tx.run("INSERT INTO meta (key, value) VALUES ('payment_methods', ?)", methods);
    // Keep the admin from .env able to sign in alongside the imported one.
    const { username, password } = config.defaultAdmin;
    if (password && !data.admins.some((a) => a.username === username)) {
      await tx.run('INSERT INTO admins (username, password) VALUES (?, ?)', username, hashPassword(password));
    }
  });
  await ensureDefaultAdmin();

  data.notes.forEach((n) => console.log(`- ${n}`));
  for (const table of TABLES) {
    const { c } = await db.get(`SELECT COUNT(*) AS c FROM ${table}`);
    console.log(`${table}: file ${data[table].length}, database ${c}${table !== 'admins' && c !== data[table].length ? '  <-- MISMATCH' : ''}`);
  }
}

main()
  .then(() => db.close())
  .catch((err) => {
    console.error('Import failed, nothing was saved:', err.message);
    process.exit(1);
  });
