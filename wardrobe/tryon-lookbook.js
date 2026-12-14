// The JPEG and its hit regions share the same 3:4 coordinate space. No
// network requests, remote product photos or image generation are needed.
import { SHOWCASES } from './recommend.js';
import { productImage } from './gallery-data.js';
import { showPiece } from './tryon-piece.js';

const W=1620,H=2160;
const ink='#251f1a',wine='#753847';
const face='Arial, "PingFang TC", "Microsoft JhengHei", sans-serif';
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
const smooth=x=>{x=clamp(x,0,1);return x*x*(3-2*x);};
const frame={x:142,y:102,w:1336,h:2004};
function paper(ctx){
  const bg=ctx.createLinearGradient(0,0,0,H);
  bg.addColorStop(0,'#fbf8f0'); bg.addColorStop(.72,'#f6f1e7'); bg.addColorStop(1,'#e9e1d4');
  ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);
  ctx.save();ctx.translate(W/2,2040);ctx.scale(1,.11);
  const shade=ctx.createRadialGradient(0,0,0,0,0,495);
  shade.addColorStop(0,'#4a382760');shade.addColorStop(1,'#49372300');
  ctx.fillStyle=shade;ctx.fillRect(-495,-495,990,990);ctx.restore();
}

// Studio greys are sampled on either side of the subject. Preserve garment
// colours and internal details, including greys inside the silhouette.
function portrait(ctx,img){
  const temp=document.createElement('canvas');
  const {x,y,w,h}=frame;
  temp.width=w;temp.height=h;
  const photo=temp.getContext('2d',{willReadFrequently:true});
  photo.drawImage(img,0,0,w,h);
  const pixels=photo.getImageData(0,0,w,h),d=pixels.data;
  let match=0;
  for(let row=0;row<100;row++){
    for(const at of [.11,.89]){
      const i=4*(Math.floor(h*row/100)*w+Math.floor(w*at));
      if(d[i]>110&&d[i]<232&&Math.abs(d[i]-d[i+1])<9&&d[i+2]-d[i]>6&&d[i+2]-d[i]<28)match++;
    }
  }
  const studio=match>170;
  const limits=[];
  for(let row=0;row<h;row++){
    const start=row*w*4;
    const l=start+4*Math.floor(w*.18),r=start+4*Math.floor(w*.82);
    let left=w,right=0,run=0;
    for(let col=0;col<w;col++){
      const p=start+4*col,t=col/w;
      const side=Math.min(t,1-t);
      if(side<.16){d[p+3]=0;continue;}
      if(!studio){
        d[p+3]=Math.round(255*smooth((side-.19)/.105)*smooth((row/h-.04)/.04)*smooth((1-row/h)/.028));
        continue;
      }
      const bg=d[l]+(d[r]-d[l])*clamp((t-.18)/.64,0,1);
      const red=d[p],green=d[p+1],blue=d[p+2];
      // The reverse view can be several stops bluer than the front.
      // Treat the full range of sampled blue-grey backdrops as neutral.
      const chroma=Math.max(10-(blue-red),blue-red-28,-4-(green-red),green-red-12);
      const floor=smooth((row/h-.78)/.08);
      const a=smooth(Math.max((chroma-1-floor)/6,(Math.abs(red-bg)-20-floor*12)/17));
      d[p+3]=Math.round(255*a*smooth((side-.16)/.07));
      if(a>.72){
        if(++run>=6){left=Math.min(left,col-5);right=col;}
      }else run=0;
    }
    if(studio&&right>left){
      limits[row]=[left/w,right/w];
      for(let i=0;i<left-6;i++)d[start+i*4+3]=0;
      for(let i=right+7;i<w;i++)d[start+i*4+3]=0;
      // Keep interior highlights and folds intact. The empty space between
      // the legs remains transparent.
      if(row>h*.085&&row<h*.56){
        for(let col=left+6;col<right-6;col++){
          const p=start+col*4;
          if(col>w*.414&&col<w*.586)d[p+3]=255;
        }
      }
    }else if(studio)for(let i=0;i<w;i++)d[start+i*4+3]=0;
  }
  photo.putImageData(pixels,0,0);
  ctx.drawImage(temp,x,y);temp.width=temp.height=1;
  return limits;
}

