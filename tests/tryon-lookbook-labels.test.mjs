import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOG } from '../wardrobe/gallery-data.js';

const sample=slug=>CATALOG.find(item=>item.id==='gallery-'+slug);
const shoe=sample('sneakers-03');
const own={source:'user',category:'上衣',name:'private-title',brand:'private-brand',url:'https://private.test/',
  price:1880,image:'data:image/png;base64,iVBORw0KGgo=',originalImage:'private-original'};
const product={id:'linked-product-23',source:'catalog',category:'鞋履',brand:'Brand',name:'白色球鞋 SKU-23',
  url:'https://shop.example/23',image:'https://images.example/23.jpg',colorHex:'#f9f9f9',price:2150,currency:'TWD'};

// A fresh module has no in-memory labels, like a reload in the same tab.
let serial=0;
const reload=()=>import('../wardrobe/brand-labels.js?lookbook-test='+(++serial));
function tab(t){
  const store=new Map(),prev=Object.getOwnPropertyDescriptor(globalThis,'sessionStorage');
  Object.defineProperty(globalThis,'sessionStorage',{configurable:true,value:{
    getItem:key=>store.get(key)??null,
    setItem:(key,value)=>store.set(key,value),
    removeItem:key=>store.delete(key)
  }});
  t.after(()=>{
    if(prev)Object.defineProperty(globalThis,'sessionStorage',prev);
    else delete globalThis.sessionStorage;
  });
  return store;
}

test('selected pieces remain ordered with their own thumbnails, reference models and TWD prices',async t=>{
  const storage=tab(t);
  const {rememberLabels,getLookbookItems,brandLabels}=await reload();
  const items=[own,shoe,product,sample('boutique-11')];
  rememberLabels('look',items,true);
  const labels=await getLookbookItems('look',true);
  assert.equal(labels.length,4);
  assert.deepEqual(labels[0],{category:'上衣',name:'上衣',brand:'我的衣櫥',price:'',image:own.image,url:null,model:'',similar:false});
  assert.equal(labels[1].brand,'adidas');
  assert.equal(labels[1].category,'鞋履');
  assert.match(labels[1].model,/Handball Spezial BD7633/);
  assert.equal(labels[1].image,shoe.image);
  assert.match(labels[1].url,/bd7633/i);
  assert.equal(labels[1].price,'NT$ 3,480');
  assert.equal(labels[1].similar,true);
  assert.deepEqual(labels[2],{category:'鞋履',name:product.name,brand:product.brand,price:'NT$ 2,150',
    image:product.image,url:product.url,model:product.name,similar:false});
  assert.equal(labels[3].price,'約 NT$ 2,630');
  assert.doesNotMatch(JSON.stringify(labels),/private-|private\.test/);
  assert.doesNotMatch(brandLabels(items,'side'),/private-|我的衣櫥|data:image/);
  const [saved]=storage.values();
  assert.deepEqual(Object.keys(JSON.parse(saved)).sort(),['expires','job','refs']);
  assert.deepEqual(JSON.parse(saved).refs,[{id:shoe.id},{url:product.url},{id:'gallery-boutique-11'}]);
  assert.doesNotMatch(saved,/private|data:image|我的衣櫥|上衣|SKU-23/);
});

test('reload resolves exact public URLs, ignores injected fields and never restores owner photos',async t=>{
  const storage=tab(t);
  const first=await reload();
  first.rememberLabels('saved',[own,shoe,product],true);
  const [[key,record]]=storage;
  storage.set(key,JSON.stringify({...JSON.parse(record),order:[own],rows:[own]}));
  const other={...product,url:'https://shop.example/24',name:'Blue shoe',image:'https://images.example/24.jpg'};
  const fetch=t.mock.method(globalThis,'fetch',async url=>{
    assert.equal(url,'./products.json');
    return Response.json({items:[other,{...product,price:2050}]});
  });
  const restored=await reload();
  assert.deepEqual(await restored.getLookbookItems('saved',false),[]);
  assert.deepEqual(await restored.getLookbookItems('different',true),[]);
  const labels=await restored.getLookbookItems('saved',true);
  assert.equal(labels.length,2);
  assert.equal(labels[0].image,shoe.image);
  assert.equal(labels[1].url,product.url);
  assert.equal(labels[1].image,product.image);
  assert.equal(labels[1].price,'NT$ 2,050');
  assert.equal(fetch.mock.callCount(),1);
  assert.doesNotMatch(JSON.stringify(labels),/private|data:image|Blue shoe/);
});

test('unavailable prices remain blank and unsafe image sources never reach the viewer',async t=>{
  tab(t);
  const labels=await reload();
  labels.rememberLabels('unsafe',[
    {...own,image:'data:image/svg+xml;base64,AAAA'},
    {...own,image:'https://private.test/1.jpg'},
    {...product,url:'javascript:alert(1)',image:'http://shop.example/unsafe.jpg'},
    {...product,image:'https://name:password@shop.example/1.jpg',currency:'USD'},
    {...product,image:'javascript:alert(1)',availability:'soldout'},
    {...product,price:null}
  ],false);
  const rows=await labels.getLookbookItems('unsafe',false);
  assert.equal(rows.length,6);
  assert.ok(rows.every(row=>row.price===''&&(!row.url||row.url.startsWith('https://'))));
  assert.ok(rows.slice(0,5).every(row=>row.image===''));
  assert.equal(rows[2].url,null);
  assert.equal(rows[4].url,null);
});

test('private-only pictures disappear after reload, expiry, replacement or deletion',async t=>{
  const storage=tab(t);
  const api=await reload();
  const now=Date.now();
  t.mock.method(Date,'now',()=>now);
  api.rememberLabels('a',[own],true);
  assert.equal((await api.getLookbookItems('a',true))[0].image,own.image);
  assert.deepEqual(await (await reload()).getLookbookItems('a',true),[]);
  api.rememberLabels('b',[own],true);
  assert.deepEqual(await api.getLookbookItems('a',true),[]);
  api.rememberLabels('paired',[own],false);
  api.dropLabels('b',true);
  assert.deepEqual(await api.getLookbookItems('b',true),[]);
  assert.equal((await api.getLookbookItems('paired',false)).length,1);
  Date.now.mock.mockImplementation(()=>now+900000);
  assert.deepEqual(await api.getLookbookItems('paired',false),[]);
  assert.equal(storage.size,0);
});
