// No storage or network access here. The platform authenticator supplies key
// material locally, while AES-GCM verifies the sealed pairing on each unlock.
const prefix='wpk1.';
const rawPattern=/^[A-Za-z0-9_-]{43}$/;
const random=n=>crypto.getRandomValues(new Uint8Array(n));
const utf8=s=>new TextEncoder().encode(s);
const encode=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
const decode=(s,size)=>{
  if(!s || s.length>1364 || !/^[A-Za-z0-9_-]+$/.test(s))throw Error('unlock');
  const b=Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
  if(encode(b)!==s || b.length>1023 || (size && b.length!==size))throw Error('unlock');
  return b;
};

export function supported(){
  return !!(globalThis.isSecureContext && globalThis.crypto?.subtle && globalThis.PublicKeyCredential &&
    globalThis.navigator?.credentials?.create && navigator.credentials.get);
}
export function isLocked(value){return typeof value==='string' && value.startsWith(prefix);}

function failure(err){
  if(['NotAllowedError','AbortError'].includes(err?.name))return Error('cancelled');
  if(err?.message==='unavailable' || err?.name==='NotSupportedError')return Error('unavailable');
  return Error('unlock');
}
function check(credential,id){
  if(!credential || credential.type!=='public-key' || credential.authenticatorAttachment==='cross-platform' ||
    !credential.rawId?.byteLength || credential.rawId.byteLength>1023 || (id && encode(credential.rawId)!==id))throw Error('unlock');
  const auth=credential.response?.authenticatorData || credential.response?.getAuthenticatorData?.();
  if(auth && !(new Uint8Array(auth)[32]&4))throw Error('unlock');
  return credential.getClientExtensionResults()?.prf;
}
const extensions=salt=>({prf:{eval:{first:salt}}});
async function evaluate(id,salt){
  const credential=await navigator.credentials.get({publicKey:{
    challenge:random(32), rpId:location.hostname, userVerification:'required',
    allowCredentials:[{type:'public-key',id:decode(id),transports:['internal']}],
    extensions:extensions(salt),timeout:60000
  }});
  return check(credential,id)?.results?.first;
}
async function importKey(bytes){
  if(bytes?.byteLength!==32)throw Error('unavailable');
  return crypto.subtle.importKey('raw',bytes,'AES-GCM',false,['encrypt','decrypt']);
}
const params=(header,iv)=>({
  name:'AES-GCM',iv,tagLength:128,
  additionalData:utf8('wardrobe/tryon/pairing/v1\n'+location.origin+'\n'+header)
});

export async function sealPairing(rawKey){
  if(!supported())throw Error('unavailable');
  if(typeof rawKey!=='string'||!rawPattern.test(rawKey))throw Error('unlock');
  try{
    const salt=random(32),iv=random(12);
    const credential=await navigator.credentials.create({publicKey:{
      challenge:random(32),rp:{id:location.hostname,name:'隨身衣櫥'},
      user:{id:random(32),name:'隨身衣櫥',displayName:'私人試穿配對'},
      pubKeyCredParams:[{type:'public-key',alg:-7},{type:'public-key',alg:-257}],
      authenticatorSelection:{authenticatorAttachment:'platform',residentKey:'required',requireResidentKey:true,userVerification:'required'},
      attestation:'none',timeout:60000,extensions:extensions(salt)
    }});
    const prf=check(credential);
    if(!prf || prf.enabled===false)throw Error('unavailable');
    const id=encode(credential.rawId);
    // Some authenticators only evaluate the PRF during an assertion.
    const key=await importKey(prf.results?.first ?? await evaluate(id,salt));
    const header=prefix+id+'.'+encode(salt)+'.'+encode(iv);
    const ciphertext=await crypto.subtle.encrypt(params(header,iv),key,utf8(rawKey));
    return header+'.'+encode(ciphertext);
  }catch(err){throw failure(err);}
}

export async function unlockPairing(sealed){
  if(!supported())throw Error('unavailable');
  try{
    if(!isLocked(sealed)||sealed.length>1600)throw Error('unlock');
    const fields=sealed.split('.');
    if(fields.length!==5)throw Error('unlock');
    const [,id,salt,iv,ciphertext]=fields;
    const nonce=decode(iv,12),body=decode(ciphertext,43+16);
    const key=await importKey(await evaluate(id,decode(salt,32)));
    const plain=await crypto.subtle.decrypt(params(fields.slice(0,4).join('.'),nonce),key,body);
    const raw=new TextDecoder().decode(plain);
    if(!rawPattern.test(raw))throw Error('unlock');
    return raw;
  }catch(err){throw failure(err);}
}
