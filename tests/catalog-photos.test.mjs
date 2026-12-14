import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { allowsCatalogPhoto } from '../wardrobe/catalog-photos.js';
import { activeProducts, mixBrands, productLooks } from '../wardrobe/shopping.js';

const scripts = new URL('../scripts/',import.meta.url);
const rows = readdirSync(scripts).filter(f => /^catalog-.*\.json$/.test(f)).flatMap(f =>
  JSON.parse(readFileSync(new URL(f,scripts),'utf8')).map(p=>({...p,group:f.split(/[-.]/)[1],newBrand:f.endsWith('-20261214.json')})));

test('every published SKU has a trusted photo host and can appear in the shop',()=>{
  for(const row of rows) assert.ok(allowsCatalogPhoto(new URL(row.image)),row.brand);
  assert.equal(activeProducts(rows).length,rows.length);
  for(const src of ['https://example.com/','http://img.yec.tw/p','https://img.yec.tw.bad.example/',
    'https://admin@img.yec.tw/','https://img.yec.tw:8000/']){
    assert.equal(allowsCatalogPhoto(new URL(src)),false);
  }
});

test('each new label appears on the first page of the new group and can anchor a look',()=>{
  const pool=mixBrands(activeProducts(rows));
  const first=pool.filter(p=>p.newBrand).slice(0,20);
  assert.equal(new Set(first.map(p=>p.brand)).size,20);
  for(const item of first){
    const looks=productLooks(pool,item);
    assert.ok(looks.length>0 && looks.every(l=>l.items.some(i=>i.url===item.url)),item.brand);
  }
});
