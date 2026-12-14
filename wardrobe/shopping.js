import { CATEGORIES } from './domain.js';
import { STYLES, productImage } from './gallery-data.js';
import { recommend } from './recommend.js?v=closetFilter1';
import { productId } from './saved-products.js';
import { colorFamily } from './photo-color.js';
import { summary } from './measurements.js';

const groups = {fashion:'女裝與日常',luxury:'精品',sport:'運動與潮流'};
const inGroup=(p,group)=>group==='new' ? p.newBrand===true : !group || p.group===group;
const money=price=>'NT$ '+Number(price).toLocaleString('zh-TW');
const date=s=>s?new Date(s).toLocaleDateString('zh-TW',{timeZone:'Asia/Taipei'}):'未核實';
const safe=s=>typeof s==='string'&&s.startsWith('https://');
const label=p=>{
  const host=new URL(p.url).hostname;
  if(host==='tw.buy.yahoo.com')return 'Yahoo 購物';
  if(host==='realyou.com.tw')return 'REAL YOU';
  if(p.collection.includes('摩曼頓') || host.includes('momentum'))return '摩曼頓';
  if(host==='www.chanel.com')return '官網預約';
  return '查看商品';
};
const batch=24;
const theme=p=>/登山|機能|防風|衝鋒|跑步|越野|運動|gore-tex/i.test(p.name)?STYLES[4]:
  /裙|珍珠|芭蕾|蕾絲|緞|花卉|羊絨/.test(p.name)?STYLES[2]:
  /西裝|公事|襯衫|通勤|樂福/.test(p.name)?STYLES[0]:
  p.group==='sport'||['AAPE','MLB KOREA'].includes(p.brand)?STYLES[1]:
  p.group==='luxury'?STYLES[3]:undefined;

function saleItem(p) {
  const color=colorFamily(...p.colorHex.slice(1).match(/../g).map(h=>parseInt(h,16)));
  const season=/羽絨|羊毛|厚刷毛|保暖|雪靴|舖棉|鋪棉|高領毛衣|羊絨/.test(p.name)?'冬季':
     /涼鞋|比基尼|短褲|細肩帶|無袖/.test(p.name)?'夏季':'四季';
  return {...p,id:productId(p.url),source:'catalog',color,season,outfitStyle:theme(p)};
}

