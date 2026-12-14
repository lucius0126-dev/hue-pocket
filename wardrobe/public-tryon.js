import { publicKeyJwk } from './public-key.js';
import { allowedKind, coverageFor } from './garment-kinds.js?v=angles1';
import { completedResult, pendingResult } from './tryon-result.js';

const url='https://bidezato-wardrobe-tryon.onrender.com/v1/public';
const store='wardrobe.public.tryon.v1',ttl=20*60*1000;
const validId=id=>typeof id==='string' && /^[a-f0-9]{32}$/.test(id);
const random=n=>crypto.getRandomValues(new Uint8Array(n));
const utf8=s=>new TextEncoder().encode(s);
const encode=bytes=>btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
const decode=s=>Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')+'='),c=>c.charCodeAt(0));
const validSecret=s=>typeof s==='string' && /^[\w-]{43}$/.test(s) && encode(decode(s))===s;
const fresh=record=>record && record.expires>Date.now() && record.expires<=Date.now()+ttl;
let expiry;

// Only one job's two independent secrets are kept. No pairing key, images,
// outfit description or browser identifiers are persisted by this module.
function restore(){
  try{
    const value=localStorage.getItem(store);
    if(!value)return null;
    let record;
    try{record=JSON.parse(value);}catch{}
    if(!fresh(record)||!validId(record.id)||!validSecret(record.key)||!validSecret(record.token)){
      localStorage.removeItem(store);
      return null;
    }
    clearTimeout(expiry);
    expiry=setTimeout(restore,Math.max(1,record.expires-Date.now()+1));
    expiry.unref?.();
    return record;
  }catch{return null;}
}
function remember(record){
  try{
    if(fresh(record))localStorage.setItem(store,JSON.stringify(record));
    else localStorage.removeItem(store);
  }catch{throw Error('storage');}
  restore();
}
export function latestPublic(){return restore()?.id||'';}

