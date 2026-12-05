import { applyMaskToRgba, getCropBounds } from './background-math.js';

const TIMEOUT_MS = 90000;
const INPUT_SIZE = 320;
let runtimeWorker;
let activeJob;
let nextId = 0;

const abortError = () => new DOMException('已取消去背。', 'AbortError');

function report(job, stage, value) {
  if (activeJob !== job || job.settled) return;
  try { job.onProgress?.({ stage, progress: Math.max(0, Math.min(1, value)) }); }
  catch (error) { console.warn('Background removal progress callback failed.', error); }
}

function resetWorker(worker = runtimeWorker) {
  if (!worker) return;
  worker.onmessage = null;
  worker.onerror = null;
  worker.onmessageerror = null;
  worker.terminate();
  if (runtimeWorker === worker) runtimeWorker = undefined;
}

function finish(job, error, result, reset = false) {
  if (job.settled) return;
  job.settled = true;
  clearTimeout(job.timer);
  job.signal?.removeEventListener('abort', job.onAbort);
  job.cleanupImage?.();
  job.source = undefined;
  if (reset) resetWorker(job.worker);
  if (activeJob === job) activeJob = undefined;
  if (error) job.reject(error);
  else job.resolve(result);
}

function getWorker() {
  if (runtimeWorker) return runtimeWorker;
  const worker = new Worker(new URL('./background-worker.js', import.meta.url), { type: 'module', name: 'wardrobe-background-removal' });
  runtimeWorker = worker;
  worker.onmessage = ({ data }) => {
    const job = activeJob;
    if (!job || job.worker !== worker || data?.id !== job.id || job.settled) return;
    if (data.type === 'progress') report(job, data.stage, data.progress);
    else if (data.type === 'error') finish(job, new Error(data.message), undefined, true);
    else if (data.type === 'result') {
      completeImage(job, data).catch(error => finish(job, error, undefined, false));
    }
  };
  const onFailure = event => {
    event.preventDefault?.();
    const job = activeJob;
    if (job?.worker === worker) {
      finish(job, new Error('去背工具無法啟動，請重新整理頁面後重試。原照片仍然保留。'), undefined, true);
    } else resetWorker(worker);
  };
  worker.onerror = onFailure;
  worker.onmessageerror = onFailure;
  return worker;
}

function makeCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('這個瀏覽器目前無法處理照片，請使用新版瀏覽器重試。');
  return { canvas, context };
}

function loadImage(dataUrl, job) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = 'async';
    job.cleanupImage = () => { image.onload = null; image.onerror = null; image.src = ''; };
    image.onload = () => {
      image.onload = null;
      image.onerror = null;
      if (activeJob !== job || job.settled) return;
      if (!image.naturalWidth || !image.naturalHeight || image.naturalWidth * image.naturalHeight > 16000000) {
        reject(new Error('照片尺寸過大或無法讀取，請換一張較小的照片。'));
      } else resolve(image);
    };
    image.onerror = () => reject(new Error('無法讀取這張照片，請重新選擇 JPG、PNG 或 WebP 圖片。'));
    image.src = dataUrl;
  });
}

async function prepareImage(dataUrl, job) {
  if (activeJob !== job || job.settled) return;
  const image = await loadImage(dataUrl, job);
  if (activeJob !== job || job.settled) return;
  const width = image.naturalWidth;
  const height = image.naturalHeight;
  const source = makeCanvas(width, height);
  source.context.drawImage(image, 0, 0);
  const pixels = source.context.getImageData(0, 0, width, height);
  const small = makeCanvas(INPUT_SIZE, INPUT_SIZE);
  // Transparent input is composited on white for inference only; original alpha is kept separately.
  small.context.fillStyle = '#ffffff';
  small.context.fillRect(0, 0, INPUT_SIZE, INPUT_SIZE);
  small.context.imageSmoothingEnabled = true;
  small.context.imageSmoothingQuality = 'high';
  small.context.drawImage(image, 0, 0, INPUT_SIZE, INPUT_SIZE);
  const rgba = small.context.getImageData(0, 0, INPUT_SIZE, INPUT_SIZE).data;
  job.source = { ...source, pixels, width, height };
  job.cleanupImage?.();
  job.cleanupImage = undefined;
  job.worker = getWorker();
  job.worker.postMessage({ type: 'remove', id: job.id, rgba: rgba.buffer }, [rgba.buffer]);
}

