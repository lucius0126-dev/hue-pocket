export const STYLES = ['簡約通勤','日常休閒','溫柔知性','都會俐落','戶外機能'];

const palette = {
  W: ['雲白','白色','#f4f1e9'], I: ['象牙','米色','#e7dcc5'], T: ['燕麥','米色','#cdb89e'],
  K: ['墨黑','黑色','#2f3035'], G: ['岩灰','灰色','#767a80'], L: ['銀灰','灰色','#bfc2c5'],
  B: ['水藍','藍色','#aec8da'], N: ['藏青','藍色','#283e59'], D: ['丹寧藍','藍色','#54789a'],
  U: ['鈷藍','藍色','#355798'], A: ['海松綠','綠色','#2d6363'], V: ['橄欖綠','綠色','#757953'],
  S: ['鼠尾草綠','綠色','#a4b39a'], P: ['藕粉','粉色','#dba9ac'], H: ['霧紫','紫色','#b6a4c5'],
  Y: ['奶油黃','黃色','#ead48c'], M: ['芥黃','黃色','#cd9b3d'], C: ['焦糖','棕色','#ac714a'],
  F: ['深咖','棕色','#5c4137'], R: ['酒紅','紅色','#893d4a'], E: ['朱紅','紅色','#c95441'],
};

// Each row holds six palette choices for a distinct silhouette. IDs persist in backups.
const ranges = {
  top: ['上衣',
    ['翻領長袖襯衫','WBPSIL','四季'], ['圓領短袖 T 恤','WKNSEY','夏季'], ['V 領羅紋針織衫','IPHSRF','冬季'],
    ['船領條紋衫','NRAKDU','春秋'], ['半拉鍊衛衣','GLNVME','冬季']],
  bottom: ['下身',
    ['打褶西裝褲','GNTKIF','四季'], ['直筒牛仔褲','DBNKWG','四季'], ['百褶中長裙','THSPNI','春秋'],
    ['A 字中長裙','KIRGAC','四季'], ['工裝長褲','VKTGNA','四季']],
  outer: ['外套',
    ['西裝外套','NGTKIS','春秋'], ['丹寧夾克','DBNKIW','春秋'], ['針織開襟衫','IPHSRY','冬季'],
    ['繫帶風衣','TCVKNF','春秋'], ['連帽防風外套','AVKUMR','春秋']],
  dress: ['洋裝',
    ['繫帶襯衫洋裝','BNSTWI','四季'], ['T 恤洋裝','KGNDWP','夏季'], ['V 領裹身洋裝','RPAHNF','春秋'],
    ['方領無袖洋裝','KUIRSY','夏季'], ['口袋吊帶洋裝','VDKNTG','四季']],
  shoes: ['鞋履',
    ['樂福鞋','FKCIRN','四季'], ['低筒運動鞋','WKNLSE','四季'], ['瑪莉珍鞋','KRICTF','四季'],
    ['短靴','KFCTRG','冬季'], ['越野鞋','VGKNTM','四季']],
  bag: ['包款',
    ['托特包','CKTFIN','四季'], ['月牙斜背包','NISKEU','四季'], ['翻蓋小包','RIPFHC','四季'],
    ['硬挺手提包','KCTFAR','四季'], ['後背包','VKNGMA','四季']],
  accessory: ['配件',
    ['皮帶','FKCTRN','四季'], ['棒球帽','NWLVEU','四季'], ['絲巾','PHBRYS','四季'],
    ['太陽眼鏡','KFCARN','四季'], ['漁夫帽','IVNKTM','四季']],
};

export const GALLERY_ITEMS = Object.entries(ranges).flatMap(([kind,[category,...shapes]]) =>
  shapes.flatMap(([cut,codes,season],shape) => [...codes].map((code,offset) => {
    const index = shape * 6 + offset + 1;
    const slug = kind + '-' + String(index).padStart(2,'0');
    const [shade,color,colorHex] = palette[code];
    return {
      id: 'gallery-' + slug, kind, category, index, shape, style: STYLES[shape], cut, shade,
      name: shade + cut, color, colorHex, season, brand: '', image: './assets/gallery/' + slug + '.webp',
      source: 'demo', favorite: false,
    };
  }))
);

