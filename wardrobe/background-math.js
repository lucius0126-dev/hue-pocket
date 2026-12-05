const MEAN = [0.485, 0.456, 0.406];
const STD = [0.229, 0.224, 0.225];

function checkPixels(rgba, width, height) {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || rgba.length !== width * height * 4) {
    throw new Error('照片資料不完整，請重新選擇照片。');
  }
}

/** U2NETP/rembg input: RGB / image-wide RGB maximum, then ImageNet normalization, NCHW. */
export function normalizeRgbToChw(rgba, width = 320, height = 320) {
  checkPixels(rgba, width, height);
  const count = width * height;
  let maximum = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    maximum = Math.max(maximum, rgba[i], rgba[i + 1], rgba[i + 2]);
  }
  const divisor = Math.max(maximum, 1e-6);
  const tensor = new Float32Array(count * 3);
  for (let channel = 0; channel < 3; channel += 1) {
    const offset = channel * count;
    for (let pixel = 0; pixel < count; pixel += 1) {
      tensor[offset + pixel] = (rgba[pixel * 4 + channel] / divisor - MEAN[channel]) / STD[channel];
    }
  }
  return tensor;
}

/** Keep the model's soft edges; no color threshold, binarization, erosion or component removal. */
export function normalizeSaliency(values) {
  if (!values.length) throw new Error('沒有找到清楚的衣物輪廓，請換一張背景較單純的照片。');
  let minimum = Infinity;
  let maximum = -Infinity;
  for (const value of values) {
    if (!Number.isFinite(value)) throw new Error('這次無法辨識衣物輪廓，請重試或換一張照片。');
    minimum = Math.min(minimum, value);
    maximum = Math.max(maximum, value);
  }
  const range = maximum - minimum;
  if (range < 1e-6) throw new Error('沒有找到清楚的衣物輪廓，請換一張背景較單純的照片。');
  const mask = new Float32Array(values.length);
  for (let i = 0; i < mask.length; i += 1) mask[i] = Math.max(0, Math.min(1, (values[i] - minimum) / range));
  return mask;
}

/** Preserve RGB and multiply, rather than replace, existing transparency. */
export function applyMaskToRgba(rgba, mask) {
  if (rgba.length !== mask.length * 4) throw new Error('去背遮罩尺寸不正確，請重試。');
  const result = new Uint8ClampedArray(rgba);
  for (let i = 0; i < mask.length; i += 1) {
    if (!Number.isFinite(mask[i])) throw new Error('這次無法辨識衣物輪廓，請重試或換一張照片。');
    result[i * 4 + 3] = Math.round(rgba[i * 4 + 3] * Math.max(0, Math.min(1, mask[i])));
  }
  return result;
}

/**
 * Find the visible item and leave interpolation fringe plus 5% transparent padding.
 * The alpha threshold only measures crop bounds; it never changes image pixels.
 */
export function getCropBounds(rgba, width, height, paddingRatio = 0.05) {
  checkPixels(rgba, width, height);
  if (!Number.isFinite(paddingRatio) || paddingRatio < 0 || paddingRatio > 0.5) throw new Error('裁切設定不正確。');
  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;
  let visible = 0;
  let solid = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const alpha = rgba[(y * width + x) * 4 + 3];
      if (alpha >= 128) solid += 1;
      if (alpha < 8) continue;
      visible += 1;
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
  }
  const count = width * height;
  if (visible < Math.max(1, Math.ceil(count * 0.002)) || solid === 0) {
    throw new Error('沒有找到清楚的衣物輪廓，請讓單件衣物完整入鏡後重試。');
  }
  if (visible / count > 0.985) {
    throw new Error('衣物和背景太接近，這次無法可靠去背。請換一張背景較單純、四周留白的照片。');
  }
  // Keep soft antialiased detail just outside the measured silhouette.
  const fringe = Math.max(1, Math.ceil(Math.max(width, height) / 320 * 2));
  left = Math.max(0, left - fringe);
  top = Math.max(0, top - fringe);
  right = Math.min(width - 1, right + fringe);
  bottom = Math.min(height - 1, bottom + fringe);
  const cropWidth = right - left + 1;
  const cropHeight = bottom - top + 1;
  const paddingX = Math.ceil(cropWidth * paddingRatio);
  const paddingY = Math.ceil(cropHeight * paddingRatio);
  return {
    x: left, y: top, width: cropWidth, height: cropHeight,
    paddingX, paddingY,
    outputWidth: cropWidth + paddingX * 2,
    outputHeight: cropHeight + paddingY * 2,
  };
}
