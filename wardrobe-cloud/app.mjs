import express from 'express';
import { createHash } from 'node:crypto';

export const MAX_MANIFEST_BYTES = 2 * 1024 * 1024;
export const MAX_BLOB_BYTES = 24 * 1024 * 1024;
export const MAX_WARDROBE_BYTES = 150 * 1024 * 1024;
export const MAX_WARDROBE_BLOBS = 5000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const BLOB_ID = /^[0-9a-f]{64}$/;

function respondError(res, status, code, message, details = {}) {
  return res.status(status).json({ error: { code, message }, ...details });
}

function tokenHash(req) {
  const match = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(req.get('Authorization') || '');
  if (!match) return null;
  const raw = Buffer.from(match[1], 'base64url');
  if (raw.length !== 32 || raw.toString('base64url') !== match[1]) return null;
  // Hash the wire token string, not its base64url-decoded bytes.
  return createHash('sha256').update(match[1], 'utf8').digest('hex');
}

function limiter({ limit, windowMs, now, maxKeys = 10000 }) {
  const windows = new Map();
  let nextSweep = 0;
  return (req, res, next) => {
    const time = now();
    if (time >= nextSweep) {
      for (const [key, value] of windows) if (time >= value.ends) windows.delete(key);
      nextSweep = time + Math.min(windowMs, 60000);
    }
    const key = req.ip || req.socket.remoteAddress || 'unknown';
    let window = windows.get(key);
    if (!window || time >= window.ends) {
      if (!window && windows.size >= maxKeys) {
        res.set('Retry-After', '60');
        return respondError(res, 503, 'BUSY', '同步服務忙碌中，請稍後重試。');
      }
      window = { count: 0, ends: time + windowMs };
      windows.set(key, window);
    }
    window.count += 1;
    if (window.count > limit) {
      res.set('Retry-After', String(Math.max(1, Math.ceil((window.ends - time) / 1000))));
      return respondError(res, 429, 'RATE_LIMITED', '操作較頻繁，請稍後重試。');
    }
    next();
  };
}

