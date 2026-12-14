import { priceLines } from './look-pricing.js';
import { CATALOG, productImage } from './gallery-data.js';
import { CATEGORIES } from './domain.js';
import { activeProducts } from './shopping.js?v=brands40';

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
const publicItem=item=>sample(item)||(item?.source==='catalog'?item:null);
const priceItems=items=>items.map(publicItem).filter(Boolean);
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
const lifetime=900000;
const latest=new Map();
function privatePhoto(value){
  return typeof value==='string'&&/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value)?value:'';
}
function productPhoto(row){
  // Match the original selected SKU, not another item from the same brand.
  const src=row.image;
  if(typeof src!=='string')return '';
  if(row.source==='demo')return /^\.\/assets\/gallery\/[\w-]+\.webp$/.test(src)?src:'';
  if(!/^https:\/\/[^\s]+$/i.test(src))return '';
  try{
    const link=new URL(src);
    return link.protocol==='https:'&&!link.username&&!link.password?link.href:'';
  }catch{return '';}
}
export function rememberLabels(job,items,guest){
  const key=cache+(guest?'public':'paired');
  // Keep only the selected photo and category of a private garment in memory.
  // Its title, brand, price and original photo are never retained here.
  const rows=[],order=[];
  for(const item of items){
    const row=publicItem(item);
    if(row){order.push(rows.length);rows.push(row);}
    else if(CATEGORIES.includes(item?.category))order.push({category:item.category,image:privatePhoto(item.image)});
  }
  const record={job,expires:Date.now()+lifetime,refs:rows.map(i=>i.source==='catalog'?{url:i.url}:{id:i.id})};
  clearTimeout(latest.get(key)?.timer);
  const timer=setTimeout(()=>latest.delete(key),lifetime);
  timer.unref?.();
  latest.set(key,{...record,rows,order,timer});
  try{sessionStorage.setItem(key,JSON.stringify(record));}catch{}
}
export function dropLabels(job,guest){
  const key=cache+(guest?'public':'paired');
  if(latest.get(key)?.job===job){clearTimeout(latest.get(key)?.timer);latest.delete(key);}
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
function labelRecord(job,guest){
  if(typeof job!=='string'||!job)return;
  const key=cache+(guest?'public':'paired');
  const current=latest.get(key);
  let saved=current;
  if(!saved){try{saved=JSON.parse(sessionStorage.getItem(key));}catch{}}
  if(saved?.job!==job||!Array.isArray(saved.refs)||saved.refs.length>8)return;
  if(!Number.isFinite(saved.expires)||saved.expires<=Date.now())return dropLabels(job,guest);
  // Never trust extra fields from sessionStorage. Rebuild from public IDs.
  return current||{refs:saved.refs};
}
async function resolvedLabels(job,guest){
  let saved=labelRecord(job,guest);
  if(!saved)return;
  if(!saved.rows&&saved.refs.some(r=>r?.url)){
    await currentProducts();
    saved=labelRecord(job,guest);
    if(!saved)return;
  }
  if(saved.rows)return saved;
  const rows=saved.refs.map(r=>r?.url?products.find(p=>p.url===r.url):byId.get(r?.id)).filter(Boolean);
  return {rows,refs:saved.refs};
}
export async function getLookbookItems(job,guest){
  const saved=await resolvedLabels(job,guest);
  if(!saved)return [];
  const labels=priceLines(saved.rows,products).map((line,index)=>({
    category:line.category,name:line.name||line.category,brand:line.brand,
    price:line.price>0?line.priceLabel:'',image:productPhoto(saved.rows[index]),
    url:line.url,model:line.model||'',similar:line.similar
  }));
  if(!saved.order)return labels;
  return saved.order.map(slot=>typeof slot==='number'?labels[slot]:
    {category:slot.category,name:slot.category,brand:'我的衣櫥',price:'',image:slot.image,
      url:null,model:'',similar:false}).filter(Boolean);
}
export async function showLabels(dialog,job,guest,isCurrent){
  const saved=await resolvedLabels(job,guest);
  if(saved&&isCurrent()&&saved.rows.length===saved.refs.length)addPricePanel(dialog,saved.rows);
}
