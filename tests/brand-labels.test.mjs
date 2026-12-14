import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CATALOG } from '../wardrobe/gallery-data.js';
import { brandLabels, numberFor, rememberLabels, dropLabels, showLabels } from '../wardrobe/brand-labels.js';
const item=slug=>CATALOG.find(i=>i.id==='gallery-'+slug);
const own={...item('top-01'),source:'user',name:'NEVER-SHOW',image:'data:image/png;base64,xxxx'};
const hat=item('accessory-11'),bag=item('bag-12'),shoes=item('sneakers-03');
test('number only the sample clothing, and never include private details when reopening',async()=>{
 const list=[own,shoes,hat,bag];
 assert.equal(brandLabels([own]),'');
 assert.equal(numberFor(list,own),'');
 assert.match(numberFor(list,shoes),/>01</);
 assert.match(numberFor(list,bag),/>03</);
 assert.doesNotMatch(brandLabels(list),/NEVER-SHOW|data:image/);
 const records=new Map();
 globalThis.sessionStorage={getItem:k=>records.get(k),setItem:(k,v)=>records.set(k,v),removeItem:k=>records.delete(k)};
 try{
  rememberLabels('first',list,true);
  assert.doesNotMatch(JSON.stringify([...records]),/NEVER-SHOW|data:image|top-01/);
  await showLabels({},'different',true,()=>true);
  await showLabels({},'first',false,()=>true);
  await showLabels({},'first',true,()=>false);
  dropLabels('first',true);
  assert.equal(records.size,0);
  await showLabels({},'first',true,()=>true);
 }finally{delete globalThis.sessionStorage;}
});
test('unquoted prices are not passed off as the total and customer text is escaped',()=>{
 const unknown={id:'x',source:'catalog',brand:'<sale>',name:'<details>',url:'javascript:1',category:'上衣',currency:'HKD',price:100};
 const html=brandLabels([hat,unknown,bag],'side');
 assert.match(html,/已標價 2 件小計/);
 assert.match(html,/洽品牌/);
 assert.match(html,/&lt;sale&gt;/);
 assert.doesNotMatch(html,/javascript:|<sale>|<details>|參考合計/);
})
