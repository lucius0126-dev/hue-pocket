import assert from 'node:assert/strict';
import test from 'node:test';
import {randomBytes,createHash} from 'node:crypto';
import {completedResult,pendingResult} from '../wardrobe/tryon-result.js';
import {connect,jobId} from '../wardrobe/tryon-transport.js';

// Test markers exercise each possible base64 padding length.
const jpeg=(...data)=>'data:image/jpeg;base64,'+Buffer.from([255,216,255,224,...data,255,217]).toString('base64');
const image=jpeg(),side=jpeg(1),back=jpeg(2,3);

test('only the authenticated front and available JPEG angles are exposed',()=>{
  const views={front:side,side,back,other:'https://example.com/other.jpg'};
  assert.deepEqual(completedResult({image,views,seconds:101}),
    {state:'done',seconds:101,image,views:{front:image,side,back}});
  assert.deepEqual(completedResult({image,views:{back}}).views,{front:image,back});
  assert.deepEqual(completedResult({image}).views,{front:image});
  assert.deepEqual(completedResult({error:'pose'}),{state:'done',error:'pose'});
});

test('bad optional photos are skipped independently and unsafe front images are rejected',()=>{
  for(const invalid of [null,[],[image],'https://example.com/a.jpg','data:image/png;base64,/9j/2Q==',
    'data:image/jpeg;base64,YWJjZA==','data:image/jpeg;base64,/9j/AAAA',image+'=',image+'?x']){
    assert.deepEqual(completedResult({image,views:{side:invalid,back}}).views,{front:image,back});
    assert.deepEqual(completedResult({image,views:{side,back:invalid}}).views,{front:image,side});
    assert.throws(()=>completedResult({image:invalid,views:{side,back}}),/^Error: image$/);
  }
});

test('plain status responses cannot bypass the encrypted image path',()=>{
  for(const state of ['queued','running']){
    assert.deepEqual(pendingResult({state,image,views:{side,back}}),{state});
  }
  assert.throws(()=>pendingResult({state:'done',image}),/^Error: network$/);
});

test('paired client authenticates all three photos as one job',async t=>{
  const secret=randomBytes(32).toString('base64url');
  const client=await connect(secret);
  const key=await crypto.subtle.importKey('raw',createHash('sha256').update('wardrobe/images/'+secret).digest(),'AES-GCM',false,['encrypt']);
  const id=jobId(),iv=randomBytes(12);
  const cipher=await crypto.subtle.encrypt({
    name:'AES-GCM',iv,additionalData:Buffer.from('wardrobe-v1/result/'+id)
  },key,Buffer.from(JSON.stringify({image,views:{side,back},seconds:103})));
  const body=Buffer.concat([iv,Buffer.from(cipher)]);
  let plain=false;
  t.mock.method(globalThis,'fetch',async()=>plain?Response.json({state:'done',image}):
    new Response(body,{headers:{'content-type':'application/octet-stream'}}));
  assert.deepEqual(await client.read(id),{state:'done',seconds:103,image,views:{front:image,side,back}});
  await assert.rejects(client.read(jobId()),{name:'OperationError'});
  plain=true;
  await assert.rejects(client.read(id),/^Error: network$/);
});
