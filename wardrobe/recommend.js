import { CATALOG, STYLES } from './gallery-data.js';
import { referenceFor } from './references.js';

const byId = new Map(CATALOG.map(i => [i.id,i]));
export const sampleById = id => byId.get(id);
const byImage = new Map(CATALOG.map(i => [i.image,i]));
const shadeOf = i => i.shade || i.color;
const isBody = i => ['上衣','下身','洋裝'].includes(i.category);
const styles = [/襯衫|西裝|西褲|樂福|托特|皮帶/,/牛仔|丹寧|T\s*恤|休閒|球帽|帆布|球鞋/i,/針織|雪紡|蕾絲|百褶|絲巾|瑪莉珍/,/風衣|短靴|墨鏡|條紋|皮衣/,/衝鋒|機能|運動|登山|工裝|防風|越野|後背|衛衣/];

function describe(i) {
  const model = byImage.get(i.image);
  if (model && model.category === i.category) return {...model,...i,shade:model.colorHex===i.colorHex?model.shade:i.color};
  return {...i,style: STYLES[styles.findIndex(pattern => pattern.test(i.name))] || i.outfitStyle};
}

// Hue on the colour wheel, chroma and lightness on a 0..1 scale.
function tone(hex) {
  const [r,g,b] = hex.match(/[0-9a-f]{2}/gi).map(c=>parseInt(c,16)/255);
  const max=Math.max(r,g,b), min=Math.min(r,g,b), c=max-min, l=(max+min)/2;
  const h = !c ? 0 : (360+60*(max===r?(g-b)/c:max===g?2+(b-r)/c:4+(r-g)/c))%360;
  return {h,c,l,neutral:c<.092 || l>.89};
}
const hueGap = (a,b) => Math.min(Math.abs(a.h-b.h),360-Math.abs(a.h-b.h));
export const PALETTES = ['自動配色','同色層次','鄰近色','對比點綴'];
export function harmony(a,b,mode) {
  const gap = hueGap(a,b), light = Math.abs(a.l-b.l);
  const contrast = light>.22 ? 1.6 : light<.09 ? -1.1 : .3;
  if (a.neutral || b.neutral) return contrast+(a.neutral && b.neutral ? 1.5 : 2.1);
  if (mode==='同色層次') return contrast + (gap<20 ? 5 : gap<35 ? 1 : -6);
  if (mode==='鄰近色') return contrast + (gap>=20 && gap<=65 ? 5 : gap<20 ? 2 : -5);
  if (mode==='對比點綴') return contrast + (gap>130 ? 5 : gap<30 ? 1 : -3);
  return contrast + (gap<25 ? 3 : gap<65 ? 2 : gap>140 && Math.min(a.c,b.c)<.25 ? 1.7 : -1.5);
}

function reason(items) {
  const key=items.find(isBody), primary=tone(key.colorHex);
  const others=items.filter(i=>i!==key);
  const repeat=others.find(i=>i.color===key.color && Math.abs(tone(i.colorHex).l-primary.l)>.12);
  const bright=others.find(i=>!tone(i.colorHex).neutral && !primary.neutral && hueGap(primary,tone(i.colorHex))>=130);
  const near=others.find(i=>!tone(i.colorHex).neutral && !primary.neutral && hueGap(primary,tone(i.colorHex))>=20 && hueGap(primary,tone(i.colorHex))<=65);
  const offset=others.sort((a,b)=>Math.abs(tone(b.colorHex).l-primary.l)-Math.abs(tone(a.colorHex).l-primary.l))[0];
  const label = i => shadeOf(i)+i.category;
  if (bright) return `用${label(bright)}和${label(key)}做對比，其他單品保持簡單。`;
  if (repeat) return `${label(key)}搭${label(repeat)}，用同色的深淺變化分出層次。`;
  if (near) return `${label(key)}和${label(near)}色相接近，讓兩個顏色自然銜接。`;
  if (offset && Math.abs(tone(offset.colorHex).l-primary.l)>.2)
    return `${label(key)}與${label(offset)}一深一淺，讓輪廓更清楚。`;
  return `以${label(key)}為主，${offset ? label(offset)+'延續接近的明度' : '用一件小配件收尾'}。`;
}

