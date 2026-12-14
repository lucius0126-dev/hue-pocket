import { CATALOG, productImage } from './gallery-data.js';
import { referenceFor } from './references.js';

// Gallery art is illustrative. These are TWD references for real products, not
// claims that the pictured color is for sale. Keep the model, URL and price
// together. A new catalog price can replace a quote only for that same URL.
const checked = '2026-12-14';
// Bank of Taiwan USD spot selling rate, 2026-12-14 07:51.
// https://rate.bot.com.tw/xrt?Lang=zh-TW
const usd = (model,amount,url) => [model,Math.round(amount*33.165),url,true,amount];
const uq = code => 'https://www.uniqlo.com/tw/zh_TW/product-detail.html?productCode=u00000000'+code;
const hm = code => 'https://www2.hm.com/zh_asia3/productpage.'+code+'.html';
const quotes = new Map(Object.entries({
  // Generic gallery images have six color variants for each numbered cut.
  'top-0': ['牛津寬版襯衫（長袖）484244',990,uq('53048')],
  'top-1': ['女裝圓領T恤（短袖）483456',190,uq('52833')],
  'top-2': ['V領精織上衣',899,hm('1372709001')],
  'top-3': ['長袖船領上衣・黑色條紋',799,hm('1357089005')],
  'top-4': ['拉鍊運動衫',649,hm('1314275003')],
  'bottom-0': ['打褶寬褲 475596',1490,uq('51322')],
  'bottom-1': ['Ribcage Straight Ankle 72693-0285',1790,'https://www.momoshop.com.tw/product/15374959'],
  'bottom-2': ['百褶中長裙',2499,hm('1306983001')],
  'bottom-3': ['A字中長裙',1499,hm('1290883004')],
  'bottom-4': ['繭型工裝褲 487393',1290,uq('53482')],
  'outer-0': ['單排扣西裝外套',1499,hm('1191128004')],
  'outer-1': ['短版丹寧外套 29945-0231',3596,'https://www.momoshop.com.tw/product/13723943'],
  'outer-2': ['米蘭羅紋針織外套 479775',1290,uq('52356')],
  'outer-3': ['Kensington 中長版尼龍連帽風衣',49900,'https://tw.burberry.com/mid-length-nylon-kensington-hooded-trench-coat-p81376861'],
  'outer-4': ['防潑水連帽外套 479229',1490,uq('51606')],
  'dress-0': ['綁帶襯衫式洋裝',799,hm('1217576015')],
  'dress-1': ['AIRism 棉質寬版洋裝（短袖）484091',790,uq('53902')],
  'dress-2': ['New Jeanne 鏈紋裹身洋裝',24024,'https://www.farfetch.com/tw/shopping/women/dvf-diane-von-furstenberg-new-jeanne-chain-link-wrap-dress-item-38082738.aspx'],
  'dress-3': ['方領洋裝',699,hm('1103256001')],
  'dress-4': ['無袖丹寧洋裝',1299,hm('1298052001')],
  'shoes-0': ['Jordaan 786016 AADCW 1000',33561,'https://www.ln-cc.com/en-tw/women/shoes/loafers/gucci-jordaan-leather-loafers-in-black-guc0259039blk.html',true],
  'shoes-1': ['Stan Smith M20325',2950,'https://www.wannyueh.com.tw/products/m20325'],
  'shoes-2': ['Monolith 瑪莉珍鞋 1F080O',42000,'https://www.prada.com/tw/hk/p/brushed-leather-monolith-mary-janes/1F080O_B4L_F0002_F_G055'],
  'shoes-3': ['Slip-on Ankle Boot 369425534C',54500,'https://www.celine.com/en-tw/women/shoes/boots-and-ankle-boots/slip-on-ankle-boot-369425534C.38NM.html'],
  'shoes-4': ['XT-6 L49211400',6580,'https://salomon.com.tw/products/l49211400'],
  'bag-0': ['Le Pliage Original 肩揹袋 L',6100,'https://www.longchamp.com/tw/zh/products/%E8%82%A9%E6%8F%B9%E8%A2%8B-l-L1899089M93.html'],
  'bag-1': ['弧形迷你肩背包 481610',390,uq('52704')],
  'bag-2': ['小型口蓋包 AS6625',217000,'https://www.chanel.com/tw/fashion/p/AS6625B2621494305/small-flap-bag-lambskin-calfskin-gold-tone-metal/'],
  'bag-3': ['Kelly 25 Epsom 黑金釦・通路參考',1155700,'https://24h.pchome.com.tw/prod/DICKGA-A900IZQRG'],
  'bag-4': ['Re-Nylon 中型後背包',79000,'https://www.prada.com/tw/hk/p/medium-re-nylon-backpack/1BZ811_RV44_F0GCM_V_OTM'],
  'accessory-0': ['Horsebit 皮帶 836993 AAEC2 1000',16511,'https://www.ln-cc.com/en-tw/women/accessories/belts/gucci-horsebit-leather-belt-in-black-guc0261038blk.html',true],
  'accessory-1': ['防曬斜紋帽 489605',590,uq('55865')],
  'accessory-2': ['Brides de Gala 90 百褶方巾',42700,'https://www.hermes.com/tw/zh/product/brides-de-gala-90%E7%99%BE%E8%A4%B6%E6%96%B9%E5%B7%BE-H161266Sv03/'],
  'accessory-3': ['Triomphe 01 4S194CPLB.38NO',17650,'https://www.celine.com/en-tw/women/sunglasses/oval/triomphe-01-sunglasses-4S194CPLB.38NO.html'],
  'accessory-4': ['Re-Nylon 漁夫帽 1HC137',24000,'https://www.prada.com/tw/hk/p/re-nylon-bucket-hat/1HC137_2DMI_F0002'],

  // Featured pieces use stable gallery IDs. Omit the URL only when the
  // Taiwanese product page is already stored on the exact gallery reference.
  'boutique-01': ['品牌 LOGO 方領羅紋上衣 2441821038',590],
  'boutique-02': ['高腰挺版百褶短裙 TW2540822001',890],
  'boutique-03': ['翻領短版水洗牛仔外套 TW2631826002',890,'https://www.airspaceonline.com/tw/zh-hant/product/TW2631826002/003'],
  'boutique-04': ['方領寬肩帶收腰魚尾長洋裝 TW2641824005',1080,'https://www.airspaceonline.com/tw/zh-hant/product/TW2641824005/001'],
  'boutique-05': ['混合纖維上衣 P84080',93100],
  'boutique-06': ['棉質混合纖維短裙 P83345',100700],
  'boutique-07': ['斜紋軟呢外套 P83373',406700,'https://www.chanel.com/tw/fashion/p/P83373V66368NN416/jacket-tweed/'],
  'boutique-08': ['黑色混合纖維長洋裝 P83516',479700,'https://www.chanel.com/tw/fashion/p/P83516V7389294305/long-dress-mixed-fibers/'],
  'boutique-09': usd('Shirring Blouse 29203',33.20),
  'boutique-10': usd('Mollienne 31811',49.47),
  'boutique-11': usd('Harun 35638',79.29),
  'boutique-12': usd('Biden 34987',45),
  'boutique-13': ['休閒寬鬆T AE251WA021',1511,'https://www.naturally-jojo.com/product.ftl?PC=AE251WA021-88-M&agiCode=PTAGI05EO7A3LXJ0WTJICAPWWD&cCode=0201'],
  'boutique-14': ['雲朵輕薄休閒褲 AE252WF030',1605,'https://www.naturally-jojo.com/product.ftl?PC=AE252WF030-88-M&agiCode=PTAGI05FKUN5Y9JGTZZPEQLO3G&cCode=0204'],
  'boutique-15': ['輕薄夾克 AE261WH005',2461,'https://www.naturally-jojo.com/product.ftl?cCode=0205&agiCode=PTAGI05ICBKZ6TKNEYFM1MHFSX&PC=AE261WH005-88-M'],
  'boutique-16': ['緞面洋裝 AE252WE049',2840],
  'sneakers-01': ['Samba OG 女款運動休閒鞋',3490,'https://www.adidas.com.tw/SalePage/Index/12315637'],
  'sneakers-02': ['Gazelle Indoor JI2716',2480,'https://www.kiitosstore.com/products/adidas-gazelle-indoor-%E7%B2%89%E8%89%B2-%E5%A5%B3%E9%9E%8B-ji2716'],
  'sneakers-03': ['Handball Spezial BD7633',3480,'https://www.kiitosstore.com/products/bd7633'],
  'sneakers-04': ['SL 72 OG',4760,'https://www.next.tw/zh/style/su612901/f20466'],
  'sneakers-05': ['Superstar II 女款運動休閒鞋',3890,'https://www.adidas.com.tw/SalePage/Index/12315935'],
  'sneakers-06': ['Campus 00s ID3425',3480,'https://www.kiitosstore.com/products/adidas-campus-00s-hq8707-1'],
  'sneakers-07': ['530 U530HFW',2257,'https://www.tw.coupang.com/products/New-Balance-%E4%B8%AD%E6%80%A7%E6%AC%BE%E9%81%8B%E5%8B%95%E9%9E%8B-U530HFW-21008553050160'],
  'sneakers-08': ['574 Core 灰色 WL574EVG',3450,'https://www.zerone0to1.com/products/new-balance-574-%E9%81%8B%E5%8B%95%E9%9E%8B-%E7%81%B0-ml574egg-wl574eg'],
  'sneakers-09': ['327 W327COB-B',2980,'https://www.momentum.com.tw/SalePage/Index/12253150'],
  'sneakers-10': ['9060 U9060ESE',3172,'https://www.newbalance.com.tw/gender-neutral/shoes/U9060V1-47406.html'],
  'sneakers-11': ['1906R',3855,'https://www.newbalance.com.tw/gender-neutral/shoes/U1906RV1-51621.html'],
  'sneakers-12': ['Made in USA 990v6 M990GL6',7378,'https://www.newbalance.com.tw/men/shoes/M990V6-43094-PMG-APAC-TW-M990GL6.html'],
  'streetwear-01': ['心型猿人刺繡小熊印花短袖T恤',2708,'https://aape.com/zh/products/aape-women-short-sleeve-t-shirt-logo-graphic-tee-aaptew1905xxq?country=TW'],
  'streetwear-02': ['AAPEUNVS 迷彩連帽針織衫',7591,'https://aape.com/zh/products/aape-women-crew-neck-knitwear-aapeunv-crop-camo-knit-zip-up-hoodie-aapknwe361xxr?country=TW'],
  'streetwear-03': usd('Logo Cargo Pants AAPPTW6711XXF',139),
  'streetwear-04': ['AAPEUNVS 撞色棒球夾克外套',13017,'https://aape.com/zh/products/aape-women-jackets-aapeunvs-varsity-jacket-aapjkw7759xxp?country=TW'],
  'streetwear-05': usd('AAPEUNVS Baseball Cap AAPCPM5314XXO',69),
  'streetwear-06': usd('AAPENOW Crossbody Bag AAPBGM5331XCO',69,'https://us.aape.com/products/aapbgm5331xco'),
}));

