import mysql from 'mysql2/promise';
import { config } from './config.js';
import { initDb, setMeta, syncIdCounters, upsertRows } from './db.js';

const TABLES = [
  'admins',
  'users',
  'movies',
  'movie_parts',
  'user_movie_plays',
  'payment_requests',
  'password_resets',
];

function asText(value) {
  if (value == null) return null;
  if (value instanceof Date) {
    const pad = (n) => String(n).padStart(2, '0');
    return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())} ${pad(value.getHours())}:${pad(value.getMinutes())}:${pad(value.getSeconds())}`;
  }
  return value;
}

async function insertRows(table, rows) {
  if (!rows?.length) return 0;
  await upsertRows(table, rows.map((row) => Object.fromEntries(Object.entries(row).map(([k, v]) => [k, asText(v)]))));
  return rows.length;
}

export async function importFromMysql() {
  await initDb();
  const conn = await mysql.createConnection({
    host: config.mysql.host,
    user: config.mysql.user,
    password: config.mysql.password,
    database: config.mysql.database,
    port: config.mysql.port,
    connectTimeout: 8000,
  });

  try {
    for (const table of TABLES) {
      try {
        const [rows] = await conn.query(`SELECT * FROM \`${table}\``);
        const count = await insertRows(table, rows);
        console.log(`Imported ${count} rows into ${table}`);
      } catch (err) {
        console.warn(`Skipped ${table}: ${err.message}`);
      }
    }
    await syncIdCounters();
    await setMeta('mysql_imported_at', new Date().toISOString());
  } finally {
    await conn.end();
  }
}

if (process.argv[1] && process.argv[1].includes('import-mysql')) {
  importFromMysql()
    .then(() => {
      console.log('MySQL import finished');
      process.exit(0);
    })
    .catch((err) => {
      console.error('MySQL import failed:', err.message);
      process.exit(1);
    });
}
