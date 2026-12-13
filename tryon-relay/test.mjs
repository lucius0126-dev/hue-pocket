import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { createRelay } from './server.mjs';

const phone = randomBytes(32).toString('base64url');
const worker = randomBytes(32).toString('base64url');
const hash = token => createHash('sha256').update(token, 'ascii').digest('hex');
const env = { PHONE_SHA256: hash(phone), WORKER_SHA256: hash(worker) };
const mime = 'application/octet-stream';
const origin = 'https://color.bidezato.com';
const key = n => n.toString(16).padStart(32, '0');
const path = n => '/v1/jobs/' + key(n);
const packet = randomBytes(129);
const answer = randomBytes(513);

test('only the worker can pause intake and resume by polling', async t => {
  const f = await fixture(t);
  await f.next();
  assert.equal((await f.call('/v1/next',phone,'DELETE')).status,401);
  assert.equal((await f.status()).online,true);
  assert.equal((await f.call('/v1/next',worker,'DELETE')).status,204);
  assert.equal((await f.status()).online,false);
  assert.equal((await f.submit(1)).status,503);
  await f.next();
  assert.equal((await f.status()).online,true);
});

async function fixture(t, pollMs = 12) {
  let clock = 0;
  const server = createRelay({ env, now: () => clock, pollMs });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    server.closeAllConnections();
    server.close();
    await once(server, 'close');
  });
  async function call(url, token = phone, method = 'GET', body, headers = {}) {
    const response = await fetch('http://127.0.0.1:' + server.address().port + url, {
      method, body, duplex: 'half',
      headers: {
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
        ...(body ? { 'Content-Type': mime } : {}),
        ...headers,
      },
    });
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
    return response;
  }
  return {
    call, advance: ms => { clock += ms; },
    status: async () => (await call('/v1/status')).json(),
    next: () => call('/v1/next', worker),
    get: n => call(path(n)),
    submit: (n, data = packet) => call(path(n), phone, 'POST', data),
    put: (n, data = answer) => call(path(n), worker, 'PUT', data),
    del: n => call(path(n), phone, 'DELETE'),
  };
}

test('fails closed on missing, invalid or shared hashes', () => {
  assert.throws(() => createRelay({ env: {} }));
  assert.throws(() => createRelay({ env: { ...env, WORKER_SHA256: 'xyz' } }));
  assert.throws(() => createRelay({ env: { ...env, WORKER_SHA256: env.PHONE_SHA256 } }));
  assert.throws(() => createRelay({ env: { ...env, ALLOWED_ORIGIN: '*' } }));
});

test('origin, preflight, roles and job paths', async t => {
  const { call } = await fixture(t);
  assert.deepEqual(await (await call('/healthz', null)).json(), { ok: true });
  const preflight = await call(path(0), null, 'OPTIONS', undefined, { Origin: origin });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('Access-Control-Allow-Origin'), origin);
  assert.match(preflight.headers.get('Access-Control-Allow-Headers'), /Authorization/);
  for (const bad of [origin + '.example.org', 'null', 'http://color.bidezato.com']) {
    const denied = await call('/v1/status', phone, 'GET', undefined, { Origin: bad });
    assert.equal(denied.status, 403);
    assert.equal(denied.headers.get('Access-Control-Allow-Origin'), null);
  }
  for (const [url, token, method] of [
    ['/v1/status', null], ['/v1/status', worker], ['/v1/status', 'wrong'],
    ['/v1/next', phone], [path(1), worker], [path(1), worker, 'POST'],
    [path(1), worker, 'DELETE'], [path(1), phone, 'PUT'],
  ]) assert.equal((await call(url, token, method)).status, 401);
  for (const url of [path(0)+'a', path(1)+'?id', '/v1/jobs/'+ 'A'.repeat(32), '/v1/jobs/abc']) {
    assert.equal((await call(url)).status, 404);
  }
});

