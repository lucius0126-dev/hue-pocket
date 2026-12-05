/** Photo preparation and automatic foreground extraction. Images stay on-device. */
import { removeBackground } from './background-removal.js';

export async function compressPhoto(file, { signal } = {}) {
  if (signal?.aborted) throw new DOMException('已取消', 'AbortError');
  const url = URL.createObjectURL(file);
  const photo = new Image();
  try {
    await new Promise((resolve, reject) => { photo.onload = resolve; photo.onerror = () => reject(new Error('無法讀取這張照片。')); photo.src = url; });
    if (signal?.aborted) throw new DOMException('已取消', 'AbortError');
    const scale = Math.min(1, 1400 / Math.max(photo.naturalWidth, photo.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(photo.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(photo.naturalHeight * scale));
    canvas.getContext('2d').drawImage(photo, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL(file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png', .86);
  } finally { URL.revokeObjectURL(url); }
}

export async function extractPhoto(originalImage, { signal, onProgress } = {}) {
  try {
    const { image } = await removeBackground(originalImage, { signal, onProgress });
    return { image, originalImage, cutoutImage: image, backgroundRemoved: true, error: '' };
  } catch (error) {
    if (signal?.aborted || error.name === 'AbortError') throw error;
    return { image: originalImage, originalImage, cutoutImage: '', backgroundRemoved: false, error: error.message || '去背未完成，請重試或使用原圖。' };
  }
}