const positions={
  hat:     [-1,.452,.113,.21,.086],
  glasses: [-1,.457,.162,.17,.055],
  earring: [ 1,.558,.175,.13,.061],
  neck:    [ 1,.523,.227,.14,.060],
  top:     [ 1,.518,.303,.16,.175],
  outer:   [-1,.375,.353,.113,.258],
  dress:   [ 1,.56,.410,.25,.372],
  wrist:   [ 1,.65,.506,.09,.078],
  bottom:  [ 1,.566,.508,.316,.182],
  bag:     [-1,.365,.626,.123,.153],
  shoes:   [ 1,.555,.934,.252,.112]
};
function kind(row){
  const c=row.category,n=row.name+' '+(row.model||'');
  if(c==='配件'){
    if(/帽|cap|hat|beanie/i.test(n))return 'hat';
    if(/眼鏡|墨鏡|glasses|sunnies/i.test(n))return 'glasses';
    if(/耳|earring/i.test(n))return 'earring';
    if(/錶|手環|手鍊|watch|bracelet/i.test(n))return 'wrist';
    return 'neck';
  }
  return ({'上衣':'top','下身':'bottom','外套':'outer','洋裝':'dress','鞋履':'shoes','包款':'bag'})[c]||'neck';
}
function edgeAt(limits,t,side){
  const values=[];
  for(let i=-14;i<=14;i++){
    const row=limits[Math.round(frame.h*t)+i];
    if(row)values.push(row[side===1?1:0]);
  }
  return values.sort((a,b)=>a-b)[Math.floor(values.length/2)];
}
export function layout(items,angle='front',limits=[]){
  const slots=items.slice(0,8).map(item=>{
    const k=kind(item);
    let [side,x,y,w,h]=positions[k];
    if(k==='bag'&&angle==='back'){x=.65;side=1;}
    if(k==='shoes'&&angle==='side')x=.477;
    const obscured=angle!=='front'&&k==='top'&&items.some(i=>i.category==='外套')||
      angle==='back'&&['glasses','neck','earring'].includes(k);
    if(obscured)y=k==='top'?.26:y;
    if(angle==='side'){
      x=({hat:.426,glasses:.409,earring:.495,top:.442,outer:.556,dress:.487,
        wrist:.493,bottom:.565,bag:.389,neck:.427})[k]??x;
      if(k==='top')side=-1;
      if(k==='outer')side=1;
    }
    if(k==='bag'||k==='outer'||k==='shoes'){
      const edge=edgeAt(limits,y,side);
      if(edge>.245&&edge<.755)x=edge-side*(k==='shoes'?.044:.039);
    }
    if(k==='shoes'){w=.28;h=.113;}
    const cx=frame.x+frame.w*x,cy=frame.y+frame.h*y;
    const hotX=['shoes','bottom','dress'].includes(k)?W/2:cx;
    const hit=[hotX-w*frame.w/2,cy-h*frame.h/2,w*frame.w,h*frame.h];
    const long=/長褲|寬褲|牛仔褲|西裝褲|長裙|九分|中長|及踝|長洋裝|落地|trouser|jeans|midi|maxi/i.test(item.name);
    const extra=[];
    if(long&&(k==='dress'||k==='bottom'))extra.push([W*.406,H*.58,W*.19,H*.28]);
    if(k==='outer'&&angle!=='side')extra.push([W*.568,H*.25,W*.094,H*.225]);
    return {item,kind:k,side,cx,cy,hit,extra,obscured};
  });
  for(const side of [-1,1]){
    const crowded=slots.filter(a=>a.side===side);
    if(crowded.length>4)crowded.sort((a,b)=>Math.abs(a.cx-W/2)-Math.abs(b.cx-W/2))
      .slice(0,crowded.length-4).forEach(a=>a.side=-side);
  }
  for(const side of [-1,1]){
    const column=slots.filter(a=>a.side===side).sort((a,b)=>a.cy-b.cy);
    let y=310;
    for(const slot of column){
      slot.y=Math.max(y,clamp(slot.cy-53,310,1854));
      y=slot.y+272;
    }
    y=1854;
    for(const slot of column.reverse()){
      slot.y=Math.min(y,slot.y);y=slot.y-272;
      slot.label=[side===-1?28:1124,slot.y-42,468,241];
    }
  }
  return slots;
}
function fit(ctx,text,max,px,weight=500,min=32){
  let size=px;
  do{ctx.font=weight+' '+size+'px '+face;size--;}while(ctx.measureText(text).width>max&&size>=min);
  return ctx.measureText(text).width;
}
function title(ctx,items){
  const example=items.every(i=>i.similar)&&SHOWCASES.find(look=>look.items.length===items.length&&
    look.items.every(i=>items.some(row=>row.image===productImage(i.image))));
  const label=example?.title||'穿搭圖鑑';
  ctx.fillStyle=ink;
  ctx.font='bold 80px "Times New Roman",serif';
  const a=ctx.measureText('LOOKBOOK').width, b=fit(ctx,label,780,64,600);
  const start=(W-a-b-129)/2;
  ctx.fillText(label,start+a+129,144);
  ctx.font='bold 80px "Times New Roman",serif';ctx.fillText('LOOKBOOK',start,144);
  ctx.fillRect(start+a+24,115,78,4);
  ctx.textAlign='center';ctx.fillStyle='#725b4c';
  ctx.font='500 34px '+face;
  ctx.fillText('OUTFIT DETAILS     /     '+String(items.length).padStart(2,'0')+' 件單品'+(items.some(i=>i.price)?'     ·     '+(items.some(i=>i.similar)?'相近款':'')+'參考價 NT$':''),W/2,208);
  ctx.textAlign='left';
}
function label(ctx,slot){
  const {item,side,cx,cy,y}=slot;
  const x=side<0?65:1152;
  const brand=item.brand||item.category;
  const width=fit(ctx,brand,402,47,700,30);
  ctx.fillStyle=ink;ctx.fillText(brand,x,y+32,402);
  const start=side<0?x+Math.min(402,width)+16:x-21;
  const elbow=side<0?Math.max(start+8,Math.min(531,cx-48)):Math.min(start-8,Math.max(1089,cx+48));
  if(!slot.obscured){
    ctx.beginPath();ctx.moveTo(start,y+16);ctx.lineTo(elbow,y+16);ctx.lineTo(cx,cy);
    ctx.lineWidth=3;ctx.strokeStyle='#423932c9';ctx.stroke();
    ctx.beginPath();ctx.arc(cx,cy,8,0,Math.PI*2);ctx.fillStyle=ink;ctx.fill();
    ctx.lineWidth=2;ctx.strokeStyle='#faf5e8';ctx.stroke();
  }
  const name=(item.name||item.category)+(slot.obscured?'（正面）':'');
  ctx.fillStyle=ink;
  fit(ctx,name,402,41,500,32);
  let line='',dy=89;
  for(const ch of Array.from(name)){
    if(ctx.measureText(line+ch).width>402&&line){
      if(dy>89){line=line.slice(0,-1)+'…';break;}
      ctx.fillText(line,x,y+dy,402);line='';dy+=47;
    }
    line+=ch;
  }
  ctx.fillText(line,x,y+dy,402);
  if(item.price){
    ctx.fillStyle=wine;fit(ctx,item.price,402,42,600);
    ctx.fillText(item.price,x,y+dy+53,402);
  }
}
export async function createLookbook(source,items,angle){
  if(!items.length)throw Error('items');
  const img=new Image();img.src=source;await img.decode();
  const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;
  const ctx=canvas.getContext('2d',{alpha:false});
  paper(ctx);
  const limits=portrait(ctx,img);
  title(ctx,items);
  const slots=layout(items,angle,limits);
  for(const slot of slots)label(ctx,slot);
  const jpg=canvas.toDataURL('image/jpeg',.955);
  canvas.width=canvas.height=1;
  if(!jpg.startsWith('data:image/jpeg;base64,'))throw Error('image');
  return {jpg,slots};
}
export function attachLookbook(stage,image,board){
  const page=document.createElement('div');
  page.className='wear-board';
  page.append(image);
  const add=(slot,key,rect)=>{
    const [x,y,w,h]=rect,btn=document.createElement('button');
    btn.type='button';btn.className='board-target';
    btn.dataset[key]=slot.item.category;
    btn.setAttribute('aria-label','查看'+[slot.item.brand,slot.item.name].filter(Boolean).join(' '));
    btn.setAttribute('aria-haspopup','dialog');
    if(key!=='label')btn.tabIndex=-1;
    Object.assign(btn.style,{left:x/W*100+'%',top:y/H*100+'%',width:w/W*100+'%',height:h/H*100+'%'});
    btn.onclick=()=>showPiece(slot.item,stage.closest('dialog'));
    page.append(btn);
  };
  for(const slot of board.slots)add(slot,'label',slot.label);
  // Accessories get priority over larger overlapping clothing targets.
  for(const slot of [...board.slots].sort((a,b)=>b.hit[2]*b.hit[3]-a.hit[2]*a.hit[3])){
    if(slot.obscured)continue;
    add(slot,'piece',slot.hit);
    for(const rect of slot.extra)add(slot,'detail',rect);
  }
  stage.replaceChildren(page);
}