function silhouette(items) {
  const has = (kind,shape) => items.some(i=>i.kind===kind && i.shape===shape);
  if (has('outer',3)) return '風衣敞開穿，讓內搭的縱線延伸到下擺。';
  if (has('bottom',2)) return '上衣前襬紮進裙腰，保留百褶的垂墜感。';
  if (has('top',3)) return '條紋放在上半身，下身留給素色。';
  if (has('bottom',4)) return '工裝褲口袋已有份量，上衣下襬收短一些。';
  if (has('dress',2)) return '沿著 V 領保留留白，把重點放在腰間綁帶。';
  if (has('bottom',0)) return '讓褲頭露出來，打褶線條才不會被上衣蓋住。';
  if (has('bag',1)) return '把斜背包調到腰際，拉高視覺重心。';
  return '';
}

function makeLook(items,style,title) {
  const base=items.find(isBody);
  return {items,style,title:title || `${shadeOf(base)}・${style}`, reason:reason(items), detail:silhouette(items)};
}

function allowed(i,season,weather) {
  if (!weather) return !season || season==='不限季節' || i.season==='四季' || i.season===season;
  const {feels} = weather;
  if (feels>=24 && i.season==='冬季') return false;
  if (feels<=17 && i.season==='夏季') return false;
  if (feels>=27 && (i.category==='外套' || i.season==='春秋' || i.kind==='dress' && i.shape===4)) return false;
  if (feels>=29 && /長袖|厚棉|衛衣|羊毛/.test(i.name)) return false;
  if (feels<13 && (i.category==='洋裝' || /裙/.test(i.name))) return false;
  if (weather.wet && i.kind==='accessory' && i.shape===3) return false;
  return true;
}

function comfort(i,w,t) {
  if (!w) return 0;
  let score = 0;
  if (w.feels>=26 && i.season==='夏季' || w.feels<=16 && i.season==='冬季') score+=7;
  if (w.wet && ['鞋履','下身','包款'].includes(i.category)) score+= t.l<.45 ? 3 : -4;
  if (w.wet && i.category==='鞋履') score+= /越野|雨鞋|防水/.test(i.name) ? 9 : /瑪莉珍/.test(i.name) ? -6 : 0;
  if ((w.wet || w.wind>=25) && /防風|防水|風衣/.test(i.name)) score+=9;
  if (w.feels<=14 && i.category==='上衣' && i.season!=='冬季') score-=4;
  if (w.feels>=26 && !w.wet && /帽|眼鏡/.test(i.name)) score+=4;
  return score;
}

function noise(seed,id) {
  let n = seed + 31;
  for (const c of id) n=Math.imul(n^c.charCodeAt(0),16777619);
  n=Math.imul(n ^ (n>>>16),0x45d9f3b);
  return ((n ^ n>>>16)>>>0)/4294967296;
}

// Keep the item picker and the recommendation pool on the same source rules.
export function matchesSource(item,{ownOnly=false,excludeOwn=false}) {
  if (excludeOwn) return item.source==='demo' || item.source==='catalog';
  return !ownOnly || item.source==='user';
}