const byId = new Map(CATALOG.map(i=>[i.id,i]));
const byImage = new Map(CATALOG.map(i=>[i.image,i]));
const twd = new Intl.NumberFormat('zh-TW',{maximumFractionDigits:2});
function safeURL(value) {
  if (typeof value!=='string' || !/^https:\/\/[^\s]+$/i.test(value)) return null;
  try {
    const url = new URL(value);
    return url.hostname && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}
function sample(item) {
  // Demo rows copied into a closet can lose their reference fields and use
  // legacy SVG paths. Resolve the same image replacement as the outfit card.
  const original = byId.get(item.id) || byImage.get(typeof item.image==='string' && productImage(item.image));
  const ref = original && referenceFor(original);
  if (!ref) return {brand:item.brand, url:null};
  const key = original.series ? original.id.slice('gallery-'.length) : original.kind+'-'+original.shape;
  const [model,price,url,approximate,usdPrice] = quotes.get(key) || [];
  return {brand:ref.brand, model:model || ref.model, price, currency:'TWD', url:url || ref.url, approximate, usdPrice, priceAt:price ? checked : null};
}

export function priceLines(items, products=[]) {
  const latest = new Map(products.map(p=>[safeURL(p.url),p]));
  const lines = [];
  for (const item of items) {
    if (item?.source!=='catalog' && item?.source!=='demo') continue;
    const similar = item.source==='demo';
    const saved = similar ? sample(item) : item;
    const link = safeURL(saved.url);
    const live = link && latest.get(link);
    const row = live && live.brand===saved.brand && live.category===item.category ? live : saved;
    const unavailable = row.state==='removed' || row.availability==='soldout';
    const url = unavailable ? null : link;
    const price = url && row.currency==='TWD' && Number.isFinite(row.price) && row.price>0 ? row.price : null;
    const approximate = !!(price && row.approximate);
    lines.push({
      id:item.id, category:item.category, name:item.name,
      brand:row.brand || '品牌未提供', model:row.model || row.name || item.name,
      price, priceLabel:price===null ? '台幣價格未提供' : (approximate?'約 NT$ ':'NT$ ')+twd.format(price),
      url, similar, approximate, priceAt:price ? row.priceAt || null : null,
      note:approximate && row.usdPrice ? 'US$ '+row.usdPrice+'，依臺銀即期賣出匯率 33.165 換算，未含運稅' : '',
    });
  }
  return lines;
}
