import { createShop } from './shopping.js?v=daily1';
import { isSavedProduct, resolveProduct, withSavedProducts } from './saved-products.js';
import { openTryOn, openTryOnSettings, initTryOn } from './tryon.js?v=daily1';
import { initStudioGallery } from './studio-gallery.js?v=fitmodel1';
import { measurementsDialog, storeMeasurements } from './measurements.js';
import { productImage } from './gallery-data.js';
import { createStyling } from './styling.js?v=daily1';
import { SHOWCASES, sampleById, withSavedSamples } from './recommend.js?v=daily1';
import { detectPhotoColor } from './photo-color.js';
import { CATEGORIES, SEASONS, COLORS, uid, todayLocal, loadState, saveState, validateBackup, deleteItem, deleteOutfit, getStats, getItemWearCount } from './domain.js';
import { createDemoState } from './samples.js';
import { compressPhoto, extractPhoto } from './photo-flow.js';

const $ = selector => document.querySelector(selector);
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icons = {
  tryon: '<path d="m8 3-6 3 2.5 5L7 10v11h10V10l2.5 1L22 6l-6-3a4 4 0 0 1-8 0Z"/>',
  shop:'<path d="M5 7h14l2 14H3zM9 9V5a3 3 0 0 1 6 0v4"/>',
  styling:'<path d="M12 2a10 10 0 1 0 0 20c2 0 3-1.5 2-3.2-.9-1.7.2-3.8 2.2-3.8h2.2c2.3 0 3.6-1.6 3.6-4C22 6 17 2 12 2Z"/><circle cx="7" cy="11" r="1"/><circle cx="11" cy="7" r="1"/><circle cx="16" cy="8" r="1"/>',
  pin:'<circle cx="12" cy="10" r="3"/><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/>',
  closet: '<path d="M8 6a4 4 0 0 1 8 0c0 2-4 3-4 5l9 6a2 2 0 0 1-1 3H4a2 2 0 0 1-1-3l9-6"/>',
  studio: '<path d="m12 3 2.8 5.7L21 10l-4.5 4.4 1.1 6.2L12 17.7l-5.6 2.9 1.1-6.2L3 10l6.2-1.3Z"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 11h18m-13 4h2m4 0h2"/>',
  analytics: '<path d="M4 20V10m8 10V4m8 16v-7M2 21h20"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/>',
  settings: '<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="3" fill="currentColor"/><circle cx="15" cy="17" r="3" fill="currentColor"/>',
  close:'<path d="m6 6 12 12M6 18 18 6"/>',
  check:'<path d="m5 12 4 4L19 6"/>',
  photo:'<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8" cy="8" r="1.5"/><path d="m3 17 5-5 4 4 4-7 5 8"/>',
  chevron:'<path d="m9 5 7 7-7 7"/>',
  download:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',
};
const icon = (name) => `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name] || icons.closet}</svg>`;
const routes = {
  closet: ['我的衣櫥','新增、分類和查找衣物。'],
  styling: ['搭配推薦','依照單品、配色、風格與當地天氣試搭。'],
  shop: ['品牌選品',''],
  studio: ['穿搭工作室','選擇單品並儲存穿搭組合。'],
  calendar: ['穿搭日曆','安排穿搭日期，記錄實際穿著。'],
  analytics: ['衣櫥分析','查看衣物分類、顏色與穿著次數。'],
};
let state, view = 'closet', category = '全部', query = '', season = '全部季節', sort = 'newest', onlyFavorites = false;
let selection = [], outfitName = '', editingOutfitId = null;
let selectedDate = todayLocal(), month = new Date(`${todayLocal()}T12:00:00`);
let pendingPhotos = [], busy = false, storageReady = false, toastTimer;
let photoJob = null, editingPhoto = null;
const modal = $('#modal');
const findItem = id => state.items.find(x => x.id === id);
let trialItems = [];
const displayItem = item => resolveProduct(item,shop.catalog.byId);
const activeCloset = () => state.items.map(displayItem).filter(i=>!isSavedProduct(i));
const findSelected = id => displayItem(findItem(id)) || trialItems.find(i => i.id===id);
const isDemo = item => item.source==='demo' && !isSavedProduct(item);
function trySelected(list) {
  const items=list.map(displayItem);
  if(items.some(isSavedProduct)){
    toast(shop.catalog.status==='pending'?'正在載入商品，請稍後再試。':'有商品已下架或無法讀取，請先更換單品。');
    return;
  }
  return openTryOn(items);
}
function tryOutfit(look){
  trialItems=look.items.filter(i=>!findItem(i.id) && (i.source==='catalog' || sampleById(i.id)));
  selection=look.items.map(i=>i.id);
  outfitName=look.title;
  editingOutfitId=null;
  location.hash='studio';
  window.scrollTo(0,0);
}
function catalogChanged(optional=false) {
  if (!state || view==='shop')return;
  const key=location.hash.slice(1);
  if (optional && (key!=='samples'||document.activeElement?.matches('[data-fit]')))return;
  if (key==='samples'||key==='looks'||key==='styling'||(!optional && state.items.some(isSavedProduct))) {
    render();
  } else {
    const link=document.querySelector('[data-action="open-gallery"][data-value="全部"],.fit-modes a[href="#samples"]');
    if(link)link.textContent=styling.galleryLabel();
  }
}
const shop=createShop({esc,icon,render,openModal,getCloset:activeCloset,getOptions:()=>styling.options(),openTryOn,onCatalogChange:catalogChanged});
const styling=createStyling({esc,icon,render,route:()=>location.hash.slice(1),trial:tryOutfit,openTryOn,catalog:shop.catalog});
const navNames={closet:'衣櫥',styling:'推薦',shop:'選品',studio:'試搭',calendar:'日曆',analytics:'分析'};
let featuredIndex=0;
const edits=[
  ['tweed','粉色軟呢','CHANEL · Prada','粉色短版軟呢外套、象牙滾邊上衣與黑色短裙'],
  ['street','迷彩工裝','AAPE · adidas','迷彩短版連帽外套、白色短袖與黑色工裝褲'],
  ['sky','水藍澎袖','COMMON UNIQUE · Prada','水藍澎袖襯衫與象牙長裙'],
];
function featureContents(){
  const look=SHOWCASES[featuredIndex];
  const [file,title,brands,alt]=edits[featuredIndex];
  const arrow=`<svg viewBox="0 0 30 20" width="30" height="20" aria-hidden="true"><path d="M1 10h27M20 2l8 8-8 8" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>`;
  const picks=look.items.filter(i=>i.category!=='配件').slice(0,5);
  return `<button class="feature-photo" data-action="featured-try" aria-label="試搭${title}"><img fetchpriority="high" src="./assets/editorial/${file}.webp" alt="${alt}"><span>AI 示意</span></button>
    <div class="feature-copy">
      <div class="feature-counter"><button data-action="prev-feature" aria-label="上一套">${arrow}</button><span>0${featuredIndex+1} <i></i> 03</span><button data-action="next-feature" aria-label="下一套">${arrow}</button></div>
      <div class="feature-caption" aria-live="polite"><h2>${title}</h2><p>${brands}</p></div>
      <div class="feature-pieces">${picks.map(i=>`<button data-action="inspire" data-id="${esc(i.id)}" aria-label="用${esc(i.name)}搭配" title="${esc(i.name)}"><img src="${esc(i.image)}" alt="${esc(i.name)}"></button>`).join('')}</div>
      <button class="try-edit" data-action="featured-try">試搭這套 ${arrow}</button>
    </div>`;
}
function showFeature(){
  const block=$('#featured-look');
  if(block) {
    block.dataset.slide=String(featuredIndex);
    block.innerHTML=featureContents();
  }
}
const dateText = date => new Intl.DateTimeFormat('zh-TW', {month:'long',day:'numeric',weekday:'short'}).format(new Date(`${date}T12:00:00`));

