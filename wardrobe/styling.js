import { brandLabels, numberFor } from './brand-labels.js?v=daily1';
import { CATEGORIES } from './domain.js';
import { STYLES, CATALOG, productImage } from './gallery-data.js';
import { referenceFor } from './references.js';
import { recommend, matchesSource, PALETTES, SHOWCASES, sampleById } from './recommend.js?v=daily1';
import { getWeather, CITIES } from './weather.js';
import { dailyLooks } from './daily-looks.js?v=daily1';

const batch=30;
const taipeiDay=()=>new Date(Date.now()+8*3600000).toISOString().slice(0,10);
const brandOf=i=>i.source==='catalog'?i.brand:referenceFor(i)?.brand;
const brandName=b=>b==='COMMON UNIQUE'?'COMMON UNIQUE（韓國）':b;
const sourceLabel=i=>i.source==='user'?'我的衣櫥':i.source==='catalog'?'品牌實品':'AI 範例';

export function createStyling({esc,icon,render,route,trial,openTryOn,catalog}) {
  const options = {style:'不限風格',season:'不限季節',mode:PALETTES[0],anchorId:'',page:0,ownOnly:false,excludeOwn:false,weather:null};
  let category='全部', brand='', showStyle='不限風格', city='', error='', loading=false, request=0;
  let current=[], screen='styling', source='', limit=batch;
  let lookSource='daily', lookDay='', exampleBatch=0, midnight;
  const image=i=>`<img src="${esc(productImage(i.image))}" loading="lazy" referrerpolicy="no-referrer" alt="${esc(i.name)}">`;
  const galleryLabel=()=>catalog.status==='ready'?'範例衣櫥 · '+(CATALOG.length+catalog.items.length):'範例衣櫥';
  const swatch=i=>`<span class="color-dot" title="${esc(i.color)}" style="background:${esc(i.colorHex)}"></span>`;
  const select=(key,label,values,value)=>`<label class="fit-select">${label}<select aria-label="${label}" data-fit="${key}">${values.map(x=>{
    const [val,name]=Array.isArray(x)?x:[x,x];
    return `<option value="${esc(val)}" ${val===value?'selected':''}>${esc(name)}</option>`;
  }).join('')}</select></label>`;

  function reference(i) {
    const ref=i.source==='catalog'?{brand:i.brand,url:i.url,model:i.price>0&&i.currency==='TWD'?'NT$ '+i.price.toLocaleString('zh-TW'):'商品頁'}:referenceFor(i);
    return ref ? `<a class="model-link" target="_blank" rel="noopener noreferrer" href="${esc(ref.url)}"><b>${esc(ref.brand)}</b> ${esc(ref.model)} ↗</a>` : '';
  }
  function galleryCard(i) {
    return `<article class="example-card" data-source="${i.source}">
      <button class="example-image" data-action="inspire" data-id="${i.id}" aria-label="用${esc(i.name)}搭配">${image(i)}${i.source==='demo'?'<span class="gallery-tag">AI 範例</span>':''}</button>
      <div class="example-text"><h3>${swatch(i)} ${esc(i.name)}</h3>${brandLabels([i],'one')||reference(i)}
      <button class="button secondary small" data-action="inspire" data-id="${i.id}">用這件搭配</button></div></article>`;
  }
  function loadNotice(){
    if(catalog.status==='failed')return '<div class="fit-note" role="status">品牌商品暫時無法載入，仍可使用 AI 範例。 <button class="button secondary small" data-action="retry-gallery">重新載入</button></div>';
    return catalog.status==='ready'?'':'<p class="fit-note" role="status">正在載入品牌商品…</p>';
  }
  function gallery() {
    const products=catalog.items;
    const added=products.filter(i=>i.newBrand);
    const existing=products.filter(i=>!i.newBrand);
    // Start with one item per new brand without burying the previous collections.
    const first=new Set(added.map(i=>i.brand)).size;
    const all=[...added.slice(0,first),...existing.slice(0,5),...CATALOG.slice(0,5),
      ...added.slice(first),...existing.slice(5),...CATALOG.slice(5)];
    const groups=[['','全部',all],['new','新加入',added],['catalog','品牌實品',products],['demo','AI 範例',CATALOG]];
    const pool=groups.find(([key])=>key===source)[2];
    const brands=[...new Set(pool.map(brandOf).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'en'));
    const matchingBrand=brand?pool.filter(i=>brandOf(i)===brand):pool;
    const examples=matchingBrand.filter(i=>category==='全部'||i.category===category);
    return `<div class="gallery-tools">
      <div class="gallery-sources" role="group" aria-label="範例來源">${groups.map(([key,name,rows])=>`<button data-action="gallery-source" data-value="${key}" aria-pressed="${key===source}" ${!rows.length?'disabled':''}>${name}${key==='new'&&rows.length?' '+rows.length:''}</button>`).join('')}</div>
      ${select('brand','依品牌查看',[['','全部品牌'],...brands.map(b=>[b,brandName(b)])],brand)}
    </div>
    <div class="category-tabs fit-cats">${['全部',...CATEGORIES].map(c=>`<button class="tab ${category===c?'active':''}" data-action="gallery-category" data-value="${c}" aria-pressed="${category===c}">${c} ${c==='全部'?matchingBrand.length:matchingBrand.filter(i=>i.category===c).length}</button>`).join('')}</div>
    ${loadNotice()}
    <p class="fit-note gallery-summary" aria-live="polite">${examples.length} 件 · ${source==='demo'?'AI 範例標示相近款參考價。':'點品牌查看商品與售價。'}</p>
    ${examples.length?`<div class="example-grid">${examples.slice(0,limit).map(galleryCard).join('')}</div>
      ${examples.length>limit?`<div class="shop-more"><button class="button secondary" data-action="gallery-more">顯示更多（${limit} / ${examples.length}）</button></div>`:''}`:`<div class="empty-state"><h3>沒有符合條件的單品</h3><button class="button secondary" data-action="open-gallery" data-value="全部">清除篩選</button></div>`}`;
  }
  function closetLinks(cat='全部') {
    return `<div class="styling-links"><a class="button primary small" href="#styling">${icon('styling')} 配色與天氣推薦</a>
      <button class="button secondary small" data-action="open-gallery" data-value="${cat}">${cat==='全部'?galleryLabel():'看'+cat+'範例'}</button>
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
          ${items.some(i=>i.source==='demo')?'<small>AI 範例標示相近款，實際款式與顏色請見商品頁。</small>':''}</details>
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
    const pool=items.filter(i=>matchesSource(i,options));
    const sourceNote=options.ownOnly?'只使用自己上傳的單品。':options.excludeOwn?'只搭配品牌實品和 AI 範例。':'優先使用你的單品，搭配品牌實品和 AI 範例。';
    const focal=pool.find(i=>i.id===options.anchorId) || (!options.ownOnly && (sampleById(options.anchorId)||catalog.byId.get(options.anchorId)));
    if (!focal) options.anchorId='';
    const anchors=pool.map(i=>[i.id,i.name]);
    if(focal && !pool.includes(focal)) anchors.unshift([focal.id,focal.name]);
    current=recommend(items,{...options,catalog:catalog.items});
    return `${weatherPanel()}
      <div class="fit-filters">
        ${select('anchorId','指定單品',[['','自由搭配'],...anchors],options.anchorId)}
        ${select('style','風格',['不限風格',...STYLES],options.style)}
        ${select('mode','配色',PALETTES,options.mode)}
        ${!options.weather?select('season','季節',['不限季節','春秋','夏季','冬季'],options.season):''}
        <div class="fit-sources" role="group" aria-label="衣物來源">
          <label class="fit-check"><input type="checkbox" data-fit="ownOnly" ${options.ownOnly?'checked':''}>只用我的衣物</label>
          <label class="fit-check"><input type="checkbox" data-fit="excludeOwn" ${options.excludeOwn?'checked':''}>不要用我的衣物</label>
        </div>
      </div>
      ${focal?`<div class="look-row fit-focus">${image(focal)}<div><strong>${esc(focal.name)}</strong> · ${sourceLabel(focal)}${reference(focal)}</div><button class="button ghost small" data-action="clear-anchor">取消指定</button></div>`:''}
      <div class="section-heading"><h2>${options.weather?'依天氣推薦':'推薦穿搭'}</h2>
       ${current.length?`<button class="button secondary small" data-action="refresh-looks">換一批</button>`:''}</div>
      ${options.ownOnly?'':loadNotice()}
      ${current.length?`<p class="fit-note">${sourceNote}點單品可重新搭配，試搭不會更動衣櫥。</p>
       <div class="looks-grid">${current.map(card).join('')}</div>`:
        `<div class="empty-state"><h3>目前無法組成完整穿搭</h3><p>需要一件洋裝，或上衣加下身。也可以放寬篩選。</p><button class="button primary" data-action="allow-gallery">用範例補齊</button></div>`}`;
  }
  function syncDay() {
    const today=taipeiDay();
    if(today===lookDay)return false;
    lookDay=today;
    exampleBatch=0;
    return true;
  }
  function checkDay() {
    if(screen!=='looks'||lookSource!=='daily'||route()!=='looks'||document.hidden||lookDay===taipeiDay())return;
    // Leave an active fitting or settings dialog and its chosen pieces intact.
    const dialog=document.querySelector('dialog[open]');
    if(dialog)dialog.addEventListener('close',checkDay,{once:true});
    else render();
  }
  if(typeof window!=='undefined') {
    document.addEventListener('visibilitychange',checkDay);
    window.addEventListener('pageshow',checkDay);
  }
  function examples() {
    const daily=lookSource==='daily';
    const loadingProducts=daily && !['ready','failed'].includes(catalog.status);
    syncDay();
    if(daily && typeof window!=='undefined') {
      const nextDay=Date.parse(lookDay+'T00:00:00+08:00')+86400000;
      midnight=window.setTimeout(checkDay,nextDay-Date.now()+50);
    }
    // Keep the list stable while the initial catalogue is in flight. Once it
    // resolves, filter the whole batch so every card maps to the displayed row.
    const looks=loadingProducts?[]:daily?dailyLooks(catalog.items.filter(i=>!i.verifyPhoto),lookDay,exampleBatch):SHOWCASES;
    current=looks.filter(i=>showStyle==='不限風格'||i.style===showStyle);
    return `<div class="example-controls">
      <div class="gallery-sources" role="group" aria-label="示範來源">
        <button data-action="look-source" data-value="daily" aria-pressed="${daily}">今日示範</button>
        <button data-action="look-source" data-value="classic" aria-pressed="${!daily}">經典示範</button>
      </div>
      <div class="example-filters">
        ${select('showStyle','示範風格',['不限風格',...STYLES],showStyle)}
        ${daily?`<button class="button secondary" data-action="next-examples" ${loadingProducts?'disabled':''}>換一批</button>`:''}
      </div>
    </div>
    ${daily?loadNotice():''}
    ${loadingProducts?'':`<div class="example-summary">
      <h2 aria-live="polite">${daily?`<time datetime="${lookDay}">${lookDay.slice(5).replace('-',' / ')}</time> · 第 ${exampleBatch+1} 批 · `:''}${current.length} 套示範</h2>
      <p class="fit-note">點品牌查看商品。AI 範例標示相近款，海外估價未含運稅。</p>
    </div>
    <div class="looks-grid">${current.map(card).join('')}</div>`}`;
  }
  function show(items,key) {
    screen=key;
    clearTimeout(midnight);
    const modes=[['styling','幫我搭配'],['looks','30 套示範'],['samples',galleryLabel()]];
    let html;
    if (key==='samples') html=gallery();
    else if (key==='looks') html=examples();
    else html=personalized(items);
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
        brand='';source='';limit=batch;category=CATEGORIES.includes(value)?value:'全部';go('samples');return;
      case 'retry-gallery':catalog.retry();break;
      case 'look-source':
        if(!['daily','classic'].includes(value)||value===lookSource)return;
        lookSource=value;
        break;
      case 'next-examples':
        if(lookSource!=='daily')return;
        if(!syncDay())exampleBatch++;
        break;
      case 'gallery-source':source=value;brand='';category='全部';limit=batch;break;
      case 'gallery-category': category=value;limit=batch;break;
      case 'gallery-more': {
        const old=limit;limit+=batch;render();
        document.querySelectorAll('.example-image')[old]?.focus({preventScroll:true});
        return;
      }
      case 'inspire':
        options.anchorId=id||''; options.page=0;
        if(sampleById(id)||catalog.byId.has(id)||id?.startsWith('demo-')) options.ownOnly=false;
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
    if(action==='look-source'||action==='next-examples') {
      const selector=action==='look-source'?'[data-action="look-source"][aria-pressed="true"]':'[data-action="next-examples"]';
      globalThis.document?.querySelector(selector)?.focus({preventScroll:true});
    }
  }
  function change(input) {
    const key=input.dataset.fit;
    if (key==='city') return input.value?forecast(input.value):act({action:'clear-weather'});
    if (key==='brand') {brand=input.value;limit=batch;}
    else if (key==='showStyle') showStyle=input.value;
    else if (key==='ownOnly'||key==='excludeOwn') {
      options[key]=input.checked;
      if(input.checked)options[key==='ownOnly'?'excludeOwn':'ownOnly']=false;
    }
    else if (['anchorId','style','mode','season'].includes(key)) options[key]=input.value;
    else return;
    options.page=0;
    render();
    globalThis.document?.querySelector(`[data-fit="${key}"]`)?.focus({preventScroll:true});
  }
  return {show,act,change,closetLinks,galleryLabel,options:()=>({...options})};
}
