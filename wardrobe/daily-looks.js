import { CATALOG, STYLES } from './gallery-data.js';
import { recommend } from './recommend.js?v=daily1';

// A local sequence keeps the same Taiwan date and batch stable across devices.
function sequence(key) {
  let seed=2166136261;
  for (const c of key) seed=Math.imul(seed^c.charCodeAt(0),16777619);
  return ()=>{
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    return seed/4294967296;
  };
}

function inSeason(i,season) {
  if (i.season && i.season!=='四季' && i.season!==season) return false;
  if (season==='夏季') return !/長袖|高領|厚磅|刷毛|毛衣|靴|羊毛|羽絨|保暖|發熱|毛茸茸|毛毛/.test(i.name);
  return season!=='冬季' || !/細肩帶|無袖|短褲|涼鞋|比基尼|拖鞋|夾腳/.test(i.name);
}

function label(item) {
  if (item.source==='demo') return item.shade+(item.cut||item.category);
  const cut=item.name.match(/襯衫|衛衣|針織衫|連帽上衣|短袖上衣|長袖上衣|長洋裝|短洋裝|斜背包|肩背包|後背包|托特包|手提包|腰包|長靴|短靴|休閒鞋|運動鞋/)?.[0];
  return item.brand+' '+(item.color==='其他'?'':item.color)+(cut||item.category);
}

// Keep suitable silhouettes in the shortlists before matching their colours.
const cuts=[
  /襯衫|西裝|西褲|直筒|樂福|低跟|托特|公事|皮帶/,
  /牛仔|丹寧|休閒|連帽|球鞋|斜背|棒球帽/,
  /針織|蕾絲|絲綢|雪紡|百褶|芭蕾|瑪莉珍|低跟|小包|絲巾/,
  /皮革|風衣|俐落|寬褲|騎士|短靴|肩背|手提|墨鏡/,
  /運動|防風|防水|登山|越野|健走|跑步|工裝|後背|漁夫帽/,
];

export function dailyLooks(catalog,day,batch=0) {
  const month=Number(day.slice(5,7));
  const season=month<=2 || month===12 ? '冬季' : month>=5 && month<=9 ? '夏季' : '春秋';
  const random=sequence(day+'/'+batch);
  const groups=new Map(), used=new Map();
  const products=(catalog||[]).filter(i=>i?.source==='catalog' && i.state!=='removed' &&
    i.availability!=='soldout' && i.id && /^#[0-9a-f]{6}$/i.test(i.colorHex));
  products.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
  for (const item of [...products,...CATALOG]) {
    if (used.has(item.id) || !inSeason(item,season)) continue;
    used.set(item.id,0);
    if (!groups.has(item.category)) groups.set(item.category,[]);
    groups.get(item.category).push(item);
  }

  // Rotate through each category before repeating a piece. With few products,
  // gallery items fill the gaps, including 30 distinct bags when offline.
  function shortlist(category,styleIndex) {
    const rows=groups.get(category);
    let least=Infinity;
    for (const item of rows) least=Math.min(least,used.get(item.id));
    const fresh=rows.filter(i=>used.get(i.id)===least);
    const real=fresh.filter(i=>i.source==='catalog');
    const candidates=real.length?real:fresh;
    // Limit work in the palette matcher as the shop grows.
    return candidates.map(item=>{
      const matches=(item.outfitStyle||item.style)===STYLES[styleIndex] || cuts[styleIndex].test(item.name);
      let rank=random()+(matches ? .6 : 0)+(item.newBrand ? .22 : 0)+(item.season===season ? .15 : 0);
      if (/男款|男裝/.test(item.name)) rank-=.6;
      return {item,rank};
    })
      .sort((a,b)=>b.rank-a.rank).slice(0,12).map(row=>row.item);
  }

  const looks=[],titles=new Set();
  for (let index=0;index<30;index++) {
    const styleIndex=index%STYLES.length;
    const style=STYLES[styleIndex];
    const dress=styleIndex!==4 && index%3===2;
    const categories=dress?['洋裝']:['上衣','下身'];
    if (season==='冬季' || season==='春秋' && index%2===0) categories.push('外套');
    categories.push('鞋履','包款');
    if (categories.length<5) categories.push('配件');
    const pool=categories.flatMap(category=>shortlist(category,styleIndex));
    const options=recommend(pool,{style,season,includeSamples:false,page:2*Math.floor(random()*65536)});
    // Prefer mixed labels among the colour-coordinated options.
    let best,high=-Infinity;
    for (const option of options) {
      const brands=new Set(option.items.map(i=>i.brand).filter(Boolean));
      const matched=option.items.filter(i=>i.style===style || cuts[styleIndex].test(i.name)).length;
      const score=brands.size+matched*.7+option.items.filter(i=>i.newBrand).length*.35;
      if (score>high) { best=option; high=score; }
    }
    for (const item of best.items) used.set(item.id,used.get(item.id)+1);
    const titleWith=category=>label(best.items[0])+' × '+label(best.items.find(i=>i.category===category));
    const title=titleWith('包款');
    looks.push({...best,title:titles.has(title)?titleWith('鞋履'):title});
    titles.add(looks.at(-1).title);
  }
  return looks;
}
