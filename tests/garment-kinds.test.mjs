import test from 'node:test';
import assert from 'node:assert/strict';
import { allowedKind, garmentKind } from '../wardrobe/garment-kinds.js';
import { outfit } from '../wardrobe/tryon-transport.js';
import { createDemoState } from '../wardrobe/samples.js';
import { CATALOG } from '../wardrobe/gallery-data.js';

test('only canonical category-specific garment names cross the wire', () => {
  for (const [category, names] of [
    ['下身',['短裙','迷你裙','長裙','中長裙','裙','短褲','牛仔褲','褲','寬褲']],
    ['外套',['長袖外套','短袖外套','背心','長大衣','長袖毛絨外套']],
  ]) {
    for (const name of names) {
      assert.equal(allowedKind(category,name),name);
      assert.equal(garmentKind({category,name:'我的'+name,source:'user'}),name);
      assert.equal(allowedKind(category,'我的'+name),undefined);
      assert.equal(allowedKind(category,name+'\n'),undefined);
      assert.equal(allowedKind('上衣',name),undefined);
    }
  }
  for (const name of [null,undefined,{},['長裙'],'長袖外套','裙子','toString','']) {
    assert.equal(allowedKind('下身',name),undefined);
  }
});

test('a valid selection overrides the item title and uncertain labels stay unspecified', () => {
  assert.equal(garmentKind({category:'下身',name:'短褲',tryonKind:'長裙'}),'長裙');
  assert.equal(garmentKind({category:'外套',name:'我的大衣',tryonKind:'背心'}),'背心');
  assert.equal(garmentKind({category:'外套',name:'我的大衣',tryonKind:'長裙'}),undefined);
  for (const name of ['IMG_0248','兩件式裙褲','機能下身',null]) {
    assert.equal(garmentKind({category:'下身',name}),undefined);
  }
  for (const name of ['短版牛仔外套','長版外套','斜紋軟呢外套','我的新單品']) {
    assert.equal(garmentKind({category:'外套',name}),undefined);
  }
  assert.equal(garmentKind({category:'下身',name:'黑色牛仔短褲'}),'短褲');
  assert.equal(garmentKind({category:'下身',name:'中長版 百褶裙'}),'中長裙');
  assert.equal(garmentKind({category:'外套',name:'短版 長袖 西裝外套'}),'長袖外套');
  assert.equal(garmentKind({category:'外套',name:'長版毛絨背心'}),'背心');
  assert.equal(garmentKind({category:'外套',name:'羊羔絨短袖外套'}),'短袖外套');
});

test('legacy wardrobe and gallery samples retain kind, including midi skirts', () => {
  const demo=createDemoState().items.filter(i=>i.category==='下身');
  assert.deepEqual(demo.map(garmentKind),['牛仔褲','褲','長裙']);
  for (const [cut, expected] of [
    ['高腰百褶短裙','短裙'],['百褶中長裙','中長裙'],['A 字中長裙','中長裙'],
    ['打褶傘襬長裙','長裙'],['高腰斜口袋寬褲','寬褲'],['絨毛寬版開襟衫','長袖毛絨外套'],
  ]) {
    assert.equal(garmentKind(CATALOG.find(item=>item.cut===cut)),expected,cut);
  }
});

test('outfit keeps the selected photo and kind without exposing private labels or notes', async t => {
  const image='data:image/jpeg;base64,/9j/2Q==';
  const src='data:image/png;base64,AAAA';
  const urls=[];
  class TestImage {
    naturalWidth=640;
    naturalHeight=800;
    async decode() { urls.push(this.src); }
  }
  const canvas={getContext:()=>({fillRect(){},drawImage(){}}),toDataURL:()=>image};
  const document={createElement:()=>canvas};
  for (const [key,value] of Object.entries({Image:TestImage,document})) {
    const prior=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true});
    t.after(()=>prior?Object.defineProperty(globalThis,key,prior):delete globalThis[key]);
  }
  const personal={source:'user',id:'private-id',image:src,originalImage:'private-photo',note:'private'};
  const url='https://example.org/trousers';
  const payload=await outfit([
    {...personal,category:'下身',name:'私人紀念長裙'},
    {...personal,category:'外套',name:'私人姓名',tryonKind:'長袖毛絨外套'},
    {...personal,category:'外套',name:'IMG_4444',tryonKind:'私人名單'},
    {...personal,category:'上衣',name:'背心',tryonKind:'背心'},
    {source:'catalog',url,category:'下身',name:'寬褲',tryonKind:'短裙'},
  ]);
  assert.deepEqual(urls,[src,src,src,src]);
  assert.deepEqual(JSON.parse(JSON.stringify(payload)),[
    {category:'下身',name:'長裙',image},
    {category:'外套',name:'長袖毛絨外套',image},
    {category:'外套',image},
    {category:'上衣',image},
    {url},
  ]);
});
