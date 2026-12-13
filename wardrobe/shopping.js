import { CATEGORIES } from './domain.js';
import { STYLES, productImage } from './gallery-data.js';
import { recommend } from './recommend.js';
import { colorFamily } from './photo-color.js';
import { summary } from './measurements.js';

const groups = {fashion:'女裝與日常',luxury:'精品',sport:'運動與潮流'};
const money=price=>'NT$ '+Number(price).toLocaleString('zh-TW');
const date=s=>s?new Date(s).toLocaleDateString('zh-TW',{timeZone:'Asia/Taipei'}):'未核實';
const safe=s=>typeof s==='string'&&s.startsWith('https://');
const label=p=>p.state==='removed'?'查看系列':p.brand==='CHANEL'?'查看官網與預約':p.availability==='soldout'?'缺貨 · 查看商品':p.collection.includes('摩曼頓')?'前往摩曼頓':'官網商品頁';
const matches=(p,filters)=>
  (!filters.group||filters.group===p.group) && (!filters.brand||filters.brand===p.brand) &&
  (!filters.category||filters.category===p.category) &&
  (!filters.budget||p.price>0 && p.currency==='TWD' && p.price<=Number(filters.budget) && p.availability!=='soldout');

export function createShop({esc,render,openModal,getCloset,getOptions}) {
  let status='idle',items=[],updated;
  const filters={group:'',brand:'',category:'',budget:'',sort:''};
  function refresh() {
    if(location.hash==='#shop')render();
  }
  async function fetchCatalog(){
    status='pending';
    try {
      const response=await fetch('./products.json',{cache:'no-cache',credentials:'omit'});
      if(!response.ok)throw Error();
      const data=await response.json();
      items=data.items.filter(i=>safe(i.url)&&CATEGORIES.includes(i.category)&&/^#[0-9a-f]{6}$/i.test(i.colorHex));
      if (!items.length)throw Error();
      updated=data.checkedAt;
      status='ready';
    }catch{status='failed';}
    refresh();
  }
  const photo=p=>`<span class="shop-image">
    <span class="product-fallback"><strong>${esc(p.brand)}</strong><span>官網看圖 ↗</span></span>
    ${safe(p.image)?`<img src="${esc(p.image)}" loading="lazy" referrerpolicy="no-referrer" alt="${esc(p.name)}">`:''}
  </span>`;
  const storeLink=p=>esc(p.state==='removed'&&safe(p.source)?p.source:p.url);
  function controls(key,title,entries) {
    return `<label class="fit-select">${title}<select data-shop="${key}" aria-label="${title}">${entries.map(i=>{
      const [v,n]=Array.isArray(i)?i:[i,i];
      return `<option value="${esc(v)}" ${v===filters[key]?'selected':''}>${esc(n)}</option>`;
    }).join('')}</select></label>`;
  }
  function priceInfo(p) {
    const known=p.price && p.currency==='TWD' && p.state!=='removed';
    return `<div class="shop-price">${known?money(p.price):'請洽品牌'} <small>${known?(p.priceAt===updated?'更新 ':'參考價 ')+date(p.priceAt):''}</small></div>`;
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
    if(status==='idle')fetchCatalog();
    if(status==='failed')return '<div class="empty-state"><h3>暫時無法讀取商品</h3><button class="button primary" data-action="retry-products">重新載入</button></div>';
    if(status!=='ready')return '<p class="loading" role="status">正在讀取品牌商品…</p>';
    const brands=[...new Set(items.map(i=>i.brand))].sort((a,b)=>a.localeCompare(b));
    const results=items.filter(i=>matches(i,filters));
    if(filters.sort)results.sort((a,b)=>(filters.sort==='low'?1:-1)*((a.price||0)-(b.price||0)));
    const last=new Date(updated).toLocaleString('zh-TW',{timeZone:'Asia/Taipei',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false});
    return `<div class="shop-header">
      <div class="shop-groups">${[['','全部品牌'],...Object.entries(groups)].map(([g,n])=>`<button data-action="shop-group" data-value="${g}" aria-pressed="${g===filters.group}">${n}</button>`).join('')}</div>
      <button class="button secondary small" data-action="measures">我的尺寸</button>
    </div>
    <div class="shop-controls">
      ${controls('brand','品牌',[['','全部品牌'],...brands])}
      ${controls('category','品項',[['','全部分類'],...CATEGORIES])}
      ${controls('budget','單件預算',[['','不限預算'],...['1000','2000','3000','5000','10000','30000','50000','100000'].map(v=>[v,money(v)+' 以內'])])}
      ${controls('sort','排序',[['','編輯選品'],['low','價格由低至高'],['high','價格由高至低']])}
    </div>
    <div class="shop-status"><span>${new Set(results.map(i=>i.brand)).size} 個品牌 · ${results.length} 件</span>
      <span>台灣時間 ${esc(last)} 檢查 · ${items.filter(i=>i.priceAt===updated).length} / ${items.length} 件取得新報價</span></div>
    <p class="fit-note">參考價保留上次查價日期。價格、尺寸、庫存與配送以商品頁為準。</p>
    ${results.length?`<div class="products">${results.map(productCard).join('')}</div>`:'<div class="empty-state"><h3>沒有符合條件的商品</h3><button class="button secondary" data-action="shop-group" data-value="">清除篩選</button></div>'}`;
  }
  function change(target) {
    const key=target.dataset.shop;
    if(!Object.hasOwn(filters,key))return;
    filters[key]=target.value;
    if(key==='brand' && filters.brand)filters.group='';
    refresh();
    document.querySelector(`[data-shop="${key}"]`)?.focus({preventScroll:true});
  }
  function pair(index,style=''){
    const p=items[index];if(!p)return;
    const opts=getOptions();
    const color=colorFamily(...p.colorHex.slice(1).match(/../g).map(h=>parseInt(h,16)));
    const anchor={...p,id:'linked-product-'+index,source:'catalog',color,season:'四季',image:p.image||''};
    const suggestions=recommend([...getCloset(),anchor],{anchorId:anchor.id,weather:opts.weather,mode:opts.mode,style}).slice(0,3);
    const body=`<div class="modal-body">
      <div class="pair-top"><a target="_blank" rel="noreferrer" href="${storeLink(p)}">${photo(p)}</a><div>
         <span class="brand-title">${esc(p.brand)}</span><h3>${esc(p.name)}</h3>${priceInfo(p)}
         <a href="${storeLink(p)}" target="_blank" rel="noopener noreferrer" class="button primary small">${label(p)} ↗</a></div></div>
      <div class="size-preview"><button class="button ghost small" data-action="measures">${summary()?'編輯尺寸':'填寫尺寸（選填）'}</button>
      <p>${esc(summary())||'可填寫你的尺寸，供對照品牌尺寸表。'}</p></div>
      <div class="shop-header"><h3>用這件搭配</h3><select aria-label="商品搭配風格" data-pair="${index}">${['不限風格',...STYLES].map(s=>`<option ${s===style?'selected':''}>${s}</option>`).join('')}</select></div>
      <p class="fit-note">${opts.weather?esc(opts.weather.place)+' · 體感 '+opts.weather.feels+'°C · ':''}主色依商品描述估計，以下列出搭配單品。</p>
      ${suggestions.map(look=>`<section class="pair">
        <h3>${esc(look.style)}</h3><div class="pair-line">${look.items.filter(i=>i!==anchor&&i.id!==anchor.id).map(i=>`<figure><img src="${esc(productImage(i.image))}" alt="${esc(i.name)}"><figcaption>${esc(i.name)}<small>${i.source==='user'?'我的衣櫥':'AI 範例'}</small></figcaption></figure>`).join('')}</div>
        <p>${esc(look.reason)}</p></section>`).join('')}
    </div>`;
    const old=document.querySelector('#modal').scrollTop;
    openModal('商品試搭',body);
    if(style){document.querySelector('#modal').scrollTop=old;document.querySelector('[data-pair]')?.focus({preventScroll:true});}
  }
  function act({action,value}) {
    if(action==='retry-products') {status='idle';refresh();}
    if(action==='shop-group'){Object.assign(filters,{group:value,brand:'',category:'',budget:'',sort:''});refresh();}
    if(action==='match-product')pair(Number(value));
  }
  // Show a labelled link if the brand declines to embed its image.
  document.addEventListener('error',e=>{
    if(e.target.matches?.('.shop-image img'))e.target.remove();
  },true);
  return {page,change,pair,act};
}
