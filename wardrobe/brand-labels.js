import { priceLines } from './look-pricing.js';
import { CATALOG, productImage } from './gallery-data.js';
import { activeProducts } from './shopping.js?v=tryon1';

const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const money=n=>'NT$ '+n.toLocaleString('zh-TW');
const pad=n=>String(n).padStart(2,'0');
const byId=new Map(CATALOG.map(i=>[i.id,i]));
const byImage=new Map(CATALOG.map(i=>[i.image,i]));
function sample(item){
  if(item?.source!=='demo')return;
  const row=byId.get(item.id)||(typeof item.image==='string'&&byImage.get(productImage(item.image)));
  if(row&&row.category===item.category)return row;
}
const priceItems=items=>items.map(i=>sample(i)||(i?.source==='catalog'?i:null)).filter(Boolean);
let loaded, products=[], serial=0;
function currentProducts(){
  return loaded??=fetch('./products.json',{cache:'no-cache',credentials:'omit'})
    .then(r=>r.ok?r.json():null).then(d=>{if(Array.isArray(d?.items))products=activeProducts(d.items);})
    .catch(()=>{ /* Existing reference prices are available offline. */ });
}
export function numberFor(items,item){
  const index=items.filter(i=>sample(i)||i.source==='catalog').indexOf(item);
  return index<0?'':'<span class="piece-index" aria-hidden="true">'+pad(index+1)+'</span>';
}
function entry(line,n,compact){
  const label=line.price>0?line.priceLabel:'洽品牌';
  const href=typeof line.url==='string'&&/^https:\/\//i.test(line.url)?line.url:'';
  const accessible=[line.category,line.brand,line.model,label,line.similar?'相近款':'',line.priceAt||'',line.note||''].filter(Boolean).join(' · ');
  const body=(compact?'':'<span class="price-no">'+pad(n+1)+'</span>')+
    '<span class="price-name"><b>'+esc(line.brand)+'</b><span>'+esc(compact?line.model:line.category+' · '+line.name)+'</span></span>'+
    '<span class="price-amount">'+esc(label)+'</span>'+(href?'<span class="price-arrow" aria-hidden="true">↗</span>':'');
  const attrs=' class="brand-line" title="'+esc(accessible)+'" aria-label="'+esc(accessible)+'"';
  return href?'<a'+attrs+' target="_blank" rel="noopener noreferrer" href="'+esc(href)+'">'+body+'</a>':'<div'+attrs+'>'+body+'</div>';
}
function render(lines,mode){
  if(!lines.length)return '';
  if(mode==='one')return entry(lines[0],0,true);
  const priced=lines.filter(i=>i.price>0);
  const sample=lines.some(i=>i.similar);
  const estimated=priced.some(i=>i.approximate);
  const converted=priced.some(i=>i.note);
  const dates=priced.map(i=>i.priceAt).filter(Boolean).sort();
  const total=priced.reduce((s,i)=>s+i.price,0);
  const caption=sample?'相近款參考價':'選品參考價';
  const subtotal=priced.length===lines.length?'參考合計':'已標價 '+priced.length+' 件小計';
  return '<div class="price-list-title"><strong>'+caption+'</strong><span>新台幣</span></div>'+
    lines.map((l,i)=>entry(l,i,false)).join('')+
    (priced.length>1?'<div class="brand-sum"><span>'+subtotal+'</span><b>'+(estimated?'約 ':'')+money(total)+'</b></div>':'')+
    (mode==='side'&&dates.length?'<div class="brand-date">'+esc(dates[0])+(dates[0]===dates.at(-1)?'':' – '+esc(dates.at(-1)))+' 查價 · 實售以商品頁為準'+(converted?'。美元依臺銀即期賣出匯率換算，未含運稅。':estimated?'。海外估價未含運稅。':'')+'</div>':'');
}

// A detached slot can never overwrite another look after navigation or a retry.
export function brandLabels(items,mode='card'){
  const rows=priceItems(items);
  if(!rows.length)return '';
  const id='brand-list-'+(++serial);
  const content=render(priceLines(rows,products),mode);
  if(!content)return '';
  if(!products.length&&typeof document!=='undefined')currentProducts().then(()=>{
    const slot=document.getElementById(id);
    if(slot&&products.length)slot.innerHTML=render(priceLines(rows,products),mode);
  });
  return '<aside id="'+id+'" class="brand-listing listing-'+mode+'" aria-label="品牌與台幣參考價">'+content+'</aside>';
}

// Remember only public product references in this tab. No owner labels,
// uploaded photos, body details or untrusted links are persisted here.
const cache='wardrobe.tryon.labels.v1.';
const latest=new Map();
export function rememberLabels(job,items,guest){
  const key=cache+(guest?'public':'paired');
  const rows=priceItems(items);
  const record={job,expires:Date.now()+900000,refs:rows.map(i=>i.source==='catalog'?{url:i.url}:{id:i.id})};
  latest.set(key,{...record,rows});
  try{sessionStorage.setItem(key,JSON.stringify(record));}catch{}
}
export function dropLabels(job,guest){
  const key=cache+(guest?'public':'paired');
  if(latest.get(key)?.job===job)latest.delete(key);
  try{if(JSON.parse(sessionStorage.getItem(key))?.job===job)sessionStorage.removeItem(key);}catch{}
}
export function addPricePanel(dialog,items){
  const panel=brandLabels(items,'side');
  if(!panel)return;
  dialog.insertAdjacentHTML('beforeend',panel);
  const target=dialog.querySelector('.listing-side');
  const jump=document.createElement('button');
  jump.type='button';jump.className='price-jump';
  jump.textContent='品牌與價格 ↓';
  jump.setAttribute('aria-controls',target.id);
  jump.onclick=()=>{
    const top=target.getBoundingClientRect().top-dialog.getBoundingClientRect().top;
    dialog.scrollTop+=top-dialog.querySelector('header').offsetHeight-12;
    target.tabIndex=-1;
    target.focus({preventScroll:true});
  };
  dialog.querySelector('header .wear-x').before(jump);
}
export async function showLabels(dialog,job,guest,isCurrent){
  const key=cache+(guest?'public':'paired');
  let saved=latest.get(key);
  if(!saved){try{saved=JSON.parse(sessionStorage.getItem(key));}catch{}}
  if(saved?.job!==job||!Array.isArray(saved.refs)||saved.refs.length>8)return;
  if(!(saved.expires>Date.now()))return dropLabels(job,guest);
  if(!saved.rows && saved.refs.some(r=>r?.url))await currentProducts();
  const rows=saved.rows||saved.refs.map(r=>r?.url?products.find(p=>p.url===r.url):CATALOG.find(i=>i.id===r?.id)).filter(Boolean);
  if(isCurrent()&&rows.length===saved.refs.length)addPricePanel(dialog,rows);
}
