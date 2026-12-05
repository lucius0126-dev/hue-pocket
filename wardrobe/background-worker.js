import * as ort from './vendor/ort/ort.wasm.min.mjs';
import { normalizeRgbToChw, normalizeSaliency } from './background-math.js';

ort.env.wasm.numThreads = 1;
ort.env.wasm.proxy = false;
ort.env.wasm.wasmPaths = new URL('./vendor/ort/', import.meta.url).href;

const MODEL_URL = new URL('./models/u2netp.onnx', import.meta.url).href;
const MODEL_BYTES = 4574861;
const MODEL_SHA256 = '309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8';
let sessionPromise;
let busy = false;

function progress(id, stage, value) {
  self.postMessage({ type: 'progress', id, stage, progress: Math.max(0, Math.min(1, value)) });
}

async function downloadModel(id) {
  const response = await fetch(MODEL_URL, { credentials: 'same-origin', cache: 'force-cache' });
  if (!response.ok) throw new Error('MODEL_DOWNLOAD');
  let bytes;
  if (response.body?.getReader) {
    const reader = response.body.getReader();
    const chunks = [];
    let received = 0;
    let lastReported = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        received += value.byteLength;
        if (received > MODEL_BYTES) throw new Error('MODEL_SIZE');
        chunks.push(value);
        const now = performance.now();
        if (now - lastReported > 80 || received === MODEL_BYTES) {
          progress(id, 'loading', 0.05 + 0.7 * received / MODEL_BYTES);
          lastReported = now;
        }
      }
    } catch (error) {
      await reader.cancel().catch(() => {});
      throw error;
    } finally {
      reader.releaseLock();
    }
    bytes = new Uint8Array(received);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  } else {
    bytes = new Uint8Array(await response.arrayBuffer());
  }
  if (bytes.byteLength !== MODEL_BYTES) throw new Error('MODEL_SIZE');
  // Verify the exact upstream model when Web Crypto is available (HTTPS/localhost).
  if (self.crypto?.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    const hex = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
    if (hex !== MODEL_SHA256) throw new Error('MODEL_INTEGRITY');
  }
  return bytes;
}

async function getSession(id) {
  if (!sessionPromise) {
    sessionPromise = (async () => {
      progress(id, 'loading', 0.02);
      const bytes = await downloadModel(id);
      progress(id, 'loading', 0.8);
      return ort.InferenceSession.create(bytes, {
        executionProviders: ['wasm'],
        graphOptimizationLevel: 'all',
      });
    })();
  }
  try {
    const session = await sessionPromise;
    progress(id, 'loading', 1);
    return session;
  } catch (error) {
    sessionPromise = undefined;
    console.warn('Background removal initialization failed.', error);
    throw new Error('去背工具尚未載入完成，請確認網路連線後重試。原照片仍然保留。');
  }
}

self.onmessage = async ({ data }) => {
  if (data?.type !== 'remove') return;
  const { id } = data;
  if (busy) {
    self.postMessage({ type: 'error', id, message: '上一張照片仍在處理，請稍候再試。' });
    return;
  }
  busy = true;
  let input;
  let output;
  try {
    const session = await getSession(id);
    progress(id, 'processing', 0.05);
    const rgba = new Uint8ClampedArray(data.rgba);
    input = new ort.Tensor('float32', normalizeRgbToChw(rgba), [1, 3, 320, 320]);
    progress(id, 'processing', 0.15);
    const firstOutput = session.outputNames[0];
    const result = await session.run({ [session.inputNames[0]]: input }, [firstOutput]);
    output = result[firstOutput];
    if (!output || output.data.length !== 320 * 320) throw new Error('去背遮罩尺寸不正確，請重試。');
    const mask = normalizeSaliency(output.data);
    progress(id, 'processing', 0.8);
    self.postMessage({ type: 'result', id, mask: mask.buffer, width: 320, height: 320 }, [mask.buffer]);
  } catch (error) {
    console.warn('Background removal failed.', error);
    const message = /[\u3400-\u9fff]/.test(error?.message || '')
      ? error.message
      : '這次去背沒有完成，請重試或換一張背景較單純的照片。原照片仍然保留。';
    self.postMessage({ type: 'error', id, message });
  } finally {
    input?.dispose?.();
    output?.dispose?.();
    busy = false;
  }
};