async function request(path,method='GET',token,body){
  const headers={};
  if(token)headers.Authorization='Bearer '+token;
  if(body)headers['Content-Type']='application/octet-stream';
  const timer=new AbortController(),timeout=setTimeout(()=>timer.abort(),65000);
  try{
    const res=await fetch(url+path,{method,headers,body,signal:timer.signal,cache:'no-store',
      credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'});
    if(!res.ok)throw Error(({401:'auth',404:'missing',409:'busy',413:'large',429:'limit',503:'offline'})[res.status]||'network');
    if(res.status===204)return null;
    const type=res.headers.get('content-type')||'';
    if(type.startsWith('application/json'))return await res.json();
    if(!type.startsWith('application/octet-stream'))throw Error('network');
    return new Uint8Array(await res.arrayBuffer());
  }finally{clearTimeout(timeout);}
}
const aes=(raw,usage)=>crypto.subtle.importKey('raw',raw,'AES-GCM',false,[usage]);
const params=(iv,direction,id)=>({name:'AES-GCM',iv,additionalData:utf8('wardrobe-v1/public/'+direction+'/'+id)});
function studioPayload(obj){
  if(!Array.isArray(obj?.items)||obj.items.length<1||obj.items.length>8)throw Error('count');
  const items=obj.items.map(i=>{
    const coverage=coverageFor(i)?{coverage:true}:{};
    if(i.url)return {url:i.url,...coverage};
    return {category:i.category,name:allowedKind(i.category,i.name),image:i.image,...coverage};
  });
  return {preset:'studio',created:Date.now(),variant:obj.variant===1?1:0,items,
    ...(obj.onDemand===true?{onDemand:true}:{})};
}
function turnPayload(obj){
  const {angle,ticket,front}=obj??{};
  if(!['side','back'].includes(angle)||typeof ticket!=='string'||!/^[\w-]{1,2048}$/.test(ticket))throw Error('image');
  if(typeof front!=='string')throw Error('image');
  if(front.length>8*1024*1024)throw Error('large');
  // Apply the same JPEG checks as for a decrypted front result. Never forward
  // item lists, client timestamps or other fields from a turn request.
  completedResult({image:front});
  return {preset:'turn',angle,ticket,front,created:Date.now()};
}
async function packet(record,payload){
  const plain=utf8(JSON.stringify(payload));
  if(plain.byteLength>8*1024*1024-256-12-16)throw Error('large');
  const rsa=await crypto.subtle.importKey('jwk',publicKeyJwk,{name:'RSA-OAEP',hash:'SHA-256'},false,['encrypt']);
  if(rsa.algorithm.modulusLength!==2048)throw Error('network');
  const key=decode(record.key),iv=random(12);
  const wrapped=await crypto.subtle.encrypt('RSA-OAEP',rsa,key);
  const cipher=await crypto.subtle.encrypt(params(iv,'request',record.id),await aes(key,'encrypt'),plain);
  return new Blob([wrapped,iv,cipher],{type:'application/octet-stream'});
}

// Only the primary capability lives in storage. A child id is enough to
// rederive the two child secrets after reload, but never grants access alone.
async function childRecord(parent,id){
  if(!validId(id)||id===parent.id)throw Error('missing');
  const key=await crypto.subtle.importKey('raw',decode(parent.key),'HKDF',false,['deriveBits']);
  const salt=decode(parent.token);
  const derive=async purpose=>{
    const info=utf8('wardrobe-v1/public/angle/'+parent.id+'/'+id+'/'+purpose);
    const bits=await crypto.subtle.deriveBits({name:'HKDF',hash:'SHA-256',salt,info},key,256);
    return encode(new Uint8Array(bits));
  };
  const [imageKey,token]=await Promise.all([derive('image'),derive('token')]);
  return {id,key:imageKey,token};
}
async function readRecord(record){
  const {id,token}=record;
  const body=await request('/jobs/'+id,'GET',token);
  if(!(body instanceof Uint8Array))return pendingResult(body);
  const key=await aes(decode(record.key),'decrypt');
  const plain=await crypto.subtle.decrypt(params(body.slice(0,12),'result',id),key,body.slice(12));
  return completedResult(JSON.parse(new TextDecoder().decode(plain)));
}
async function discardRecord(record){
  try{await request('/jobs/'+record.id,'DELETE',record.token);}
  catch(e){if(e.message!=='missing')throw e;}
}

export function createPublicClient(initialId){
  let active=null;
  function credentials(id){
    if(!validId(id))throw Error('missing');
    if(!fresh(active)||active.id!==id)active=restore();
    if(!active||active.id!==id)throw Error('missing');
    return active;
  }
  function clear(id){
    if(active?.id===id)active=null;
    if(latestPublic()===id)remember(null);
  }
  return {
    status:()=>request('/status'),
    async send(id,obj){
      if(!validId(id))throw Error('missing');
      const previous=restore();
      const record=previous?.id===id?previous:{id,key:encode(random(32)),token:encode(random(32)),expires:Date.now()+ttl};
      const body=await packet(record,studioPayload(obj));
      // A refresh or ambiguous network failure after POST must remain recoverable.
      remember(record);
      active=record;
      try{return await request('/jobs/'+id,'POST',record.token,body);}
      catch(e){
        if(['busy','limit','large','offline','auth','missing'].includes(e.message)){
          if(latestPublic()===id)remember(previous);
          active=previous;
        }
        throw e;
      }
    },
    async read(id=initialId||active?.id){
      const record=credentials(id);
      let result;
      try{result=await readRecord(record);}
      catch(e){if(['missing','auth'].includes(e.message))clear(id);throw e;}
      if(result.error)clear(id);
      return result;
    },
    async discard(id=initialId||active?.id){
      await discardRecord(credentials(id));
      clear(id);
    },
    async sendAngle(parentId,childId,obj){
      const payload=turnPayload(obj);
      const record=await childRecord(credentials(parentId),childId);
      return request('/jobs/'+childId,'POST',record.token,await packet(record,payload));
    },
    async readAngle(parentId,childId){
      const result=await readRecord(await childRecord(credentials(parentId),childId));
      if(result.state==='done'&&!result.error&&!['side','back'].includes(result.angle))throw Error('image');
      return result;
    },
    async discardAngle(parentId,childId){
      await discardRecord(await childRecord(credentials(parentId),childId));
    }
  };
}
