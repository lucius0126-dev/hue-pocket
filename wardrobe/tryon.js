import { angleJobs } from './tryon-angles.js?v=daily1';
import { addPricePanel, rememberLabels, dropLabels, showLabels, getLookbookItems } from './brand-labels.js?v=daily1';
import { createLookbook, attachLookbook } from './tryon-lookbook.js?v=brands40';
import { connect, modelPhoto, jobId, outfit } from './tryon-transport.js?v=daily1';
import { createPublicClient, latestPublic } from './public-tryon.js?v=daily1';
import { allowedKind, garmentKind, coverageFor } from './garment-kinds.js?v=daily1';
import { setupPhotoSave } from './tryon-save.js?v=lookbook1';
import { supported, isLocked, sealPairing, unlockPairing } from './tryon-passkey.js?v=studio3';
import { productImage } from './gallery-data.js';

const PAIR='wardrobe.tryon.key.v1', RECENT='wardrobe.tryon.latest.v1';
const read = key=>{try{return localStorage.getItem(key)||'';}catch{return '';}};
const write=(key,value)=>{
  try{if(value)localStorage.setItem(key,value);else localStorage.removeItem(key);}
  catch{throw Error('storage');}
};
const latest=()=>{const [id,time]=read(RECENT).split('.');return /^[0-9a-f]{32}$/.test(id)&&Number(time)>Date.now()-1200000?id:'';};
const errors={
  limit:'目前試穿次數已達上限，請稍後再試。',
  unavailable:'此瀏覽器或通行密鑰尚未支援加密解鎖。請使用新版 Safari 或 Chrome 及支援 PRF 的通行密鑰。',
  cancelled:'已取消系統驗證，配對設定沒有變更。',
  unlock:'無法解鎖，請選擇配對時建立的通行密鑰。更換裝置時請重新配對。',
  coverage:'這次試穿未通過遮蓋檢查，已隱藏影像。請換用不透膚的單品再試。',
  outfit:'這次試穿的款式不符。請確認袖長和下身款式，再試一次。',
  pose:'臉部角度太大，無法可靠對齊人像。請重新生成或更換搭配。',
  auth:'配對碼無效。請重新掃描配對 QR Code。',
  offline:'試穿服務暫時無法使用，請稍後再試。',
  busy:'系統忙碌中，請稍後再試。',
  expired:'這套穿搭已超過追加視角的時間，請重新試穿。',
  missing:'這次試穿已過期或中斷。請回到穿搭重新生成。',
  large:'照片總容量過大，請減少單品或改用較小的照片。',
  count:'請選擇 1 到 8 件單品。',
  image:'無法讀取照片，請換一張 JPG、PNG 或 WebP 照片。',
  profile:'專屬模特兒暫時無法使用，請改選示範模特兒。',
  product:'有商品照片暫時無法取得，請稍後重試或更換單品。',
  paused:'試穿服務已暫停，請稍後再試。',
  clock:'請確認裝置已開啟自動校時。',
  storage:'無法儲存配對資訊，請允許瀏覽器使用網站儲存空間。',
  render:'這次試穿未完成，請稍後重試。',
  network:'連線中斷，請稍後重試。已送出的任務可在「試穿設定與結果」找回。'
};
const dialog=document.createElement('dialog');
dialog.id='wear-preview';
dialog.setAttribute('aria-labelledby','wear-title');
const find=s=>dialog.querySelector(s);
let view=0, items=[], session=null, timer, selected='profile', upload='', variant=0, pending='';
let guest=false,manualCoverage=false,releasePhoto;
// The public client already retains one short-lived, encrypted result. This
// tab remembers only its request digest. Always recheck access and expiry.
let lastStudio;
async function studioDigest(request,snapshot){
  const labels=snapshot.map(({id,source,name,brand,price,url,image})=>
    [id,source,name,brand,price,url,source==='catalog'?image:null]);
  const data=new TextEncoder().encode(JSON.stringify([request,labels]));
  const bytes=await crypto.subtle.digest('SHA-256',data);
  return btoa(String.fromCharCode(...new Uint8Array(bytes)));
}
function message(text,type=''){
  const box=find('.wear-status');
  if(box){box.textContent=text;box.dataset.kind=type;}
}
function error(e){
  const publicText={auth:'找不到這次試穿的存取資料。請重新送出穿搭。',storage:'請允許此網站儲存試穿紀錄。'};
  message((guest&&publicText[e.message])||errors[e.message]||errors.network,'error');
}
function reset(){
  view++;clearTimeout(timer);
  dialog.onkeydown=null;
  releasePhoto?.();releasePhoto=undefined;
  dialog.replaceChildren();
}
function draw(title,html){
  reset();
  dialog.innerHTML=`<header><h2 id="wear-title">${title}</h2><button type="button" class="wear-x" aria-label="關閉試穿">×</button></header><div class="wear-body">${html}</div>`;
  find('.wear-x').onclick=()=>dialog.close();
  if(!dialog.open)dialog.showModal();
  dialog.scrollTop=0;
  return view;
}
const statusBox='<div class="wear-status" role="status" aria-live="polite"></div>';
const button=(id,name,primary=false)=>`<button class="wear-btn ${primary?'wear-go':''}" type="button" id="wear-${id}">${name}</button>`;
const action=(id,cb)=>{const b=find('#wear-'+id);if(b)b.onclick=cb;};
function checkStatus(v,client){
  message('正在確認試穿服務…','waiting');
  client.status().then(s=>{
    if(view!==v)return;
    if(!s.online)error(Error('offline'));
    else message(s.busy?errors.busy:'可以試穿。',s.busy?'error':'online');
    if(!s.online||s.busy)timer=setTimeout(()=>checkStatus(v,client),12000);
  }).catch(e=>{if(view===v)error(e);});
}
function pair(code=''){
  guest=false;
  if(isLocked(read(PAIR)))return locked();
  const v=draw('私人試穿配對',`
    <p>請掃描私人試穿的 QR Code，或在下方貼上配對碼。</p>
    <label>私人配對碼<input id="wear-key" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="貼上配對碼"></label>
    <p class="wear-small">此瀏覽器會記住配對金鑰，請勿在共用裝置上配對。</p>
    ${statusBox}${button('pair','確認配對',true)}`);
  const input=find('#wear-key');
  input.value=code;
  action('pair',async()=>{
    const key=input.value.trim();
    find('#wear-pair').disabled=true;
    message('正在確認配對…','waiting');
    try{
      const client=await connect(key);
      await client.status();
      if(view!==v)return;
      protect(key,client,true);
    }catch(e){if(view===v){error(e);find('#wear-pair').disabled=false;}}
  });
  if(code && !read(PAIR))find('#wear-pair').click();
}
function forget(){
  if(!confirm('從此瀏覽器移除配對金鑰與試穿紀錄？下次須重新掃描配對 QR Code。系統儲存的通行密鑰可在裝置密碼設定中移除。'))return;
  write(PAIR,'');write(RECENT,'');session=null;dialog.close();
}
function protect(key,client,newPair){
  const before=read(PAIR);
  if(isLocked(before))return locked();
  const v=draw('保護試穿配對',`
    <p>建立通行密鑰，以 Face ID 或指紋解鎖這台手機的配對。關閉試穿後會重新上鎖。</p>
    <p class="wear-small">驗證由手機系統處理，也可能要求裝置密碼。衣櫥不會讀取臉部或指紋資料。</p>
    ${statusBox}${button('secure','啟用 Face ID 或指紋',true)}
    ${newPair?button('basic','僅用配對碼，免解鎖'):button('skip','返回設定')}`);
  const save=value=>{
    if(view!==v||read(PAIR)!==before)return;
    write(PAIR,value);
    if(key!==before)write(RECENT,'');
    session=client;
    items.length?choose():settings(newPair);
  };
  if(!supported()){
    find('#wear-secure').disabled=true;
    error(Error('unavailable'));
  }
  action('secure',async()=>{
    const main=find('#wear-secure');
    main.disabled=true;
    message('請依照手機的通行密鑰提示完成驗證。','waiting');
    try{save(await sealPairing(key));}
    catch(e){if(view===v){error(e);main.disabled=false;}}
  });
  action('basic',()=>{try{save(key);}catch(e){error(e);}});
  action('skip',()=>settings());
}
function locked(){
  const sealed=read(PAIR);
  session=null;upload='';
  const v=draw('解鎖私人試穿',`
    <p>配對已上鎖。請使用這台手機的通行密鑰驗證，才能傳送穿搭或查看結果。</p>
    ${statusBox}${button('unlock','Face ID 或指紋解鎖',true)}
    <p class="wear-small">手機系統也可能提供裝置密碼。若已遺失通行密鑰，可移除此配對後重新掃描配對 QR Code。</p>
    ${button('forget','移除此裝置的配對')}`);
  action('forget',forget);
  action('unlock',async()=>{
    find('#wear-unlock').disabled=true;
    message('等待手機驗證…','waiting');
    try{
      const client=await connect(await unlockPairing(sealed));
      if(view!==v||read(PAIR)!==sealed)return;
      session=client;
      if(items.length>8)return failure(Error('count'));
      items.length?choose():settings();
    }catch(e){if(view===v){error(e);find('#wear-unlock').disabled=false;}}
  });
}
function settings(paired=false){
  const secured=isLocked(read(PAIR));
  const v=draw(paired?'配對完成':'試穿設定與結果',`
    ${statusBox}
    ${latest()?button('latest','查看最近一次試穿',true):''}
    ${secured?'<p class="wear-small">已啟用通行密鑰，關閉試穿後重新上鎖。</p>':button('protect','設定 Face ID 或指紋解鎖',true)}
    <p>在「推薦」、「選品」或「試搭」中選擇穿搭，再點「試穿」。</p>
    <p class="wear-small">照片會加密上傳。試穿結果最多保留 15 分鐘，請及時儲存。</p>
    ${paired?button('browse','看穿搭推薦',true):button('refresh','重新檢查連線')}
    ${button('forget','解除這台手機的配對')}`);
  action('refresh',()=>settings());
  action('browse',()=>{dialog.close();location.hash='styling';});
  action('latest',()=>watch(latest()));
  action('forget',forget);
  action('protect',()=>protect(read(PAIR),session,false));
  checkStatus(v,session);
}
const cuts=new Map([
  ['配件',[['絲巾','絲巾'],['水藍絲巾','水藍絲巾'],['圍巾','圍巾'],['太陽眼鏡','太陽眼鏡'],['眼鏡','眼鏡'],['帽子','帽子'],['棒球帽','棒球帽'],['紅色棒球帽','紅色棒球帽'],['項鍊','項鍊'],['耳環','耳環'],['胸針','胸針']]],
  ['上衣',[['長袖上衣','長袖上衣'],['長袖條紋衫','長袖條紋衫'],['短袖上衣','短袖上衣'],['無袖上衣','無袖上衣']]],
  ['下身',[['長裙','長裙'],['中長裙','中長裙'],['短裙','短裙'],['迷你裙','迷你裙'],['裙','裙子'],['長褲','長褲'],['寬鬆長褲','寬鬆長褲'],['褲','其他褲款'],['牛仔褲','牛仔褲'],['短褲','短褲']]],
  ['外套',[['長袖外套','長袖外套'],['長袖毛絨外套','長袖毛絨外套'],['短袖外套','短袖外套'],['背心','無袖背心'],['長大衣','長大衣']]]
]);
function renderPieces(){
  addPricePanel(dialog,items);
  const strip=find('#wear-strip');
  const fields=document.createElement('div');
  fields.className='wear-cuts';
  for(const item of items){
    const img=new Image();img.alt=item.category;img.title=item.name;img.referrerPolicy='no-referrer';
    img.src=productImage(item.image||'');strip.append(img);
    const choices=cuts.get(item.category);
    if(item.source!=='user'||!choices)continue;
    const key=item.id?'wardrobe.cut.v1.'+item.id:'';
    const inferred=garmentKind({...item,tryonKind:undefined});
    const stored=key&&read(key);
    const preferred=allowedKind(item.category,stored);
    const label=document.createElement('label'),select=document.createElement('select');
    label.textContent=item.category+'款式';
    select.title=item.name;
    select.append(new Option('依照片判斷',''));
    for(const [value,title] of choices)select.append(new Option(title,value));
    const selectedKind=item.tryonKind??(stored==='photo'?'':preferred||inferred||(item.category==='外套'?'長袖外套':''));
    select.value=['寬褲','米色寬鬆長褲'].includes(selectedKind)?'寬鬆長褲':selectedKind;
    item.tryonKind=selectedKind;
    select.onchange=()=>{
      item.tryonKind=select.value;
      if(key)try{write(key,select.value||'photo');}catch{/* Current selection still applies. */}
    };
    label.append(select);fields.append(label);
  }
  const hasCuts=fields.childElementCount>0;
  if(hasCuts)strip.after(fields);
  const automatic=items.some(coverageFor);
  if(automatic||items.some(item=>['上衣','洋裝','下身'].includes(item.category))){
    const label=document.createElement('label');
    label.className='wear-coverage';
    label.innerHTML=`<span id="wear-coverage-label">低領／內衣試穿</span>
      <small id="wear-coverage-hint">使用不透膚內搭</small>
      <input id="wear-coverage" type="checkbox" role="switch" aria-labelledby="wear-coverage-label" aria-describedby="wear-coverage-hint">`;
    const toggle=label.querySelector('input');
    toggle.checked=automatic||manualCoverage;
    toggle.disabled=automatic;
    toggle.onchange=()=>{manualCoverage=toggle.checked;};
    (hasCuts?fields:strip).after(label);
  }
}
function choose(){
  if(guest)return studioPage();
  const v=draw('整套試穿',`
    <div id="wear-strip"></div>
    <label>模特兒<select id="wear-person">
      <option value="profile">專屬模特兒</option>
      <option value="sample">示範模特兒</option>
      <option value="photo">這次使用其他照片</option>
    </select></label>
    <div id="wear-upload" hidden>
      <p class="wear-small">請用本人或已取得同意的成人照片。光線均勻、臉部清楚、全身入鏡效果較好。</p>
      <input type="file" id="wear-file" accept="image/*" aria-label="選擇模特兒照片">
      <img id="wear-thumb" hidden alt="本次參考人像">
    </div>
    <p class="wear-small" id="wear-help"></p>
    ${statusBox}${button('start','生成正面照',true)}
    <div class="wear-row">${latest()?button('latest','上次試穿'):''}${button('connect','試穿設定')}</div>`);
  renderPieces();
  const model=find('#wear-person'),file=find('#wear-file');
  model.value=selected;
  function showModel(){
    selected=model.value;
    const custom=selected==='photo';
    find('#wear-upload').hidden=!custom;
    find('#wear-thumb').hidden=!upload;
    if(upload)find('#wear-thumb').src=upload;
    find('#wear-start').disabled=custom&&!upload;
    find('#wear-help').textContent=(custom?'自選人像只用於本次試穿。':'')+'選用的照片會加密上傳。先生成正面照，再點選想看的側面或背面。';
  }
  model.onchange=showModel;showModel();
  file.onchange=async()=>{
    const item=file.files[0];if(!item)return;
    upload='';showModel();file.disabled=true;
    try{const data=await modelPhoto(item);if(view===v)upload=data;}
    catch(e){if(view===v){error(e);file.value='';}}
    finally{if(view===v){file.disabled=false;showModel();}}
  };
  action('start',()=>submit());
  action('latest',()=>watch(latest()));
  action('connect',()=>settings());
  checkStatus(v,session);
}

