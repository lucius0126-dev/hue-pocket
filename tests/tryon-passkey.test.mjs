import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, randomBytes } from 'node:crypto';
import { supported, isLocked, sealPairing, unlockPairing } from '../wardrobe/tryon-passkey.js';

// In-memory double for the PRF extension. This file never uses real credentials.
function platform(t,{createResult=true,prf=true}={}){
  const secret=randomBytes(32),id=randomBytes(24);
  const calls=[];
  const location={hostname:'wardrobe.invalid',origin:'https://wardrobe.invalid'};
  function credential(publicKey,registration){
    calls.push(publicKey);
    const salt=publicKey.extensions.prf.eval.first;
    const output=createHmac('sha256',secret).update(salt).digest();
    const results={first:output};
    return {
      type:'public-key',rawId:id,authenticatorAttachment:'platform',
      getClientExtensionResults:()=>({prf:!prf ? {enabled:false} :
        registration ? {enabled:true,...(createResult?{results}:{})} : {results}})
    };
  }
  const credentials={
    create:async o=>credential(o.publicKey,true),
    get:async o=>credential(o.publicKey,false)
  };
  for(const [key,value] of Object.entries({
    navigator:{credentials},location,isSecureContext:true,PublicKeyCredential:class {}
  })){
    const original=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true});
    t.after(()=>original?Object.defineProperty(globalThis,key,original):delete globalThis[key]);
  }
  return {calls,credentials,location};
}

const raw=()=>randomBytes(32).toString('base64url');
test('platform PRF wraps a pairing and binds it to the exact origin and credential',async t=>{
  const {calls,location}=platform(t);
  const pairing=raw(),locked=await sealPairing(pairing);
  assert.ok(supported() && isLocked(locked) && !isLocked(pairing));
  assert.ok(!locked.includes(pairing));
  assert.ok(await unlockPairing(locked)===pairing);
  const [registration,assertion]=calls;
  assert.equal(registration.rp.id,location.hostname);
  assert.equal(registration.authenticatorSelection.userVerification,'required');
  assert.equal(registration.authenticatorSelection.residentKey,'required');
  assert.equal(registration.authenticatorSelection.authenticatorAttachment,'platform');
  assert.equal(registration.attestation,'none');
  assert.equal(assertion.rpId,location.hostname);
  assert.equal(assertion.userVerification,'required');
  assert.deepEqual(assertion.allowCredentials[0].transports,['internal']);
  assert.notDeepEqual(registration.challenge,assertion.challenge);
  const next=await sealPairing(pairing);
  assert.notDeepEqual(registration.user.id,calls[2].user.id);
  assert.notDeepEqual(registration.extensions.prf.eval.first,calls[2].extensions.prf.eval.first);
  assert.notEqual(locked.split('.')[3],next.split('.')[3]);
  for(const index of [1,2,3,4]){
    const parts=locked.split('.');
    parts[index]=(parts[index][0]==='A'?'B':'A')+parts[index].slice(1);
    await assert.rejects(unlockPairing(parts.join('.')),/^Error: unlock$/);
  }
  location.origin+=':8080';
  await assert.rejects(unlockPairing(locked),/^Error: unlock$/);
  await assert.rejects(unlockPairing(pairing),/^Error: unlock$/);
});

test('authenticator can defer PRF evaluation until an assertion',async t=>{
  const {calls}=platform(t,{createResult:false});
  const pairing=raw(),locked=await sealPairing(pairing);
  assert.equal(calls.length,2);
  assert.ok(await unlockPairing(locked)===pairing);
});

test('no plaintext fallback on missing PRF, cancellation or assertion failure', async t=>{
  const {credentials}=platform(t);
  const locked=await sealPairing(raw());
  credentials.get=async()=>{throw new DOMException('','NotAllowedError');};
  await assert.rejects(unlockPairing(locked),/^Error: cancelled$/);
  credentials.get=async()=>{throw new DOMException('','SecurityError');};
  await assert.rejects(unlockPairing(locked),/^Error: unlock$/);
  credentials.create=async()=>{throw new DOMException('','AbortError');};
  await assert.rejects(sealPairing(raw()),/^Error: cancelled$/);
  credentials.create=async()=>{throw new DOMException('','NotSupportedError');};
  await assert.rejects(sealPairing(raw()),/^Error: unavailable$/);
});
test('disabled PRF is rejected',async t=>{
  platform(t,{prf:false});
  await assert.rejects(sealPairing(raw()),/^Error: unavailable$/);
});