const featured = [
  ["AIR SPACE","方領羅紋上衣","K",1,"夏季","https://www.airspaceonline.com/tw/zh-hant/product/2441821038/001","2441821038"],
  ["AIR SPACE","高腰百褶短裙","T",1,"夏季","https://www.airspaceonline.com/tw/zh-hant/product/TW2540822001/001","TW2540822001"],
  ["AIR SPACE","短版牛仔外套","B",1,"春秋","https://www.airspaceonline.com/tw/zh-hant/product/2511826005/","2511826005"],
  ["AIR SPACE","削肩碎花長洋裝","I",2,"夏季","https://www.airspaceonline.com/tw/zh-hant/product/2321824016/003","2321824016"],
  ["CHANEL","滾邊針織上衣","I",0,"夏季","https://www.chanel.com/tw/fashion/p/P84080K12270UF837/top-mixed-fibers/","P84080"],
  ["CHANEL","精紡短裙","K",3,"四季","https://www.chanel.com/tw/fashion/p/P83345V7526494305/short-skirt-cotton-mixed-fibers/","P83345"],
  ["CHANEL","斜紋軟呢外套","P",2,"春秋","https://www.chanel.com/us/fashion/p/P83373V66368NN416/jacket-tweed/","P83373"],
  ["CHANEL","刺繡絲緞長洋裝","K",3,"夏季","https://www.chanel.com/tw/fashion/p/P82685V6269094305/long-dress-embroidered-silk-charmeuse/","P82685"],
  ["COMMON UNIQUE","抓皺澎袖襯衫","B",2,"春秋","https://en.common-unique.com/product/44-99-free-hidden-button-shirring-blouse/29203/?cate_no=211&display_group=1","Shirring Blouse"],
  ["COMMON UNIQUE","打褶傘襬長裙","I",2,"四季","https://en.common-unique.com/product/mollienne-pin-tuck-flare-long-skirt/31811/?cate_no=627&display_group=1","Mollienne"],
  ["COMMON UNIQUE","絨毛寬版開襟衫","H",2,"冬季","https://en.common-unique.com/product/made-harun-long-hair-fur-loose-cardigan/35638/?cate_no=65&display_group=1","Harun"],
  ["COMMON UNIQUE","滾邊百褶無袖洋裝","G",0,"夏季","https://en.common-unique.com/product/biden-pleated-coloring-sleeveless-dress/34987/?cate_no=198&display_group=1","Biden"],
  ["NATURALLY JOJO","皺褶短袖上衣","K",3,"夏季","https://www.naturally-jojo.com/product.ftl?PC=AC242WD008-88-M&agiCode=PTAGI05BKXJVYY6AYKZOEW8G56&cCode=0201","AC242WD008"],
  ["NATURALLY JOJO","高腰斜口袋寬褲","G",0,"四季","https://www.naturally-jojo.com/product.ftl?PC=AE252WF040-88-M&agiCode=PTAGI05FKUXFTBQD7QF3JFPFSQ&cCode=0204","AE252WF040"],
  ["NATURALLY JOJO","牛仔長版外套","N",1,"春秋","https://www.naturally-jojo.com/product.ftl?PC=AD244WH005-55-M&agiCode=PTAGI05DF0XLZJXHBA2UJZ6AM4&cCode=0205","AD244WH005"],
  ["NATURALLY JOJO","緞面洋裝","L",3,"四季","https://www.naturally-jojo.com/product.ftl?PC=AE252WE049-83-M&agiCode=PTAGI05G276K31WPYKYTXN40FU&cCode=0203","AE252WE049"],
  ["adidas","Samba OG","W",1,"四季","https://www.adidas.com/us/samba-og-shoes/B75806.html","Samba OG"],
  ["adidas","Gazelle Indoor","P",2,"四季","https://www.adidas.com/us/gazelle-indoor-shoes/KI7173.html","Gazelle Indoor"],
  ["adidas","Handball Spezial","N",1,"四季","https://www.adidas.com/us/handball-spezial-shoes/BD7633.html","Handball Spezial"],
  ["adidas","SL 72 OG","V",4,"四季","https://www.adidas.com/us/sl-72-og-shoes/JQ8377.html","SL 72 OG"],
  ["adidas","Superstar II","K",3,"四季","https://www.adidas.com/us/superstar-ii-shoes/KH8972.html","Superstar II"],
  ["adidas","Campus 00s","L",1,"四季","https://www.adidas.com/us/campus-00s-shoes/JH8793.html","Campus 00s"],
  ["New Balance","530","W",4,"四季","https://www.newbalance.com/pd/530/U530HFW-D-05.html","530"],
  ["New Balance","574 Core","G",1,"四季","https://www.newbalance.com/pd/574-core/WL574EVG-B-09.html","574 Core"],
  ["New Balance","327","I",1,"四季","https://www.newbalance.com/pd/327/WS327GD-B-065.html","327"],
  ["New Balance","9060","I",3,"四季","https://www.newbalance.com/pd/9060/U9060ECA-D-06.html","9060"],
  ["New Balance","1906R","L",4,"四季","https://www.newbalance.com/pd/1906r/M1906RER-D-15.html","1906R"],
  ["New Balance","990v6","G",1,"四季","https://www.newbalance.com/pd/made-in-usa-990v6/M990V6-43094-PMG-NA.html?dwvar_M990V6-43094-PMG-NA_style=M990GL6","990v6"],
  ["AAPE","圖案短袖 T 恤","W",1,"夏季","https://aape.com/products/aape-women-short-sleeve-t-shirt-logo-graphic-tee-aaptew1905xxq","Logo Graphic Tee"],
  ["AAPE","迷彩短版連帽外套","V",1,"春秋","https://aape.com/products/aape-women-crew-neck-knitwear-aapeunv-crop-camo-knit-zip-up-hoodie-aapknwe361xxr","Crop Camo Knit Zip-up Hoodie"],
  ["AAPE","寬版工裝褲","K",1,"四季","https://us.aape.com/collections/women/products/aapptw6711xxf","Logo Cargo Pants"],
  ["AAPE","拼袖棒球外套","N",1,"冬季","https://aape.com/collections/aape-college/products/aape-women-jackets-aapeunvs-varsity-jacket-aapjkw7759xxp","AAPEUNVS Varsity Jacket"],
  ["AAPE","刺繡棒球帽","K",1,"四季","https://us.aape.com/collections/aape/products/aapcpm5314xxo","AAPEUNVS Baseball Cap"],
  ["AAPE","尼龍斜背包","K",1,"四季","https://aape.com/products/aape-men-shoulder-bags-aapenow-moonface-logo-crossbody-bag-aapbgm5331xco","AAPENOW Crossbody Bag"],
];

