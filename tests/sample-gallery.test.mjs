import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createStyling} from '../wardrobe/styling.js';
import {activeProducts,mixBrands} from '../wardrobe/shopping.js';
import {CATALOG} from '../wardrobe/gallery-data.js';

const items=mixBrands(activeProducts(['fashion','luxury','sport'].flatMap(group=>
  JSON.parse(readFileSync(new URL('../scripts/catalog-'+group+'-20261214.json',import.meta.url)))
    .map(p=>({...p,group,newBrand:true})))));
const catalog={status:'ready',byId:new Map(items.map(p=>[p.id,p])),items};
const ui=(data=catalog)=>createStyling({catalog:data,esc:String,icon:()=>'',render(){}});

test('sample closet includes the latest brands, their original SKU links and AI samples',()=>{
  const view=ui();
  const initial=view.show([],'samples');
  assert.ok(initial.includes('範例衣櫥 · '+(CATALOG.length+items.length)));
  assert.ok(initial.includes('data-source="demo"'));
  assert.ok(initial.includes('data-source="catalog"'));
  view.act({action:'gallery-source',value:'new'});
  const fresh=view.show([],'samples');
  assert.ok(fresh.includes('新加入 '+items.length));
  assert.equal((fresh.match(/class="example-card"/g)||[]).length,30);
  assert.equal(fresh.includes('data-source="demo"'),false);
  for(const brand of new Set(items.map(p=>p.brand))){
    const product=items.find(i=>i.brand===brand);
    assert.ok(fresh.includes('data-id="'+product.id+'"'));
    assert.ok(fresh.includes('href="'+new URL(product.url).href.replaceAll('&','&amp;')+'"'),brand);
  }
  view.act({action:'gallery-category',value:'鞋履'});
  const shoes=view.show([],'samples');
  assert.ok(shoes.includes('data-id="'+items.find(p=>p.category==='鞋履').id+'"'));
  assert.ok(!shoes.includes('data-id="'+items.find(p=>p.category==='包款').id+'"'));
  view.act({action:'gallery-source',value:'demo'});
  const original=view.show([],'samples');
  assert.ok(original.includes('data-source="demo"'));
  assert.equal(original.includes('data-source="catalog"'),false);
  assert.equal((view.show([],'looks').match(/class="look"/g)||[]).length,30);
});

test('a failed shop request preserves the original closet and offers retry',()=>{
  const html=ui({...catalog,items:[],status:'failed'}).show([],'samples');
  assert.match(html,/data-action="retry-gallery"/);
  assert.match(html,/data-source="demo"/);
  assert.ok(!html.includes('data-source="catalog"'));
});
