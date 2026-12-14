import assert from 'node:assert/strict';
import test from 'node:test';
import {randomBytes} from 'node:crypto';
import {createPublicClient, latestPublic} from '../wardrobe/public-tryon.js';
import {publicKeyJwk} from '../wardrobe/public-key.js';

const jobId=()=>randomBytes(16).toString('hex');
const json=obj=>Response.json(obj);
const cdn='https://bidezato-wardrobe-tryon.onrender.com/v1/public';
const mime='application/octet-stream';
const image='data:image/jpeg;base64,/9j/2Q==';
const store='wardrobe.public.tryon.v1';
const cryptoParams=(iv,dir,id)=>({name:'AES-GCM',iv,additionalData:Buffer.from('wardrobe-v1/public/'+dir+'/'+id)});

test('public studio uses a short-lived job capability and a separate wrapped image key',async t=>{
  const rsa=await crypto.subtle.generateKey({name:'RSA-OAEP',modulusLength:2048,
    publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['encrypt','decrypt']);
  // Substitute a throwaway public modulus in this isolated process only.
  const oldN=publicKeyJwk.n;
  publicKeyJwk.n=(await crypto.subtle.exportKey('jwk',rsa.publicKey)).n;
  const storage=new Map();
  const saved=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value),removeItem:key=>storage.delete(key)
  }});
  t.after(()=>{
    publicKeyJwk.n=oldN;
    if(saved)Object.defineProperty(globalThis,'localStorage',saved);
    else delete globalThis.localStorage;
  });
  const id=jobId(),id2=jobId();
  const views={side:'data:image/jpeg;base64,/9j/4P/Z',back:'data:image/jpeg;base64,/9j/4QD/2Q=='};
  let token,reply,multiReply,stage='running';
  t.mock.method(globalThis,'fetch',async(url,opts)=>{
    assert.ok(opts.credentials==='omit' && opts.redirect==='error' && opts.referrerPolicy==='no-referrer');
    const auth=opts.headers.Authorization;
    if(url===cdn+'/status'){
      assert.ok(!auth);
      return json({online:true,busy:false});
    }
    if(url===cdn+'/jobs/'+id2){
      assert.ok(auth!==token);
      return new Response(null,{status:429});
    }
    assert.equal(url,cdn+'/jobs/'+id);
    if(opts.method==='POST'){
      assert.ok(/^Bearer [a-zA-Z0-9_-]{43}$/.test(auth));
      token=auth;
      const bytes=Buffer.from(await opts.body.arrayBuffer());
      const raw=await crypto.subtle.decrypt('RSA-OAEP',rsa.privateKey,bytes.subarray(0,256));
      assert.ok(raw.byteLength===32 && token!=='Bearer '+Buffer.from(raw).toString('base64url'));
      const key=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt','decrypt']);
      const request=await crypto.subtle.decrypt(cryptoParams(bytes.subarray(256,268),'request',id),key,bytes.subarray(268));
      const payload=JSON.parse(Buffer.from(request).toString());
      assert.deepEqual(Object.keys(payload).sort(),['created','items','preset','variant']);
      assert.ok(payload.preset==='studio' && payload.variant===1 && Math.abs(payload.created-Date.now())<30000);
      assert.deepEqual(payload.items,[
        {category:'下身',name:'短裙',image},{url:'https://example.com/skirt',coverage:true},
        {category:'外套',name:'長袖毛絨外套',image},{category:'下身',name:'中長裙',image},
        {category:'外套',image,coverage:true},{category:'下身',image},
        {category:'上衣',name:'長袖條紋衫',image},{category:'配件',name:'太陽眼鏡',image},
      ]);
      const iv=randomBytes(12);
      const ciphertext=await crypto.subtle.encrypt(cryptoParams(iv,'result',id),key,Buffer.from(JSON.stringify({image,seconds:28})));
      reply=Buffer.concat([iv,Buffer.from(ciphertext)]);
      const multiIv=randomBytes(12);
      const encryptedViews=await crypto.subtle.encrypt(cryptoParams(multiIv,'result',id),key,Buffer.from(JSON.stringify({image,views,seconds:92})));
      multiReply=Buffer.concat([multiIv,Buffer.from(encryptedViews)]);
      return json({state:'queued'});
    }
    assert.ok(token===auth);
    if(opts.method==='DELETE')return new Response(null,{status:204});
    if(stage==='running')return json({state:'running'});
    const data=Buffer.from(stage==='complete'?reply:multiReply);
    if(stage==='tamper')data[12]^=1;
    return new Response(data,{headers:{'Content-Type':mime}});
  });
  const client=createPublicClient();
  assert.equal((await client.status()).online,true);
  const input={preset:'profile',model:image,variant:1,items:[
    {category:'下身',name:'短裙',image,note:'ignored',coverage:false},{url:'https://example.com/skirt',image,coverage:true},
    {category:'外套',name:'長袖毛絨外套',image},{category:'下身',name:'中長裙',image},
    {category:'外套',name:'私人姓名的長袖外套',image,coverage:true},{category:'下身',name:'背心',image,coverage:'true'},
    {category:'上衣',name:'長袖條紋衫',image},{category:'配件',name:'太陽眼鏡',image}
  ]};
  await client.send(id,input);
  assert.equal(latestPublic(),id);
  assert.ok(storage.size===1&&!storage.get(store).includes(image));
  const restored=createPublicClient(id);
  assert.equal((await restored.read()).state,'running');
  stage='tamper';
  await assert.rejects(restored.read(),{name:'OperationError'});
  stage='complete';
  assert.deepEqual(await restored.read(),{state:'done',image,views:{front:image},seconds:28});
  stage='multi';
  assert.deepEqual(await restored.read(),{state:'done',image,views:{front:image,...views},seconds:92});
  assert.ok(storage.size===1&&!storage.get(store).includes('data:image/'));
  await assert.rejects(client.send(id2,input),/^Error: limit$/);
  assert.equal(latestPublic(),id);
  await restored.discard(id);
  assert.equal(latestPublic(),'');
  await client.send(id,input);
  const later=Date.now()+20*60*1000+1;
  t.mock.method(Date,'now',()=>later);
  assert.equal(latestPublic(),'');
  assert.equal(storage.size,0);
  await assert.rejects(client.read(id),/^Error: missing$/);
});
