// Only status messages may arrive as plain JSON. All images belong to the
// authenticated result of the same job, including when reopening a recent one.
export function pendingResult(body){
  if(!['queued','running'].includes(body?.state))throw Error('network');
  return {state:body.state};
}

const prefix='data:image/jpeg;base64,';
function isJpeg(value){
  if(typeof value!=='string'||!value.startsWith(prefix+'/9j/'))return false;
  const data=value.slice(prefix.length);
  if(data.length<8||data.length%4||!/^[A-Za-z0-9+/]+={0,2}$/.test(data))return false;
  // Verify the JPEG end marker without decoding three full images on mobile.
  return atob(data.slice(-8)).endsWith('\xff\xd9');
}

export function completedResult(result){
  if(!result||typeof result!=='object')throw Error('image');
  const {image,views,...metadata}=result;
  if(result.error)return {...metadata,state:'done'};
  if(!isJpeg(image))throw Error('image');
  // The front remains in the legacy image field on the wire, never sent twice.
  const photos={front:image};
  for(const angle of ['side','back']){
    if(isJpeg(views?.[angle]))photos[angle]=views[angle];
  }
  return {...metadata,image,views:photos,state:'done'};
}
