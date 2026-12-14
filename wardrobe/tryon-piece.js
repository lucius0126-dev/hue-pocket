// Only the product CDNs used by the catalog may load images automatically.
const photoHosts = new Set([
  'images.airspaceonline.com','www.naturally-jojo.com','aape.com','img.91app.com',
  'image.uniqlo.com','realyou.com.tw','img.yec.tw','www.prada.com',
  'media.assets.burberry.com','www.longchamp.com','assets.hermes.com',
  'www.miumiu.com','s7e5a.scene7.com','static.nike.com',
]);
function https(value) {
  if (typeof value!=='string' || !/^https:\/\/[^\s\\]+$/i.test(value)) return;
  try {
    const url=new URL(value);
    if (!url.username && !url.password && !url.port) return url;
  } catch { /* Leave unusable links out of the dialog. */ }
}
function photo(value,own) {
  if (typeof value!=='string') return;
  if (/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value)) return value;
  if (own) return;
  if (/^\.\/assets\/gallery\/[\w-]+\.webp$/.test(value)) return value;
  const src=https(value);
  if (src && photoHosts.has(src.hostname)) return src.href;
}

let dismiss;
export function showPiece(item,parentDialog) {
  if (!item || !parentDialog?.open || !parentDialog.isConnected) return;
  dismiss?.();
  const trigger=document.activeElement;
  const own=item.brand==='我的衣櫥' || item.source==='user' || /^data:/i.test(item.image);
  const src=photo(item.image,own);
  const link=own ? null : https(item.url);
  const similar=!own && item.similar===true;
  const dialog=document.createElement('dialog');
  dialog.id='wear-piece';
  dialog.setAttribute('aria-labelledby','piece-title');
  // Only fixed markup belongs here. All supplied text is inserted as text.
  dialog.innerHTML=`
    <button type="button" class="piece-close" aria-label="關閉單品詳情" autofocus>
      <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M5 5l14 14M19 5 5 19"/></svg>
    </button>
    <div class="piece-shell">
      <div class="piece-visual">
        <div id="piece-pan" class="piece-pan" role="region" aria-label="單品照片"></div>
        <span class="piece-status" role="status">載入照片中…</span>
        <button type="button" class="piece-zoom" aria-label="放大單品照片" aria-pressed="false" aria-controls="piece-pan" hidden>
          <svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6M6.5 10h7"/><path class="piece-plus" d="M10 6.5v7"/></svg>
        </button>
      </div>
      <div class="piece-info">
        <div class="piece-kicker"></div>
        <div class="piece-brand"></div>
        <h2 id="piece-title"></h2>
        <p class="piece-model"></p>
        <div class="piece-price"></div>
      </div>
    </div>`;
  const find=selector=>dialog.querySelector(selector);
  const name=item.name || item.category || '單品';
  const category=item.category===name ? '' : item.category;
  find('.piece-kicker').textContent=[category,similar?'相近款參考':''].filter(Boolean).join('　／　');
  find('.piece-brand').textContent=own?'我的衣櫥':item.brand || '';
  find('#piece-title').textContent=name;
  if (!own) {
    if (item.model && item.model!==name) find('.piece-model').textContent=item.model;
    const price=find('.piece-price');
    price.textContent=item.price || '台幣價格未提供';
    price.classList.toggle('piece-unpriced',!item.price);
  }
  if (link) {
    const a=document.createElement('a');
    a.className='piece-link';
    a.href=link.href;
    a.target='_blank';
    a.rel='noopener noreferrer';
    a.textContent=similar?'查看相近款':'前往商品頁';
    find('.piece-info').append(a);
  }

  const status=find('.piece-status'), pan=find('.piece-pan'), zoom=find('.piece-zoom');
  if (src) {
    const image=document.createElement('img');
    image.alt=name;
    image.referrerPolicy='no-referrer';
    image.draggable=false;
    image.onload=()=>{ status.hidden=true; zoom.hidden=false; };
    image.onerror=()=>{ image.remove(); status.textContent='無法載入照片'; };
    pan.append(image);
    image.src=src;
    // Keep the tapped detail in view. Native overflow handles touch panning.
    function magnify(x=0.5,y=0.5) {
      const expanded=pan.classList.toggle('piece-expanded');
      zoom.setAttribute('aria-pressed',String(expanded));
      zoom.setAttribute('aria-label',expanded?'還原單品照片':'放大單品照片');
      pan.tabIndex=expanded?0:-1;
      pan.scrollLeft=expanded ? x*pan.scrollWidth-pan.clientWidth/2 : 0;
      pan.scrollTop=expanded ? y*pan.scrollHeight-pan.clientHeight/2 : 0;
    }
    zoom.onclick=()=>magnify();
    image.onclick=e=>{
      const rect=pan.getBoundingClientRect();
      magnify((e.clientX-rect.left)/rect.width,(e.clientY-rect.top)/rect.height);
    };
  } else status.textContent='暫無單品照片';

  // The detail view is a second top-layer dialog, independent of the look's
  // markup. Drop the image and listeners as soon as either view is dismissed.
  function close() {
    if (dismiss!==close) return;
    dismiss=undefined;
    parentDialog.removeEventListener('close',close);
    if (dialog.open) dialog.close();
    dialog.remove();
    if (parentDialog.open && trigger?.isConnected && parentDialog.contains(trigger)) trigger.focus({preventScroll:true});
  }
  dismiss=close;
  parentDialog.addEventListener('close',close);
  dialog.addEventListener('close',close);
  dialog.oncancel=e=>{e.preventDefault();close();};
  dialog.onclick=e=>{if(e.target===dialog)close();};
  find('.piece-close').onclick=close;
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}