function toast(message) {
  clearTimeout(toastTimer);
  const alerts=[$('#toast'),$('#modal-alert')].filter(Boolean);
  for(const alert of alerts){alert.textContent=message;alert.hidden=false;}
  toastTimer=setTimeout(()=>{for(const alert of alerts)alert.hidden=true;},4200);
}
async function commit(next, message) {
  if (!storageReady) { toast('目前無法儲存，請重新整理後再試。'); return false; }
  if (busy) { toast('正在儲存，請稍候。'); return false; }
  busy = true;
  try { await saveState(next, state); state = next; render(); if (message) toast(message); return true; }
  catch (error) {
    if (error.code === 'STATE_CONFLICT') {
      try { state = await loadState(); selection = []; editingOutfitId = null; outfitName = ''; modal.close(); render(); toast('另一個分頁已變更衣櫥。已載入最新資料，請重新進行這次操作。'); }
      catch { storageReady = false; toast('資料已在其他分頁變更，請重新整理再繼續。'); }
    } else toast(error.message || '儲存失敗，變更尚未保存。請確認瀏覽器儲存空間或先匯出備份。');
    return false;
  }
  finally { busy = false; }
}
function setRoute() {
  const key = location.hash.slice(1); if (key === 'main-content') return; view = ['samples','looks'].includes(key) ? 'styling' : Object.hasOwn(routes,key) ? key : 'closet';
  window.scrollTo(0,0);
  if (state) render();
}
function render() {
  if(view==='closet'||view==='styling'||state.items.some(isSavedProduct))shop.catalog.load(location.hash==='#samples');
  selection = selection.filter(id => findSelected(id));
  if (editingOutfitId && !state.outfits.some(o => o.id === editingOutfitId)) { editingOutfitId = null; outfitName = ''; }
  $('#navigation').innerHTML = Object.entries(routes).map(([key,[label]]) => `<a data-short="${navNames[key]}" aria-label="${label}" class="nav-button ${key === view ? 'active' : ''}" href="#${key}" ${key === view ? 'aria-current="page"' : ''}>${icon(key)}<span>${label}</span></a>`).join('');
  document.body.dataset.page=view;
  $('#page-title').textContent=routes[view][0];
  document.title=routes[view][0]+' · 隨身衣櫥';
  $('.settings-mobile').innerHTML = icon('settings');
  $('#content').innerHTML = ({closet:renderCloset,shop:shop.page,styling:()=>styling.show(activeCloset(),location.hash.slice(1)),studio:renderStudio,calendar:renderCalendar,analytics:renderAnalytics})[view]();
  if (view === 'studio' && editingOutfitId && state.logs.some(l => l.outfitId === editingOutfitId)) {
    $('#outfit-form').insertAdjacentHTML('beforeend', '<p class="form-hint">這套穿搭已有日曆紀錄。儲存時會建立新穿搭，保留原有紀錄。</p>');
    $('#outfit-form button[type="submit"]').textContent = '另存新穿搭';
  }
}
function summaryCards() {
  const stats = getStats(state);
  return `<div class="summary-row">${[[stats.totalItems,'衣櫥單品','closet'],[stats.totalOutfits,'收藏穿搭','studio'],[stats.totalWears,'實穿紀錄','calendar']].map(([num,label,ic]) => `<div class="summary-card"><span class="summary-icon">${icon(ic)}</span><span><strong class="summary-value">${num}</strong><span class="summary-label">${label}</span></span></div>`).join('')}</div>`;
}
function demoNotice() {
  return state.items.some(isDemo) ? `<div class="notice"><div class="notice-content"><strong>示範資料</strong><span>示範單品使用 AI 生成圖片，可移除或加入自己的照片。</span></div><button class="button ghost small" data-action="remove-demo">移除示範</button></div>` : '';
}
function empty(title, description, button='新增單品', action='upload') {
  return `<div class="empty-state">${icon(view)}<h3>${title}</h3><p>${description}</p>${button ? `<button class="button primary" data-action="${action}">${button}</button>` : ''}</div>`;
}
function filteredItems() {
  return state.items.filter(i => (category === '全部' || i.category === category) && (!onlyFavorites || i.favorite) && (season === '全部季節' || i.season === season) && `${i.name} ${i.brand} ${i.color} ${i.category}`.toLowerCase().includes(query.toLowerCase())).sort((a,b) => sort === 'name' ? a.name.localeCompare(b.name,'zh-TW') : sort === 'least' ? getItemWearCount(state,a.id)-getItemWearCount(state,b.id) : b.createdAt.localeCompare(a.createdAt));
}
function itemCard(item) {
  const i=displayItem(item);
  return `<article class="item-card"><button class="item-visual" data-action="edit-item" data-id="${esc(i.id)}" aria-label="編輯 ${esc(i.name)}"><img src="${esc(productImage(i.image))}" alt="${esc(i.name)}" loading="lazy">${isSavedProduct(item)?'<span class="sample-label">品牌實品</span>':i.source === 'demo' ? '<span class="sample-label">示範</span>' : ''}</button><button class="favorite-button ${i.favorite ? 'active' : ''}" aria-label="${i.favorite ? '取消收藏' : '收藏'} ${esc(i.name)}" aria-pressed="${!!i.favorite}" data-action="favorite" data-id="${esc(i.id)}">${icon('heart')}</button><div class="item-info"><span class="item-category">${esc(i.category)}</span><h3 class="item-name"><button data-action="edit-item" data-id="${esc(i.id)}">${esc(i.name)}</button></h3><p class="item-meta"><span><span class="color-dot" style="background:${esc(i.colorHex)}"></span>${esc(i.color)}</span><span>${esc(i.season)}</span></p><button class="style-this" data-action="inspire" data-id="${esc(i.id)}">${icon('styling')} 用這件搭配</button></div></article>`;
}
function renderCloset() {
  const stats=getStats(state);
  return `<section id="featured-look" aria-label="穿搭選輯" data-slide="${featuredIndex}">${featureContents()}</section>
    <section aria-label="衣物清單" id="collection">
    <div class="collection-head">
      <div class="closet-title"><h2>我的衣櫥</h2><span>${state.items.length} 件單品</span><a href="#studio">${stats.totalOutfits} 套收藏</a><a href="#calendar">${stats.totalWears} 次實穿</a></div>
      ${styling.closetLinks(category)}
    </div><div class="toolbar"><label class="search-wrap">${icon('search')}<input id="search" type="search" placeholder="搜尋單品、品牌或顏色" aria-label="搜尋單品、品牌或顏色" value="${esc(query)}"></label><select id="season-filter" aria-label="季節篩選">${['全部季節',...SEASONS].map(x => `<option ${x===season?'selected':''}>${x}</option>`).join('')}</select><select id="sort-filter" aria-label="單品排序"><option value="newest" ${sort==='newest'?'selected':''}>最近加入</option><option value="least" ${sort==='least'?'selected':''}>最少穿著</option><option value="name" ${sort==='name'?'selected':''}>名稱排序</option></select><button class="icon-button ${onlyFavorites?'is-active':''}" aria-label="只看收藏" aria-pressed="${onlyFavorites}" data-action="filter-favorite">${icon('heart')}</button></div><div class="category-tabs" aria-label="單品分類">${['全部',...CATEGORIES].map(x=>`<button class="tab ${category===x?'active':''}" aria-pressed="${category===x}" data-action="category" data-value="${x}">${x}</button>`).join('')}</div><span id="result-count" role="status" class="visually-hidden">${filteredItems().length} 件單品</span><div id="item-results">${renderItemResults()}</div>${demoNotice()}</section>`;
}
function renderItemResults() { const items=filteredItems(); return items.length ? `<div class="item-grid">${items.map(itemCard).join('')}</div>` : empty(state.items.length ? '沒有找到這樣的單品' : '尚無單品', state.items.length ? '換個關鍵字，或調整分類與季節看看。' : '拍攝衣物，或選擇相簿裡的單品照片。', state.items.length ? '清除篩選' : '新增第一件單品', state.items.length ? 'clear-filters' : 'upload'); }
function outfitPreview(outfit) { return `<div class="outfit-preview">${outfit.itemIds.map(findItem).filter(Boolean).map(displayItem).slice(0,4).map(i=>`<img src="${esc(productImage(i.image))}" alt="${esc(i.name)}" loading="lazy">`).join('')}</div>`; }
function renderStudio() {
  const selected = selection.map(findSelected).filter(Boolean);
  const available=[...trialItems.filter(i=>!findItem(i.id)),...state.items.map(displayItem)];
  const pending=selected.filter(i=>!findItem(i.id)).length;
  return `${pending?`<div class="notice">試搭中，收藏後才會加入這套的 ${pending} 件範例單品。</div>`:demoNotice()}<div class="studio-layout ${selected.length?'has-items':''}"><section class="studio-library"><div class="section-heading"><h2>選擇單品</h2><span>${available.length} 件</span></div><div class="styling-links"><button class="button secondary small" data-action="inspire" data-id="${esc(selected[0]?.id||'')}">${icon('styling')} ${selected.length?'依第一件推薦':'幫我搭配'}</button><a class="button ghost small" href="#samples">範例衣櫥</a></div>${available.length ? `<div class="mini-item-grid">${available.map(i=>`<button class="mini-item ${selection.includes(i.id)?'selected':''}" data-action="select-item" data-id="${esc(i.id)}" aria-pressed="${selection.includes(i.id)}"><span class="mini-image"><img src="${esc(productImage(i.image))}" alt="" loading="lazy">${selection.includes(i.id)?`<span class="selected-check">${icon('check')}</span>`:''}</span><span>${esc(i.name)}</span></button>`).join('')}</div>` : empty('先加入幾件單品','上衣、下身和鞋履，就能開始第一套穿搭。')}</section><section class="studio-board panel"><div class="section-heading"><h2>${editingOutfitId?'編輯穿搭':'新增穿搭'}</h2><button class="button ghost small" data-action="clear-selection">重選</button></div><div class="board-items">${selected.length ? selected.map(i=>`<button class="board-item" data-action="select-item" data-id="${esc(i.id)}" aria-label="移除 ${esc(i.name)}"><img src="${esc(productImage(i.image))}" alt="${esc(i.name)}"><span>${esc(i.name)}</span></button>`).join('') : '<div class="board-placeholder">挑選左側單品<br><span>已選單品會顯示於此</span></div>'}</div>
  ${selected.length?`<button type="button" class="button primary full" data-action="tryon-studio" aria-haspopup="dialog">${icon('tryon')} 試穿</button>`:''}
  <form id="outfit-form"><label class="field">穿搭名稱<input name="outfit-name" id="outfit-name" required maxlength="60" placeholder="例如：週一上班" value="${esc(outfitName)}"></label><button class="button secondary full" type="submit" ${selected.length?'':'disabled'}>${icon('check')} ${editingOutfitId?'更新穿搭':'收藏這套搭配'}${selected.length?` · ${selected.length} 件`:''}</button></form><p class="board-footnote">儲存後可安排到穿搭日曆。</p></section></div><section class="saved-outfits"><div class="section-heading"><h2>收藏的穿搭</h2><span>${state.outfits.length} 套</span></div>${state.outfits.length?`<div class="outfit-grid">${state.outfits.map(o=>`<article class="outfit-card">${outfitPreview(o)}<div class="outfit-card-footer"><h3>${esc(o.name)}</h3><p class="muted">${o.itemIds.length} 件單品</p><div class="outfit-actions">
  <button type="button" class="button primary small" data-action="tryon-saved" data-id="${esc(o.id)}" aria-haspopup="dialog" aria-label="試穿 ${esc(o.name)}">${icon('tryon')} 試穿</button>
  <button class="button secondary small" data-action="schedule" data-id="${esc(o.id)}">排入日曆</button><button class="button ghost small" data-action="edit-outfit" data-id="${esc(o.id)}">編輯</button><button class="icon-button" data-action="delete-outfit" data-id="${esc(o.id)}" aria-label="刪除穿搭 ${esc(o.name)}">${icon('close')}</button></div></div></article>`).join('')}</div>`:empty('尚無穿搭','選擇單品並輸入名稱，即可儲存穿搭。','') }</section>`;
}
function renderCalendar() {
  const y=month.getFullYear(), m=month.getMonth(), first=new Date(y,m,1), offset=(first.getDay()+6)%7;
  const days=Array.from({length:42},(_,index)=> {const d=new Date(y,m,index-offset+1,12);const date=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;const logs=state.logs.filter(l=>l.date===date);return `<button class="calendar-day ${d.getMonth()!==m?'outside':''} ${date===todayLocal()?'today':''} ${date===selectedDate?'selected':''}" data-action="select-date" data-date="${date}" aria-label="${date}${logs.length?`，${logs.length} 筆穿搭`:''}" aria-pressed="${date===selectedDate}"><span class="day-number">${d.getDate()}</span><div class="day-dots">${logs.slice(0,3).map(l=>`<span class="day-marker ${l.status==='worn'?'worn':''}"></span>`).join('')}</div>${logs.length?`<span class="day-count">${logs.length} 套</span>`:''}</button>`;}).join('');
  const dayLogs=state.logs.filter(l=>l.date===selectedDate);
  return `${summaryCards()}<div class="calendar-layout"><section class="calendar-panel panel"><div class="calendar-toolbar"><h2>${y} 年 ${m+1} 月</h2><div><button class="icon-button previous" data-action="month-prev" aria-label="上一個月">${icon('chevron')}</button><button class="button ghost small" data-action="month-today">今天</button><button class="icon-button" data-action="month-next" aria-label="下一個月">${icon('chevron')}</button></div></div><div class="weekdays">${['一','二','三','四','五','六','日'].map(d=>`<span>${d}</span>`).join('')}</div><div class="calendar-grid">${days}</div><div class="calendar-legend"><span><i class="day-marker"></i>預計穿搭</span><span><i class="day-marker worn"></i>已經穿過</span></div></section><aside class="day-detail panel"><h2>${dateText(selectedDate)}</h2><p class="muted">${selectedDate>todayLocal()?'選擇這天預計穿著的搭配。':'安排或記錄這天的穿搭。'}</p>${dayLogs.length?dayLogs.map(l=>{const o=state.outfits.find(x=>x.id===l.outfitId);if(!o)return '';return `<article class="log-card">${outfitPreview(o)}<h3>${esc(o.name)}</h3><div class="log-meta"><span class="status-badge ${l.status==='worn'?'worn':''}">${l.status==='worn'?'已經穿過':'預計穿搭'}</span><button class="button ghost small" data-action="delete-log" data-id="${esc(l.id)}">移除</button></div>${l.status==='planned'&&l.date<=todayLocal()?`<button class="button secondary full-width small" data-action="mark-worn" data-id="${esc(l.id)}">${icon('check')} 標記為已穿</button>`:''}</article>`;}).join(''):'<div class="day-empty">這天還沒有穿搭紀錄。</div>'}<button class="button primary full-width" data-action="schedule">＋ 安排穿搭</button><p class="board-footnote">只有「已經穿過」才會計入實穿統計。</p></aside></div>`;
}
function barList(rows, total) { return `<div class="bar-list">${rows.map(r=>`<div class="bar-row"><span class="bar-label">${esc(r.name)}</span><div class="bar-track"><div class="bar-fill" style="width:${total?r.count/total*100:0}%"></div></div><span>${r.count}</span></div>`).join('')}</div>`; }
function renderAnalytics() {
  const s=getStats(state); let point=0;
  const segments=s.categoryCounts.filter(r=>r.count).map((r,i)=>{const from=point;point+=r.count/s.totalItems*100;return `${['#1c1a18','#732537','#9b7769','#cab697','#655d59','#ad9298','#e4e1dc'][i%7]} ${from}% ${point}%`;});
  return `${demoNotice()}<div class="summary-row analytics-summary">${[[s.totalItems,'衣櫥單品'],[s.totalOutfits,'收藏穿搭'],[s.totalWears,'實穿紀錄'],[`${s.utilization}%`,'衣物使用率']].map(([n,l])=>`<div class="summary-card"><div><strong class="summary-value">${n}</strong><span class="summary-label">${l}</span></div></div>`).join('')}</div>${s.totalItems?`<div class="analytics-grid"><section class="panel"><div class="panel-header"><h2>衣物分類</h2></div><div class="category-chart"><div class="donut" style="background:conic-gradient(${segments.join(',')})"><div class="donut-label"><strong>${s.totalItems}</strong><span>件單品</span></div></div>${barList(s.categoryCounts,s.totalItems)}</div></section><section class="panel"><div class="panel-header"><h2>顏色分布</h2><p class="muted">依單品設定的顏色統計。</p></div><div class="palette-bar">${s.colorCounts.map(c=>`<div class="palette-segment" style="background:${esc(c.hex)};flex:${c.count}" title="${esc(c.name)} ${c.count} 件"></div>`).join('')}</div><div class="legend">${s.colorCounts.map(c=>`<div class="legend-item"><span class="color-dot" style="background:${esc(c.hex)}"></span><span>${esc(c.name)}</span><strong>${c.count} 件</strong><span>${Math.round(c.count/s.totalItems*100)}%</span></div>`).join('')}</div></section><section class="panel"><div class="panel-header"><h2>最少穿著單品</h2><p class="muted">依實穿次數排序，從最少穿的單品開始。</p></div>${s.leastWorn.slice(0,5).map(({item:i,count})=>`<button class="rank-item" data-action="style-item" data-id="${esc(i.id)}"><img src="${esc(productImage(i.image))}" alt=""><span><strong>${esc(i.name)}</strong><small>${esc(i.category)} · ${esc(i.color)}</small></span><span>${count} 次</span></button>`).join('')}</section><section class="panel"><div class="panel-header"><h2>衣物使用率</h2></div><div class="usage-value">${s.utilization}<span>%</span></div><p class="muted">${s.wornItems} / ${s.totalItems} 件單品有實穿紀錄。<br>規劃的穿搭不會計入，穿過再記下就好。</p><a class="button secondary" href="#calendar">${icon('calendar')} 記錄今天的穿搭</a>${s.brandCounts.length?`<h3 class="brand-heading">品牌分布</h3>${barList(s.brandCounts.slice(0,5),s.totalItems)}`:''}</section></div>`:empty('尚無統計資料','加入衣物並記錄穿搭後，就能看見衣櫥的組成與使用情況。')}`;
}

