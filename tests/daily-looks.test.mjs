import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dailyLooks } from '../wardrobe/daily-looks.js';
import { STYLES, CATALOG } from '../wardrobe/gallery-data.js';
import { SHOWCASES } from '../wardrobe/recommend.js?v=daily1';
import { activeProducts } from '../wardrobe/shopping.js';

const scripts=new URL('../scripts/',import.meta.url);
const products=readdirSync(scripts).filter(f=>/^catalog-.*\.json$/.test(f)).flatMap(f=>
  JSON.parse(readFileSync(new URL(f,scripts),'utf8')).map(p=>({
    ...p,group:f.split(/[-.]/)[1],newBrand:f.endsWith('-20261214.json'),
  })));
const catalog=Object.freeze(activeProducts(products).map(Object.freeze));
const day='2026-12-14';
const pieces=looks=>looks.flatMap(l=>l.items);
const key=look=>look.items.map(i=>i.id).sort().join('|');

function check(looks) {
  assert.equal(looks.length,30);
  assert.equal(new Set(looks.map(key)).size,30);
  for (const [i,look] of looks.entries()) {
    assert.equal(look.style,STYLES[i%STYLES.length]);
    assert.ok(look.title && look.reason);
    assert.doesNotMatch(look.title+look.reason,/undefined/);
    const cats=new Set(look.items.map(i=>i.category));
    assert.equal(cats.size,look.items.length);
    assert.ok(cats.has('鞋履') && cats.has('包款'));
    assert.equal(cats.has('上衣'),!cats.has('洋裝'));
    assert.equal(cats.has('下身'),!cats.has('洋裝'));
    assert.ok(look.items.every(item=>['catalog','demo'].includes(item.source)));
  }
}

test('30 complete looks rotate through five styles, favour new products and mix brands',()=>{
  const looks=dailyLooks(catalog,day),items=pieces(looks);
  check(looks);
  assert.ok(looks.every(l=>new Set(l.items.map(i=>i.brand)).size>=2));
  assert.ok(items.every(i=>i.source==='catalog' && i.url && i.image));
  assert.ok(items.filter(i=>i.newBrand).length>items.length/2);
  assert.equal(new Set(items.map(i=>i.id)).size,items.length);
});

test('a fixed day and batch are independent of product order, the next day or batch refreshes outfits',()=>{
  const today=dailyLooks(catalog,day);
  assert.deepEqual(dailyLooks(activeProducts([...products].reverse()),day,0),today);
  const keys=new Set(today.map(key));
  for (const other of [dailyLooks(catalog,'2026-12-15'),dailyLooks(catalog,day,1)]) {
    check(other);
    assert.ok(other.filter(l=>!keys.has(key(l))).length>=25);
  }
});

test('winter looks have an outer layer and summer avoids heavy layers',()=>{
  for (const source of [catalog,[]]) {
    const winter=dailyLooks(source,'2027-01-10');
    const summer=dailyLooks(source,'2027-07-10');
    check(winter);
    check(summer);
    assert.ok(winter.every(l=>l.items.some(i=>i.category==='外套')));
    assert.ok(pieces(winter).every(i=>i.season!=='夏季'));
    assert.ok(pieces(summer).every(i=>i.category!=='外套' && i.season!=='冬季'));
  }
});

test('gallery-only mode refreshes offline without altering the original featured looks',()=>{
  const saved=JSON.stringify(SHOWCASES);
  const looks=dailyLooks([],day);
  check(looks);
  const ids=new Set(CATALOG.map(i=>i.id));
  assert.ok(pieces(looks).every(i=>i.source==='demo' && ids.has(i.id)));
  assert.notDeepEqual(looks.map(key),dailyLooks([],day,1).map(key));
  assert.equal(JSON.stringify(SHOWCASES),saved);
});

test('a partial feed excludes private and unavailable items and fills missing slots with samples',()=>{
  const bag=catalog.find(i=>i.category==='包款' && i.season==='四季');
  const rows=[bag,bag,{...bag,id:'private',source:'user'},
    {...bag,id:'sold',availability:'soldout'},{...bag,id:'removed',state:'removed'}];
  const looks=dailyLooks(rows,day);
  check(looks);
  assert.deepEqual(pieces(looks).filter(i=>i.source==='catalog').map(i=>i.id),[bag.id]);
});
