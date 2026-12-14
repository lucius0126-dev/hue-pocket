// Version 1 backups accept local images only. Keep this PNG stable across
// releases so old references remain recognizable when the shop is offline.
const hanger = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAKAAAACgBAMAAAB54XoeAAAAMFBMVEX09POdnZm0tLHx8fCgoJy7u7jr6+qpqaXe3t2kpKDIyMavr6vQ0M7Y2Nbm5uTCwr++N6iFAAAACXBIWXMAAAsTAAALEwEAmpwYAAACQUlEQVRo3u2XPUgcURSFH04ymsQVjswqiwn+QJJOloCFYjONBEF0EpIqEA1KICkSLQRBYZFUWm0lBAKKFpaxESvZmDR2CoGQTgurNFmI1s6sGWc1cffO7Knkfs0+tji8d985990xRlEURVEURVEURVGUZDTtzCy9GCXqefBJH9AE11BikKXXA2ReHueBpyRBD805Yxo6keboNcIplH5dFCiC43h8tviAAYpgMdxYI9oZepbbFi4nnSxBMIW74fILcgTB22gJl2NYJgjexPtwWY8RgmAdPofLO+ig7HAkEmTs0H523mZu4De3ix2SolJm8QOqnh1ZnMMj3KPqWV5kIApv4VBLmMqHbYx04CIyOe6NYJNaQQ/tWaae/7DsUTfYy70RY/YpvbWMFWS5gl4rV28CeM7U63MBZ5Wn158Phq/MV1qKJ4G5RaCV1K8bNoBZY34AbTnW+PrR94y1CzQT+pf9BxguvXu2P8imax60rTIVu+iPxTX6OzhnVLmmzrPT10Bwt3sX72euFr15332Fyw7aSq539G8+gsx0J9V748I5Ef0pD3D3f/tEslhfWa75ZLGucKGXrl4YuAqWu2hOYeAqhsKKHcJqsY0CLgzct2qNJWhBMWItaH1/m6Q8wAVRG5fpvZL5LHhoHogMmBcmwU+SaMD7Ln6C3wFDAke72JYW+5dkSK5DOhtjjK/+rXYL03LDvo6+VK+kHpjqEvIQAsEUYiHoOj/j6H2SFGbhifTI99eNoiiKoiiKoiiKoijXglN/k4OlWOGc/gAAAABJRU5ErkJggg==';
const encoder = new TextEncoder();

// FNV-1a 64 over the exact URL the worker uses. This is a stable lookup key,
// never permission to fetch a URL from a backup.
export function productId(url) {
  if (typeof url !== 'string' || !url.startsWith('https://')) return '';
  let hash = 0xcbf29ce484222325n;
  for (const byte of encoder.encode(url)) {
    hash = BigInt.asUintN(64, (hash ^ BigInt(byte)) * 0x100000001b3n);
  }
  return 'linked-product-' + hash.toString(16).padStart(16, '0');
}

export function isSavedProduct(item) {
  return item?.source === 'demo' && item.image === hanger &&
    /^linked-product-[0-9a-f]{16}$/.test(item.id);
}

function active(item) {
  return item?.source === 'catalog' && item.state !== 'removed' && item.availability !== 'soldout';
}

export function withSavedProducts(closet, selectedItems) {
  const result = [...closet];
  const ids = new Set(closet.map(i => i.id));
  for (const item of selectedItems) {
    if (!active(item)) continue;
    const id = productId(item.url);
    if (!id || ids.has(id)) continue;
    const {name, brand, category, color, colorHex, season} = item;
    result.push({
      id, name, brand, category, color, colorHex, season,
      source: 'demo', image: hanger, backgroundRemoved: false,
      favorite: item.favorite === true, createdAt: new Date().toISOString()
    });
    ids.add(id);
  }
  return result;
}

export function resolveProduct(item, byId) {
  if (!isSavedProduct(item)) return item;
  const row = byId?.get(item.id);
  if (!active(row) || row.id !== item.id || row.category !== item.category ||
      productId(row.url) !== item.id) return item;
  // Only the current catalog supplies images, labels, prices and shop links.
  const {name, favorite, createdAt, color, colorHex, season} = item;
  return {...row, name, favorite, createdAt, color, colorHex, season};
}
