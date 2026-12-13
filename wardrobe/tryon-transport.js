import { productImage } from './gallery-data.js';

const endpoint = 'https://bidezato-wardrobe-tryon.onrender.com/v1';
const utf8 = s => new TextEncoder().encode(s);
const hash = s => crypto.subtle.digest('SHA-256',utf8(s));
const base64url = b => btoa(String.fromCharCode(...new Uint8Array(b))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
const bytes = n => crypto.getRandomValues(new Uint8Array(n));
export const jobId = () => Array.from(bytes(16),x=>x.toString(16).padStart(2,'0')).join('');

async function photo(src, max) {
  const img = new Image();
  img.decoding = 'async';
  img.src = src;
  try { await img.decode(); } catch { throw Error('image'); }
  const ratio = Math.min(1,max/Math.max(img.naturalWidth,img.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1,Math.round(img.naturalWidth*ratio));
  canvas.height = Math.max(1,Math.round(img.naturalHeight*ratio));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle='#fff';
  ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(img,0,0,canvas.width,canvas.height);
  const jpeg = canvas.toDataURL('image/jpeg',0.9);
  canvas.width=canvas.height=1;
  if (!jpeg.startsWith('data:image/jpeg;base64,') || jpeg.length > 2600000) throw Error('image');
  return jpeg;
}
export async function modelPhoto(file) {
  if (!file || file.size > 25*1024*1024 || !/^image\//.test(file.type)) throw Error('image');
  const url = URL.createObjectURL(file);
  try {return await photo(url,1152);} finally {URL.revokeObjectURL(url);}
}
export async function outfit(items) {
  if(!items.length || items.length>8)throw Error('count');
  const result=[];
  for(const item of items){
    if(item.source==='catalog') {
      result.push({url:item.url});
      continue;
    }
    const src=productImage(item.image || '');
    if(!/^(?:\.\/assets\/|data:image\/(?:jpeg|png|webp);base64,)/.test(src))throw Error('image');
    // Share only the type needed to distinguish garments in this category.
    // Personal labels, notes and wardrobe identifiers stay in the browser.
    const kind=item.category==='下身' ? String(item.name||'').match(/短裙|迷你裙|長裙|裙|短褲|牛仔褲|褲/)?.[0] : undefined;
    result.push({category:item.category,name:kind,image:await photo(src,736)});
  }
  return result;
}

// A relay token never doubles as the image key. The job id and direction are
// authenticated too, so a result cannot be used as another job's input.
export async function connect(secret) {
  if(!/^[\w-]{43}$/.test(secret))throw Error('auth');
  const token=base64url(await hash('wardrobe/phone/'+secret));
  const key=await crypto.subtle.importKey('raw',await hash('wardrobe/images/'+secret),'AES-GCM',false,['encrypt','decrypt']);
  async function call(path,method='GET',body){
    const headers={Authorization:'Bearer '+token};
    if(body)headers['Content-Type']='application/octet-stream';
    const timer=new AbortController();
    const timeout=setTimeout(()=>timer.abort(),65000);
    try{
      const r=await fetch(endpoint+path,{headers,method,body,cache:'no-store',redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',signal:timer.signal});
      if(!r.ok)throw Error(({401:'auth',404:'missing',409:'busy',413:'large',503:'offline'})[r.status]||'network');
      if(r.status===204)return null;
      const type=r.headers.get('content-type')||'';
      if(type.startsWith('application/json'))return await r.json();
      if(!type.startsWith('application/octet-stream'))throw Error('network');
      return new Uint8Array(await r.arrayBuffer());
    } finally {clearTimeout(timeout);}
  }
  return {
    status:()=>call('/status'),
    async send(id,obj){
      const iv=bytes(12);
      const data=utf8(JSON.stringify({...obj,created:Date.now()}));
      if(data.length>8*1024*1024-28)throw Error('large');
      const binary=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:utf8('wardrobe-v1/request/'+id)},key,data);
      return call('/jobs/'+id,'POST',new Blob([iv,binary],{type:'application/octet-stream'}));
    },
    async read(id){
      const body=await call('/jobs/'+id);
      if(!(body instanceof Uint8Array))return body;
      const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:body.slice(0,12),additionalData:utf8('wardrobe-v1/result/'+id)},key,body.slice(12));
      const result=JSON.parse(new TextDecoder().decode(plain));
      if(!result.error && !/^data:image\/jpeg;base64,[a-zA-Z0-9+/]+=*$/.test(result.image))throw Error('image');
      return {...result,state:'done'};
    },
    discard:id=>call('/jobs/'+id,'DELETE')
  };
}