function studioPage(){
  guest=true;selected='studio';upload='';
  session=createPublicClient();
  const hasItems=items.length>0;
  const v=draw(hasItems?'整套試穿':'試穿設定與結果',`
    <div class="wear-model">
      <img src="./assets/studio/front-head.webp" alt="試穿模特兒正面照">
      <div><strong>棚拍模特兒</strong>
      <p class="wear-small">${hasItems?'先生成正面照。想看側面或背面時再點選，細節由 AI 推估。':'公開模特兒免配對。試穿結果只在送出任務的瀏覽器提供。'}</p></div>
    </div>
    ${hasItems?'<div id="wear-strip"></div>':''}
    ${statusBox}
    ${hasItems?'<p class="wear-small">單品照片會加密上傳，請勿選用私人或敏感照片。結果最多保留 15 分鐘。</p>':''}
    ${hasItems?button('start','生成正面照',true):''}
    ${latestPublic()?button('public-result','上次試穿結果',!hasItems):''}
    ${!hasItems?button('looks','選穿搭試穿',!latestPublic()):''}
    ${button('private',hasItems?'使用私人模特兒':'私人試穿配對')}`);
  if(hasItems)renderPieces();
  action('private',()=>open(items));
  action('looks',()=>{dialog.close();location.hash='looks';});
  action('public-result',()=>{const id=latestPublic();if(id)watch(id);else studioPage();});
  action('start',()=>submit());
  if(items.length>8){find('#wear-start').disabled=true;error(Error('count'));return;}
  checkStatus(v,session);
}
const processing='系統運算中';
function waiting(){
  const v=draw('試穿進度',statusBox+button('back','先關閉視窗'));
  message(processing,'waiting');
  action('back',()=>dialog.close());
  return v;
}
function failure(e){
  if(guest){
    draw('試穿未完成',statusBox+button('back',items.length?'回到試穿':'回到設定',true));
    error(e);action('back',studioPage);return;
  }
  draw('試穿未完成',statusBox+button('back',items.length?'回到試穿':'回到設定',true)+button('repair','重新配對'));
  error(e);
  action('back',()=>items.length?choose():settings());action('repair',()=>pair());
}
async function submit(){
  if(pending){message(processing,'waiting');return;}
  const coverage=items.some(coverageFor)||manualCoverage;
  const snapshot=items.map(item=>coverage?{...item,coverage:true}:{...item});
  const id=jobId(),v=waiting(),client=session,isPublic=guest;
  const prior=read(RECENT);
  const hold=e=>e.preventDefault();
  dialog.addEventListener('cancel',hold);
  find('.wear-x').disabled=true;
  find('#wear-back').disabled=true;
  const request={preset:selected,variant,onDemand:true};
  if(selected==='photo')request.model=upload;
  pending=id;
  try{
    request.items=await outfit(snapshot);
    if(v!==view)return;
    const digest=isPublic?await studioDigest(request,snapshot):null;
    if(v!==view)return;
    if(isPublic && lastStudio?.digest===digest && lastStudio.id===latestPublic()){
      const previous=lastStudio.id;
      try{
        const priorResult=await client.read(previous);
        if(v!==view)return;
        if(!priorResult.error && latestPublic()===previous){
          if(priorResult.state!=='done')return watch(previous);
          if(priorResult.expiresAt>Date.now())return done(previous,priorResult);
        }
      }catch(e){
        if(!['missing','auth'].includes(e.message))throw e;
      }
      if(v!==view)return;
      lastStudio=undefined;
    }
    const s=await client.status();
    if(v!==view)return;
    if(!s.online)throw Error('offline');
    if(s.busy)throw Error('busy');
    if(!guest)write(RECENT,id+'.'+Date.now());
    await client.send(id,request);
    if(isPublic)lastStudio={id,digest};
    rememberLabels(id,snapshot,isPublic);
    if(v===view)watch(id);
  }catch(e){
    if(!guest&&['offline','busy','large','auth'].includes(e.message)&&latest()===id)write(RECENT,prior);
    if(v===view)failure(e);
  }finally{pending='';dialog.removeEventListener('cancel',hold);}
}
function watch(id){
  if(!id)return settings();
  const v=waiting(),client=session;
  let retry=0;
  const started=Date.now();
  async function poll(){
    if(v!==view)return;
    try{
      const result=await client.read(id);
      if(v!==view)return;
      if(result.error){dropLabels(id,guest);if(!guest&&latest()===id)write(RECENT,'');return failure(Error(result.error));}
      if(result.state==='done')return done(id,result);
      if(retry)message(processing,'waiting');
      retry=0;
    }catch(e){
      if(v!==view)return;
      if(!guest&&e.message==='missing'&&pending!==id&&latest()===id)write(RECENT,'');
      if(['auth','missing'].includes(e.message)||++retry>=5)return failure(e);
      message('網路不穩定，正在重新連線…','waiting');
    }
    const elapsed=Date.now()-started;
    timer=setTimeout(poll,retry?4500:elapsed>=17500 && elapsed<36000?750:2400);
  }
  poll();
}
const angles=[['front','正面'],['side','側面'],['back','背面']];
function showAngles(id,result,v){
  const stage=find('#wear-stage'),controls=find('#wear-angles'),save=find('#wear-export');
  const photos={front:result.image,...result.views};
  const tabs=new Map(), loading=new Set();
  const active=()=>view===v&&dialog.open;
  const jobs=angleJobs({id,result,client:session,newId:jobId,active});
  let current='', requested='', expired=false, deleting=false;
  const toggle=find('#wear-lookbook'), boards=new Map();
  let rows=[],book=false,revision=0;
  getLookbookItems(id,guest).then(data=>{
    if(!active()||!data.length)return;
    rows=data;toggle.hidden=false;
  }).catch(()=>{}); // The original photo remains usable without product data.
  toggle.onclick=()=>{
    book=!book;
    message('');
    paint(current);
  };
  function update(){
    const ready=jobs.validNow()&&!expired;
    for(const [key,label] of angles){
      const tab=tabs.get(key);
      tab.setAttribute('aria-pressed',String(current===key));
      tab.setAttribute('aria-busy',String(loading.has(key)));
      if(photos[key]){
        if(!tab.querySelector('img')){
          const thumb=new Image();thumb.alt='';thumb.src=photos[key];
          tab.replaceChildren(thumb,label);
        }
        tab.disabled=false;
        tab.setAttribute('aria-label',label);
      }else{
        const hint=loading.has(key)?'運算中':ready?'點選生成':'';
        tab.textContent=label;
        if(hint){
          const marker=document.createElement('small');marker.textContent=hint;
          tab.append(marker);
        }
        tab.setAttribute('aria-label',hint?label+'，'+hint:label);
        tab.disabled=deleting||!ready||loading.size>0;
      }
    }
    const note=find('#wear-angle-note');
    if(note){
      const incomplete=!photos.side||!photos.back;
      note.textContent=loading.size?processing:book?'點選單品或標示看大圖。':incomplete&&!ready?
        (jobs.validTicket?'已超過追加視角的時間。':'此筆結果只提供已完成的視角。'):
        '側面與背面細節由 AI 推估。';
      note.classList.toggle('wear-working',loading.size>0);
    }
  }
  async function paint(key){
    const serial=++revision;
    let board;
    if(book){
      toggle.disabled=true;toggle.textContent='排版中…';
      save.inert=true;
      try{
        if(!boards.has(key))boards.set(key,createLookbook(photos[key],rows,key));
        board=await boards.get(key);
      }catch{
        boards.delete(key);
        if(serial!==revision||!active())return;
        book=false;message('圖鑑暫時無法顯示，請再試一次。','error');
      }
    }
    if(serial!==revision||!active())return;
    releasePhoto?.();
    const image=new Image();
    image.id='wear-result';image.alt=angles.find(a=>a[0]===key)[1]+(board?'穿搭圖鑑':'全身試穿照');
    image.src=board?.jpg||photos[key];
    if(board)attachLookbook(stage,image,board);
    else stage.replaceChildren(image);
    toggle.disabled=false;toggle.setAttribute('aria-pressed',String(!!board));
    toggle.textContent=board?'返回試穿照':'穿搭圖鑑';
    find('#wear-title').textContent=board?'穿搭圖鑑':'試穿結果';
    save.inert=false;
    save.innerHTML=button('save','儲存到相簿',true)+'<a id="wear-download" class="wear-btn wear-go" hidden>下載試穿照</a>';
    releasePhoto=setupPhotoSave({image,button:find('#wear-save'),hint:find('#wear-save-hint'),download:find('#wear-download'),angle:key,book:!!board});
    update();
    dialog.scrollTop=0;
  }
  function select(key,focus=false){
    if(!photos[key])return;
    requested='';
    if(key!==current){current=key;paint(key);}
    update();
    if(focus)tabs.get(key).focus({preventScroll:true});
  }
  async function load(key,explicit){
    if(deleting||loading.has(key)||photos[key]||(explicit&&loading.size))return;
    if(explicit){requested=key;message('');}
    loading.add(key);update();
    try{
      const photo=await jobs.get(key,explicit);
      if(!active()||deleting||!photo)return;
      photos[key]=photo;
      if(requested===key)select(key);
    }catch(e){
      if(!active()||deleting||e.message==='closed')return;
      if(e.message==='expired')expired=true;
      if(e.message==='missing')message('此角度暫時無法取得，請重新點選。','error');
      else if(e.message==='coverage')message('這個角度未通過遮蓋檢查，已隱藏照片。','error');
      else error(e);
    }finally{
      loading.delete(key);
      if(active()&&!deleting)update();
    }
  }
  for(const [key] of angles){
    const tab=document.createElement('button');
    tab.type='button';tab.dataset.angle=key;
    tab.setAttribute('aria-controls','wear-result');
    tab.onclick=()=>photos[key]?select(key):load(key,true);
    tabs.set(key,tab);controls.append(tab);
  }
  select('front',!dialog.contains(document.activeElement));
  // Reloads may resume a turn, but never submit one. Only a deliberate
  // click on an empty view can start a new rendering.
  for(const key of ['side','back'])if(jobs.known(key))load(key,false);
  if(jobs.validNow())timer=setTimeout(()=>{if(active())update();},Math.min(900001,result.expiresAt-Date.now()+1));
  function move(step,focus=false){
    const keys=angles.map(a=>a[0]).filter(k=>photos[k]);
    if(keys.length<2)return;
    select(keys[(keys.indexOf(current)+step+keys.length)%keys.length],focus);
  }
  dialog.onkeydown=e=>{
    if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;
    if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return;
    e.preventDefault();move(e.key==='ArrowLeft'?-1:1,true);
  };
  let start;
  stage.addEventListener('touchstart',e=>{start=e.touches.length===1?e.touches[0]:null;},{passive:true});
  stage.addEventListener('touchcancel',()=>{start=null;},{passive:true});
  stage.addEventListener('touchend',e=>{
    if(!start||!e.changedTouches[0])return;
    const end=e.changedTouches[0],dx=end.clientX-start.clientX,dy=end.clientY-start.clientY;
    start=null;
    if(Math.abs(dx)>36&&Math.abs(dx)>Math.abs(dy)*1.5)move(dx<0?1:-1);
  },{passive:true});
  return async()=>{
    deleting=true;update();
    try{await jobs.remove();}
    catch(e){deleting=false;if(active())update();throw e;}
  };
}
function done(id,result){
  const v=draw('試穿結果',`
    <div id="wear-stage" aria-live="polite"></div>
    <div id="wear-angles" role="group" aria-label="試穿視角"></div>
    <div class="wear-tools">
      <p class="wear-small"><span id="wear-angle-note" role="status"></span><span id="wear-save-hint" aria-live="polite"></span></p>
      <div class="wear-actions">
        <button type="button" id="wear-lookbook" class="wear-btn" aria-pressed="false" aria-controls="wear-stage" hidden>穿搭圖鑑</button>
        <div id="wear-export"></div>
      </div>
    </div>
    <div class="wear-row">${items.length?button('again','回到試穿'):''}${button('remove','刪除結果')}</div>${statusBox}`);
  const remove=showAngles(id,result,v);
  showLabels(dialog,id,guest,()=>v===view&&dialog.open);
  action('again',()=>{variant=variant?0:1;choose();});
  action('remove',async()=>{
    const isPublic=guest;
    find('#wear-remove').disabled=true;
    try{await remove();dropLabels(id,isPublic);if(!isPublic&&latest()===id)write(RECENT,'');
      if(view===v)guest?studioPage():items.length?choose():settings();
    }catch(e){if(view===v){find('#wear-remove').disabled=false;error(e);}}
  });
}
async function open(list){
  guest=false;
  items=list;variant=0;selected='profile';upload='';
  const key=read(PAIR);
  if(!key)return pair();
  if(isLocked(key))return locked();
  try{
    const client=await connect(key);
    if(read(PAIR)!==key)return;
    session=client;
    if(items.length>8)return failure(Error('count'));
    items.length?choose():settings();
  }catch{pair();}
}
export function openTryOn(list){items=list.filter(Boolean).map(item=>({...item}));variant=0;manualCoverage=false;studioPage();}
export function openTryOnSettings(){openTryOn([]);}
export function initTryOn(){
  document.body.append(dialog);
  window.addEventListener('storage',e=>{
    if(e.key===PAIR||e.key===null){view++;session=null;if(dialog.open)dialog.close();}
  });
  window.addEventListener('pagehide',()=>{
    view++;session=null;if(dialog.open)dialog.close();
  });
  dialog.addEventListener('close',()=>{if(!dialog.open){reset();upload='';items=[];session=null;}});
  function handlePair(){
    if(!location.hash.startsWith('#tryon-pair='))return;
    const code=location.hash.slice('#tryon-pair='.length);
    history.replaceState(null,'',location.pathname+'#styling');
    items=[];pair(/^[\w-]{43}$/.test(code)?code:'');
  }
  handlePair();
  window.addEventListener('hashchange',handlePair);
}
