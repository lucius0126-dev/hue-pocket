import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { CATEGORIES } from '../wardrobe/domain.js';
import { recommend, SHOWCASES, sampleById } from '../wardrobe/recommend.js';
import { activeProducts, mixBrands, productLooks } from '../wardrobe/shopping.js';

const scripts=new URL('../scripts/',import.meta.url);
const rows=readdirSync(scripts).filter(f=>/^catalog-.*\.json$/.test(f)).flatMap(f=>
  JSON.parse(readFileSync(new URL(f,scripts),'utf8')).map(p=>({
    ...p, group:f.split(/[-.]/)[1], newBrand:f.endsWith('-20261214.json'),
  })));
const catalog=Object.freeze(mixBrands(activeProducts(rows)).map(Object.freeze));
const sku=category=>catalog.find(i=>i.newBrand && i.category===category);
const ownTop={...sku('上衣'),id:'my-top',source:'user',season:'四季'};
const ownBottom={...sku('下身'),id:'my-bottom',source:'user',season:'四季'};

test('regular recommendations can use new products while retaining the original gallery',()=>{
  const before=recommend([]);
  const looks=recommend([],{catalog});
  assert.equal(looks.length,6);
  assert.ok(looks.some(l=>l.items.some(i=>i.source==='catalog' && i.newBrand)));
  assert.deepEqual(recommend([]),before);
  assert.ok(before.every(l=>l.items.every(i=>sampleById(i.id))));
  assert.equal(SHOWCASES.length,30);
  assert.ok(SHOWCASES.every(l=>l.items.length && l.items.every(i=>sampleById(i.id)===i)));
});

test('a chosen product in each category keeps its original SKU after filtering and changing pages',()=>{
  const filtered=catalog.filter(i=>i.newBrand).reverse();
  for (const category of CATEGORIES) {
    const anchor=sku(category);
    const looks=recommend([],{catalog:filtered,anchorId:anchor.id,page:2});
    assert.ok(looks.length,category);
    for (const look of looks) {
      const chosen=look.items.filter(i=>i.category===category);
      assert.equal(chosen.length,1);
      for (const key of ['id','brand','source','url','image','price']) assert.equal(chosen[0][key],anchor[key]);
      assert.equal(new Set(look.items.map(i=>i.id)).size,look.items.length);
      assert.doesNotMatch(look.title+look.reason,/undefined/);
    }
  }
});

test('a selected closet piece wins an ID collision and a missing category can use either source',()=>{
  const bottom=sku('下身');
  const options={catalog:[{...bottom,id:ownTop.id},bottom,bottom],anchorId:ownTop.id,includeSamples:false};
  const looks=recommend([ownTop],options);
  assert.equal(looks.length,1);
  assert.deepEqual(looks[0].items.map(i=>i.id),[ownTop.id,bottom.id]);
  assert.equal(looks[0].items[0].source,'user');
  const galleryTop=sampleById('gallery-top-01');
  const mixed=recommend([],{catalog:[bottom],anchorId:bottom.id});
  assert.ok(mixed.some(l=>l.items.some(i=>i.source==='demo' && i.category==='上衣')));
  assert.ok(recommend([],{catalog,anchorId:galleryTop.id}).every(l=>l.items.includes(galleryTop)));
});

test('private-only mode excludes catalog and gallery even for a prior catalog selection',()=>{
  const options={catalog,ownOnly:true,anchorId:sku('鞋履').id};
  assert.deepEqual(recommend([ownTop],options),[]);
  const looks=recommend([ownTop,ownBottom,sku('鞋履'),sampleById('gallery-bag-01')],options);
  assert.deepEqual(looks.map(l=>l.items.map(i=>i.id)),[[ownTop.id,ownBottom.id]]);
});

test('season checks apply to catalog pieces and preserve the warning on a chosen winter jacket',()=>{
  const jacket=catalog.find(i=>i.category==='外套' && i.season==='冬季');
  const hot={catalog:[jacket],weather:{feels:31},includeSamples:false};
  assert.ok(recommend([ownTop,ownBottom],hot).every(l=>l.items.every(i=>i.id!==jacket.id)));
  const [look]=recommend([ownTop,ownBottom],{...hot,anchorId:jacket.id});
  assert.ok(look.items.some(i=>i.id===jacket.id));
  assert.match(look.warning,/指定單品/);
});

test('shop-only recommendations still enforce per-item TWD budgets except for the anchor',()=>{
  const anchor={...sku('上衣'),price:5000};
  const bottom={...sku('下身'),price:1000,currency:'TWD'};
  const shoes={...sku('鞋履'),price:1001,currency:'TWD'};
  const bag={...sku('包款'),price:10,currency:'USD'};
  const looks=productLooks([anchor,bottom,shoes,bag],anchor,{budget:1000,closet:[ownTop,ownBottom]});
  assert.deepEqual(looks.map(l=>l.items.map(i=>i.id)),[[anchor.id,bottom.id]]);
});