function canvasToDataUrl(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      if (!blob) { reject(new Error('無法儲存去背圖片，請重試。')); return; }
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('無法儲存去背圖片，請重試。'));
      reader.readAsDataURL(blob);
    }, 'image/png');
  });
}

async function completeImage(job, data) {
  if (activeJob !== job || job.settled) return;
  const source = job.source;
  if (!source || data.width !== INPUT_SIZE || data.height !== INPUT_SIZE) throw new Error('去背遮罩尺寸不正確，請重試。');
  const mask = new Float32Array(data.mask);
  if (mask.length !== INPUT_SIZE * INPUT_SIZE) throw new Error('去背遮罩尺寸不正確，請重試。');
  report(job, 'processing', 0.85);
  if (activeJob !== job || job.settled) return;
  const smallMask = makeCanvas(INPUT_SIZE, INPUT_SIZE);
  const maskPixels = smallMask.context.createImageData(INPUT_SIZE, INPUT_SIZE);
  for (let i = 0; i < mask.length; i += 1) {
    const level = Math.round(mask[i] * 255);
    maskPixels.data[i * 4] = level;
    maskPixels.data[i * 4 + 1] = level;
    maskPixels.data[i * 4 + 2] = level;
    maskPixels.data[i * 4 + 3] = 255;
  }
  smallMask.context.putImageData(maskPixels, 0, 0);
  const fullMask = makeCanvas(source.width, source.height);
  fullMask.context.imageSmoothingEnabled = true;
  fullMask.context.imageSmoothingQuality = 'high';
  fullMask.context.drawImage(smallMask.canvas, 0, 0, source.width, source.height);
  const maskRgba = fullMask.context.getImageData(0, 0, source.width, source.height).data;
  const fullValues = new Float32Array(source.width * source.height);
  for (let i = 0; i < fullValues.length; i += 1) fullValues[i] = maskRgba[i * 4] / 255;
  const cutout = applyMaskToRgba(source.pixels.data, fullValues);
  const bounds = getCropBounds(cutout, source.width, source.height);
  source.context.putImageData(new ImageData(cutout, source.width, source.height), 0, 0);
  const output = makeCanvas(bounds.outputWidth, bounds.outputHeight);
  output.context.drawImage(source.canvas, bounds.x, bounds.y, bounds.width, bounds.height,
    bounds.paddingX, bounds.paddingY, bounds.width, bounds.height);
  report(job, 'processing', 0.95);
  const image = await canvasToDataUrl(output.canvas);
  if (activeJob !== job || job.settled) return;
  report(job, 'done', 1);
  finish(job, undefined, { image, width: bounds.outputWidth, height: bounds.outputHeight });
}

/**
 * Remove one flat-lay item's background locally. No photo leaves this browser.
 * Decoding/compositing uses ordinary Canvas for iOS compatibility; inference runs in a Worker.
 * Calls are serialized by the UI; concurrent calls are rejected without cancelling an existing job.
 */
export function removeBackground(dataUrl, { onProgress, signal } = {}) {
  if (signal?.aborted) return Promise.reject(abortError());
  if (activeJob) return Promise.reject(new Error('上一張照片仍在處理，請稍候再試。'));
  if (typeof dataUrl !== 'string' || !/^data:image\/(?:png|jpe?g|webp);base64,/i.test(dataUrl)) {
    return Promise.reject(new Error('請選擇 JPG、PNG 或 WebP 照片後再去背。'));
  }
  if (typeof Worker === 'undefined' || typeof WebAssembly === 'undefined') {
    return Promise.reject(new Error('這個瀏覽器尚不支援自動去背，請使用新版 Chrome 或 Safari。'));
  }
  return new Promise((resolve, reject) => {
    const job = { id: ++nextId, resolve, reject, onProgress, signal, settled: false };
    activeJob = job;
    job.onAbort = () => finish(job, abortError(), undefined, true);
    signal?.addEventListener('abort', job.onAbort, { once: true });
    job.timer = setTimeout(() => {
      finish(job, new Error('這次去背花費較久，已停止處理。請重試或使用背景較單純的照片。'), undefined, true);
    }, TIMEOUT_MS);
    report(job, 'loading', 0);
    prepareImage(dataUrl, job).catch(error => finish(job, error, undefined, true));
  });
}
