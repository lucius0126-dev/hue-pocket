// Only these descriptors may leave the browser. Never send the owner's label.
const kinds = new Map([
  ['上衣', new Set(['長袖上衣','長袖條紋衫','短袖上衣','無袖上衣'])],
  ['下身', new Set(['短裙','迷你裙','長裙','中長裙','裙','短褲','牛仔褲','褲','寬褲','長褲','寬鬆長褲','米色寬鬆長褲'])],
  ['外套', new Set(['長袖外套','短袖外套','背心','長大衣','長袖毛絨外套'])],
  ['鞋履', new Set(['白色運動鞋','黑色運動鞋','運動鞋','瑪莉珍鞋','靴子','樂福鞋','高跟鞋'])],
  ['配件', new Set(['太陽眼鏡','眼鏡','帽子','棒球帽','紅色棒球帽','絲巾','水藍絲巾','圍巾','項鍊','耳環','胸針'])],
]);

// These gallery photos have known sleeve lengths even when their labels
// describe only the neckline or the fabric. Never guess from a user's stripe pattern.
function galleryTop(image) {
  const photo = /^\.\/assets\/gallery\/([^/]+)\.webp$/.exec(image)?.[1];
  if (/^top-(19|2[0-4])$/.test(photo)) return '長袖條紋衫';
  if (/^top-(0[1-6]|1[3-8]|2[5-9]|30)$/.test(photo) || photo==='boutique-09') return '長袖上衣';
  if (/^top-(0[7-9]|1[0-2])$/.test(photo) || ['boutique-01','boutique-13','streetwear-01'].includes(photo)) return '短袖上衣';
  if (photo==='boutique-05') return '無袖上衣';
  if (image==='./assets/shirt-white.svg'||image==='./assets/knit-cream.svg') return '長袖上衣';
  if (image==='./assets/tee-sage.svg') return '短袖上衣';
}

export function allowedKind(category, name) {
  return kinds.get(category)?.has(name) ? name : undefined;
}

