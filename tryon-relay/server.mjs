import { createServer } from 'node:http';
import { createHash, timingSafeEqual } from 'node:crypto';
import { pathToFileURL } from 'node:url';

// One household, one GPU. Only opaque authenticated ciphertext crosses this relay.
const MiB = 1024 * 1024;
const BINARY = 'application/octet-stream';
const JOB = /^\/v1\/jobs\/([a-f0-9]{32})$/;
const TTL = { queued: 90_000, running: 240_000, done: 900_000 };
const MAX_RESULTS = 5;

function expected(hex) {
  if (!/^[a-f0-9]{64}$/i.test(hex || '')) throw Error('Missing or malformed relay credential hash');
  return Buffer.from(hex, 'hex');
}

function authorized(req, hash) {
  const token = /^Bearer ([A-Za-z0-9_-]{43})$/i.exec(req.headers.authorization || '')?.[1];
  return !!token && timingSafeEqual(hash, createHash('sha256').update(token, 'ascii').digest());
}

function reply(res, status, value) {
  if (res.destroyed || res.writableEnded) return;
  if (value === undefined) return res.writeHead(status).end();
  const binary = Buffer.isBuffer(value);
  const body = binary ? value : Buffer.from(JSON.stringify(value));
  res.writeHead(status, {
    'Content-Type': binary ? BINARY : 'application/json; charset=utf-8',
    'Content-Length': body.length,
  }).end(body);
}

function reject(req, res, status, error) {
  req.resume();
  reply(res, status, { error });
}

// Bound chunked uploads too. Leave the socket writable to return a normal 413.
async function readBody(req, res, size) {
  if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== BINARY) {
    return reject(req, res, 415, 'binary_required');
  }
  if (Number(req.headers['content-length']) > size) return reject(req, res, 413, 'too_large');
  const chunks = [];
  let length = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    length += chunk.length;
    if (length > size) return reject(req, res, 413, 'too_large');
    chunks.push(chunk);
  }
  if (!length) return reject(req, res, 400, 'empty');
  return Buffer.concat(chunks, length);
}

export function createRelay({ env = process.env, now = Date.now, pollMs = 25_000 } = {}) {
  const phone = expected(env.PHONE_SHA256);
  const worker = expected(env.WORKER_SHA256);
  if (timingSafeEqual(phone, worker)) throw Error('Relay credentials must be distinct');
  const origin = env.ALLOWED_ORIGIN || 'https://color.bidezato.com';
  if (new URL(origin).origin !== origin || !/^https?:\/\//.test(origin)) throw Error('Invalid ALLOWED_ORIGIN');

  const results = new Map();
  let active = null;
  let waiting = null;
  let lastPoll = -Infinity;
  let uploading = false;

  function prune() {
    const t = now();
    if (active && active.expires <= t) active = null;
    for (const [id, record] of results) {
      if (record.expires <= t) results.delete(id);
    }
  }

  const online = () => active?.state === 'running' || now() - lastPoll < TTL.queued;
  const find = id => active?.id === id ? active : results.get(id);

  function claim() {
    if (!waiting || active?.state !== 'queued') return;
    const { res, clear } = waiting;
    clear();
    if (res.destroyed || res.writableEnded) return;
    const { id, data } = active;
    active = { id, state: 'running', expires: now() + TTL.running };
    res.setHeader('X-Job-Id', id);
    reply(res, 200, data);
  }

  function poll(res) {
    lastPoll = now();
    // Replace a previous long poll on reconnect without retaining stale sockets.
    if (waiting) waiting.finish();
    const clear = () => {
      clearTimeout(timer);
      if (waiting?.res === res) waiting = null;
    };
    const finish = () => {
      clear();
      reply(res, 204);
    };
    const timer = setTimeout(finish, pollMs);
    res.once('close', clear);
    waiting = { res, clear, finish };
    claim();
  }

  async function handle(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Vary', 'Origin');
    if (req.headers.origin !== undefined) {
      if (req.headers.origin !== origin) return reject(req, res, 403, 'origin');
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
      res.setHeader('Access-Control-Max-Age', '600');
    }
    const { method, url } = req;
    if (method === 'OPTIONS') return reply(res, 204);
    if (url === '/healthz' && method === 'GET') return reply(res, 200, { ok: true });

    const id = JOB.exec(url)?.[1];
    const next = method === 'GET' && url === '/v1/next';
    const pause = method === 'DELETE' && url === '/v1/next';
    const status = method === 'GET' && url === '/v1/status';
    if (!next && !pause && !status && !(id && ['GET', 'POST', 'PUT', 'DELETE'].includes(method))) {
      return reject(req, res, 404, 'missing');
    }
    if (!authorized(req, next || pause || method === 'PUT' ? worker : phone)) return reject(req, res, 401, 'unauthorized');
    prune();
    if (pause) {
      if (waiting) waiting.finish();
      lastPoll = -Infinity;
      if (active?.state === 'queued') active = null;
      return reply(res, 204);
    }
    if (next) return poll(res);
    if (status) return reply(res, 200, { online: online(), busy: !!active || uploading });
    const job = find(id);
    if (method === 'GET') {
      if (!job) return reply(res, 404, { error: 'missing' });
      return reply(res, 200, job.state === 'done' ? job.data : { state: job.state });
    }
    if (method === 'DELETE') {
      if (active?.id === id) active = null;
      results.delete(id);
      return reply(res, 204);
    }
    if (method === 'POST') {
      if (job) {
        req.resume();
        return reply(res, 200, { state: job.state });
      }
      if (active || uploading) return reject(req, res, 409, 'busy');
      if (!online()) return reject(req, res, 503, 'offline');
    } else {
      if (!job) return reject(req, res, 404, 'missing');
      if (job.state === 'done') {
        req.resume();
        return reply(res, 204);
      }
      if (job.state !== 'running' || uploading) return reject(req, res, 409, 'busy');
    }
    // One upload at a time bounds memory even with concurrent authenticated requests.
    uploading = true;
    try {
      const data = await readBody(req, res, (method === 'POST' ? 8 : 6) * MiB);
      if (!data) return;
      prune();
      if (method === 'POST') {
        if (!online()) return reply(res, 503, { error: 'offline' });
        active = { id, state: 'queued', expires: now() + TTL.queued, data };
        claim();
        return reply(res, 200, { state: active.state });
      }
      if (active !== job) return reply(res, 404, { error: 'missing' }); // expired or cancelled during upload
      active = null;
      results.set(id, { state: 'done', expires: now() + TTL.done, data });
      if (results.size > MAX_RESULTS) results.delete(results.keys().next().value);
      return reply(res, 204);
    } finally {
      uploading = false;
    }
  }

  const server = createServer({ requestTimeout: 60_000, headersTimeout: 15_000 }, (req, res) => {
    handle(req, res).catch(() => {
      if (!res.headersSent) reject(req, res, 400, 'bad_request');
      else res.destroy();
    });
  });
  const sweep = setInterval(prune, 10_000);
  sweep.unref();
  server.once('close', () => clearInterval(sweep));
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  createRelay().listen(Number(process.env.PORT || 10000), '0.0.0.0');
}
