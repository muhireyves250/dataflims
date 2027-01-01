// Saves the movies, episodes and VJs from the local database into server/movies.json, which the site
// shows when it runs without a database. Usage: npm run export:movies
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import { db, STATIC_TABLES } from './db.js';

const saved = {};
for (const table of STATIC_TABLES) saved[table] = await db.all(`SELECT * FROM ${table} ORDER BY id`);

// The file is public with the code, so links that only VIP members may use stay out of it.
let hidden = 0;
for (const row of [...saved.movies, ...saved.movie_parts]) {
  if (row.quality_links?.hd) { delete row.quality_links.hd; hidden += 1; }
  if (row.download_link) { row.download_link = null; hidden += 1; }
}
fs.writeFileSync(config.staticMovies, `${JSON.stringify(saved, null, 1)}\n`);

// Pictures added in Admin live in the database; the site without one reads them from uploads/.
const used = new Set([...saved.movies.map((m) => m.thumbnail), ...saved.translators.map((t) => t.photo)]);
for (const file of await db.all('SELECT name, data FROM uploaded_files')) {
  if (used.has(file.name)) fs.writeFileSync(path.join(config.bundledUploads, path.basename(file.name)), file.data);
}

console.log(`Saved ${saved.movies.length} movies, ${saved.movie_parts.length} episodes and ${saved.translators.length} VJs to server/movies.json.`);
if (hidden) console.log(`${hidden} VIP links (HD and downloads) were left out, because the file is public.`);
await db.close();
