import { brandLabels, numberFor } from './brand-labels.js';
import { CATEGORIES } from './domain.js';
import { STYLES, CATALOG, BRAND_ITEMS, productImage } from './gallery-data.js';
import { referenceFor } from './references.js';
import { recommend, PALETTES, SHOWCASES, sampleById } from './recommend.js';
import { getWeather, CITIES } from './weather.js';

const modes = [['styling','幫我搭配'],['looks','30 套示範'],['samples','範例衣櫥 · '+CATALOG.length]];
const note='試搭圖為 AI 生成。點品牌連結查看原款實拍，顏色及細節以品牌官網為準。';
const brands=[...new Set(CATALOG.map(i=>referenceFor(i).brand))];
const countOf=cat=>CATALOG.filter(i=>i.category===cat).length;
const brandName=b=>b==='COMMON UNIQUE'?'COMMON UNIQUE（韓國）':b;
const sourceLabel=i=>i.source==='user'?'我的衣櫥':'範例';

export function createStyling({esc,icon,render,route,trial,openTryOn}) {
  const options = {style:'不限風格',season:'不限季節',mode:PALETTES[0],anchorId:'',page:0,ownOnly:false,weather:null};
  let category='全部', brand='', showStyle='不限風格', city='', error='', loading=false, request=0;
  let current=[], screen='styling';
  const image=i=>`<img src="${esc(productImage(i.image))}" loading="lazy" alt="${esc(i.name)}">`;
  const swatch=i=>`<span class="color-dot" title="${esc(i.color)}" style="background:${esc(i.colorHex)}"></span>`;
  const select=(key,label,values,value)=>`<label class="fit-select">${label}<select aria-label="${label}" data-fit="${key}">${values.map(x=>{
    const [val,name]=Array.isArray(x)?x:[x,x];
    return `<option value="${esc(val)}" ${val===value?'selected':''}>${esc(name)}</option>`;
  }).join('')}</select></label>`;

  function reference(i) {
    const ref=referenceFor(i);
    return ref ? `<a class="model-link" target="_blank" rel="noopener noreferrer" href="${esc(ref.url)}"><b>${esc(ref.brand)}</b> ${esc(ref.model)} ↗</a>` : '';
  }
  function galleryCard(i) {
    return `<article class="example-card">
      <button class="example-image" data-action="inspire" data-id="${i.id}" aria-label="用${esc(i.name)}搭配">${image(i)}</button>
      <div class="example-text"><h3>${swatch(i)} ${esc(i.name)}</h3>${brandLabels([i],'one')||reference(i)}
      <button class="button secondary small" data-action="inspire" data-id="${i.id}">用這件搭配</button></div></article>`;
  }
  function gallery() {
    const matchingBrand=brand?CATALOG.filter(i=>referenceFor(i).brand===brand):CATALOG;
    const examples=matchingBrand.filter(i=>category==='全部'||i.category===category);
    return `<div class="category-tabs fit-cats">${['全部',...CATEGORIES].map(c=>`<button class="tab ${category===c?'active':''}" data-action="gallery-category" data-value="${c}" aria-pressed="${category===c}">${c} ${c==='全部'?matchingBrand.length:matchingBrand.filter(i=>i.category===c).length}</button>`).join('')}</div>
    <div class="brand-tools">
      ${select('brand','依品牌查看',[['','全部品牌'],...brands.map(b=>[b,brandName(b)])],brand)}
      <div class="brand-list">${[...new Set(BRAND_ITEMS.map(i=>i.brand))].map(b=>`<button data-action="brand" data-value="${esc(b)}" aria-pressed="${brand===b}">${esc(brandName(b))}</button>`).join('')}</div>
    </div>
    <p class="fit-note">${examples.length} 件 · ${note}</p>
    ${examples.length?`<div class="example-grid">${examples.map(galleryCard).join('')}</div>`:`<div class="empty-state"><h3>這個品牌目前沒有${category}範例</h3><button class="button secondary" data-action="open-gallery" data-value="全部">清除篩選</button></div>`}`;
  }
  function closetLinks(cat='全部') {
    return `<div class="styling-links"><a class="button primary small" href="#styling">${icon('styling')} 配色與天氣推薦</a>
      <button class="button secondary small" data-action="open-gallery" data-value="${cat}">${cat==='全部'?'範例衣櫥 · '+CATALOG.length:'看 '+countOf(cat)+' 件'+cat+'範例'}</button>
      <a class="button ghost small" href="#looks">30 套示範 ↗</a></div>`;
  }
  function card(look,n) {
    const {items,title,reason,style,detail,warning}=look;
    const owned=items.filter(i=>i.source==='user').length;
    const group=items.filter(i=>['上衣','下身','洋裝'].includes(i.category));
    const other=items.filter(i=>!group.includes(i));
    const piece=i=>`<button class="fit-piece" title="用${esc(i.name)}搭配" data-action="inspire" data-id="${esc(i.id)}">${image(i)}${numberFor(items,i)}</button>`;
    return `<article class="look">
      <div class="look-art"><div class="look-body">${group.map(piece).join('')}</div>${other.length?`<div class="look-extra count-${other.length}">${other.map(piece).join('')}</div>`:''}</div>
      ${brandLabels(items)}
      <div class="look-info">
        <div class="look-meta"><span>${screen==='looks'?String(n+1).padStart(2,'0')+' ／ '+style:owned?'我的 '+owned+' 件'+(owned<items.length?' ＋ 範例 '+(items.length-owned)+' 件':''):'範例搭配'}</span>
          <div class="look-swatches">${items.map(swatch).join('')}</div></div>
        <h3>${esc(title)}</h3>
        <p>${esc(reason)}${esc(detail)}</p>
        ${warning?`<p class="weather-warning">${esc(warning)}</p>`:''}
        <details><summary>單品與款式參考 · ${items.length}</summary>
          ${items.map(i=>`<div class="look-row"><div>${swatch(i)} ${esc(i.name)}<small> · ${sourceLabel(i)}</small>${reference(i)}</div><button class="button ghost small" data-action="inspire" data-id="${esc(i.id)}">換搭</button></div>`).join('')}
          ${owned!==items.length?'<small>範例為 AI 生成試搭圖，實際款式與顏色請見品牌官網。</small>':''}</details>
        <div class="look-actions">
          <button type="button" class="button primary small" data-action="tryon-look" data-value="${n}" aria-haspopup="dialog" aria-label="試穿 ${esc(title)}">${icon('tryon')} 試穿</button>
          <button type="button" class="button secondary small" data-action="try-look" data-value="${n}">帶到工作室試搭 ${icon('chevron')}</button>
        </div>
      </div></article>`;
  }

  function weatherPanel() {
    const w=options.weather;
    return `<section class="forecast" aria-label="當地天氣">
      <div class="forecast-line">
        <div aria-live="polite"><h2>${loading?'查詢天氣中…':w?`${esc(w.place)} · ${esc(w.condition)} ${w.temp}°C`:'依當地天氣搭配'}</h2>
         ${error?`<p class="weather-warning" role="alert">${esc(error)}</p>`:''}
         ${w?`<p>體感 ${w.feels}°C　未來 6 小時最高降雨機率 ${w.rain}%　風速 ${w.wind} km/h</p><p>${esc(w.hint)}</p>`:''}
        </div>
        <div class="geo-actions"><button class="button primary small" data-action="locate" ${loading?'disabled':''}>${icon('pin')} 使用目前位置</button>
          ${select('city','或選縣市',[['','選擇縣市'],...CITIES],city)}
          ${w||loading?'<button class="button ghost small" data-action="clear-weather">取消天氣篩選</button>':''}</div>
      </div>
      <p class="forecast-caption">${w?`${esc(w.time.replace('T',' '))} · ${city?'市區代表點':'約略位置'} · 天氣資料來自 <a target="_blank" rel="noreferrer" href="https://open-meteo.com/">Open-Meteo</a>（<a target="_blank" rel="noreferrer" href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>），數值已取整，建議由衣櫥整理。`:'定位會將約略座標傳給 Open-Meteo 查天氣。衣櫥不儲存位置。'}</p>
    </section>`;
  }

  function personalized(items) {
    const pool=items.filter(i=>!options.ownOnly||i.source==='user');
    const focal=pool.find(i=>i.id===options.anchorId) || (!options.ownOnly && sampleById(options.anchorId));
    if (!focal) options.anchorId='';
    const anchors=pool.map(i=>[i.id,i.name]);
    if(focal && !pool.includes(focal)) anchors.unshift([focal.id,focal.name]);
    current=recommend(items,options);
    return `${weatherPanel()}
      <div class="fit-filters">
        ${select('anchorId','指定單品',[['','自由搭配'],...anchors],options.anchorId)}
        ${select('style','風格',['不限風格',...STYLES],options.style)}
        ${select('mode','配色',PALETTES,options.mode)}
        ${!options.weather?select('season','季節',['不限季節','春秋','夏季','冬季'],options.season):''}
        <label class="fit-check"><input type="checkbox" data-fit="ownOnly" ${options.ownOnly?'checked':''}>只用我的衣物</label>
      </div>
      ${focal?`<div class="look-row fit-focus">${image(focal)}<div><strong>${esc(focal.name)}</strong> · ${sourceLabel(focal)}${reference(focal)}</div><button class="button ghost small" data-action="clear-anchor">取消指定</button></div>`:''}
      <div class="section-heading"><h2>${options.weather?'依天氣推薦':'推薦穿搭'}</h2>
       ${current.length?`<button class="button secondary small" data-action="refresh-looks">換一批</button>`:''}</div>
      ${current.length?`<p class="fit-note">${options.ownOnly?'只使用自己上傳的單品。':'優先使用你的單品，也會搭配 AI 生成的範例單品。'}點單品可重新搭配，試搭不會更動衣櫥。</p>
       <div class="looks-grid">${current.map(card).join('')}</div>`:
        `<div class="empty-state"><h3>目前無法組成完整穿搭</h3><p>需要一件洋裝，或上衣加下身。也可以放寬篩選。</p><button class="button primary" data-action="allow-gallery">用範例補齊</button></div>`}`;
  }
  function show(items,key) {
    screen=key;
    let html;
    if (key==='samples') html=gallery();
    else if (key==='looks') {
      current=SHOWCASES.filter(i=>showStyle==='不限風格'||i.style===showStyle);
      html=`<div class="section-heading"><h2>${current.length} 套示範</h2>${select('showStyle','示範風格',['不限風格',...STYLES],showStyle)}</div>
        <p class="fit-note">點任一件單品重新搭配。範例為 AI 試搭圖。點品牌查看商品，海外估價未含運稅。</p><div class="looks-grid">${current.map(card).join('')}</div>`;
    } else html=personalized(items);
    return `<nav class="fit-modes" aria-label="試搭方式">${modes.map(([id,label])=>`<a href="#${id}" ${id===key?'aria-current="page"':''}>${label}</a>`).join('')}</nav>${html}`;
  }

  function go(key) {
    if (location.hash==='#'+key) render();
    else location.hash=key;
    window.scrollTo(0,0);
  }
  function redraw() {
    if (route()==='styling') render();
  }
  async function forecast(value) {
    const turn=++request;
    city=value; loading=true; options.weather=null; error=''; options.page=0;
    redraw();
    try {
      const w=await getWeather(value);
      if(request===turn) options.weather=w;
    } catch(e) { if(request===turn) {city='';error=e.message;} }
    finally {
      if(request===turn) {loading=false;redraw();}
    }
  }

  function act({action,id,value}) {
    switch(action) {
      case 'open-gallery':
        brand='';category=CATEGORIES.includes(value)?value:'全部'; go('samples'); return;
      case 'gallery-category': category=value; break;
      case 'brand': brand=brand===value?'':value;break;
      case 'inspire':
        options.anchorId=id||''; options.page=0;
        if(sampleById(id)||id?.startsWith('demo-')) options.ownOnly=false;
        go('styling'); return;
      case 'refresh-looks': options.page++; break;
      case 'try-look': if(current[value]) trial(current[value]); return;
      case 'tryon-look': if(current[value]) return openTryOn(current[value].items); return;
      case 'allow-gallery': options.ownOnly=false; options.page=0; break;
      case 'clear-anchor': options.anchorId=''; options.page=0; break;
      case 'locate': forecast(''); return;
      case 'clear-weather': request++; options.weather=null; city=''; loading=false; error=''; options.page=0; break;
      default: return;
    }
    render();
  }
  function change(input) {
    const key=input.dataset.fit;
    if (key==='city') return input.value?forecast(input.value):act({action:'clear-weather'});
    if (key==='brand') {brand=input.value;}
    else if (key==='showStyle') showStyle=input.value;
    else if (key==='ownOnly') options.ownOnly=input.checked;
    else if (['anchorId','style','mode','season'].includes(key)) options[key]=input.value;
    else return;
    options.page=0;
    render();
    document.querySelector(`[data-fit="${key}"]`)?.focus({preventScroll:true});
  }
  return {show,act,change,closetLinks,options:()=>({...options})};
}