// Build outfits around different focal pieces. Re-rank alternatives instead of
// enumerating the cartesian product of all categories in a large closet.
export function recommend(closet,{anchorId='',style='',season='',mode='',ownOnly=false,excludeOwn=false,includeSamples=true,catalog=[],weather=null,page=0}={}) {
  const sources={ownOnly,excludeOwn};
  const pool=closet.filter(i=>matchesSource(i,sources)).map(describe);
  if (!ownOnly) {
    // Keep the IDs assigned by activeProducts even when the shop changes order.
    // Items already in the outfit or closet win over a repeated catalog entry.
    const ids=new Set(pool.map(i=>i.id));
    for (const item of catalog) {
      if (ids.has(item.id) || !matchesSource(item,sources)) continue;
      pool.push(describe(item));
      ids.add(item.id);
    }
    if (includeSamples) {
      for (const item of CATALOG) if (!ids.has(item.id)) pool.push(item);
    }
  }
  const anchor=pool.find(i=>i.id===anchorId);
  const choices=new Map(), tones=new Map(), bonuses=new Map();
  for (const i of pool) {
    const t=tone(i.colorHex);
    tones.set(i,t);
    if (!allowed(i,season,weather)) continue;
    if (!choices.has(i.category)) choices.set(i.category,[]);
    choices.get(i.category).push(i);
    bonuses.set(i,comfort(i,weather,t)+(i.source==='user'?9:0)+(i.favorite?1:0));
  }
  const results=[],seen=new Set(), useCount=new Map();
  const stylesToTry=STYLES.includes(style)?[style]:STYLES;
  for (let n=0;n<48 && results.length<6;n++) {
    const iteration=page*49+n;
    const target=stylesToTry[(iteration+(anchor?.style?STYLES.indexOf(anchor.style):0))%stylesToTry.length];
    const selected=anchor?[anchor]:[];
    const pick=cat=>{
      if(selected.some(i=>i.category===cat)) return;
      const colorBase=selected.find(i=>!tones.get(i).neutral);
      let best, maximum=-Infinity;
      for(const i of choices.get(cat)||[]) {
        const t=tones.get(i);
        let score=bonuses.get(i)+(i.style===target?5:i.style?-1:1);
        if (anchor?.source==='catalog' && i.source==='catalog' && anchor.currency===i.currency && anchor.price>0 && i.price>0) {
          // Prefer similar price tiers, but let the shopper choose a hard per-item limit.
          score-=Math.min(6,Math.abs(Math.log2(i.price/anchor.price))*1.3);
        }
        if (selected.length) {
          const focal=tones.get(colorBase||selected[0]);
          const palette=mode==='對比點綴' && isBody(i) ? '同色層次' : mode;
          score+=harmony(focal,t,palette);
          if (!t.neutral && !colorBase && mode && mode!=='自動配色') score+=1.5;
          if (t.c>.22 && selected.filter(x=>tones.get(x).c>.22).length>=2) score-=4;
          if (cat==='包款' && selected.some(x=>x.category==='鞋履' && x.color===i.color)) score+=1.5;
        }
        score+=noise(iteration*913+7,i.id)*4.2 - (useCount.get(i)||0)*4;
        if (score>maximum) {best=i;maximum=score;}
      }
      if (best) selected.push(best);
    };
    const dress=anchor?.category==='洋裝' ||
      (!['上衣','下身'].includes(anchor?.category) && choices.has('洋裝') &&
      (iteration%3===2 || !choices.has('上衣') || !choices.has('下身')));
    const body=dress?['洋裝']:['上衣','下身'];
    body.forEach(pick);
    if (!body.every(cat=>selected.some(i=>i.category===cat))) continue;
    const layer=weather ? (weather.feels<20 || weather.minFeels<18 || (weather.feels<26 && (weather.wet || weather.maxWind>=25 || weather.wind>=25 || weather.minFeels<23 && iteration%2===0))) :
      (season==='冬季'||season!=='夏季' && iteration%2===0);
    if(layer) pick('外套');
    pick('鞋履');
    pick('包款');
    if (selected.length<5 || iteration%2===1) pick('配件');
    const key=selected.map(i=>i.id).sort().join('|');
    if(seen.has(key)) continue;
    seen.add(key);
    for (const item of selected) useCount.set(item,(useCount.get(item)||0)+1);
    const order=['上衣','下身','洋裝','外套','鞋履','包款','配件'];
    selected.sort((a,b)=>order.indexOf(a.category)-order.indexOf(b.category));
    const look=makeLook(selected,target);
    if (weather && anchor && !allowed(anchor,season,weather)) look.warning='指定單品與目前天氣不太相符，已保留供試搭。';
    else if (weather?.feels<17 && !selected.some(i=>i.category==='外套')) look.warning='天氣偏涼，建議再加一件保暖外套。';
    results.push(look);
  }
  return results;
}

