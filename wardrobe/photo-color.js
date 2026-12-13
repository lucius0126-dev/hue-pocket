// Work only with local raster uploads. Sample the cutout when available, so the
// same pixels that appear on the outfit board determine the clothing colour.
const MAX_SIDE = 112;
const hex = channel => Math.round(channel).toString(16).padStart(2, '0');
const distance2 = (r, g, b) => r * r + g * g + b * b;

/** Match the existing wardrobe colour vocabulary, retaining the actual swatch separately. */
export function colorFamily(r, g, b) {
  const high = Math.max(r, g, b), low = Math.min(r, g, b), span = high - low;
  const lightness = (high + low) / 2;
  if (high < 33 || (high < 64 && span < 15)) return '黑色';
  if (low >= 221 && span <= 23) return '白色';
  if (span <= 12 || span < high * 0.075) return '灰色';
  const degrees = 60 * (high === r ? (g - b) / span : high === g ? (b - r) / span + 2 : (r - g) / span + 4);
  const hue = (degrees + 360) % 360;
  if (hue >= 325 || hue < 16) {
    if (lightness >= 163 || (hue >= 325 && hue < 346 && lightness >= 110)) return '粉色';
    return '紅色';
  }
  if (hue < 53) {
    if (lightness >= 154 && span <= 80) return '米色';
    if (hue >= 36 && lightness > 125) return '黃色';
    if (hue < 36 && high >= 215 && span >= 110) return '其他'; // 橙色
    return '棕色';
  }
  if (hue < 69) return '黃色';
  if (hue < 174) return '綠色';
  if (hue < 252) return '藍色';
  return '紫色';
}

// Remove only colours connected to a consistent opaque border. A white garment
// in a transparent cutout is foreground, just like a black or saturated garment.
function borderMask(data, w, h) {
  const mask = new Uint8Array(w * h);
  if (w < 6 || h < 6) return mask;
  const border = [];
  for (let x = 0; x < w; x++) border.push(x, (h - 1) * w + x);
  for (let y = 1; y < h - 1; y++) border.push(y * w, y * w + w - 1);
  const opaque = border.filter(i => data[i * 4 + 3] > 245);
  if (opaque.length < border.length * .85) return mask;
  const [r, g, b] = [0, 1, 2].map(channel => {
    const values = opaque.map(i => data[i * 4 + channel]).sort((a, b) => a - b);
    return values[Math.floor(values.length / 2)];
  });
  // Only assume a neutral backdrop. A close-up of a colourful fabric may
  // touch every edge and have a contrasting motif in the centre.
  if (Math.max(r, g, b) - Math.min(r, g, b) > 32) return mask;
  const near = i => distance2(data[4 * i] - r, data[4 * i + 1] - g, data[4 * i + 2] - b) <= 16 ** 2;
  const queue = opaque.filter(near);
  if (queue.length < border.length * .76) return mask;
  for (const i of queue) mask[i] = 1;
  function visit(i) {
    if (!mask[i] && data[i * 4 + 3] > 245 && near(i)) {
      mask[i] = 1;
      queue.push(i);
    }
  }
  for (let k = 0; k < queue.length; k++) {
    const i = queue[k], x = i % w;
    if (x) visit(i - 1);
    if (x < w - 1) visit(i + 1);
    if (i >= w) visit(i - w);
    if (i < w * (h - 1)) visit(i + w);
  }
  // A near-solid image is a valid close-up. Don't turn a tiny logo or JPEG
  // artefact into the subject if the flood fill erased almost everything.
  if (queue.length >= w * h * .975) mask.fill(0);
  return mask;
}

/**
 * Find the strongest local mode, not the mean of the entire photograph.
 * RGB bins bound the work; adjacent bins share votes to group fabric shading
 * even when the dominant colour sits exactly on a quantization boundary.
 */
export function detectDominantColor(rgba, width, height) {
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1 ||
      !rgba || rgba.length !== width * height * 4) return null;
  const outside = borderMask(rgba, width, height);
  const bins = new Map();
  for (let i = 0; i < outside.length; i++) {
    const offset = i * 4, alpha = rgba[offset + 3] / 255;
    if (outside[i] || alpha < .35) continue;
    const r = rgba[offset], g = rgba[offset + 1], b = rgba[offset + 2];
    const x = ((i % width) + .5) / width - .5, y = (Math.floor(i / width) + .5) / height - .5;
    const weight = alpha ** 2 * (1 - .8 * (x * x + y * y));
    const index = (r >> 4) * 256 + (g >> 4) * 16 + (b >> 4);
    let bin = bins.get(index);
    if (!bin) { bin = { r: 0, g: 0, b: 0, weight: 0 }; bins.set(index, bin); }
    bin.r += r * weight;
    bin.g += g * weight;
    bin.b += b * weight;
    bin.weight += weight;
  }
  if (!bins.size) return null;
  const colours = [...bins.values()].map(({ r, g, b, weight }) =>
    ({ r: r / weight, g: g / weight, b: b / weight, weight }));
  let best = null;
  // Evaluate the densest candidate bins first. Only nearby colours influence
  // the output, so a striped blue and red shirt never produces a purple swatch.
  for (const centre of colours.sort((a, b) => b.weight - a.weight).slice(0, 96)) {
    let score = 0, red = 0, green = 0, blue = 0;
    for (const sample of colours) {
      const d2 = distance2(centre.r - sample.r, centre.g - sample.g, centre.b - sample.b);
      if (d2 >= 54 ** 2) continue;
      const vote = sample.weight * (1 - d2 / 54 ** 2);
      red += sample.r * vote;
      green += sample.g * vote;
      blue += sample.b * vote;
      score += vote;
    }
    if (!best || score > best.score) best = { score, rgb: [red, green, blue].map(value => Math.round(value / score)) };
  }
  return { color: colorFamily(...best.rgb), colorHex: '#' + best.rgb.map(hex).join('') };
}

/** An undecodable photo or unavailable Canvas leaves manual colour selection available. */
export async function detectPhotoColor(dataUrl) {
  if (typeof dataUrl !== 'string' || !/^data:image\/(?:png|jpeg|webp);base64,/i.test(dataUrl)) return null;
  try {
    const image = new Image();
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = reject;
      image.src = dataUrl;
    });
    if (!image.naturalWidth || !image.naturalHeight) return null;
    const scale = Math.min(1, MAX_SIDE / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return detectDominantColor(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
  } catch { return null; }
}
