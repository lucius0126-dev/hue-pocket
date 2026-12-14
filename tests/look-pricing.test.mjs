import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOG } from '../wardrobe/gallery-data.js';
import { referenceFor } from '../wardrobe/references.js';
import { createDemoState } from '../wardrobe/samples.js';
import { priceLines } from '../wardrobe/look-pricing.js';

const sample = slug => CATALOG.find(i=>i.id==='gallery-'+slug);
const product = Object.freeze({
  id:'linked-product-23', source:'catalog', category:'外套', brand:'品牌',
  name:'長版風衣', url:'https://shop.example/item', price:12500, currency:'TWD', priceAt:'2026-12-01'
});

test('mixed looks skip personal items and preserve source order and the real model names',()=>{
  const items = [
    {...sample('top-01'),source:'user',name:'私人資料'},
    sample('sneakers-03'),sample('bag-12'),sample('accessory-11'),product
  ];
  const lines = priceLines(items);
  assert.deepEqual(lines.map(i=>[i.brand,i.priceLabel,i.similar]),[
    ['adidas','NT$ 3,480',true],['UNIQLO','NT$ 390',true],['UNIQLO','NT$ 590',true],['品牌','NT$ 12,500',false],
  ]);
  assert.match(lines[0].model,/Handball Spezial BD7633/);
  assert.match(lines[1].url,/productCode=u0000000052704$/);
  assert.match(lines[2].url,/productCode=u0000000055865$/);
  assert.equal(lines[3].url,product.url);
  assert.equal(lines[3].priceAt,product.priceAt);
  assert.deepEqual(priceLines([null,{source:'user',brand:'adidas'},{}]),[]);
});

test('all gallery rows and legacy samples retain their source, with no invented prices',()=>{
  const lines=priceLines(CATALOG);
  assert.equal(lines.length,CATALOG.length);
  for (const [n,line] of lines.entries()) {
    const item=CATALOG[n];
    assert.equal(line.id,item.id);
    assert.equal(line.brand,referenceFor(item).brand);
    assert.equal(line.name,item.name);
    assert.equal(line.similar,true);
    assert.ok(line.model);
    assert.equal(new URL(line.url).protocol,'https:');
    if (line.price===null) {
      assert.equal(line.priceLabel,'台幣價格未提供');
      assert.equal(line.priceAt,null);
    } else {
      assert.ok(line.price>0);
      assert.match(line.priceLabel,/^(約 )?NT\$ \d{1,3}(,\d{3})*$/);
    }
  }
  for (const line of priceLines(createDemoState().items)) {
    assert.notEqual(line.brand,'示範單品');
    assert.match(line.url,/^https:\/\//);
  }
  const [stripes,jacket,bag]=priceLines([sample('top-22'),sample('boutique-07'),sample('bag-13')]);
  assert.deepEqual([stripes.price,jacket.price,bag.price],[799,406700,217000]);
  assert.match(stripes.url,/1357089005/);
  assert.match(jacket.url,/chanel.com\/tw\/fashion\/p\/P83373/);
});

test('foreign, absent, unavailable and malformed prices are never labeled NT dollars',()=>{
  for (const overrides of [
    {currency:'USD'},{currency:'JPY'},{currency:undefined},{price:0},{price:-1},{price:Infinity},
    {price:'300'},{price:NaN},{price:null},{availability:'soldout'},{state:'removed'},
    {url:'javascript:alert(1)'},{url:'https://domain.test@evil.example/'},{url:'http://shop.example/item'}
  ]) {
    const [line]=priceLines([{...product,...overrides}]);
    assert.equal(line.price,null);
    assert.equal(line.priceLabel,'台幣價格未提供');
    if (overrides.url || overrides.state || overrides.availability) assert.equal(line.url,null);
  }
  const [unknown]=priceLines([{source:'demo',brand:'範例',ref:{url:'https://bad.example'},price:321,currency:'TWD'}]);
  assert.equal(unknown.price,null);
  assert.equal(unknown.url,null);
});

test('the complete current gallery has sourced amounts, with explicit estimates for foreign references',()=>{
  const lines=priceLines(CATALOG);
  assert.equal(lines.filter(i=>i.price>0 && i.url).length,244);
  const converted=lines.filter(i=>i.note);
  assert.deepEqual(converted.map(i=>i.price),[1101,1641,2630,1492,4610,2288,2288]);
  for (const line of converted) {
    assert.equal(line.approximate,true);
    assert.match(line.priceLabel,/^約 NT\$ /);
    assert.match(line.note,/33\.165/);
  }
  assert.equal(lines.find(i=>i.id==='gallery-streetwear-04').price,13017);
  assert.match(lines.find(i=>i.id==='gallery-streetwear-06').url,/us\.aape\.com/);
});

test('live catalog overrides are bound to the product URL, brand and category',()=>{
  const shoe=sample('sneakers-01');
  const [saved]=priceLines([shoe]);
  const live={...product,url:saved.url,brand:saved.brand,category:shoe.category,price:2850};
  const [updated]=priceLines([shoe],[live]);
  assert.equal(updated.price,2850);
  assert.equal(updated.priceAt,live.priceAt);
  assert.equal(updated.similar,true);
  for (const mismatch of [{brand:'other'},{category:'配件'},{url:'https://shop.example/elsewhere'}]) {
    assert.deepEqual(priceLines([shoe],[{...live,...mismatch}]),[saved]);
  }
  assert.equal(priceLines([shoe],[{...live,currency:'HKD'}])[0].price,null);
  assert.equal(priceLines([shoe],[{...live,availability:'soldout'}])[0].url,null);
});