export const BRAND_ITEMS = featured.map(([brand,cut,code,style,season,url,model],pos)=>{
  const series=pos<16?'boutique':pos<28?'sneakers':'streetwear';
  const kind=pos<16?['top','bottom','outer','dress'][pos%4]:pos<28?'shoes':['top','outer','bottom','outer','accessory','bag'][pos-28];
  const index=pos-(pos<16?0:pos<28?16:28)+1;
  const slug=series+'-'+String(index).padStart(2,'0');
  const [shade,color,colorHex]=palette[code];
  return {
    id:'gallery-'+slug,kind,series,category:ranges[kind][0],index,style:STYLES[style],
    name:shade+(kind==='shoes'?' '+brand+' ':'')+cut,cut,season,shade,color,colorHex,
    brand,ref:{brand,model,url},image:'./assets/gallery/'+slug+'.webp',source:'demo',favorite:false,
  };
});
export const CATALOG=[...BRAND_ITEMS,...GALLERY_ITEMS];

// Keep old backup URLs intact. Only substitute the legacy artwork at display time.
const replacements = new Map(Object.entries({
  'shirt-white':'top-01','tee-sage':'top-10','knit-cream':'top-13',
  'jeans-blue':'bottom-07','trousers-charcoal':'bottom-01','skirt-black':'bottom-19',
  'coat-tan':'outer-19','dress-olive':'dress-15','sneakers-white':'shoes-07',
  'loafers-brown':'shoes-01','bag-tan':'bag-01','cap-navy':'accessory-07',
}).map(([old,slug])=>['./assets/'+old+'.svg','./assets/gallery/'+slug+'.webp']));
export const productImage = path => path.startsWith('./assets/') ? (replacements.get(path)||path) : path;
