import assert from 'node:assert/strict';
import test from 'node:test';
import {angleJobs} from '../wardrobe/tryon-angles.js';

const parent='f'.repeat(32);
const front='data:image/jpeg;base64,/9j/2Q==';
const result={image:front,ticket:'signed-reference_123',expiresAt:1_800_000_900_000};
const done=angle=>({state:'done',angle,image:angle+'-photo'});
const fail=message=>{throw Error(message);};

// Separate browser stores, with no network, pairing, images or real timers.
function device(t){
  const previous=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  const store=new Map();
  const storage={
    get length(){return store.size;},
    key:index=>[...store.keys()][index],
    getItem:key=>store.get(key)??null,
    setItem:(key,value)=>store.set(key,value),
    removeItem:key=>store.delete(key)
  };
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:storage});
  t.after(()=>{
    if(previous)Object.defineProperty(globalThis,'localStorage',previous);
    else delete globalThis.localStorage;
  });
  t.mock.method(Date,'now',()=>result.expiresAt-900000);
  return {store,storage};
}

function harness(isPublic=true){
  const sent=[],reads=[],deletes=[],delays=[];
  const newId=()=>String(sent.length+1).padStart(32,'0');
  const send=async (child,payload)=>{sent.push({child,payload});};
  const read=async child=>{
    reads.push(child);
    return done(sent.find(x=>x.child===child).payload.angle);
  };
  const discard=async child=>{deletes.push(child);};
  const client={status:async()=>({online:true,busy:false}),discard};
  if(isPublic){
    const linked=fn=>(id,...args)=>{assert.equal(id,parent);return fn(...args);};
    Object.assign(client,{sendAngle:linked(send),readAngle:linked(read),discardAngle:linked(discard)});
  }else Object.assign(client,{send,read});
  const open=options=>angleJobs({id:parent,result,client,newId,active:()=>true,
    wait:async ms=>{delays.push(ms);},...options});
  return {client,open,sent,reads,deletes,delays};
}

for(const isPublic of [true,false]){
  test((isPublic?'public':'paired')+' views submit only on a click, share pending jobs, and reuse stored IDs',async t=>{
    const {store}=device(t);
    const {open,sent,reads,deletes}=harness(isPublic);
    const jobs=open();
    assert.equal(await jobs.get('side'),undefined);
    assert.equal(sent.length,0);
    assert.throws(()=>jobs.get('front',true),/image/);
    const side=jobs.get('side',true);
    assert.equal(jobs.get('side',true),side);
    await assert.rejects(jobs.get('back',true),/busy/);
    assert.equal(await side,'side-photo');
    assert.deepEqual(sent[0].payload,{preset:'turn',angle:'side',front,ticket:result.ticket});
    assert.equal(await jobs.get('side',true),'side-photo');
    assert.equal(sent.length,1);
    assert.equal(await jobs.get('back',true),'back-photo');
    assert.equal(store.size,1);
    const [a,b]=sent;
    assert.notEqual(a.child,b.child);
    assert.deepEqual(JSON.parse([...store.values()][0]),{side:a.child,back:b.child,expiresAt:result.expiresAt});
    const reopened=open();
    assert.equal(reopened.known('side'),true);
    assert.deepEqual(await Promise.all(['side','back'].map(key=>reopened.get(key))),['side-photo','back-photo']);
    assert.deepEqual(reads.slice(-2),[a.child,b.child]);
    assert.equal(sent.length,2);
    await reopened.remove();
    assert.deepEqual(deletes,[a.child,b.child,parent]);
    assert.equal(store.size,0);
    await assert.rejects(reopened.get('side',true),/closed/);
  });
}

