/** Shared data model for 隨身衣櫥. This module has no DOM dependencies. */
import { CATALOG, GALLERY_ITEMS } from './gallery-data.js';
export const CATEGORIES = Object.freeze(['上衣', '下身', '外套', '洋裝', '鞋履', '包款', '配件']);
export const SEASONS = Object.freeze(['四季', '春秋', '夏季', '冬季']);
export const COLORS = Object.freeze([
  { name: '白色', hex: '#f5f3ed' },
  { name: '黑色', hex: '#292b2c' },
  { name: '灰色', hex: '#a1a6a5' },
  { name: '米色', hex: '#d8c7ad' },
  { name: '棕色', hex: '#91664e' },
  { name: '藍色', hex: '#6e8da8' },
  { name: '綠色', hex: '#758777' },
  { name: '紅色', hex: '#b6645f' },
  { name: '粉色', hex: '#d8a4af' },
  { name: '黃色', hex: '#d9ba66' },
  { name: '紫色', hex: '#9d8dac' },
  { name: '其他', hex: '#c7c2b8' },
].map(Object.freeze));

const DATABASE = 'suishen-wardrobe';
const STORE = 'state';
const KEY = 'wardrobe-v1';
const MAX_ITEMS = 2500;
const MAX_OUTFITS = 5000;
const MAX_LOGS = 40000;
const MAX_IMAGE_CHARACTERS = 16 * 1024 * 1024;
const MAX_TOTAL_IMAGE_CHARACTERS = 100 * 1024 * 1024;
const SAMPLE_IMAGES = new Set([
  'shirt-white', 'tee-sage', 'knit-cream', 'jeans-blue', 'trousers-charcoal',
  'skirt-black', 'coat-tan', 'dress-olive', 'sneakers-white', 'loafers-brown',
  'bag-tan', 'cap-navy',
].map(name => `./assets/${name}.svg`));
for (const example of CATALOG) SAMPLE_IMAGES.add(example.image);
const priorGallery = new Map(GALLERY_ITEMS.map(i=>[i.image.replace('.webp','.svg'),i.image]));
let databasePromise;

export function uid() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  const bytes = new Uint8Array(16);
  if (!globalThis.crypto?.getRandomValues) throw new Error('此瀏覽器不支援安全識別碼，請使用較新的瀏覽器。');
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, value => value.toString(16).padStart(2, '0')).join('');
}

/** Local date avoids a UTC date shift for users in Taiwan and other timezones. */
export function todayLocal(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function openDatabase() {
  if (!globalThis.indexedDB) return Promise.reject(new Error('此瀏覽器無法使用本機儲存，請關閉私密模式或改用一般瀏覽器。'));
  if (!databasePromise) {
    databasePromise = new Promise((resolve, reject) => {
      const request = globalThis.indexedDB.open(DATABASE, 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE);
      };
      request.onerror = () => reject(new Error('無法開啟衣櫥儲存空間。請確認瀏覽器允許網站儲存資料。'));
      request.onblocked = () => reject(new Error('衣櫥資料庫正在更新，請關閉其他衣櫥分頁後再試一次。'));
      request.onsuccess = () => {
        const database = request.result;
        database.onversionchange = () => {
          database.close();
          databasePromise = undefined;
        };
        resolve(database);
      };
    }).catch(error => {
      databasePromise = undefined;
      throw error;
    });
  }
  return databasePromise;
}

export async function loadState() {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE, 'readonly');
    const request = transaction.objectStore(STORE).get(KEY);
    let state;
    request.onsuccess = () => { state = request.result; };
    transaction.oncomplete = () => {
      try { resolve(state === undefined ? null : validateBackup(state)); }
      catch (error) { reject(new Error(`衣櫥資料需要修復：${error.message}`)); }
    };
    transaction.onerror = transaction.onabort = () => reject(new Error('無法讀取衣櫥資料，請重新整理後再試。'));
  });
}

/** Compare logical model values, independent of property order and input formatting. */
export function statesEqual(current, expected) {
  if (current == null || expected == null) return false;
  try {
    return JSON.stringify(validateBackup(current)) === JSON.stringify(validateBackup(expected));
  } catch {
    // An unreadable or incompatible stored model must never be overwritten by a stale tab.
    return false;
  }
}

/**
 * Resolve only on transaction completion. When supplied, expectedState is the last
 * state this tab read. IndexedDB serializes readwrite transactions on this store,
 * so comparing and writing here cannot race another tab's commit.
 */
