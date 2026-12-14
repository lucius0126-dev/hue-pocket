// Studio portrait matting. Keep the analysis separate from the leader-line
// bounds: even a single strand of hair can be narrower than a reliable anchor.
const unit=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{x=unit(x);return x*x*(3-2*x);};

function studio(d,w,h){
  let match=0;
  for(let row=0;row<100;row++){
    for(const at of [.11,.89]){
      const i=4*(Math.floor(h*row/100)*w+Math.floor(w*at));
      if(d[i]>110&&d[i]<232&&Math.abs(d[i]-d[i+1])<9&&d[i+2]-d[i]>6&&d[i+2]-d[i]<28)match++;
    }
  }
  return match>170;
}

// Preliminary confidence from the cool grey sweep. Luminance varies along
// the backdrop and at the floor. No coordinates are assumed to be clothing.
function confidence(d,w,h){
  const mask=new Uint8Array(w*h);
  const left=Math.floor(w*.18),right=w-1-left;
  for(let y=0;y<h;y++){
    const line=y*w,floor=smooth((y/h-.78)/.08);
    let l=0,r=0;
    for(let x=-8;x<=8;x++){
      l+=d[(line+left+x)*4];r+=d[(line+right+x)*4];
    }
    l/=17;r/=17;
    for(let x=0;x<w;x++){
      const p=(line+x)*4,red=d[p],g=d[p+1]-red,b=d[p+2]-red;
      const bg=l+(r-l)*unit((x-left)/(right-left));
      // Reflected floor light is less blue than the standing backdrop.
      // Account for its neutral tint without losing beige shoe highlights.
      const chroma=Math.max(10-b-5*floor,b-28,-4-g-5*floor,g-12);
      const lum=Math.abs(red-bg);
      const a=smooth(Math.max((chroma-1-floor)/(6-3*floor),(lum-17-floor*14)/21));
      mask[line+x]=Math.round(255*a);
    }
  }
  return mask;
}

// Infer local foreground and backdrop colours from both sides of an edge.
// Reproject mixed pixels onto that colour line, removing the old grey tint
// before compositing them over the ivory paper.
function refine(d,mask,w,h,x,y,result){
  const i=y*w+x,p=i*4;
  let sr=0,sg=0,sb=0,sw=0,br=0,bg=0,bb=0,bw=0;
  for(let v=Math.max(0,y-6);v<=Math.min(h-1,y+6);v+=2){
    for(let u=Math.max(0,x-6);u<=Math.min(w-1,x+6);u+=2){
      const j=v*w+u,q=j*4,a=mask[j]/255;
      const weight=1/(5+(u-x)**2+(v-y)**2);
      const f=weight*a*a,b=weight*(1-a)*(1-a);
      sw+=f;sr+=f*d[q];sg+=f*d[q+1];sb+=f*d[q+2];
      bw+=b;br+=b*d[q];bg+=b*d[q+1];bb+=b*d[q+2];
    }
  }
  if(bw<.005)return;
  if(sw<.012){result[p+3]=0;return;}
  br/=bw;bg/=bw;bb/=bw;
  const dr=sr/sw-br,dg=sg/sw-bg,db=sb/sw-bb;
  const distance=dr*dr+dg*dg+db*db;
  const r=d[p]-br,g=d[p+1]-bg,b=d[p+2]-bb;
  // Low-contrast grey denim and hats separate best by their chroma.
  const dot=dr*r+dg*g+db*b+2*(dr-db)*(r-b);
  const norm=distance+2*(dr-db)**2;
  const mix=unit((norm-50)/460);
  const projected=unit(dot/Math.max(1,norm));
  let alpha=projected*mix+(1-mix)*mask[i]/255;
  const support=sw/(sw+bw);
  if(support<.16)alpha*=smooth(support/.16);
  if(support>.8)alpha+=(1-alpha)*smooth((support-.8)/.2);
  alpha=unit((alpha-.04)/.92);
  const unmix=.86*mix*(1-alpha)/Math.max(.24,alpha);
  result[p]=d[p]+unmix*r;
  result[p+1]=d[p+1]+unmix*g;
  result[p+2]=d[p+2]+unmix*b;
  result[p+3]=Math.round(255*alpha);
}

// A grey seam can resemble the backdrop at a single pixel. Only admit
// transparency where the original neighbourhood contains a patch of the
// backdrop. The rolling sum has constant work per pixel, even on phones.
function protectFabric(d,raw,mask,w,h){
  const radius=Math.max(3,Math.round(w*.011));
  const columns=new Uint16Array(w);
  const area=(2*radius+1)**2;
  for(let y=-radius;y<h-radius;y++){
    const add=(y+radius)*w,skip=(y-radius-1)*w;
    for(let x=0;x<w;x++){
      if(mask[add+x]<65)columns[x]++;
      if(skip>=0&&mask[skip+x]<65)columns[x]--;
    }
    if(y<radius)continue;
    let total=0;
    for(let x=0;x<2*radius;x++)total+=columns[x];
    for(let x=radius;x<w-radius;x++){
      total+=columns[x+radius];
      const i=4*(y*w+x);
      if(d[i+3]<255&&total<area*.25){
        const keep=1-smooth((total/area-.12)/.13);
        for(let c=0;c<4;c++)d[i+c]+=keep*(raw[i+c]-d[i+c]);
      }
      total-=columns[x-radius];
    }
  }
}

export function matte(d,w,h){
  const limits=[];
  if(w<64||h<64||!studio(d,w,h)){
    // Retain the existing soft frame for a non-studio photograph.
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const side=Math.min(x/w,1-x/w);
      d[4*(y*w+x)+3]=Math.round(255*smooth((side-.19)/.105)*smooth((y/h-.04)/.04)*smooth((1-y/h)/.028));
    }
    return limits;
  }
  const mask=confidence(d,w,h);
  const raw=d.slice();
  for(let y=0;y<h;y++){
    const row=y*w;
    let left=w,right=0,run=0;
    for(let x=0;x<w;x++){
      const i=row+x,p=i*4,a=mask[i];
      d[p+3]=a;
      // Only pay for local colour estimation near a transition. Always
      // read the original pixels, so the result is independent of scan order.
      if(x>2&&x<w-3&&y>2&&y<h-3&&
        ((a!==0&&a!==255)||mask[i-1]!==a||mask[i+1]!==a||mask[i-w]!==a||mask[i+w]!==a||
          mask[i-3]!==a||mask[i+3]!==a||mask[i-3*w]!==a||mask[i+3*w]!==a)){
        refine(raw,mask,w,h,x,y,d);
      }
      if(d[p+3]>184){
        if(++run>=6){left=Math.min(left,x-5);right=x;}
      }else run=0;
    }
    if(right>left)limits[y]=[left/w,right/w];
  }
  protectFabric(d,raw,mask,w,h);
  return limits;
}