test('another device, another parent or a private session cannot inherit public job IDs',async t=>{
  const {store}=device(t);
  const guest=harness();
  await guest.open().get('side',true);
  assert.equal(harness(false).open().known('side'),false);
  assert.equal(guest.open({id:'b'.repeat(32)}).known('side'),false);
  const [pointer]=store.entries();
  store.clear();
  assert.equal(await guest.open().get('side'),undefined);
  assert.equal(guest.sent.length,1);
  store.set(...pointer);
  assert.equal(guest.open().known('side'),true);
});

test('stale, malformed or self-referencing pointers cannot trigger recovery',async t=>{
  const {store}=device(t);
  const {open,sent}=harness();
  await open().get('side',true);
  const [key]=store.keys();
  for(const entry of ['{',JSON.stringify({side:sent[0].child,expiresAt:1}),
    JSON.stringify({side:parent,back:'invalid',expiresAt:result.expiresAt})]){
    store.set(key,entry);
    const jobs=open();
    assert.equal(jobs.known('side'),false);
    assert.equal(jobs.known('back'),false);
  }
  assert.equal(sent.length,1);
});

test('legacy, expired, offline, and busy states leave the front untouched without sending',async t=>{
  const {store}=device(t);
  const {open,client,sent}=harness();
  for(const override of [{ticket:undefined},{ticket:'bad token'},{expiresAt:Date.now()}]){
    const jobs=open({result:{...result,...override}});
    assert.equal(jobs.validNow(),false);
    await assert.rejects(jobs.get('back',true),/expired/);
  }
  client.status=async()=>({online:false});
  await assert.rejects(open().get('back',true),/offline/);
  client.status=async()=>({online:true,busy:true});
  await assert.rejects(open().get('back',true),/busy/);
  client.status=async()=>{Date.now.mock.mockImplementation(()=>result.expiresAt);return {online:true};};
  await assert.rejects(open().get('side',true),/expired/);
  assert.equal(sent.length,0);
  assert.equal(store.size,0);
});

test('an ambiguous send can be recovered by reading the same child, without a replay',async t=>{
  device(t);
  const {open,client,sent,reads}=harness();
  const submit=client.sendAngle;
  client.sendAngle=async (...args)=>{await submit(...args);fail('network');};
  await assert.rejects(open().get('side',true),/network/);
  const again=open();
  assert.equal(await again.get('side'),'side-photo');
  assert.deepEqual(reads,[sent[0].child]);
  assert.equal(sent.length,1);
});

test('rejected POSTs and invalid results clear only the affected view',async t=>{
  device(t);
  const {open,client,sent}=harness();
  const jobs=open();
  await jobs.get('back',true);
  const submit=client.sendAngle;
  client.sendAngle=async()=>fail('limit');
  await assert.rejects(jobs.get('side',true),/limit/);
  assert.equal(jobs.known('side'),false);
  client.sendAngle=submit;
  for(const [read,error] of [
    [()=>fail('missing'),/missing/],[()=>({error:'coverage'}),/coverage/],
    [()=>done('back'),/image/],[()=>({...done('side'),image:front}),/image/]
  ]){
    client.readAngle=read;
    await assert.rejects(jobs.get('side',true),error);
    assert.equal(open().known('side'),false);
    assert.equal(open().known('back'),true);
  }
  assert.equal(sent.length,5);
});

test('polling retries transient failures, stops after repeated errors, and permits a fresh read',async t=>{
  device(t);
  const {open,client,sent,delays}=harness(false);
  const read=client.read;
  let attempts=0;
  client.read=async()=>{
    if(++attempts===1)return {state:'running'};
    if(attempts===2)throw new TypeError('network unavailable');
    fail('network');
  };
  await assert.rejects(open().get('side',true),/network/);
  assert.equal(attempts,5);
  assert.deepEqual(delays,[1600,3600,3600,3600]);
  client.read=read;
  assert.equal(await open().get('side'),'side-photo');
  assert.equal(sent.length,1);
});