test('offline, queued, claimed once, retry-safe, exact result and deletion', async t => {
  const { status, submit, next, put, get, del } = await fixture(t);
  assert.deepEqual(await status(), { online: false, busy: false });
  assert.equal((await submit(1)).status, 503);
  assert.equal((await next()).status, 204);
  assert.deepEqual(await status(), { online: true, busy: false });
  assert.deepEqual(await (await submit(1)).json(), { state: 'queued' });
  assert.deepEqual(await (await get(1)).json(), { state: 'queued' });
  assert.equal((await put(1)).status, 409);
  assert.equal((await submit(2)).status, 409);
  assert.equal((await submit(1, answer)).status, 200);
  const work = await next();
  assert.equal(work.status, 200);
  assert.equal(work.headers.get('X-Job-Id'), key(1));
  assert.equal(work.headers.get('Content-Type'), mime);
  assert.deepEqual(Buffer.from(await work.arrayBuffer()), packet);
  assert.equal((await next()).status, 204);
  assert.deepEqual(await status(), { online: true, busy: true });
  assert.deepEqual(await (await get(1)).json(), { state: 'running' });
  assert.deepEqual(await (await submit(1)).json(), { state: 'running' });
  assert.equal((await put(2)).status, 404);
  assert.equal((await put(1)).status, 204);
  assert.equal((await put(1, packet)).status, 204);
  assert.deepEqual(await (await submit(1)).json(), { state: 'done' });
  const result = await get(1);
  assert.equal(result.headers.get('Content-Type'), mime);
  assert.deepEqual(Buffer.from(await result.arrayBuffer()), answer);
  assert.deepEqual(await status(), { online: true, busy: false });
  assert.equal((await del(1)).status, 204);
  assert.equal((await get(1)).status, 404);
  assert.equal((await del(1)).status, 204);
});

test('long poll wakes on submit, cancellation ignores late worker response', async t => {
  const { status, submit, next, put, del, get } = await fixture(t, 1500);
  const waiter = next();
  for (let i = 0; i < 10 && !(await status()).online; i++) await new Promise(r => setTimeout(r, 5));
  assert.deepEqual(await (await submit(1)).json(), { state: 'running' });
  assert.equal((await waiter).headers.get('X-Job-Id'), key(1));
  assert.equal((await del(1)).status, 204);
  assert.equal((await submit(2)).status, 200);
  assert.equal((await put(1)).status, 404);
  assert.deepEqual(await (await get(2)).json(), { state: 'queued' });
  assert.equal((await del(2)).status, 204);
  assert.equal((await get(2)).status, 404);
});

test('expiration of presence, queued jobs, running jobs and bounded result history', async t => {
  const { advance, status, submit, next, get, put } = await fixture(t);
  await next();
  await submit(1);
  advance(90_000);
  assert.deepEqual(await status(), { online: false, busy: false });
  assert.equal((await get(1)).status, 404);
  await next();
  await submit(2);
  await next();
  advance(239_999);
  assert.deepEqual(await status(), { online: true, busy: true });
  advance(1);
  assert.equal((await put(2)).status, 404);
  assert.deepEqual(await status(), { online: false, busy: false });
  await next();
  for (let i = 3; i <= 8; i++) {
    await submit(i);
    assert.equal((await next()).status, 200);
    assert.equal((await put(i)).status, 204);
  }
  assert.equal((await get(3)).status, 404);
  advance(899_999);
  for (let i = 4; i <= 8; i++) assert.equal((await get(i)).status, 200);
  advance(1);
  assert.equal((await get(8)).status, 404);
});

test('bounded octet streams including chunked transfers and concurrent uploads', async t => {
  const { call, next, submit, put, del } = await fixture(t);
  const MiB = 1024 * 1024;
  await next();
  assert.equal((await call(path(1), phone, 'POST', packet, { 'Content-Type': 'text/plain' })).status, 415);
  assert.equal((await submit(1, Buffer.alloc(0))).status, 400);
  async function* oversized() {
    for (let i = 0; i < 8; i++) yield Buffer.alloc(MiB);
    yield Buffer.from('x');
  }
  assert.equal((await submit(1, oversized())).status, 413);
  assert.equal((await submit(1, Buffer.alloc(8 * MiB))).status, 200);
  assert.equal((await (await next()).arrayBuffer()).byteLength, 8 * MiB);
  assert.equal((await put(1, Buffer.alloc(6 * MiB + 1))).status, 413);
  assert.equal((await put(1, Buffer.alloc(6 * MiB))).status, 204);
  const replies = await Promise.all([submit(2), submit(3)]);
  assert.deepEqual(replies.map(r => r.status).sort(), [200, 409]);
  await del(2);
  await del(3);
});