export function activeProducts(rows) {
  const unique=new Set();
  return rows.filter(p=>{
    if (!safe(p.url) || !safe(p.image) || p.state==='removed' || p.availability==='soldout'
      || !CATEGORIES.includes(p.category) || !/^#[0-9a-f]{6}$/i.test(p.colorHex) || unique.has(p.url)) return false;
    unique.add(p.url);
    return true;
  }).map(saleItem);
}

// One catalog snapshot for shopping, recommendations, saved outfits and price labels.
let snapshot;
export function loadProducts() {
  return snapshot ??= fetch('./products.json',{cache:'no-cache',credentials:'omit'})
    .then(response=>{
      if (!response.ok) throw Error('catalog');
      return response.json();
    }).then(data=>{
      const items=activeProducts(data.items);
      if (!items.length) throw Error('catalog');
      return {items,updated:data.checkedAt};
    }).catch(error=>{snapshot=undefined;throw error;});
}

// Some brand CDNs do not work in all browsers. Probe only one image per
// affected host and do not block access to the rest of the catalogue.
function canDisplay(src) {
  return new Promise(resolve=>{
    const image=new Image();
    const timer=setTimeout(()=>resolve(false),8000);
    image.referrerPolicy='no-referrer';
    image.onload=image.onerror=()=>{clearTimeout(timer);resolve(image.naturalWidth>60);};
    image.src=src;
  });
}

// Mix brands within a collection so the first screen includes several labels.
export function mixBrands(items) {
  const buckets=new Map();
  for(const p of items) {
    if(!buckets.has(p.brand))buckets.set(p.brand,[]);
    buckets.get(p.brand).push(p);
  }
  const rows=[];
  for(let i=0;rows.length<items.length;i++)for(const group of buckets.values())if(group[i])rows.push(group[i]);
  return rows;
}

export function productLooks(items,anchor,{closet=[],scope='shop',budget='',mode='',weather=null,style='',page=0,excludeOwn=false}={}) {
  const useShop=scope==='shop';
  const pool=useShop?items.filter(p=>p.id===anchor.id || !budget || (p.currency==='TWD' && p.price>0 && p.price<=Number(budget))):[...closet,anchor];
  return recommend(pool,{anchorId:anchor.id,weather,mode,style,page,excludeOwn,includeSamples:!useShop});
}

const matches=(p,filters)=>
  inGroup(p,filters.group) && (!filters.brand||filters.brand===p.brand) &&
  (!filters.category||filters.category===p.category) &&
  (!filters.budget||p.price>0 && p.currency==='TWD' && p.price<=Number(filters.budget) && p.availability!=='soldout');

export function createShop({esc,icon,render,openModal,getCloset,getOptions,openTryOn,onCatalogChange=()=>{}}) {
  let status='idle',items=[],updated,limit=batch,pairState;
  // Keep the displayed outfits intact as product availability changes.
  let suggestions=[];
  const failed=new Set();
  const byId=new Map();
  let optional=[],probeRequested=false;
  const catalog={
    byId,
    get items(){return items.filter(i=>!failed.has(i.image));},
    get status(){return status;},
    load(checkPhotos=false){
      if(checkPhotos)probeRequested=true;
      if(status==='idle')fetchCatalog();
      else if(status==='ready' && probeRequested)probePhotos();
    },
    retry(){if(status==='failed'){status='idle';this.load(true);}},
  };
  const filters={group:'',brand:'',category:'',budget:'',sort:''};
  function refresh() {
    if(location.hash==='#shop')render();
  }
  async function fetchCatalog(){
    status='pending';
    try {
      const {items:active,updated:stamp}=await loadProducts();
      for(const p of active)byId.set(p.id,p);
      items=mixBrands(active.filter(i=>!i.verifyPhoto));
      if (!items.length)throw Error();
      updated=stamp;
      status='ready';
      optional=active.filter(i=>i.verifyPhoto);
      if(probeRequested)probePhotos();
    }catch{status='failed';}
    refresh();
    onCatalogChange();
  }
  function probePhotos(){
      if(!optional.length)return;
      const pending=optional;
      optional=[];
      const probes=new Map();
      for(const p of pending) {
        const host=new URL(p.image).host;
        if(!probes.has(host))probes.set(host,canDisplay(p.image));
      }
      if(probes.size)Promise.all([...probes].map(async ([host,ok])=>[host,await ok])).then(result=>{
        const enabled=new Set(result.filter(([,ok])=>ok).map(([host])=>host));
        if(!enabled.size)return;
        // Appending preserves indices in open product dialogs.
        items.push(...pending.filter(p=>enabled.has(new URL(p.image).host)));
        if(!document.querySelector('#modal').open && !document.activeElement?.matches('[data-shop]'))refresh();
        onCatalogChange(true);
      });
  }
  const photo=p=>`<span class="shop-image">
    <span class="product-fallback"><strong>${esc(p.brand)}</strong><span>商品頁看圖 ↗</span></span>
    ${safe(p.image)?`<img src="${esc(p.image)}" loading="lazy" referrerpolicy="no-referrer" alt="${esc(p.name)}">`:''}
  </span>`;
  const storeLink=p=>esc(p.url);
  function controls(key,title,entries) {
    return `<label class="fit-select">${title}<select data-shop="${key}" aria-label="${title}">${entries.map(i=>{
      const [v,n]=Array.isArray(i)?i:[i,i];
      return `<option value="${esc(v)}" ${v===filters[key]?'selected':''}>${esc(n)}</option>`;
    }).join('')}</select></label>`;
  }
  function priceInfo(p) {
    const known=p.price>0 && ['TWD','HKD','JPY','KRW'].includes(p.currency);
    const value=p.currency==='TWD'?money(p.price):esc(p.currency)+' '+Number(p.price).toLocaleString('zh-TW');
    return `<div class="shop-price">${known?value:'請洽品牌'} <small>${known?(p.priceAt===updated?'更新 ':'參考價 ')+date(p.priceAt):''}</small></div>`;
  }
  function productCard(p) {
    return `<article class="product">
      <a href="${storeLink(p)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(p.brand+' '+p.name)} 商品頁">${photo(p)}</a>
      <div class="shop-copy">
       <span class="brand-title">${esc(p.brand)}</span>
       <h3>${esc(p.name)}</h3>
       <div class="shop-season">${esc(p.market)} · ${esc(p.collection)}</div>
       ${priceInfo(p)}
       <div class="shop-actions"><button class="button secondary small" data-action="match-product" data-value="${items.indexOf(p)}">看搭配</button>
       <a class="button primary small" href="${storeLink(p)}" target="_blank" rel="noopener noreferrer">${label(p)} ↗</a></div>
      </div></article>`;
  }
  function page() {
    catalog.load(true);
    if(status==='failed')return '<div class="empty-state"><h3>暫時無法讀取商品</h3><button class="button primary" data-action="retry-products">重新載入</button></div>';
    if(status!=='ready')return '<p class="loading" role="status">正在讀取品牌商品…</p>';
    const shown=items.filter(i=>!failed.has(i.image));
    const tabs=[['','全部品牌']];
    if(shown.some(p=>p.newBrand))tabs.push(['new','新加入']);
    tabs.push(...Object.entries(groups));
    const counts=new Map();
    for(const p of shown)if(inGroup(p,filters.group))counts.set(p.brand,(counts.get(p.brand)||0)+1);
    const brands=[...counts.keys()].sort((a,b)=>a.localeCompare(b)).map(b=>[b,b+' ('+counts.get(b)+')']);
    const results=shown.filter(i=>matches(i,filters));
    if(filters.sort)results.sort((a,b)=>{
      const known=p=>p.price>0 && p.currency==='TWD';
      if(!known(a)||!known(b))return Number(known(b))-Number(known(a));
      return (filters.sort==='low'?1:-1)*(a.price-b.price);
    });
    const last=new Date(updated).toLocaleString('zh-TW',{timeZone:'Asia/Taipei',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false});
    return `<div class="shop-header">
      <div class="shop-groups">${tabs.map(([g,n])=>`<button data-action="shop-group" data-value="${g}" aria-pressed="${g===filters.group}">${n}</button>`).join('')}</div>
      <button class="button secondary small" data-action="measures">我的尺寸</button>
    </div>
    <div class="shop-controls">
      ${controls('brand','品牌',[['','全部品牌'],...brands])}
      ${controls('category','品項',[['','全部分類'],...CATEGORIES])}
      ${controls('budget','單件預算',[['','不限預算'],...['1000','2000','3000','5000','10000','30000','50000','100000'].map(v=>[v,money(v)+' 以內'])])}
      ${controls('sort','排序',[['','編輯選品'],['low','價格由低至高'],['high','價格由高至低']])}
    </div>
    <div class="shop-status"><span>${new Set(results.map(i=>i.brand)).size} 個品牌 · ${results.length} 件</span>
      <span>台灣時間 ${esc(last)} 檢查 · ${results.filter(i=>i.priceAt===updated).length} / ${results.length} 件取得新報價</span></div>
    <p class="fit-note">參考價標示上次查價日期。點「看搭配」可跨品牌試搭，庫存與價格以商品頁為準。</p>
    ${results.length?`<div class="products">${results.slice(0,limit).map(productCard).join('')}</div>
      ${results.length>limit?`<div class="shop-more"><button class="button secondary" data-action="shop-more">顯示更多商品（${limit} / ${results.length}）</button></div>`:''}`:'<div class="empty-state"><h3>沒有符合條件的商品</h3><button class="button secondary" data-action="shop-group" data-value="">清除篩選</button></div>'}`;
  }
  function change(target) {
    const key=target.dataset.shop;
    if(!Object.hasOwn(filters,key))return;
    filters[key]=target.value;limit=batch;
    refresh();
    document.querySelector(`[data-shop="${key}"]`)?.focus({preventScroll:true});
  }

  function lookCard(i,anchor) {
    const linked=i.source==='catalog';
    const title=linked?i.brand:(i.source==='user'?'我的衣櫥':'AI 範例');
    const detail=`<span class="pair-name">${esc(title)}${linked?' ↗':''}</span><span class="pair-desc">${esc(i.name)}</span>`;
    if(!linked)return `<div class="look-piece"><span class="shop-image"><img src="${esc(productImage(i.image))}" alt="${esc(i.name)}"></span>${detail}</div>`;
    return `<a class="look-piece ${anchor.id===i.id?'chosen':''}" target="_blank" rel="noopener noreferrer" href="${storeLink(i)}">
      ${photo(i)}${detail}<span>${i.price>0?(i.currency==='TWD'?money(i.price):esc(i.currency)+' '+Number(i.price).toLocaleString('zh-TW')):'洽詢價格'}</span></a>`;
  }
  function lookBlock(look,anchor,index) {
    const toBuy=look.items.filter(i=>i.source==='catalog');
    const total=toBuy.every(i=>i.currency==='TWD' && i.price>0)?toBuy.reduce((a,i)=>a+i.price,0):null;
    const amount=total && toBuy.length>1?'整套約 '+money(total):'';
    return `<section class="pair">
      <header><h3>${String(index+1).padStart(2,'0')}　${esc(look.style)}</h3><span>${amount}</span></header>
      <div class="pair-cards">${look.items.map(i=>lookCard(i,anchor)).join('')}</div>
      <p>${esc(look.reason)}${look.warning?' '+esc(look.warning):''}</p>
      <button type="button" class="button primary small" data-action="tryon-product" data-value="${index}" aria-haspopup="dialog" aria-label="試穿第 ${index+1} 套 ${esc(look.style)}">${icon('tryon')} 試穿</button>
    </section>`;
  }
  function showPair(keep=false) {
    const {index,scope,budget}=pairState;
    const anchor=items[index];if(!anchor)return;
    const opts=getOptions();
    const pool=items.filter(i=>i.id===anchor.id||!failed.has(i.image));
    suggestions=productLooks(pool,anchor,{...pairState,closet:getCloset(),weather:opts.weather,mode:opts.mode,excludeOwn:opts.excludeOwn}).slice(0,3);
    const select=(key,title,values)=>`<label class="fit-select">${title}<select data-pair="${key}" aria-label="${title}">
      ${values.map(([k,v])=>`<option value="${esc(k)}" ${pairState[key]===k?'selected':''}>${esc(v)}</option>`).join('')}</select></label>`;
    const body=`<div class="modal-body">
      <div class="pair-top"><a target="_blank" rel="noopener noreferrer" href="${storeLink(anchor)}">${photo(anchor)}</a><div>
        <span class="brand-title">${esc(anchor.brand)}</span><h3>${esc(anchor.name)}</h3>${priceInfo(anchor)}
        <a href="${storeLink(anchor)}" target="_blank" rel="noopener noreferrer" class="button primary small">${label(anchor)} ↗</a></div></div>
      <div class="size-preview"><button class="button ghost small" data-action="measures">${summary()?'編輯尺寸':'填寫尺寸（選填）'}</button>
      <p>${esc(summary())||'可填寫你的尺寸，供對照品牌尺寸表。'}</p></div>
      <div class="pair-tools">
        ${select('scope','搭配來源',[['shop','品牌實品'],['closet',opts.excludeOwn?'範例衣櫥':'我的衣櫥與範例']])}
        ${select('style','搭配風格',[['','不限風格'],...STYLES.map(s=>[s,s])])}
        <button class="button secondary small" data-action="shop-look" data-value="next">換一批搭配</button>
      </div>
      <p class="fit-note">${opts.weather?esc(opts.weather.place)+' · 體感 '+opts.weather.feels+'°C · ':''}${scope==='shop'?'點單品查看購買頁。整套估價含選定商品，未計運費。':'可點選品牌商品查看購買頁。'}主色依商品描述估計。</p>
      ${budget&&scope==='shop'?`<button class="button ghost small" data-action="shop-look" data-value="no-budget">每件 ${money(budget)} 以內　× 取消試搭上限</button>`:''}
      <div aria-live="polite">${suggestions.map((look,n)=>lookBlock(look,anchor,n)).join('')||'<p>目前選品不足以搭成整套，請放寬預算或切換到「我的衣櫥與範例」。</p>'}</div>
    </div>`;
    const modal=document.querySelector('#modal'),old=modal.scrollTop;
    openModal('商品試搭',body,'','shop-pair');
    modal.scrollTop=keep?old:0;
  }
  function setPairOption(el){
    if(!pairState||!['scope','style'].includes(el.dataset.pair))return;
    const key=el.dataset.pair;
    pairState[key]=el.value;pairState.page=0;showPair(true);
    document.querySelector(`[data-pair="${key}"]`)?.focus({preventScroll:true});
  }
  function act({action,value}) {
    if(action==='tryon-product' && suggestions[value])return openTryOn(suggestions[value].items);
    if(action==='retry-products') {status='idle';refresh();}
    if(action==='shop-group'){limit=batch;Object.assign(filters,{group:value,brand:'',category:'',budget:'',sort:''});refresh();}
    if(action==='shop-more'){
      const old=limit;limit+=batch;refresh();
      document.querySelectorAll('.product>a')[old]?.focus({preventScroll:true});
    }
    if(action==='match-product'){
      pairState={index:Number(value),style:'',scope:'shop',budget:filters.budget,page:0};
      showPair();
    }
    if(action==='shop-look'&&pairState) {
      if(value==='no-budget')pairState.budget='';
      else pairState.page++;
      showPair(true);
      document.querySelector('[data-action="shop-look"]')?.focus({preventScroll:true});
    }
  }
  let failedTimer;
  document.addEventListener('error',e=>{
    const img=e.target;
    if(!img.matches?.('.shop-image img'))return;
    const src=img.getAttribute('src');
    img.remove();
    if(!safe(src)||failed.has(src))return;
    failed.add(src);
    clearTimeout(failedTimer);
    failedTimer=setTimeout(()=>{
      if(document.querySelector('.shop-pair[open]') && pairState)showPair(true);
      refresh();
    },220);
  },true);
  return {page,change,setPairOption,act,catalog};
}