/** A store is injected only for tests. Production always supplies PostgresStore. */
export function createApp({
  store,
  allowedOrigins = ['https://color.bidezato.com'],
  trustProxy = false,
  now = Date.now,
  rateLimit = 1200,
  rateWindowMs = 5 * 60 * 1000,
  createLimit = 10,
  createWindowMs = 60 * 60 * 1000,
} = {}) {
  if (!store) throw new Error('A persistent store is required');
  const origins = new Set(allowedOrigins);
  const app = express();
  app.disable('x-powered-by');
  app.disable('etag');
  app.set('trust proxy', trustProxy);
  app.use((req, res, next) => {
    res.set({
      'Cache-Control': 'no-store, private',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
      'Vary': 'Origin',
    });
    const origin = req.get('Origin');
    if (origin && !origins.has(origin)) return respondError(res, 403, 'ORIGIN_NOT_ALLOWED', '這個網站無法使用同步服務。');
    if (origin) {
      res.set('Access-Control-Allow-Origin', origin);
      res.set('Access-Control-Expose-Headers', 'ETag, X-Wardrobe-Revision, Retry-After');
    }
    if (req.method === 'OPTIONS') {
      res.set({
        'Access-Control-Allow-Methods': 'GET, HEAD, POST, PUT, OPTIONS',
        'Access-Control-Allow-Headers': 'Authorization, Content-Type, If-None-Match',
        'Access-Control-Max-Age': '600',
      });
      return res.sendStatus(204);
    }
    next();
  });

  app.get('/healthz', async (_req, res) => {
    try { await store.health(); res.json({ ok: true }); }
    catch { respondError(res, 503, 'UNAVAILABLE', '同步服務暫時無法使用。'); }
  });

  app.use('/v1', limiter({ limit: rateLimit, windowMs: rateWindowMs, now }));
  app.post('/v1/wardrobes', limiter({ limit: createLimit, windowMs: createWindowMs, now }), async (req, res) => {
    const hash = tokenHash(req);
    if (!hash) return respondError(res, 401, 'UNAUTHORIZED', '同步碼無效或無法存取這個衣櫥。');
    const result = await store.createWardrobe(hash);
    res.status(result.created ? 201 : 200).json({ id: result.id, revision: result.revision });
  });

  app.use('/v1/wardrobes/:id', async (req, res, next) => {
    const hash = tokenHash(req);
    if (!hash || !UUID.test(req.params.id) || !await store.isAuthorized(req.params.id, hash)) {
      return respondError(res, 401, 'UNAUTHORIZED', '同步碼無效或無法存取這個衣櫥。');
    }
    req.wardrobeId = req.params.id;
    next();
  });

  app.get('/v1/wardrobes/:id', async (req, res) => {
    const row = await store.getManifest(req.wardrobeId);
    const etag = `"${row.revision}"`;
    res.set({ ETag: etag, 'X-Wardrobe-Revision': String(row.revision) });
    if (req.get('If-None-Match') === etag) return res.status(304).end();
    res.json({ revision: row.revision, manifest: row.manifest?.toString('base64') ?? null, updatedAt: row.updatedAt });
  });

  const jsonBody = express.json({ limit: 3 * 1024 * 1024, inflate: false, strict: true });
  app.put('/v1/wardrobes/:id', (req, res, next) => {
    if (!req.is('application/json')) return respondError(res, 415, 'UNSUPPORTED_MEDIA_TYPE', '請傳送 JSON 同步資料。');
    next();
  }, jsonBody, async (req, res) => {
    const body = req.body;
    if (!body || Array.isArray(body) || Object.keys(body).some(key => !['expectedRevision', 'manifest'].includes(key)) ||
      !Number.isSafeInteger(body.expectedRevision) || body.expectedRevision < 0 ||
      typeof body.manifest !== 'string' || body.manifest.length > Math.ceil(MAX_MANIFEST_BYTES / 3) * 4 ||
      body.manifest.length % 4 !== 0 || /[^A-Za-z0-9+/=]/.test(body.manifest)) {
      return respondError(res, 400, 'INVALID_MANIFEST', '同步資料格式不正確。');
    }
    const bytes = Buffer.from(body.manifest, 'base64');
    if (bytes.length < 29 || bytes.length > MAX_MANIFEST_BYTES || bytes.toString('base64') !== body.manifest) {
      return respondError(res, 400, 'INVALID_MANIFEST', '同步資料格式不正確。');
    }
    const result = await store.putManifest(req.wardrobeId, body.expectedRevision, bytes);
    res.set({ ETag: `"${result.revision}"`, 'X-Wardrobe-Revision': String(result.revision) }).json(result);
  });

  app.use('/v1/wardrobes/:id/blobs/:blobId', (req, res, next) => {
    if (!BLOB_ID.test(req.params.blobId)) return respondError(res, 400, 'INVALID_BLOB_ID', '照片識別碼不正確。');
    next();
  });
  app.head('/v1/wardrobes/:id/blobs/:blobId', async (req, res) => {
    const blob = await store.getBlob(req.wardrobeId, req.params.blobId, { metadataOnly: true });
    if (!blob) return res.status(404).end();
    res.set({ 'Content-Type': 'application/octet-stream', 'Content-Length': String(blob.size) }).status(200).end();
  });
  app.get('/v1/wardrobes/:id/blobs/:blobId', async (req, res) => {
    const blob = await store.getBlob(req.wardrobeId, req.params.blobId);
    if (!blob) return respondError(res, 404, 'BLOB_NOT_FOUND', '這張雲端照片尚未上傳完成。');
    res.type('application/octet-stream').send(blob.bytes);
  });
  let activeUploads = 0;
  app.put('/v1/wardrobes/:id/blobs/:blobId', (req, res, next) => {
    if (!req.is('application/octet-stream')) return respondError(res, 415, 'UNSUPPORTED_MEDIA_TYPE', '請傳送加密照片檔案。');
    if (activeUploads >= 4) {
      res.set('Retry-After', '3');
      return respondError(res, 503, 'BUSY', '照片正在上傳，請稍後重試。');
    }
    activeUploads += 1;
    let released = false;
    const release = () => { if (!released) { released = true; activeUploads -= 1; } };
    res.once('finish', release);
    res.once('close', release);
    next();
  }, express.raw({ type: 'application/octet-stream', limit: MAX_BLOB_BYTES, inflate: false }), async (req, res) => {
    if (!Buffer.isBuffer(req.body) || req.body.length < 29 || req.body.length > MAX_BLOB_BYTES) {
      return respondError(res, 400, 'INVALID_BLOB', '加密照片格式不正確。');
    }
    const result = await store.putBlob(req.wardrobeId, req.params.blobId, req.body);
    res.status(result.created ? 201 : 200).json(result);
  });

  app.use((_req, res) => respondError(res, 404, 'NOT_FOUND', '找不到這個同步功能。'));
  app.use((error, _req, res, next) => {
    if (res.headersSent) return next(error);
    if (error.code === 'CONFLICT') return respondError(res, 409, 'CONFLICT', '另一台裝置已更新衣櫥，請先取得最新資料。', { revision: error.revision });
    if (error.code === 'QUOTA_EXCEEDED') return respondError(res, 413, 'QUOTA_EXCEEDED', '這個雲端衣櫥的照片容量已滿。');
    if (error.code === 'SERVICE_CAPACITY') return respondError(res, 503, 'SERVICE_CAPACITY', '雲端衣櫥名額已滿，請使用同步碼連接已建立的衣櫥。');
    if (error.type === 'entity.too.large') return respondError(res, 413, 'PAYLOAD_TOO_LARGE', '同步資料超過大小限制。');
    if (error.type === 'encoding.unsupported' || error.status === 415) return respondError(res, 415, 'UNSUPPORTED_ENCODING', '不支援這個傳輸格式。');
    if (error.type === 'entity.parse.failed' || error.type === 'request.size.invalid' || error.type === 'request.aborted') return respondError(res, 400, 'INVALID_BODY', '同步資料格式不正確。');
    // Do not log request headers, bodies, connection strings, or error objects.
    console.error('Cloud request failed.');
    respondError(res, 503, 'UNAVAILABLE', '同步服務暫時無法使用，資料仍保留在裝置內。');
  });
  return app;
}
