import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

// Load .env by itself, so `npm run dev` works without exporting anything first. Real environment variables win.
try {
  process.loadEnvFile(path.join(rootDir, '.env'));
} catch {
  // No .env file: everything comes from the real environment, as on a hosting service.
}

export const config = {
  // Railway sets its own variables, so this is also true there when NODE_ENV was forgotten.
  production: process.env.NODE_ENV === 'production' || Boolean(process.env.RAILWAY_ENVIRONMENT_NAME || process.env.RAILWAY_ENVIRONMENT),
  port: Number(process.env.PORT || 4000),
  appName: 'Dataflims',
  rootDir,
  sessionSecret: process.env.SESSION_SECRET || randomBytes(32).toString('hex'),
  subscriptionPriceMonthly: 3000,
  subscriptionPriceWeekly: 1000,
  whatsappNumber: '250793557670',
  whatsappDisplay: '0793 557 670',
  // MTN MoMo number clients pay to. The Subscribe page shows *182*1*1*<number>*<price># and dials it.
  momoNumber: (process.env.MOMO_NUMBER || '0793557670').replace(/\D/g, ''),
  // Name MoMo shows when paying, so clients can check they are paying the right person.
  momoName: process.env.MOMO_NAME || '',
  // Footer contact and social links. Leave a value empty to hide it.
  contactEmail: process.env.CONTACT_EMAIL || '',
  social: {
    youtube: process.env.SOCIAL_YOUTUBE || '',
    instagram: process.env.SOCIAL_INSTAGRAM || '',
    tiktok: process.env.SOCIAL_TIKTOK || '',
    facebook: process.env.SOCIAL_FACEBOOK || '',
  },
  // New uploads. On Railway point UPLOAD_DIR at a volume, or they vanish on every deploy.
  uploadDir: process.env.UPLOAD_DIR || path.join(rootDir, 'uploads'),
  // Posters that ship with the code.
  bundledUploads: path.join(rootDir, 'uploads'),
  // Neon Postgres connection string.
  databaseUrl: process.env.DATABASE_URL || '',
  // Without a database the site only shows the movies saved in this file (written by `npm run export:movies`).
  staticMode: !process.env.DATABASE_URL,
  staticMovies: path.join(__dirname, 'movies.json'),
  // The old SQLite file, only read by `npm run migrate:neon`.
  dbPath: path.join(rootDir, 'data', 'dataflims.sqlite'),
  clientDist: path.join(rootDir, 'client', 'dist'),
  mysql: {
    host: process.env.MYSQL_HOST || 'localhost',
    user: process.env.MYSQL_USER || '',
    password: process.env.MYSQL_PASSWORD || '',
    database: process.env.MYSQL_DATABASE || 'dataflims',
    port: Number(process.env.MYSQL_PORT || 3306),
  },
  // Public address of the site, used in links inside emails (e.g. https://dataflims.rw).
  appUrl: (process.env.APP_URL || '').replace(/\/+$/, ''),
  email: {
    // Resend (https://resend.com). Without a key, emails go to uploads/email_log.txt.
    resendApiKey: process.env.RESEND_API_KEY || '',
    from: process.env.EMAIL_FROM || 'Dataflims <onboarding@resend.dev>',
  },
  // Optional: lets the server find a movie's trailer on YouTube automatically.
  youtubeApiKey: process.env.YOUTUBE_API_KEY || '',
  // Cloudflare R2, where uploaded videos are kept (see server/r2.js).
  r2: {
    accountId: process.env.R2_ACCOUNT_ID || '',
    accessKeyId: process.env.R2_ACCESS_KEY_ID || '',
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY || '',
    bucket: process.env.R2_BUCKET || '',
    // Only for a bucket with its own address, such as one in the EU jurisdiction.
    endpoint: (process.env.R2_ENDPOINT || '').replace(/\/+$/, ''),
  },
  google: {
    clientId: process.env.GOOGLE_CLIENT_ID || '',
    clientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
    // Optional: set when the public URL differs from the request host (e.g. behind a proxy).
    redirectUri: process.env.GOOGLE_REDIRECT_URI || '',
  },
  defaultAdmin: {
    username: process.env.ADMIN_USERNAME || 'admin',
    password: process.env.ADMIN_PASSWORD || '',
  },
};