function openModal(title, body, footer='', size='') {
  modal.className=`modal ${size}`; modal.innerHTML=`<div class="modal-header"><h2 id="modal-title">${title}</h2><button class="icon-button" data-action="close-modal" aria-label="關閉視窗">${icon('close')}</button></div><p id="modal-alert" class="dialog-message" role="alert" hidden></p>${body}${footer}`;
  if (!modal.open) modal.showModal();
}
function optionList(values,value) { return values.map(x=>`<option value="${esc(x)}" ${x===value?'selected':''}>${esc(x)}</option>`).join(''); }
function photoCards(photos, existing=false) {
  return photos.map((p,index)=>`<div class="photo-card"><div class="transparent-preview"><img src="${esc(p.image)}" alt="${esc(p.name||'衣物預覽')}"></div><p class="photo-result ${p.error?'photo-warning':''}">${p.error?'未完成去背，已保留原圖':p.backgroundRemoved?'已去背':'使用原圖'}${p.color?` · <span class="color-dot" style="background:${p.colorHex}"></span> ${esc(p.color)}`:''}</p>${p.error?`<p class="photo-error">${esc(p.error)}</p>`:''}<div class="photo-actions">${p.cutoutImage?`<button class="button secondary small" type="button" data-action="toggle-photo" data-index="${index}" data-existing="${existing}">${p.backgroundRemoved?'使用原圖':'使用去背圖'}</button>`:''}${!p.backgroundRemoved?`<button class="button secondary small" type="button" data-action="retry-photo" data-index="${index}" data-existing="${existing}">${p.error?'重試去背':'自動去背'}</button>`:''}</div></div>`).join('');
}
function updatePhotoCards(existing=false) {
  const panel=$('#photo-previews'); if(panel) panel.innerHTML=photoCards(existing?[editingPhoto]:pendingPhotos,existing);
}
function itemForm(item=null) {
  const batch=pendingPhotos.length>1, first=pendingPhotos[0];
  const i=item || {name:batch?'':first?.name||'',category:'上衣',color:first?.color||'白色',colorHex:first?.colorHex||'#f5f3ed',season:'四季',brand:'',favorite:false};
  editingPhoto=item?{name:item.name,image:item.image,originalImage:item.originalImage||item.image,cutoutImage:item.backgroundRemoved?item.image:'',backgroundRemoved:!!item.backgroundRemoved,error:''}:null;
  const title=item?'編輯單品':batch?`加入 ${pendingPhotos.length} 件單品`:'加入新單品';
  const pictures=item?.source==='demo'?`<div class="image-preview"><img src="${esc(productImage(displayItem(item).image))}" alt="${esc(item.name)}"></div>`:`<div id="photo-previews" class="photo-previews ${batch?'is-batch':''}">${photoCards(item?[editingPhoto]:pendingPhotos,!!item)}</div>`;
  openModal(title,`<form id="item-form" data-id="${esc(item?.id||'')}"><div class="modal-body">${pictures}<p id="photo-progress-text" class="form-hint" role="status" hidden></p>${batch?'<p class="form-hint">每張照片建立一件單品，以檔名命名。每件會各自辨識主色，手動選色會套用到全部照片。</p>':''}<div class="form-grid">${!batch?`<label class="field wide">單品名稱<input name="name" value="${esc(i.name)}" required maxlength="80" placeholder="例如：白色棉質襯衫"></label>`:''}<label class="field">分類<select name="category" aria-label="分類">${optionList(isSavedProduct(item)?[i.category]:CATEGORIES,i.category)}</select></label><label class="field">季節<select name="season" aria-label="季節">${optionList(SEASONS,i.season)}</select></label><label class="field">顏色<select name="color" aria-label="顏色">${!item && (batch||first?.color)?`<option value="auto" selected>${batch?'各自辨識主色':'照片主色 · '+esc(first.color)}</option>`:''}${optionList(COLORS.map(c=>c.name),item||!batch&&!first?.color?i.color:'')}</select>${item?.source==='user'?'<button type="button" class="button secondary small" data-action="detect-color">從照片辨識主色</button>':''}</label><label class="field">品牌（選填）<input name="brand" value="${esc(i.brand)}" ${isSavedProduct(item)?'readonly':''} maxlength="80" placeholder="品牌或購買來源"></label><label class="checkbox-field wide"><input name="favorite" type="checkbox" ${i.favorite?'checked':''}> 收藏這件單品</label></div>${item?`<p class="form-hint">已記錄實穿 ${getItemWearCount(state,item.id)} 次${item.source==='demo'?' · AI 生成示範單品':''}</p>`:'<p class="form-hint">去背在此裝置處理並保留原圖，可隨時復原。送出試穿時，選用的照片會加密上傳。</p>'}</div><div class="modal-footer photo-form-footer">${item?`<button class="button ghost danger" type="button" data-action="delete-item" data-id="${esc(item.id)}">刪除單品</button>`:'<button class="button ghost" type="button" data-action="close-modal">取消</button>'}<button class="button secondary" type="submit" name="after-save" value="closet">${item?'儲存變更':'加入衣櫥'}</button><button class="button primary" type="submit" name="after-save" value="style">${item?'儲存並搭配':'加入並搭配'}</button></div></form>`);
}
function cancelPhotoJob() {
  photoJob?.abort(); photoJob=null;
}
function closePhotoModal() { cancelPhotoJob(); modal.close(); }
function progressLabel(progress) {
  if(progress.stage==='loading') return `載入去背工具${Number.isFinite(progress.progress)?` ${Math.round(progress.progress*100)}%`:''}…`;
  if(progress.stage==='done') return '去背完成';
  return '正在辨識衣物並移除背景…';
}
async function preparePhotos(files) {
  if (!files.length) return;
  if (files.length>12) { toast('一次最多加入 12 張照片，請分批上傳。'); return; }
  if (files.some(f=>!['image/jpeg','image/png','image/webp'].includes(f.type))) { toast('請選擇 JPG、PNG 或 WebP 圖片。iPhone HEIC 請先轉為 JPG。'); return; }
  if (files.some(f=>f.size>15*1024*1024)) { toast('每張照片請小於 15 MB。'); return; }
  cancelPhotoJob(); const controller=new AbortController();photoJob=controller;
  openModal('照片自動去背', '<div class="modal-body"><p id="processing-count" class="processing-count"></p><p id="processing-status" role="status">正在讀取照片…</p><progress id="processing-progress" max="1" aria-label="去背處理進度"></progress><p class="form-hint">首次使用需要下載約 16 MB 的去背工具，後續會使用瀏覽器快取。請使用單件衣物照片；真人穿搭照不會拆成多件單品。</p></div><div class="modal-footer"><button class="button secondary" data-action="close-modal">取消處理</button></div>');
  const current=()=>photoJob===controller&&!controller.signal.aborted;
  try {
    const photos=[];
    for(let index=0;index<files.length;index++) {
      if(!current())return;
      $('#processing-count').textContent=`第 ${index+1} / ${files.length} 張`;
      const file=files[index], originalImage=await compressPhoto(file,{signal:controller.signal});
      const result=await extractPhoto(originalImage,{signal:controller.signal,onProgress:p=>{
        if(!current())return;$('#processing-status').textContent=progressLabel(p);
        const bar=$('#processing-progress');if(p.stage==='loading'&&Number.isFinite(p.progress))bar.value=p.progress;else bar.removeAttribute('value');
      }});
      if(!current())return;
      photos.push({name:file.name.replace(/\.[^.]+$/,'').slice(0,80)||'我的新單品',...result,...await detectPhotoColor(result.image)});
    }
    if(current()){photoJob=null;pendingPhotos=photos;itemForm();}
  } catch(error) {
    if(current()){photoJob=null;modal.close();toast(error.message||'有照片無法讀取，請換一張 JPG 或 PNG 再試。');}
  }
}
async function retryPhoto(index,existing) {
  if(photoJob)return;
  const photo=existing?editingPhoto:pendingPhotos[index];if(!photo)return;
  const controller=new AbortController();photoJob=controller;
  const status=$('#photo-progress-text');status.hidden=false;
  const form=$('#item-form');form.querySelectorAll('button:not([data-action="close-modal"])').forEach(b=>b.disabled=true);
  try {
    const result=await extractPhoto(photo.originalImage||photo.image,{signal:controller.signal,onProgress:p=>{if(photoJob===controller)status.textContent=progressLabel(p);}});
    if(photoJob===controller&&!controller.signal.aborted){if(result.backgroundRemoved||!photo.cutoutImage){const color=await detectPhotoColor(result.image);if(photoJob!==controller)return;Object.assign(photo,result,color);}else photo.error=result.error;updatePhotoCards(existing);status.textContent=result.backgroundRemoved?'去背完成，儲存後即可用於搭配。':'去背未完成，可重試或儲存原圖。';}
  } catch(error) {if(error.name!=='AbortError')toast(error.message);}
  finally {if(photoJob===controller){photoJob=null;form.querySelectorAll('button').forEach(b=>b.disabled=false);}}
}
function scheduleModal(outfitId='') {
  if (!state.outfits.length) { toast('先在穿搭工作室收藏一套搭配，再安排日期。'); location.hash='studio'; return; }
  openModal('安排一套穿搭',`<form id="schedule-form"><div class="modal-body"><label class="field">選擇穿搭<select name="outfitId">${state.outfits.map(o=>`<option value="${esc(o.id)}" ${o.id===outfitId?'selected':''}>${esc(o.name)}</option>`).join('')}</select></label><label class="field">日期<input id="log-date" name="date" type="date" required value="${selectedDate}"></label><label class="field">狀態<select id="log-status" name="status"><option value="planned">預計穿搭</option><option value="worn" ${selectedDate>todayLocal()?'disabled':''}>已經穿過</option></select></label><p class="form-hint">先安排，穿過再標記。未來的日期只能記為「預計穿搭」。</p></div><div class="modal-footer"><button type="button" class="button ghost" data-action="close-modal">取消</button><button class="button primary" type="submit">儲存到日曆</button></div></form>`);
}
function settingsModal() {
  openModal('備份與設定',`<div class="modal-body settings-body">
    <section><button type="button" class="button primary" data-action="tryon-settings" aria-haspopup="dialog">${icon('tryon')} 試穿設定與結果</button>
      <p class="form-hint">查看最近的試穿結果，或管理私人試穿配對。</p></section>
    <section><button class="button secondary" data-action="measures">我的尺寸（選填）</button></section><section><h3>資料儲存方式</h3><p>衣物照片、穿搭及日曆都儲存在目前的瀏覽器。更換裝置、網址或瀏覽器時，請先匯出，再到另一邊匯入。</p><p>清除網站資料或使用無痕模式，可能讓資料消失。建議定期保存備份檔。</p></section><section><h3>匯出與匯入</h3><p>備份包含衣物照片、單品、穿搭與日曆紀錄，不含試穿結果與配對資料。</p><div class="settings-actions"><button class="button primary" data-action="export">${icon('download')} 匯出備份</button><button class="button secondary" data-action="import">匯入備份</button></div><p class="form-hint">匯入會取代目前資料，匯入前會再確認。</p></section><section><h3>示範資料</h3><p>加入寫實示範單品與三套穿搭，不會移除自己的資料。</p><button class="button secondary" data-action="add-demo">加入示範單品</button></section><p class="form-hint"><a href="./THIRD_PARTY_NOTICES.txt" target="_blank" rel="noopener">開源授權與去背工具來源</a></p><p class="version-label">隨身衣櫥</p></div>`);
}
function exportBackup() {
  const blob=new Blob([JSON.stringify(state,null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download=`隨身衣櫥備份-${todayLocal()}.json`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('備份檔已準備下載，請妥善保存。');
}

document.addEventListener('click', async event => {
  const el=event.target.closest('[data-action]');if(!el)return;
  const {action,id,value,date}=el.dataset;
  if(['shop-group','retry-products','match-product','shop-more','shop-look','tryon-product'].includes(action))return shop.act(el.dataset);
  if(action==='tryon-settings'){
    modal.close();
    return openTryOnSettings();
  }
  if(action==='tryon-studio')return trySelected(selection.map(findSelected).filter(Boolean));
  if(action==='tryon-saved'){
    const outfit=state.outfits.find(o=>o.id===id);
    if(outfit)return trySelected(outfit.itemIds.map(findItem).filter(Boolean));
    return;
  }
  if(action==='measures')return measurementsDialog(openModal);
  if(action==='erase-measures'){
    if(!confirm('清除這台裝置上儲存的全部身形尺寸和版型偏好？'))return;
    try {storeMeasurements(null);modal.close();toast('尺寸已清除');}catch{toast('無法清除尺寸，請檢查網站儲存權限。');}
    return;
  }
  if(action==='prev-feature'||action==='next-feature'){
    featuredIndex=(featuredIndex+(action==='prev-feature'?edits.length-1:1))%edits.length;
    showFeature();
    if(event.detail===0)document.querySelector(`[data-action="${action}"]`)?.focus({preventScroll:true});
    return;
  }
  if(action==='featured-try')return tryOutfit(SHOWCASES[featuredIndex]);
  if((action==='inspire'||action==='style-item') && styling.options().excludeOwn && findItem(id)?.source==='user'){
    toast('已勾選「不要用我的衣物」。請先取消勾選，再指定自己的單品。');
    location.hash='styling';return;
  }
  if(action==='inspire' && isSavedProduct(displayItem(findItem(id)))){toast('品牌商品尚未載入或已下架，請選其他單品。');return;}
  if(['look-source','next-examples','open-gallery','gallery-source','gallery-category','gallery-more','retry-gallery','inspire','refresh-looks','try-look','tryon-look','allow-gallery','clear-anchor','locate','clear-weather'].includes(action)) return styling.act(el.dataset);
  if(action==='detect-color') {
    const form=$('#item-form');
    el.disabled=true;
    const color=await detectPhotoColor(editingPhoto?.image);
    if(!el.isConnected)return;
    el.disabled=false;
    if(!color) {toast('無法辨識主色，請手動選色。');return;}
    Object.assign(editingPhoto,color);
    const select=form.elements.color;
    if(!select.querySelector('[value="auto"]'))select.add(new Option('照片主色','auto'),0);
    select.querySelector('[value="auto"]').textContent='照片主色 · '+color.color;
    select.value='auto';
    return;
  }
  if(action==='upload') { $('#photo-input').value=''; $('#photo-input').click(); }
  else if(action==='settings') settingsModal();
  else if(action==='close-modal') closePhotoModal();
  else if(action==='toggle-photo') {const existing=el.dataset.existing==='true';const photo=existing?editingPhoto:pendingPhotos[Number(el.dataset.index)];if(photo?.cutoutImage){photo.backgroundRemoved=!photo.backgroundRemoved;photo.image=photo.backgroundRemoved?photo.cutoutImage:photo.originalImage;updatePhotoCards(existing);}}
  else if(action==='retry-photo') await retryPhoto(Number(el.dataset.index),el.dataset.existing==='true');
  else if(action==='category') {category=value;render();}
  else if(action==='filter-favorite') {onlyFavorites=!onlyFavorites;render();}
  else if(action==='clear-filters') {category='全部';query='';season='全部季節';onlyFavorites=false;render();}
  else if(action==='edit-item') {pendingPhotos=[];itemForm(findItem(id));}
  else if(action==='favorite') await commit({...state,items:state.items.map(i=>i.id===id?{...i,favorite:!i.favorite}:i)});
  else if(action==='delete-item') {
    if(!confirm('刪除這件單品？它也會從穿搭中移除；沒有剩餘單品的穿搭與相關日曆紀錄會一併移除。'))return;
    if(await commit(deleteItem(state,id),'已刪除單品')) {selection=selection.filter(x=>x!==id);modal.close();render();}
  }
  else if(action==='select-item') {selection=selection.includes(id)?selection.filter(x=>x!==id):[...selection,id];render();}
  else if(action==='clear-selection') {trialItems=[];selection=[];outfitName='';editingOutfitId=null;render();}
  else if(action==='edit-outfit') {trialItems=[];const o=state.outfits.find(o=>o.id===id);selection=[...o.itemIds];outfitName=o.name;editingOutfitId=id;render();window.scrollTo({top:0,behavior:'smooth'});}
  else if(action==='delete-outfit') {if(confirm('刪除這套穿搭與相關日曆紀錄？衣櫥裡的單品會保留。')) {if(await commit(deleteOutfit(state,id),'已刪除穿搭')) {if(editingOutfitId===id){selection=[];outfitName='';editingOutfitId=null;render();}}}}
  else if(action==='style-item') styling.act({action:'inspire',id});
  else if(action==='schedule') scheduleModal(id);
  else if(action==='select-date') {selectedDate=date;render();}
  else if(action==='month-prev'||action==='month-next') {month=new Date(month.getFullYear(),month.getMonth()+(action==='month-next'?1:-1),1,12);render();}
  else if(action==='month-today') {selectedDate=todayLocal();month=new Date(`${selectedDate}T12:00:00`);render();}
  else if(action==='delete-log') {if(confirm('移除這筆日曆紀錄？穿搭本身會保留。'))await commit({...state,logs:state.logs.filter(l=>l.id!==id)},'已移除日曆紀錄');}
  else if(action==='mark-worn') {const log=state.logs.find(l=>l.id===id);if(log.date<=todayLocal())await commit({...state,logs:state.logs.map(l=>l.id===id?{...l,status:'worn'}:l)},'已記下這次穿搭');}
  else if(action==='export') exportBackup();
  else if(action==='import') {$('#backup-input').value='';$('#backup-input').click();}
  else if(action==='add-demo') {const demo=createDemoState();const next={...state,items:[...state.items,...demo.items.filter(i=>!state.items.some(x=>x.id===i.id))],outfits:[...state.outfits,...demo.outfits.filter(o=>!state.outfits.some(x=>x.id===o.id))]};if(await commit(next,'已加入示範衣櫥'))modal.close();}
  else if(action==='remove-demo') {
    const demoIds=new Set(state.items.filter(isDemo).map(i=>i.id));
    const affected=state.outfits.filter(o=>o.itemIds.some(id=>demoIds.has(id)));
    const removed=new Set(affected.filter(o=>o.itemIds.every(id=>demoIds.has(id))).map(o=>o.id));
    const logs=state.logs.filter(l=>removed.has(l.outfitId)).length;
    if(!confirm(`移除 ${demoIds.size} 件示範單品？會調整 ${affected.length-removed.size} 套穿搭，並刪除完全由範例組成的 ${removed.size} 套收藏及其 ${logs} 筆日曆紀錄。自己的照片會保留。`))return;
    trialItems=[];let next=state;for(const item of state.items.filter(isDemo))next=deleteItem(next,item.id);if(await commit(next,'已移除示範資料')){selection=selection.filter(id=>findItem(id));render();}}
});

document.addEventListener('input', event => {
  if(event.target.id==='search') {query=event.target.value;$('#item-results').innerHTML=renderItemResults();$('#result-count').textContent=`${filteredItems().length} 件單品`;}
  if(event.target.id==='outfit-name') outfitName=event.target.value;
});
document.addEventListener('change', async event => {
  if(event.target.dataset.shop)return shop.change(event.target);
  if(event.target.dataset.pair)return shop.setPairOption(event.target);
  if(event.target.dataset.fit) return styling.change(event.target);
  if(event.target.id==='season-filter') {season=event.target.value;render();}
  if(event.target.id==='sort-filter') {sort=event.target.value;render();}
  if(event.target.id==='photo-input') await preparePhotos([...event.target.files]);
  if(event.target.id==='log-date') {const future=event.target.value>todayLocal();$('#log-status').querySelector('[value="worn"]').disabled=future;if(future)$('#log-status').value='planned';}
  if(event.target.id==='backup-input') {
    const file=event.target.files[0];if(!file)return;
    if(file.size>110*1024*1024){toast('備份檔過大，請使用 110 MB 以內的備份。');return;}
    try {const imported=validateBackup(JSON.parse(await file.text()));if(!confirm(`匯入 ${imported.items.length} 件單品、${imported.outfits.length} 套穿搭與 ${imported.logs.length} 筆紀錄，並取代目前衣櫥？建議先取消並匯出目前備份。`))return;if(await commit(imported,'備份已匯入')){trialItems=[];selection=[];editingOutfitId=null;outfitName='';category='全部';query='';season='全部季節';onlyFavorites=false;modal.close();render();}}
    catch(error){toast(`無法匯入：${error.message || '備份格式不正確。'}`);}
  }
});
document.addEventListener('submit', async event => {
  if(event.target.id==='measures-form'){
    event.preventDefault();
    try {storeMeasurements(event.target);modal.close();toast('尺寸已儲存在這台裝置。');}catch{toast('無法儲存，請確認網站儲存權限。');}
    return;
  }
  if(!['item-form','outfit-form','schedule-form'].includes(event.target.id))return;
  event.preventDefault(); const data=new FormData(event.target);
  const button=event.submitter;if(button)button.disabled=true;
  try {
    if(event.target.id==='item-form') {
      if(photoJob){toast('照片仍在處理中，請稍候。');return;}
      const color=COLORS.find(c=>c.name===data.get('color')) || COLORS[0];
      const props={category:data.get('category'),season:data.get('season'),color:color.name,colorHex:color.hex,brand:String(data.get('brand')||'').trim(),favorite:data.has('favorite')};
      const id=event.target.dataset.id;let items;
      const photoProps=p=>({image:p.image,...(data.get('color')==='auto' && p.color?{color:p.color,colorHex:p.colorHex}:{}),originalImage:p.originalImage||p.image,backgroundRemoved:!!p.backgroundRemoved});
      let savedIds=[];
      if(id){const name=String(data.get('name')||'').trim();if(!name){toast('請為這件單品取個名字。');return;}if(!findItem(id)){toast('這件單品已不存在，請重新開啟衣櫥。');return;}items=state.items.map(i=>i.id===id?{...i,...props,colorHex:i.color===props.color?i.colorHex:props.colorHex,name,...(i.source==='demo'?{}:photoProps(editingPhoto))}:i);savedIds=[id];}
      else {const name=String(data.get('name')||'').trim();if(pendingPhotos.length===1&&!name){toast('請為這件單品取個名字。');return;}const added=pendingPhotos.map(p=>({id:uid(),...props,name:pendingPhotos.length===1?name:p.name,...photoProps(p),source:'user',createdAt:new Date().toISOString()}));items=[...state.items,...added];savedIds=added.map(i=>i.id);}
      const goStyle=button?.value==='style';
      if(await commit({...state,items},id?'單品已更新':'新單品已加入衣櫥')){pendingPhotos=[];editingPhoto=null;modal.close();if(goStyle){trialItems=[];selection=savedIds;editingOutfitId=null;outfitName='';location.hash='studio';view='studio';render();}}
    }
    if(event.target.id==='outfit-form') {
      const name=String(data.get('outfit-name')||'').trim();const itemIds=selection.filter(id=>findSelected(id));
      if(!name||!itemIds.length){toast('請選擇單品，並為這套穿搭取個名字。');return;}
      const existing=state.outfits.find(o=>o.id===editingOutfitId);
      const preserveHistory=existing && state.logs.some(l=>l.outfitId===existing.id);
      const replace=existing && !preserveHistory;
      const outfit={id:replace?existing.id:uid(),name,itemIds,createdAt:new Date().toISOString()};
      const outfits=replace?state.outfits.map(o=>o.id===existing.id?outfit:o):[outfit,...state.outfits];
      const items=withSavedProducts(withSavedSamples(state.items,itemIds),itemIds.map(findSelected));
      if(await commit({...state,items,outfits},preserveHistory?'已另存新穿搭，原有日曆紀錄保持不變':'穿搭已收藏，可排入日曆')){trialItems=[];selection=[];outfitName='';editingOutfitId=null;render();}
    }
    if(event.target.id==='schedule-form') {
      const date=String(data.get('date')),status=String(data.get('status')),outfitId=String(data.get('outfitId'));
      if(!/^\d{4}-\d{2}-\d{2}$/.test(date)){toast('請選擇有效日期。');return;}
      if(status==='worn'&&date>todayLocal()){toast('未來日期只能安排預計穿搭。');return;}
      const exists=state.logs.find(l=>l.date===date&&l.outfitId===outfitId);
      const log={id:exists?.id||uid(),date,status,outfitId};
      const logs=exists?state.logs.map(l=>l.id===exists.id?log:l):[...state.logs,log];
      if(await commit({...state,logs},exists?'已更新這天的穿搭':'穿搭已排入日曆')){selectedDate=date;month=new Date(`${date}T12:00:00`);modal.close();location.hash='calendar';render();}
    }
  } finally {if(button?.isConnected)button.disabled=false;}
});
modal.addEventListener('cancel',()=>cancelPhotoJob());
modal.addEventListener('click',event=> {if(event.target===modal){const r=modal.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)closePhotoModal();}});
initTryOn();
initStudioGallery();
window.addEventListener('hashchange',setRoute);
async function start() {
  try {state=await loadState();if(!state){state=createDemoState();await saveState(state);}storageReady=true;setRoute();}
  catch {$('#save-warning').hidden=false;$('#save-warning').className='notice error';$('#save-warning').textContent='無法讀取瀏覽器儲存空間。請允許網站儲存資料並重新整理；為避免覆蓋資料，目前不開放編輯。';$('#content').innerHTML='<div class="empty-state"><h2>衣櫥暫時無法開啟</h2><p>請關閉無痕模式或確認瀏覽器的網站儲存設定。</p><button class="button secondary" onclick="location.reload()">重新整理</button></div>';document.querySelectorAll('[data-action="upload"],[data-action="settings"]').forEach(b=>b.disabled=true);}
}
start();