test('closing before submission cancels it, and closing during a read keeps the pointer',async t=>{
  device(t);
  const {open,client,sent}=harness();
  let visible=true;
  const active=()=>visible;
  const early=open({active}).get('side',true);
  visible=false;
  await assert.rejects(early,/closed/);
  assert.equal(sent.length,0);
  visible=true;
  const read=client.readAngle;
  client.readAngle=async (...args)=>{visible=false;return read(...args);};
  await assert.rejects(open({active}).get('back',true),/closed/);
  assert.equal(open().known('back'),true);
});

for(const isPublic of [true,false]){
  test((isPublic?'public':'paired')+' deletion waits for the POST, including a lost reply',async t=>{
    const {store}=device(t);
    const {open,client,sent,deletes,reads}=harness(isPublic);
    const jobs=open();
    const method=isPublic?'sendAngle':'send';
    const send=client[method];
    let started,finish;
    const posted=new Promise(resolve=>{started=resolve;});
    const held=new Promise(resolve=>{finish=resolve;});
    client[method]=async (...args)=>{
      started();
      await held;
      await send(...args);
      if(!isPublic)fail('network');
    };
    const cancelled=assert.rejects(jobs.get('side',true),isPublic?/closed/:/network/);
    await posted;
    const removing=jobs.remove();
    await Promise.resolve();
    assert.deepEqual(deletes,[]);
    finish();
    await Promise.all([cancelled,removing]);
    assert.deepEqual(deletes,[sent[0].child,parent]);
    assert.deepEqual(reads,[]);
    assert.equal(store.size,0);
  });
}

test('reopening during an upload cannot receive a premature missing response',async t=>{
  device(t);
  const {open,client,sent,reads}=harness();
  let visible=true,started,finish;
  const posted=new Promise(resolve=>{started=resolve;});
  const held=new Promise(resolve=>{finish=resolve;});
  const send=client.sendAngle;
  client.sendAngle=async (...args)=>{started();await held;await send(...args);};
  const closed=assert.rejects(open({active:()=>visible}).get('side',true),/closed/);
  await posted;
  visible=false;
  const resumed=open().get('side');
  await Promise.resolve();
  assert.deepEqual(reads,[]);
  finish();
  await closed;
  assert.equal(await resumed,'side-photo');
  assert.equal(sent.length,1);
  assert.deepEqual(reads,[sent[0].child]);
});

test('removing while polling does not wait for another render or read',async t=>{
  device(t);
  const {open,client,deletes,sent}=harness();
  let started,finish;
  const reading=new Promise(resolve=>{started=resolve;});
  client.readAngle=()=>new Promise(resolve=>{finish=resolve;started();});
  const jobs=open();
  const cancelled=assert.rejects(jobs.get('back',true),/closed/);
  await reading;
  await jobs.remove();
  assert.deepEqual(deletes,[sent[0].child,parent]);
  finish(done('back'));
  await cancelled;
});

test('failed deletion keeps parent credentials available to retry, and missing children are harmless',async t=>{
  const {store}=device(t);
  const {open,client,deletes}=harness();
  const jobs=open();
  await jobs.get('side',true);
  client.discardAngle=async()=>fail('network');
  await assert.rejects(jobs.remove(),/network/);
  assert.equal(open().known('side'),true);
  assert.deepEqual(deletes,[]);
  client.discardAngle=async()=>fail('missing');
  await jobs.remove();
  assert.deepEqual(deletes,[parent]);
  assert.equal(store.size,0);
});

test('a browser that blocks storage can still use and discard the current view',async t=>{
  const {storage}=device(t);
  storage.getItem=storage.setItem=storage.removeItem=()=>fail('blocked');
  const {open,deletes,sent}=harness();
  const jobs=open();
  assert.equal(await jobs.get('side',true),'side-photo');
  assert.equal(jobs.known('side'),true);
  assert.equal(open().known('side'),false);
  await jobs.remove();
  assert.deepEqual(deletes,[sent[0].child,parent]);
});