export function withSavedSamples(closet,selected) {
  const ids = new Set(closet.map(i=>i.id));
  const extra = [];
  for (const id of selected) {
    const example = sampleById(id);
    if (!example || ids.has(id)) continue;
    const {name,category,color,colorHex,season,image}=example;
    const brand=referenceFor(example).brand+'（款式參考）';
    extra.push({id,name,category,color,colorHex,season,image,brand,source:'demo',favorite:false,backgroundRemoved:false,createdAt:new Date().toISOString()});
    ids.add(id);
  }
  return [...closet,...extra];
}

// Six authored looks per style. Each tuple uses the stable gallery indices.
const recipes = [
  ['象牙滾邊與粉色軟呢','boutique-05','boutique-06','boutique-07',0,13,14,0],
  ['迷彩短版與黑色工裝褲','streetwear-01','streetwear-03','streetwear-02',0,'sneakers-01','streetwear-06',0],
  ['水藍澎袖與象牙長裙','boutique-09','boutique-10',0,0,15,14,0],
  ['酒紅條紋與墨黑短靴',20,19,19,0,19,24,19],
  ['岩灰與橄欖綠',25,25,0,0,'sneakers-12',25,26],
  ['水藍襯衫與藏青套裝',2,2,1,0,2,2,0],
  ['方領與短版丹寧','boutique-01','boutique-02','boutique-03',0,'sneakers-09',8,9],
  ['酒紅裹身裙與象牙開襟衫',0,0,13,13,14,14,0],
  ['銀灰緞面與黑色鞋包',0,0,0,'boutique-16',2,19,19],
  ['銀灰衛衣與芥黃鞋包',26,26,27,0,30,29,0],
  ['水藍襯衫裙與焦糖鞋包',0,0,0,1,3,1,21],
  ['鼠尾草綠與藏青牛仔褲',10,9,0,0,7,9,8],
  ['象牙針織與霧紫百褶裙',13,14,0,0,15,17,0],
  ['海松綠條紋與深咖短靴',21,20,0,0,20,22,20],
  ['朱紅衛衣與藏青工裝褲',30,29,0,0,28,27,27],
  ['鼠尾草綠與象牙西褲',4,5,0,0,1,3,1],
  ['黑白配朱紅斜背包',0,0,0,7,7,11,8],
  ['藕粉針織與水藍絲巾',14,17,0,0,13,15,15],
  ['鈷藍方領裙與墨黑鞋包',0,0,0,20,2,19,19],
  ['燕麥吊帶裙與海松綠',0,0,25,29,29,30,29],
  ['燕麥西裝與藏青西褲',5,2,3,0,6,6,0],
  ['墨黑與水藍丹寧',8,8,8,0,10,10,9],
  ['鼠尾草綠與象牙百褶裙',16,18,0,0,16,18,0],
  ['墨黑條紋與焦糖裙',22,24,0,0,19,20,19],
  ['橄欖綠與芥黃防風外套',28,26,29,0,27,25,0],
  ['藏青襯衫裙與象牙鞋包',0,0,5,2,4,5,0],
  ['雲白洋裝與藏青球帽',0,0,0,11,9,7,7],
  ['藕粉裹身裙與深咖鞋包',0,0,14,14,18,16,0],
  ['藏青條紋與海松綠裙',19,23,0,0,4,23,22],
  ['丹寧藍與橄欖綠',0,0,0,26,25,25,25],
];
export const SHOWCASES=recipes.map(([title,...indices],n)=>{
  const items=indices.map((index,k)=>{
    const slug=typeof index==='string'?index:['top','bottom','outer','dress','shoes','bag','accessory'][k]+'-'+String(index).padStart(2,'0');
    return sampleById('gallery-'+slug);
  }).filter(Boolean);
  return makeLook(items,STYLES[n%5],title);
});
