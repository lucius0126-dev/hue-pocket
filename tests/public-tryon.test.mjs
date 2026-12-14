import assert from 'node:assert/strict';
import test from 'node:test';
import {hkdfSync,randomBytes} from 'node:crypto';
import {createPublicClient, latestPublic} from '../wardrobe/public-tryon.js';
import {publicKeyJwk} from '../wardrobe/public-key.js';

const jobId=()=>randomBytes(16).toString('hex');
const json=obj=>Response.json(obj);
const cdn='https://bidezato-wardrobe-tryon.onrender.com/v1/public';
const mime='application/octet-stream';
const image='data:image/jpeg;base64,/9j/2Q==';
const store='wardrobe.public.tryon.v1';
const cryptoParams=(iv,dir,id)=>({name:'AES-GCM',iv,additionalData:Buffer.from('wardrobe-v1/public/'+dir+'/'+id)});

async function setup(t){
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
  return {rsa,storage};
}

test('public studio uses a short-lived job capability and a separate wrapped image key',async t=>{
  const {rsa,storage}=await setup(t);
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

test('on-demand angles survive reload without replacing or persisting child credentials',async t=>{
  const {rsa,storage}=await setup(t);
  const parent=jobId(), side=jobId(), back=jobId(), tickets={side:'a',back:'B-_0'.repeat(512)};
  const jobs=new Map();
  let failure=0;
  const fetchMock=t.mock.method(globalThis,'fetch',async(url,opts)=>{
    const id=url.split('/').pop();
    assert.equal(url,cdn+'/jobs/'+id);
    const auth=opts.headers.Authorization;
    if(failure)return new Response(null,{status:failure});
    if(opts.method==='POST'){
      const bytes=Buffer.from(await opts.body.arrayBuffer());
      const raw=await crypto.subtle.decrypt('RSA-OAEP',rsa.privateKey,bytes.subarray(0,256));
      const key=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt','decrypt']);
      const decoded=await crypto.subtle.decrypt(cryptoParams(bytes.subarray(256,268),'request',id),key,bytes.subarray(268));
      const {created,...payload}=JSON.parse(Buffer.from(decoded).toString());
      assert.ok(Math.abs(created-Date.now())<30000);
      if(id===parent){
        assert.deepEqual(payload,{preset:'studio',variant:0,onDemand:true,items:[{category:'上衣',image}]});
      }else{
        const angle=id===side?'side':'back';
        assert.deepEqual(payload,{preset:'turn',angle,ticket:tickets[angle],front:image});
        const front=jobs.get(parent);
        const derive=purpose=>Buffer.from(hkdfSync('sha256',front.raw,Buffer.from(front.auth.slice(7),'base64url'),
          'wardrobe-v1/public/angle/'+parent+'/'+id+'/'+purpose,32));
        assert.equal(auth,'Bearer '+derive('token').toString('base64url'));
        assert.deepEqual(Buffer.from(raw),derive('image'));
        assert.notEqual(auth,'Bearer '+Buffer.from(raw).toString('base64url'));
      }
      for(const job of jobs.values()){
        assert.notEqual(auth,job.auth);
        assert.notDeepEqual(Buffer.from(raw),job.raw);
      }
      jobs.set(id,{auth,key,raw:Buffer.from(raw),result:null});
      return json({state:'queued'});
    }
    const job=jobs.get(id);
    if(!job)return new Response(null,{status:404});
    assert.equal(auth,job.auth);
    if(opts.method==='DELETE'){jobs.delete(id);return new Response(null,{status:204});}
    if(!job.result)return json({state:'running'});
    const iv=randomBytes(12);
    const cipher=await crypto.subtle.encrypt(cryptoParams(iv,'result',id),job.key,Buffer.from(JSON.stringify(job.result)));
    return new Response(Buffer.concat([iv,Buffer.from(cipher)]),{headers:{'Content-Type':mime}});
  });
  const client=createPublicClient();
  await client.send(parent,{items:[{category:'上衣',image}],onDemand:true});
  jobs.get(parent).result={image,ticket:'demo-ticket',seconds:25};
  const savedRecord=storage.get(store);
  const turn={preset:'turn',angle:'side',front:image,ticket:tickets.side,created:1,
    note:'private',items:[{category:'下身',image}],variant:1,onDemand:true};
  const calls=fetchMock.mock.callCount();
  for(const malformed of [{angle:'front'},{angle:'left'},{ticket:''},{ticket:'a+b'},{ticket:'x'.repeat(2049)},
    {ticket:123},{front:'data:image/png;base64,/9j/2Q=='},{front:'data:image/jpeg;base64,/9j/AAAA'}]){
    await assert.rejects(client.sendAngle(parent,side,{...turn,...malformed}),/^Error: image$/);
  }
  await assert.rejects(client.sendAngle(parent,parent,turn),/^Error: missing$/);
  await assert.rejects(client.sendAngle(parent,'not-an-id',turn),/^Error: missing$/);
  await assert.rejects(client.sendAngle(jobId(),side,turn),/^Error: missing$/);
  assert.equal(fetchMock.mock.callCount(),calls);
  assert.deepEqual(await client.sendAngle(parent,side,turn),{state:'queued'});
  const restored=createPublicClient(parent);
  assert.deepEqual(await restored.readAngle(parent,side),{state:'running'});
  jobs.get(side).result={image,angle:'side',seconds:19};
  assert.deepEqual(await restored.readAngle(parent,side),{state:'done',image,angle:'side',seconds:19,views:{front:image}});
  const next={...turn,angle:'back',ticket:tickets.back};
  failure=429;
  await assert.rejects(restored.sendAngle(parent,back,next),/^Error: limit$/);
  failure=401;
  await assert.rejects(restored.readAngle(parent,side),/^Error: auth$/);
  failure=0;
  await restored.sendAngle(parent,back,next);
  jobs.get(back).result={image,angle:'front',seconds:9};
  await assert.rejects(restored.readAngle(parent,back),/^Error: image$/);
  jobs.get(back).result={error:'coverage'};
  assert.equal((await restored.readAngle(parent,back)).error,'coverage');
  await restored.discardAngle(parent,back);
  await restored.discardAngle(parent,back);
  await assert.rejects(restored.readAngle(parent,back),/^Error: missing$/);
  await restored.discardAngle(parent,side);
  assert.equal(latestPublic(),parent);
  assert.equal(storage.get(store),savedRecord);
  assert.equal(storage.size,1);
  assert.equal((await restored.read()).ticket,'demo-ticket');
  await restored.discard();
  assert.equal(latestPublic(),'');
  await assert.rejects(restored.readAngle(parent,side),/^Error: missing$/);
});
