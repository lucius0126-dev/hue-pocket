import test from 'node:test';
import assert from 'node:assert/strict';
import { allowedKind, coverageFor, garmentKind, scarfKind } from '../wardrobe/garment-kinds.js';
import { outfit } from '../wardrobe/tryon-transport.js';
import { createDemoState } from '../wardrobe/samples.js';
import { CATALOG } from '../wardrobe/gallery-data.js';
import { SHOWCASES, withSavedSamples } from '../wardrobe/recommend.js';

test('coverage is automatic for protected styles and cannot be switched off by the caller',()=>{
  for(const name of ['低胸上衣','深 Ｖ 洋裝','低領','內衣','內褲','文胸','胸罩','比基尼','運動BRA',
    'Sports bra','bra-top','蕾絲Bralette','Lingerie','Bikini','Deep‑V neck','low neckline']){
    assert.equal(coverageFor({name,coverage:false}),true,name);
    assert.equal(coverageFor({name:'IMG_001',cut:name}),true,name);
  }
  for(const brand of ["Victoria's Secret",'Victoria’s Secret','VICTORIA’S SECRET PINK','Victorias Secret','維多利亞的秘密','维多利亚的秘密']){
    assert.equal(coverageFor({brand,coverage:false}),true,brand);
    assert.equal(coverageFor({name:brand+' 產品'}),true,brand);
  }
  assert.equal(coverageFor({name:'IMG_001',coverage:true}),true);
});

test('ordinary brands, product names and non-boolean switches do not activate coverage',()=>{
  for(const brand of ['Brandy Melville','New Balance','Vibram','Victoria Beckham','Secret','BRAUN','Brave']){
    assert.equal(coverageFor({brand}),false,brand);
  }
  for(const name of ['Brasilia 訓練帆布包','Vans Mountain Edition Vibram','Braided bag','V 領羅紋針織衫','長袖條紋衫','BRAND','Zebra skirt']){
    assert.equal(coverageFor({name}),false,name);
  }
  for(const coverage of [false,'true',1,{},null,undefined])assert.equal(coverageFor({coverage}),false);
  assert.equal(coverageFor({name:null,cut:42,brand:{},note:'內衣'}),false);
  assert.equal(coverageFor(null),false);
});

test('only canonical category-specific garment names cross the wire', () => {
  for (const [category, names] of [
    ['上衣',['長袖上衣','長袖條紋衫','短袖上衣','無袖上衣']],
    ['下身',['短裙','迷你裙','長裙','中長裙','裙','短褲','牛仔褲','褲','寬褲','長褲','寬鬆長褲','米色寬鬆長褲']],
    ['外套',['長袖外套','短袖外套','背心','長大衣','長袖毛絨外套']],
    ['鞋履',['白色運動鞋','黑色運動鞋','運動鞋','瑪莉珍鞋','靴子','樂福鞋','高跟鞋']],
    ['配件',['太陽眼鏡','眼鏡','帽子','棒球帽','紅色棒球帽','絲巾','水藍絲巾','圍巾','項鍊','耳環','胸針']],
  ]) {
    for (const name of names) {
      assert.equal(allowedKind(category,name),name);
      assert.equal(garmentKind({category,name:'我的'+name,source:'user'}),name);
      assert.equal(allowedKind(category,'我的'+name),undefined);
      assert.equal(allowedKind(category,name+'\n'),undefined);
      for (const other of ['上衣','配件','下身','外套','鞋履'].filter(x=>x!==category)) {
        assert.equal(allowedKind(other,name),undefined);
      }
    }
  }
  for (const name of [null,undefined,{},['長裙'],'長袖外套','裙子','toString','']) {
    assert.equal(allowedKind('下身',name),undefined);
  }
});

test('gallery sleeve lengths follow photographed items, including all six striped colors',()=>{
  const tops=CATALOG.filter(i=>i.category==='上衣');
  const stripes=tops.filter(i=>i.cut==='船領條紋衫');
  assert.deepEqual(stripes.map(i=>i.index),[19,20,21,22,23,24]);
  for(const item of stripes){
    assert.equal(garmentKind(item),'長袖條紋衫',item.name);
    assert.equal(garmentKind({...item,tryonKind:'短袖上衣'}),'短袖上衣');
    assert.equal(garmentKind({...item,tryonKind:''}),undefined);
  }
  for(const item of tops){
    assert.ok(allowedKind('上衣',garmentKind(item)),item.name);
  }
  for(const [cut,expected] of [
    ['方領羅紋上衣','短袖上衣'],['滾邊針織上衣','無袖上衣'],['抓皺澎袖襯衫','長袖上衣'],
    ['V 領羅紋針織衫','長袖上衣'],['圓領短袖 T 恤','短袖上衣'],['半拉鍊衛衣','長袖上衣'],
  ]) assert.equal(garmentKind(tops.find(i=>i.cut===cut)),expected,cut);
  assert.deepEqual(createDemoState().items.filter(i=>i.category==='上衣').map(garmentKind),
    ['長袖上衣','短袖上衣','長袖上衣']);
  assert.equal(garmentKind({category:'上衣',name:'條紋衫',source:'user'}),undefined);
  assert.equal(garmentKind({category:'上衣',name:'短袖條紋衫'}),'短袖上衣');
  assert.equal(garmentKind({category:'上衣',name:'黑白條紋長袖'}),'長袖條紋衫');
  assert.equal(garmentKind({category:'上衣',name:'針織背心'}),'無袖上衣');
});