export async function saveState(state, expectedState) {
  const validated = validateBackup(state);
  // Capture the caller's snapshot before awaiting the database connection.
  const expected = expectedState === undefined ? undefined : validateBackup(expectedState);
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE, 'readwrite');
    const store = transaction.objectStore(STORE);
    let failure;
    transaction.oncomplete = () => resolve();
    transaction.onerror = transaction.onabort = () => {
      if (failure) { reject(failure); return; }
      const quotaError = transaction.error?.name === 'QuotaExceededError';
      reject(new Error(quotaError ? '瀏覽器儲存空間不足，這次修改尚未儲存。請先匯出備份並釋放空間。' : '這次修改尚未儲存。請確認瀏覽器的儲存權限後重試。'));
    };
    if (expected === undefined) {
      store.put(validated, KEY);
      return;
    }
    const request = store.get(KEY);
    request.onsuccess = () => {
      if (!statesEqual(request.result, expected)) {
        failure = new Error('衣櫥已在另一個分頁更新，這次修改尚未儲存。請重新整理後再試。');
        failure.code = 'STATE_CONFLICT';
        transaction.abort();
        return;
      }
      store.put(validated, KEY);
    };
  });
}

function fail(message) { throw new Error(`備份格式錯誤：${message}`); }
function record(value, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail(`${label}不是物件。`);
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) fail(`${label}不是有效資料。`);
  return value;
}
function string(value, label, maximum, allowEmpty = false) {
  if (typeof value !== 'string' || value.length > maximum || (!allowEmpty && !value.trim()) || /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(value)) fail(`${label}內容不正確。`);
  return value.trim();
}
function identifier(value, label) {
  if (typeof value !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(value)) fail(`${label}識別碼不正確。`);
  return value;
}
function uniqueIdentifier(value, label, used) {
  const id = identifier(value, label);
  if (used.has(id)) fail(`${label}有重複的識別碼。`);
  used.add(id);
  return id;
}
function timestamp(value, label) {
  if (typeof value !== 'string' || value.length > 40 || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value) || !Number.isFinite(Date.parse(value))) fail(`${label}時間不正確。`);
  const parsed = new Date(value);
  if (parsed.toISOString().slice(0, 19) !== value.slice(0, 19)) fail(`${label}時間不正確。`);
  return value;
}
function calendarDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) fail('穿搭日期不正確。');
  const parsed = new Date(`${value}T12:00:00Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) fail('穿搭日期不存在。');
  return value;
}
function list(value, label, maximum) {
  if (!Array.isArray(value) || value.length > maximum) fail(`${label}數量超過上限或格式不正確。`);
  return value;
}
function imageSource(value) {
  if (typeof value !== 'string' || value.length > MAX_IMAGE_CHARACTERS) fail('照片過大或格式不正確。');
  // Local sample illustrations are inert assets. Never accept remote URLs or SVG data URLs.
  if (SAMPLE_IMAGES.has(value)) return value;
  if (value.startsWith('./assets/gallery/') && priorGallery.has(value)) return priorGallery.get(value);
  if (!/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value)) fail('照片必須是 PNG、JPEG 或 WebP 圖片。');
  const base64 = value.slice(value.indexOf(',') + 1);
  if (base64.length % 4 !== 0 || base64.length < 12) fail('照片編碼不完整。');
  // Validate magic bytes as well as the declared MIME type.
  let header;
  try {
    const decoded = globalThis.atob(base64.slice(0, 32));
    header = Array.from(decoded, character => character.charCodeAt(0));
  } catch { fail('照片編碼無法讀取。'); }
  const mime = value.slice(5, value.indexOf(';'));
  const png = [137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => header[index] === byte);
  const jpeg = header[0] === 255 && header[1] === 216 && header[2] === 255;
  const webp = String.fromCharCode(...header.slice(0, 4)) === 'RIFF' && String.fromCharCode(...header.slice(8, 12)) === 'WEBP';
  if ((mime === 'image/png' && !png) || (mime === 'image/jpeg' && !jpeg) || (mime === 'image/webp' && !webp)) fail('照片內容與格式不符。');
  return value;
}

/** Return a new whitelisted object; caller must still ask before replacing an existing closet. */
export function validateBackup(input) {
  const data = record(input, '備份');
  if (data.version !== 1) fail('不支援此備份版本。');
  const itemIds = new Set();
  const outfitIds = new Set();
  const logIds = new Set();
  let totalImageCharacters = 0;
  const items = list(data.items, '衣物', MAX_ITEMS).map((value, index) => {
    const item = record(value, `第 ${index + 1} 件衣物`);
    const id = uniqueIdentifier(item.id, '衣物', itemIds);
    if (!CATEGORIES.includes(item.category) || !SEASONS.includes(item.season)) fail('衣物分類或季節不正確。');
    if (typeof item.colorHex !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(item.colorHex)) fail('衣物色碼不正確。');
    if (typeof item.favorite !== 'boolean' || !['demo', 'user'].includes(item.source)) fail('衣物標記不正確。');
    if (item.backgroundRemoved !== undefined && typeof item.backgroundRemoved !== 'boolean') fail('去背狀態不正確。');
    const image = imageSource(item.image);
    const originalImage = item.originalImage === undefined ? undefined : imageSource(item.originalImage);
    // Both versions consume storage and must be included in the same backup limit.
    totalImageCharacters += image.length + (originalImage?.length ?? 0);
    if (totalImageCharacters > MAX_TOTAL_IMAGE_CHARACTERS) fail('照片總大小超過 100 MB。請減少照片或降低解析度。');
    return {
      id,
      name: string(item.name, '衣物名稱', 120),
      category: item.category,
      color: string(item.color, '衣物顏色', 40),
      colorHex: item.colorHex.toLowerCase(),
      season: item.season,
      brand: string(item.brand, '品牌', 80, true),
      image,
      ...(originalImage === undefined ? {} : { originalImage }),
      backgroundRemoved: item.backgroundRemoved ?? false,
      favorite: item.favorite,
      createdAt: timestamp(item.createdAt, '衣物'),
      source: item.source,
    };
  });
  const outfits = list(data.outfits, '穿搭', MAX_OUTFITS).map(value => {
    const outfit = record(value, '穿搭');
    const id = uniqueIdentifier(outfit.id, '穿搭', outfitIds);
    const references = list(outfit.itemIds, '穿搭單品', 30);
    if (!references.length || new Set(references).size !== references.length || references.some(itemId => !itemIds.has(itemId))) fail('穿搭含有重複或不存在的衣物。');
    return { id, name: string(outfit.name, '穿搭名稱', 120), itemIds: [...references], createdAt: timestamp(outfit.createdAt, '穿搭') };
  });
  const logs = list(data.logs, '日曆紀錄', MAX_LOGS).map(value => {
    const log = record(value, '日曆紀錄');
    const id = uniqueIdentifier(log.id, '日曆紀錄', logIds);
    if (!outfitIds.has(log.outfitId)) fail('日曆含有不存在的穿搭。');
    if (!['planned', 'worn'].includes(log.status)) fail('日曆紀錄狀態不正確。');
    return { id, date: calendarDate(log.date), outfitId: log.outfitId, status: log.status };
  });
  return { version: 1, items, outfits, logs };
}

export function deleteItem(state, id) {
  const items = state.items.filter(item => item.id !== id);
  const outfits = state.outfits.map(outfit => ({ ...outfit, itemIds: outfit.itemIds.filter(itemId => itemId !== id) })).filter(outfit => outfit.itemIds.length);
  const remainingOutfits = new Set(outfits.map(outfit => outfit.id));
  const logs = state.logs.filter(log => remainingOutfits.has(log.outfitId));
  return { ...state, items, outfits, logs };
}

export function deleteOutfit(state, id) {
  return { ...state, outfits: state.outfits.filter(outfit => outfit.id !== id), logs: state.logs.filter(log => log.outfitId !== id) };
}

function wornLogs(state) {
  const today = todayLocal();
  return state.logs.filter(log => log.status === 'worn' && log.date <= today);
}

export function getItemWearCount(state, id) {
  const containingOutfits = new Set(state.outfits.filter(outfit => outfit.itemIds.includes(id)).map(outfit => outfit.id));
  return wornLogs(state).filter(log => containingOutfits.has(log.outfitId)).length;
}

export function getStats(state) {
  const logs = wornLogs(state);
  const outfitsById = new Map(state.outfits.map(outfit => [outfit.id, outfit]));
  const wearCounts = new Map(state.items.map(item => [item.id, 0]));
  for (const log of logs) {
    for (const id of new Set(outfitsById.get(log.outfitId)?.itemIds ?? [])) {
      if (wearCounts.has(id)) wearCounts.set(id, wearCounts.get(id) + 1);
    }
  }
  const wornItems = [...wearCounts.values()].filter(count => count > 0).length;
  const colors = new Map();
  const brands = new Map();
  for (const item of state.items) {
    const colorKey = `${item.color}|${item.colorHex.toLowerCase()}`;
    const current = colors.get(colorKey) ?? { name: item.color, hex: item.colorHex.toLowerCase(), count: 0 };
    current.count += 1;
    colors.set(colorKey, current);
    if (item.brand.trim()) brands.set(item.brand.trim(), (brands.get(item.brand.trim()) ?? 0) + 1);
  }
  return {
    totalItems: state.items.length,
    totalOutfits: state.outfits.length,
    wornItems,
    utilization: state.items.length ? Math.round(wornItems / state.items.length * 100) : 0,
    totalWears: logs.length,
    categoryCounts: CATEGORIES.map(name => ({ name, count: state.items.filter(item => item.category === name).length })),
    colorCounts: [...colors.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'zh-Hant')),
    brandCounts: [...brands].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'zh-Hant')),
    leastWorn: state.items.map(item => ({ item, count: wearCounts.get(item.id) ?? 0 })).sort((a, b) => a.count - b.count || a.item.name.localeCompare(b.item.name, 'zh-Hant')),
  };
}
