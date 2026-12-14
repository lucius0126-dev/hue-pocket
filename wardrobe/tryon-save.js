const prefix='data:image/jpeg;base64,';

export function jpegFile(dataURL,angle='front',book=false){
  if(typeof dataURL!=='string'||!dataURL.startsWith(prefix))throw Error('image');
  const binary=atob(dataURL.slice(prefix.length));
  const bytes=Uint8Array.from(binary,c=>c.charCodeAt(0));
  if(bytes[0]!==255||bytes[1]!==216||bytes[2]!==255)throw Error('image');
  const suffix=angle==='side'||angle==='back'?'-'+angle:'';
  return new File([bytes],(book?'wardrobe-lookbook':'wardrobe-tryon')+suffix+'.jpg',{type:'image/jpeg'});
}

export function canSharePhoto(nav,file){
  try{return typeof nav.share==='function'&&nav.canShare?.({files:[file]})===true;}
  catch{return false;}
}

// A file-only share puts a real JPEG in the system sheet. Keep the call in
// the tap handler so that WebKit still has the original user activation.
export function setupPhotoSave({image,button,hint,download,angle,book=false}){
  const file=jpegFile(image.src,angle,book);
  const label=book?'圖鑑':'試穿照';
  download.textContent='下載'+label;
  const apple=/iPad|iPhone|iPod/.test(navigator.userAgent)||
    (navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  const touch=apple||/Android/.test(navigator.userAgent)||matchMedia('(pointer: coarse)').matches;
  const url=URL.createObjectURL(file);
  const dispose=()=>URL.revokeObjectURL(url);
  download.href=url;download.download=file.name;
  if(!touch){
    button.hidden=true;
    download.hidden=false;
    hint.textContent=book?'圖鑑為 AI 試穿示意。':'AI 試穿示意圖最多保留 15 分鐘。';
    return dispose;
  }
  function manual(){
    image.src=url;
    image.classList.add('wear-manual-save');
    hint.textContent=apple?'請長按試穿照，選擇「儲存影像」或「加入照片」。':'請長按試穿照，選擇儲存圖片。';
    button.hidden=true;
    download.hidden=false;
    download.textContent='下載 JPG 檔案';
    download.classList.remove('wear-go');
  }
  if(!canSharePhoto(navigator,file)){
    manual();
    return dispose;
  }
  button.textContent=apple?'儲存到相簿':'分享或儲存'+label;
  hint.textContent=(apple?'在分享選單點「儲存影像」。':'請在分享選單中選擇儲存方式。')+(book?'':'試穿照最多保留 15 分鐘。');
  button.onclick=async()=>{
    if(button.disabled)return;
    button.disabled=true;
    try{
      await navigator.share({files:[file]});
    }catch(err){
      if(err?.name!=='AbortError'&&image.isConnected)manual();
    }finally{button.disabled=false;}
  };
  return dispose;
}
