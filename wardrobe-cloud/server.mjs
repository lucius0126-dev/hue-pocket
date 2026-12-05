import { Pool } from 'pg';
import { createApp } from './app.mjs';
import { PostgresStore } from './postgres-store.mjs';

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is required. No temporary storage will be used.');
  process.exit(1);
}
const origins = (process.env.ALLOWED_ORIGINS || 'https://color.bidezato.com').split(',').map(value => value.trim()).filter(Boolean);
if (!origins.length || origins.some(value => {
  try { const url = new URL(value); return url.origin !== value || !['https:', 'http:'].includes(url.protocol); }
  catch { return true; }
})) {
  console.error('ALLOWED_ORIGINS must contain exact HTTP(S) origins.');
  process.exit(1);
}
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 5,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
  statement_timeout: 15000,
});
pool.on('error', () => console.error('Database connection interrupted.'));
const maxWardrobes = Number(process.env.MAX_WARDROBES || 4);
if (!Number.isInteger(maxWardrobes) || maxWardrobes < 1 || maxWardrobes > 100) {
  console.error('MAX_WARDROBES must be an integer from 1 to 100.');
  await pool.end();
  process.exit(1);
}
const store = new PostgresStore(pool, { maxWardrobes });
try { await store.initialize(); }
catch { console.error('Database initialization failed. Check database availability and credentials.'); await pool.end(); process.exit(1); }
const port = Number(process.env.PORT || 10000);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error('PORT must be a valid TCP port.');
  await pool.end();
  process.exit(1);
}
// Render forwards requests through a single trusted reverse proxy. Override
// explicitly when running elsewhere; never trust every X-Forwarded-For hop.
const trustProxy = process.env.TRUST_PROXY === '1' || process.env.RENDER === 'true' ? 1 : false;
const app = createApp({ store, allowedOrigins: origins, trustProxy });
const server = app.listen(port, '0.0.0.0', () => console.log(`Wardrobe cloud listening on port ${port}.`));
server.requestTimeout = 90000;
server.headersTimeout = 15000;
let shuttingDown = false;
function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  const deadline = setTimeout(() => process.exit(1), 10000);
  deadline.unref();
  server.close(async () => { await pool.end(); clearTimeout(deadline); });
  server.closeIdleConnections();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
