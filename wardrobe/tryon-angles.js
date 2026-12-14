// The front is the stable result. Secondary jobs only need their random IDs
// for reloads. Images and the short-lived signed reference stay out of storage.
const angles=['side','back'];
const prefix='wardrobe.tryon.angles.v1.';
const valid=id=>typeof id==='string' && /^[a-f0-9]{32}$/.test(id);
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
// A dialog can close and reopen while the server is still accepting its POST.
// Share only the outstanding submissions within this page, never polling tasks.
const posting=new Map();

export function angleJobs({id,result,client,newId,active,wait=delay}){
  const key=prefix+(client.sendAngle?'public.':'paired.')+id;
  const {ticket,expiresAt}=result;
  const validTicket=typeof ticket==='string' && /^[A-Za-z0-9_-]{1,2048}$/.test(ticket)
    && Number.isSafeInteger(expiresAt);
  const validNow=()=>validTicket && expiresAt>Date.now();
  const record={};
  const pending=new Map();
  let deleting=false;
  function restore(){
    try{
      const value=JSON.parse(localStorage.getItem(key));
      if(!value||value.expiresAt!==expiresAt)return;
      for(const angle of angles){
        if(valid(value[angle]) && value[angle]!==id)record[angle]=value[angle];
      }
    }catch{}
  }
  function save(){
    try{
      if(Object.keys(record).length)localStorage.setItem(key,JSON.stringify({...record,expiresAt}));
      else localStorage.removeItem(key);
    }catch{} // Current view still works if storage is unavailable.
  }
  if(validTicket){
    restore();
    // Remove orphaned job pointers left by a previous tab or expired outfit.
    try{
      for(let i=localStorage.length-1;i>=0;i--){
        const k=localStorage.key(i);
        if(k===key || !k?.startsWith(prefix))continue;
        try{if(!(JSON.parse(localStorage.getItem(k))?.expiresAt>Date.now()))localStorage.removeItem(k);}catch{}
      }
    }catch{}
  }
  const check=()=>{if(!active()||deleting)throw Error('closed');};
  function forget(angle,child){
    if(record[angle]===child){
      delete record[angle];
      save();
    }
  }
  async function discard(child){
    try{
      if(client.discardAngle)await client.discardAngle(id,child);
      else await client.discard(child);
    }catch(e){if(e.message!=='missing')throw e;}
  }
  async function request(angle){
    if(!validNow())throw Error('expired');
    const status=await client.status();
    check();
    if(!status.online)throw Error('offline');
    if(status.busy)throw Error('busy');
    if(!validNow())throw Error('expired');
    const child=newId();
    const payload={preset:'turn',angle,ticket,front:result.image};
    record[angle]=child;
    save();
    const uploadKey=key+'.'+child;
    try{
      const post=client.sendAngle?client.sendAngle(id,child,payload):client.send(child,payload);
      posting.set(uploadKey,post);
      await post;
    }catch(e){
      // A dropped connection can mean the POST arrived but its reply did
      // not. Keep that ID to recover the request, never replay it blindly.
      if(['busy','limit','large','offline','auth','missing','image','expired'].includes(e.message))forget(angle,child);
      throw e;
    }finally{posting.delete(uploadKey);}
    return child;
  }
  async function load(angle,allowSubmit){
    check();
    let child=record[angle];
    if(!child&&!allowSubmit)return;
    if(!child)child=await request(angle);
    else {
      const post=posting.get(key+'.'+child);
      if(post)await Promise.allSettled([post]);
    }
    let retries=0;
    const started=Date.now();
    for(;;){
      check();
      try{
        const reply=await (client.readAngle?client.readAngle(id,child):client.read(child));
        check();
        if(reply.error){
          forget(angle,child);
          throw Error(reply.error);
        }
        if(reply.state==='done'){
          if(reply.angle!==angle||!reply.image||reply.image===result.image)throw Error('image');
          return reply.image;
        }
        retries=0;
      }catch(e){
        if(['missing','auth','image','expired'].includes(e.message))forget(angle,child);
        if(e.message!=='network'&&!(e instanceof TypeError))throw e;
        if(++retries>=4)throw Error('network');
      }
      const elapsed=Date.now()-started;
      await wait(retries?3600:elapsed>=13000 && elapsed<30000?750:1600);
    }
  }
  function get(angle,allowSubmit=false){
    if(!angles.includes(angle))throw Error('image');
    if(pending.has(angle))return pending.get(angle);
    if(allowSubmit && pending.size)return Promise.reject(Error('busy'));
    const task=load(angle,allowSubmit).finally(()=>pending.delete(angle));
    pending.set(angle,task);
    return task;
  }
  async function remove(){
    deleting=true;
    try{
      // DELETE arriving before POST could return "missing" and leave an
      // orphan. Even a rejected upload may have reached the server.
      const uploads=angles.map(angle=>posting.get(key+'.'+record[angle])).filter(Boolean);
      if(uploads.length)await Promise.allSettled(uploads);
      // The parent contains the credentials for any public child jobs.
      // Retain it until every associated result has been discarded.
      await Promise.all(angles.map(async angle=>{
        const child=record[angle];
        if(child){await discard(child);forget(angle,child);}
      }));
      await client.discard(id);
    }catch(e){deleting=false;throw e;}
    save();
  }
  return {get,remove,validNow,validTicket,known:angle=>!!record[angle]};
}
