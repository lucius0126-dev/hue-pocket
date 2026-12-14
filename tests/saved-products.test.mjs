import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { productId, isSavedProduct, resolveProduct, withSavedProducts } from '../wardrobe/saved-products.js';
import { validateBackup } from '../wardrobe/domain.js';
import { activeProducts } from '../wardrobe/shopping.js';
import { priceLines } from '../wardrobe/look-pricing.js';
import { outfit } from '../wardrobe/tryon-transport.js';

const url = 'https://shop.example/items/001?shade=black';
const product = Object.freeze({
  id: productId(url), source: 'catalog', url, brand: '品牌', name: '小托特包', category: '包款',
  color: '黑色', colorHex: '#232323', season: '四季', image: 'https://shop.example/1.jpg',
  price: 1180, currency: 'TWD'
});
const index = new Map([[product.id, product]]);

test('keys are stable across runtimes and distinguish exact variant URLs', () => {
  assert.equal(product.id, 'linked-product-f9c706360eebfa75');
  assert.equal(productId('https://shop.example/%20台灣/書包?color=藍&size=S'), 'linked-product-1aeabac3e3f5c77b');
  assert.notEqual(productId(url + '&size=M'), product.id);
  assert.equal(productId(undefined), '');
});

test('saving a mixed outfit adds only missing products and keeps all previous edits', () => {
  const user = Object.freeze({id:'personal', source:'user'});
  const other = Object.freeze({id:'demo-1', source:'demo'});
  const closet = Object.freeze([user, other]);
  const items = withSavedProducts(closet, [user, null, other, product, product]);
  assert.deepEqual(items.slice(0,2), closet);
  assert.equal(items.length, 3);
  const saved = items[2];
  assert.ok(isSavedProduct(saved));
  assert.match(saved.image, /^data:image\/png;base64,iVBORw0KGgo/);
  assert.equal(saved.id, product.id);
  assert.equal(saved.brand, product.brand);
  assert.doesNotMatch(JSON.stringify(saved), /https:|price|currency/);
  const edited = Object.freeze({...saved, name:'週末包', favorite:true});
  assert.deepEqual(withSavedProducts([edited], [product]), [edited]);
  assert.deepEqual(withSavedProducts(closet, [null, { ...product, state:'removed' }]), closet);
});

test('validated backups rehydrate from live data and use the same SKU for labels and try-on', async () => {
  const [saved] = withSavedProducts([], [product]);
  const data = {
    version:1, items:[{...saved, name:'週末包', favorite:true, brand:'自行改名', url:'https://invalid.example'}],
    outfits:[{id:'look',name:'星期六',itemIds:[product.id],createdAt:saved.createdAt}], logs:[]
  };
  const [item] = validateBackup(JSON.parse(JSON.stringify(data))).items;
  assert.ok(isSavedProduct(item));
  const live = Object.freeze({...product, name:'最新上架名稱', price:950, image:'https://shop.example/2.jpg'});
  const result = resolveProduct(Object.freeze(item), new Map([[live.id, live]]));
  assert.deepEqual(result, {...live, name:item.name, favorite:true, createdAt:item.createdAt});
  assert.equal(item.source, 'demo');
  const [line] = priceLines([result]);
  assert.equal(line.similar, false);
  assert.equal(line.price, 950);
  assert.equal(line.url, url);
  assert.deepEqual(await outfit([result]), [{url}]);
});

test('private images, ordinary demos, missing products and mismatched records remain untouched', () => {
  const [saved] = withSavedProducts([], [product]);
  for (const item of [null, undefined, product, {...saved,source:'user'}, {...saved,id:'gallery-bag-01'},
    {...saved,image:'./assets/bag-tan.svg'}, {...saved,category:'外套'}]) {
    assert.strictEqual(resolveProduct(item,index), item);
  }
  for (const patch of [{availability:'soldout'}, {state:'removed'}, {source:'user'}, {id:'bad'}, {url:url+'2'}]) {
    assert.strictEqual(resolveProduct(saved, new Map([[saved.id, {...product,...patch}]])), saved);
  }
  assert.strictEqual(resolveProduct(saved, new Map()), saved);
  assert.strictEqual(resolveProduct(saved, undefined), saved);
  const privateItem = {...saved, source:'user'};
  assert.deepEqual(withSavedProducts([privateItem], [product]), [privateItem]);
});

test('all published catalog keys are unique and round-trip through the original backup schema', () => {
  const dir = new URL('../scripts/', import.meta.url);
  const rows = readdirSync(dir).filter(f=>/^catalog-.*\.json$/.test(f)).flatMap(f =>
    JSON.parse(readFileSync(new URL(f, dir), 'utf8')));
  const products = activeProducts(rows);
  const byId = new Map(activeProducts([...rows].reverse()).map(p=>[p.id,p]));
  assert.ok(products.length);
  assert.equal(byId.size, products.length);
  const items = withSavedProducts([], products);
  const backup = validateBackup({version:1, items, outfits:[], logs:[]});
  assert.deepEqual(backup.items.map(i=>resolveProduct(i,byId).url), products.map(i=>i.url));
});