function rgbOf(item) {
  const hex = item.colorHex ?? item.color;
  if (typeof hex==='string' && /^#[\da-f]{6}$/i.test(hex)) return hex.slice(1).match(/../g).map(v=>parseInt(v,16));
  return [];
}

export function capKind(item) {
  if (item?.category !== '配件') return null;
  const label = [item.name,item.cut].join(' ');
  if (/棒球帽|鴨舌帽|\b(?:baseball |dad |trucker )?cap\b/i.test(label)) {
    const [r,g,b] = rgbOf(item);
    const red = /紅色|朱紅|正紅|鮮紅|大紅|酒紅|紅棒球帽|\bred\b/i.test(label) || /^(紅色?|red)$/i.test(item.color)
      || (r>=140 && r>=g*1.65 && r>=b*1.65 && Math.abs(g-b)<=35);
    return red ? '紅色棒球帽' : '棒球帽';
  }
  if (/帽子|漁夫帽|草帽|毛帽|貝雷帽|遮陽帽|針織帽|禮帽|報童帽|寬簷帽|冷帽|護耳帽|棉帽|休閒帽|\b(?:hat|beanie)\b/i.test(label)) return '帽子';
  return null;
}

// Saved demo pieces retain their photo and ID even if cut/shade are dropped.
function demoScarf(item) {
  if (item.source!=='demo') return;
  return /^\.\/assets\/gallery\/accessory-(1[3-8])\.webp$/.exec(item.image)?.[1]
    ?? /^gallery-accessory-(1[3-8])$/.exec(item.id)?.[1];
}

export function scarfKind(item) {
  if (item?.category!=='配件') return null;
  const label=[item.name,item.cut].filter(v=>typeof v==='string').join(' ').normalize('NFKC');
  const compact=label.replace(/[\s·・‐‑–—_-]+/g,'');
  // Exclude scarf hardware, hair accessories and towels, including product titles
  // such as "Trio L'Enseigne du Sellier絲巾環" in the live Hermès catalog.
  if (/(?:[絲丝方領领圍围]巾|[圍围]脖)(?:專用|专用|造型|式)?(?:扣|環|环|圈|夾|夹|釦|別針|别针|收納|收纳|髮|发|胸針|胸针|項鍊|项链|手鍊|手链)|毛巾|浴巾|手帕|擦手|口水巾/.test(compact)
      || /\b(?:scarf|scarves|twilly|foulard)[\s-]+(?:rings?|clips?|pins?|holders?|buckles?|brooch(?:es)?|ties|scrunchies|necklaces?)\b/i.test(label)) return null;
  if (demoScarf(item) || /[絲丝領领方]巾/.test(compact)
      || /\b(?:silk[\s-]+(?:square[\s-]+)?scar(?:f|ves)|square[\s-]+scar(?:f|ves)|twilly|foulard|neckerchief|bandana)\b/i.test(label)) return '絲巾';
  if (/[圍围](?:巾|脖)|\b(?:scar(?:f|ves)|mufflers?)\b/i.test(label)) return '圍巾';
  return null;
}

export function trousersKind(item) {
  if (item?.category !== '下身') return null;
  const label = [item.name,item.cut].join(' ');
  if (/裙|短褲|[五七八九]分褲|cropped|shorts/i.test(label)) return null;
  const photo = item.source==='demo' && /^\.\/assets\/gallery\/(?:bottom-(?:0[1-6]|2[5-9]|30)|streetwear-03)\.webp$/.test(item.image);
  const wide = photo || /寬(?:腿|鬆|版|管)?(?:西裝|工裝)?長褲|(?:loose|wide[ -]leg) (?:pants|trousers)/i.test(label);
  const beige = /米色|米白|象牙|燕麥|奶油色|\bbeige\b/i.test(label) || /^(?:米色|beige)$/i.test(item.color);
  if (beige && (wide || /寬(?:腿|管)?褲/.test(label))) return '米色寬鬆長褲';
  if (wide) return '寬鬆長褲';
  return /長褲|full[ -]length (?:pants|trousers)/i.test(label) && !/牛仔/.test(label) ? '長褲' : null;
}

// Shared with the local renderer, which uses trusted catalog rows for URL items.
// A brand or a color alone is not evidence that the shoes are sneakers.
export function footwearKind(item) {
  if (item?.category !== '鞋履') return null;
  const label = [item.name,item.cut].filter(v=>typeof v==='string').join(' ').normalize('NFKC');
  if (/鞋帶|鞋墊|鞋油|鞋盒|鞋套|鞋拔|鞋刷|鞋袋/.test(label)) return null;
  if (/靴|\bboots?\b/i.test(label)) return '靴子';
  if (/樂福鞋|\bloafers?\b/i.test(label)) return '樂福鞋';
  if (/瑪[莉麗利]珍|mary[ -]?janes?\b/i.test(label)) return '瑪莉珍鞋';
  if (/高跟|細跟鞋|\b(?:high[ -]?heels?|stilettos?|pumps?)\b/i.test(label)) return '高跟鞋';
  if (/涼鞋|拖鞋|穆勒|芭蕾|\b(?:ballet|slides?|sandals?|slippers?)\b/i.test(label)) return null;
  const sample = item.source==='demo' && (item.series==='sneakers' || item.image==='./assets/sneakers-white.svg');
  const sportsBrand = /^(?:nike|adidas|new balance|puma|vans|converse|asics|reebok)$/i.test(item.brand);
  const sportsModel = sportsBrand && /休閒鞋|\b(?:air force 1|waffle racer|total 90|samba|gazelle|superstar|530|574|327|9060)\b/i.test(label);
  if (!sample && !sportsModel && !/運動(?:休閒)?鞋|球鞋|板鞋|帆布鞋|跑(?:步)?鞋|越野鞋|老爹鞋|德訓鞋|小白鞋|賽車鞋|\b(?:sneakers?|trainers?|running shoes?)\b/i.test(label)) return null;

  const white = /白|\bwhite\b/i.test(label);
  const black = /黑|\bblack\b/i.test(label);
  if (white || black) return white && black ? '運動鞋' : white ? '白色運動鞋' : '黑色運動鞋';
  if (/^(?:白色?|white)$/i.test(item.color)) return '白色運動鞋';
  if (/^(?:黑色?|black)$/i.test(item.color)) return '黑色運動鞋';
  const rgb = rgbOf(item);
  if ((!item.color || item.color===item.colorHex || item.color?.[0]==='#') && rgb.length) {
    const high = Math.max(...rgb), low = Math.min(...rgb);
    if (high-low<=20 && low>=228) return '白色運動鞋';
    if (high-low<=20 && high<=55) return '黑色運動鞋';
  }
  return '運動鞋';
}

// Match each field independently and keep the text local. English words need
// letter boundaries so that e.g. "Brasilia", "Vibram" and "Brandy" stay ordinary.
export function coverageFor(item) {
  if (item?.coverage===true) return true;
  return [item?.name,item?.cut,item?.brand].some(value=>{
    if (typeof value!=='string') return false;
    const label=value.normalize('NFKC').toLowerCase().replace(/[‐‑‒–—_]/g,'-');
    const compact=label.replace(/[\s-]+/g,'');
    if (/[維维]多利[亞亚]的?秘密|低胸|深v|低[領领]|[內内](?:衣|[褲裤])|文胸|胸罩|比基尼/.test(compact)) return true;
    if (/(?:^|[^a-z])victoria\s*['’‘ʼ]?\s*s[\s-]*secret(?![a-z])/.test(label)) return true;
    if (/(?:^|[^a-z])(?:bras?|bralettes?|bratops?|sportsbras?|lingerie|underwear|panties|panty|bikinis?)(?![a-z])/.test(label)) return true;
    return /(?:^|[^a-z])(?:deep[\s-]*v(?:[\s-]*neck)?|(?:low|plunging)[\s-]*neck(?:line)?)(?![a-z])/.test(label);
  });
}

export function garmentKind(item) {
  if (!item || item.source === 'catalog') return;
  const { category, name, tryonKind } = item;
  if (tryonKind === '') return;
  const chosen = allowedKind(category, tryonKind);
  if (chosen) return chosen;
  if (category==='鞋履') return footwearKind(item) ?? undefined;
  const trousers = trousersKind(item);
  if (trousers) return trousers;
  if (category==='上衣' && item.source==='demo') {
    const known=galleryTop(item.image);
    if (known) return known;
  }
  const scarf=scarfKind(item);
  if (scarf==='絲巾' && (demoScarf(item)==='15' || /水[藍蓝]色?\s*[絲丝]巾/.test(name))) return '水藍絲巾';
  if (scarf) return scarf;
  if (typeof name !== 'string') return;
  const label = name.replace(/\s+/g, '');
  if (category === '上衣') {
    if (/無袖|背心|削肩|吊帶/.test(label)) return '無袖上衣';
    if (/短袖/.test(label)) return '短袖上衣';
    if (/長袖/.test(label)) return /條紋/.test(label) ? '長袖條紋衫' : '長袖上衣';
  }
  if (category === '配件') {
    if (/眼鏡盒|眼鏡袋|眼鏡布|眼鏡[鏈鍊繩]/.test(label)) return;
    if (/太陽眼鏡|墨鏡|太陽鏡/.test(label)) return '太陽眼鏡';
    if (/眼鏡/.test(label)) return '眼鏡';
    const hat = capKind(item);
    if (hat) return hat;
    if (/項[鍊鏈]/.test(label)) return '項鍊';
    if (/耳環|耳針|耳夾|耳墜/.test(label)) return '耳環';
    if (/胸針|胸花/.test(label)) return '胸針';
  }
  if (category === '下身') {
    // Skorts and multi-garment labels need the wearer's explicit choice.
    if (label.includes('裙') && label.includes('褲')) return;
    if (label.includes('裙')) {
      if (/迷你裙/.test(label)) return '迷你裙';
      if (/中長裙|中長版.*裙/.test(label)) return '中長裙';
      if (/長裙|長版.*裙|及踝裙/.test(label)) return '長裙';
      if (/短裙|短版.*裙/.test(label)) return '短裙';
      return '裙';
    }
    if (label.includes('褲')) {
      if (/短褲/.test(label)) return '短褲';
      if (/寬褲|寬腿褲/.test(label)) return '寬褲';
      if (/牛仔褲|牛仔長褲/.test(label)) return '牛仔褲';
      return '褲';
    }
  }
  if (category === '外套') {
    // Length of the jacket (短版/長版) does not imply sleeve length.
    if (/背心|無袖/.test(label)) return '背心';
    if (/短袖/.test(label)) return '短袖外套';
    if (/長(?:版|款)?大衣/.test(label)) return '長大衣';
    if (/毛絨|絨毛|毛茸茸|羊羔絨/.test(label) && /長袖|外套|開襟衫/.test(label)) return '長袖毛絨外套';
    if (/長袖/.test(label)) return '長袖外套';
    if (item.source==='demo' && /^\.\/assets\/gallery\/(?:outer-\d{2}|boutique-0[37]|streetwear-0[24])\.webp$/.test(item.image)) return '長袖外套';
  }
}