test('sunglasses are distinct from glasses, and accessory labels are never copied',()=>{
  const shades=CATALOG.filter(i=>i.cut==='太陽眼鏡');
  assert.equal(shades.length,6);
  for(const item of shades)assert.equal(garmentKind(item),'太陽眼鏡');
  for(const [name,expected] of [
    ['我的太陽眼鏡','太陽眼鏡'],['墨鏡','太陽眼鏡'],['細框眼鏡','眼鏡'],
    ['刺繡棒球帽','棒球帽'],['漁夫帽','帽子'],['小珍珠耳針','耳環'],['銀項鏈','項鍊'],
    ['白花胸針','胸針'],['眼鏡盒',undefined],['太陽眼鏡鍊',undefined],['皮帶',undefined],
  ])assert.equal(garmentKind({category:'配件',name}),expected,name);
});

test('the blue scarf in the pink knit look keeps its specific hint after saving',()=>{
  const look=SHOWCASES.find(i=>i.title==='藕粉針織與水藍絲巾');
  const blue=look.items.find(i=>i.category==='配件');
  assert.equal(blue.id,'gallery-accessory-15');
  const scarves=CATALOG.filter(item=>item.cut==='絲巾');
  assert.equal(scarves.length,6);
  const saved=withSavedSamples([],scarves.map(i=>i.id));
  for(const item of [...scarves,...saved]){
    const expected=item.id===blue.id?'水藍絲巾':'絲巾';
    assert.equal(scarfKind(item),'絲巾');
    assert.equal(garmentKind(item),expected);
    assert.equal(garmentKind({...item,cut:undefined,name:'已重新命名'}),expected);
  }
  assert.equal(garmentKind({...blue,tryonKind:''}),undefined);
  assert.equal(garmentKind({...blue,tryonKind:'圍巾'}),'圍巾');
});

test('recognize scarves locally including store listings, but not scarf accessories',()=>{
  for(const [name,kind] of [
    ['印花絲巾','絲巾'],['絲 巾','絲巾'],['Mon Cheval et Moi 90方巾','絲巾'],
    ['桃粉滾邊格紋字母領巾','絲巾'],['Floral Silk Scarf','絲巾'],['Twilly','絲巾'],
    ['GG 羊毛混絲流蘇圍巾','圍巾'],['雙面喀什米爾圍巾','圍巾'],['Wool scarves','圍巾'],
  ]){
    const item={category:'配件',name};
    assert.equal(scarfKind({...item,source:'catalog'}),kind,name);
    assert.equal(garmentKind({...item,source:'catalog'}),undefined);
    assert.equal(garmentKind({...item,source:'user'}),kind,name);
    assert.equal(garmentKind({category:'配件',cut:name}),kind,name);
  }
  for(const name of ['絲巾扣','Trio L’Enseigne du Sellier絲巾環','絲巾專用夾','圍巾釦',
    '絲巾髮帶','絲巾式項鍊','小方巾毛巾','silk scarf ring','Scarf-clip','Twilly holder','scarface']){
    const item={category:'配件',name};
    assert.equal(scarfKind(item),null,name);
    assert.notEqual(garmentKind(item),'絲巾',name);
  }
  for(const item of [null,{category:'上衣',name:'絲巾領上衣'},{category:'配件',name:null,cut:42},
    {category:'配件',source:'user',id:'gallery-accessory-15',name:'IMG_0200'}]){
    assert.equal(scarfKind(item),null);
  }
});

test('shoes retain the photographed type, with black or white only for known sneakers',()=>{
  const shoes=CATALOG.filter(i=>i.category==='鞋履');
  assert.equal(shoes.length,42);
  for(const shoe of shoes) assert.ok(allowedKind('鞋履',garmentKind(shoe)),shoe.name);
  for(const [photo,kind] of [
    ['sneakers-01','白色運動鞋'],['sneakers-05','黑色運動鞋'],['sneakers-07','白色運動鞋'],
    ['sneakers-03','運動鞋'],['shoes-01','樂福鞋'],['shoes-07','白色運動鞋'],
    ['shoes-13','瑪莉珍鞋'],['shoes-19','靴子'],['shoes-27','黑色運動鞋']
  ]) assert.equal(garmentKind(shoes.find(i=>i.image.endsWith(photo+'.webp'))),kind,photo);
  assert.deepEqual(createDemoState().items.filter(i=>i.category==='鞋履').map(garmentKind),['白色運動鞋','樂福鞋']);
  for (const [item,kind] of [
    [{name:'白色球鞋'},'白色運動鞋'],[{name:'網球鞋',color:'黑色'},'黑色運動鞋'],
    [{name:'Air Force 1',brand:'Nike',colorHex:'#f4f3f1'},'白色運動鞋'],
    [{name:'530',brand:'New Balance',colorHex:'#252525'},'黑色運動鞋'],
    [{name:'黑白棋盤格滑板鞋',color:'黑色'},'運動鞋'],[{name:'黑色高跟靴'},'靴子'],
    [{name:'Mary Jane'},'瑪莉珍鞋'],[{name:'白色鞋履',brand:'adidas'},undefined],
    [{name:'白色涼鞋',brand:'Nike'},undefined],[{name:'Ballet 休閒鞋',brand:'Puma'},undefined],
    [{name:'白色球鞋鞋帶'},undefined],[{name:'鞋履',color:'白色'},undefined],
  ])assert.equal(garmentKind({category:'鞋履',...item}),kind,item.name);
});

