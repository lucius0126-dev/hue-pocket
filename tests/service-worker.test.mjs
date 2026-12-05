import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const code = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');

function worker(scope = 'https://color.bidezato.com/') {
  const listeners = new Map();
  const matchCalls = [];
  const context = {
    URL,
    self: { registration: { scope }, addEventListener: (type, cb) => listeners.set(type, cb) },
    location: { origin: 'https://color.bidezato.com' },
    fetch: async () => { throw new Error('offline'); },
    caches: { match: async request => { matchCalls.push(request.url); return { cached: request.url }; } },
  };
  vm.runInNewContext(code, context);
  function request(path) {
    let response;
    listeners.get('fetch')({
      request: { url: new URL(path, scope).href, method: 'GET', mode: 'navigate' },
      respondWith: promise => { response = promise; },
    });
    return response;
  }
  return { request, matchCalls };
}

test('wardrobe routes and all its assets bypass the Hue Pocket worker', () => {
  const sw = worker();
  for (const path of ['wardrobe', 'wardrobe/', 'wardrobe/index.html',
      'wardrobe/app.js', 'wardrobe/models/u2netp.onnx',
      'wardrobe/vendor/ort/ort-wasm-simd-threaded.wasm']) {
    assert.equal(sw.request(path), undefined, path);
  }
  assert.deepEqual(sw.matchCalls, []);
});

test('existing main-page assets keep exact-request offline caching', async () => {
  const sw = worker();
  const response = await sw.request('index.html');
  assert.equal(response.cached, 'https://color.bidezato.com/index.html');
  assert.deepEqual(sw.matchCalls, ['https://color.bidezato.com/index.html']);
});

test('news and unrecognized routes never fall back to the main page', () => {
  const sw = worker();
  assert.equal(sw.request('trend-news.json'), undefined);
  assert.equal(sw.request('missing-page'), undefined);
  assert.equal(sw.request('https://example.com/index.html'), undefined);
});

test('exclusion remains relative to the registered scope', () => {
  const sw = worker('https://color.bidezato.com/preview/');
  assert.equal(sw.request('wardrobe/'), undefined);
  assert.equal(sw.request('wardrobe/app.js'), undefined);
});
