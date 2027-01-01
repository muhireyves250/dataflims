import fs from 'node:fs';
import path from 'node:path';
import { initDb, setMeta, syncIdCounters, upsertRows } from './db.js';

const dumpPath = process.argv[2] || path.resolve('data', 'mysql-export.json');

function asText(value) {
  if (value == null) return null;
  return value;
}

async function insertRows(table, rows) {
  if (!rows?.length) return 0;
  await upsertRows(table, rows.map((row) => Object.fromEntries(Object.entries(row).map(([k, v]) => [k, asText(v)]))));
  return rows.length;
}

await initDb();
const dump = JSON.parse(fs.readFileSync(dumpPath, 'utf8'));
for (const [table, rows] of Object.entries(dump.tables || dump)) {
  if (!Array.isArray(rows)) continue;
  const count = await insertRows(table, rows);
  console.log(`Imported ${count} rows into ${table}`);
}
await syncIdCounters();
await setMeta('json_imported_at', new Date().toISOString());
console.log('JSON import finished');
process.exit(0);