test('caps, full length trousers and photographed long sleeves carry specific hints',()=>{
  for(const [photo,kind] of [
    ['accessory-11','紅色棒球帽'],['accessory-07','棒球帽'],['accessory-25','帽子'],
    ['bottom-03','米色寬鬆長褲'],['bottom-27','米色寬鬆長褲'],['bottom-04','寬鬆長褲'],
    ['outer-01','長袖外套'],['outer-25','長袖外套'],['boutique-07','長袖外套'],
  ])assert.equal(garmentKind(CATALOG.find(i=>i.image.endsWith(photo+'.webp'))),kind,photo);
  assert.equal(garmentKind({category:'配件',name:'棒球帽',color:'紅色'}),'紅色棒球帽');
  assert.equal(garmentKind({category:'配件',name:'棒球帽 波士頓紅襪隊',colorHex:'#744e3c'}),'棒球帽');
  assert.equal(garmentKind({category:'下身',name:'寬鬆長褲',color:'米色'}),'米色寬鬆長褲');
  assert.equal(garmentKind({category:'下身',name:'白色下身'}),undefined);
  assert.equal(garmentKind({category:'下身',name:'米色寬鬆短褲'}),'短褲');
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
  assert.deepEqual(demo.map(garmentKind),['牛仔褲','長褲','長裙']);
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
    {...personal,category:'上衣',name:'IMG_0001',tryonKind:'背心'},
    {...personal,category:'上衣',name:'私人姓名長袖條紋衫'},
    {...personal,category:'配件',name:'私人姓名太陽眼鏡'},
    {...personal,category:'鞋履',name:'私人姓名白色球鞋'},
    {source:'catalog',url,category:'下身',name:'寬褲',tryonKind:'短裙'},
  ]);
  assert.deepEqual(urls,[src,src,src,src,src,src,src]);
  assert.deepEqual(JSON.parse(JSON.stringify(payload)),[
    {category:'下身',name:'長裙',image},
    {category:'外套',name:'長袖毛絨外套',image},
    {category:'外套',image},
    {category:'上衣',image},
    {category:'上衣',name:'長袖條紋衫',image},
    {category:'配件',name:'太陽眼鏡',image},
    {category:'鞋履',name:'白色運動鞋',image},
    {url},
  ]);
  const covered=await outfit([
    {...personal,category:'上衣',name:'私人姓名深V長袖上衣',coverage:false},
    {...personal,category:'上衣',name:'私人姓名',brand:'Victoria’s Secret'},
    {...personal,category:'下身',name:'私人姓名',coverage:true},
    {...personal,category:'配件',name:'私人姓名',coverage:'true'},
    {source:'catalog',url,category:'上衣',name:'低領上衣',coverage:false},
    {source:'catalog',url,category:'上衣',name:'上衣',coverage:true},
    {source:'catalog',url,category:'上衣',name:'上衣',coverage:false},
  ]);
  assert.deepEqual(JSON.parse(JSON.stringify(covered)),[
    {category:'上衣',name:'長袖上衣',image,coverage:true},
    {category:'上衣',image,coverage:true},
    {category:'下身',image,coverage:true},
    {category:'配件',image},
    {url,coverage:true},{url,coverage:true},{url},
  ]);
  const blue=CATALOG.find(i=>i.id==='gallery-accessory-15');
  const scarves=await outfit([
    blue,...withSavedSamples([],[blue.id]),
    {...personal,category:'配件',name:'私人姓名 真絲絲巾'},
    {...personal,category:'配件',name:'私人姓名 喀什米爾圍巾'},
    {...personal,category:'配件',name:'私人姓名 絲巾環'},
    {source:'catalog',url,category:'配件',name:'商品方巾'},
  ]);
  assert.deepEqual(JSON.parse(JSON.stringify(scarves)),[
    {category:'配件',name:'水藍絲巾',image},{category:'配件',name:'水藍絲巾',image},
    {category:'配件',name:'絲巾',image},{category:'配件',name:'圍巾',image},
    {category:'配件',image},{url},
  ]);
});
