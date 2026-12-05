const demoItems = [
  { id: 'demo-1', name: '純棉寬版襯衫', category: '上衣', color: '白色', colorHex: '#EDEFE8', season: '四季', image: './assets/shirt-white.svg', favorite: true },
  { id: 'demo-2', name: '鼠尾草綠圓領上衣', category: '上衣', color: '綠色', colorHex: '#95A787', season: '夏季', image: './assets/tee-sage.svg', favorite: false },
  { id: 'demo-3', name: '奶油色針織衫', category: '上衣', color: '米色', colorHex: '#DFD4BC', season: '冬季', image: './assets/knit-cream.svg', favorite: true },
  { id: 'demo-4', name: '經典直筒牛仔褲', category: '下身', color: '藍色', colorHex: '#6485A0', season: '四季', image: './assets/jeans-blue.svg', favorite: true },
  { id: 'demo-5', name: '炭灰打褶長褲', category: '下身', color: '灰色', colorHex: '#48534A', season: '四季', image: './assets/trousers-charcoal.svg', favorite: false },
  { id: 'demo-6', name: '黑色 A 字長裙', category: '下身', color: '黑色', colorHex: '#303A32', season: '春秋', image: './assets/skirt-black.svg', favorite: false },
  { id: 'demo-7', name: '暖沙色綁帶風衣', category: '外套', color: '棕色', colorHex: '#BC9D75', season: '春秋', image: './assets/coat-tan.svg', favorite: true },
  { id: 'demo-8', name: '橄欖綠 V 領洋裝', category: '洋裝', color: '綠色', colorHex: '#878F61', season: '夏季', image: './assets/dress-olive.svg', favorite: false },
  { id: 'demo-9', name: '日常白色休閒鞋', category: '鞋履', color: '白色', colorHex: '#EDF0E4', season: '四季', image: './assets/sneakers-white.svg', favorite: true },
  { id: 'demo-10', name: '可可棕樂福鞋', category: '鞋履', color: '棕色', colorHex: '#865D40', season: '四季', image: './assets/loafers-brown.svg', favorite: false },
  { id: 'demo-11', name: '焦糖色日常提袋', category: '包款', color: '棕色', colorHex: '#BC8D5C', season: '四季', image: './assets/bag-tan.svg', favorite: true },
  { id: 'demo-12', name: '深海藍棒球帽', category: '配件', color: '藍色', colorHex: '#3E5665', season: '四季', image: './assets/cap-navy.svg', favorite: false },
];

/** Create an independent, editable example closet. Images are original SVG illustrations. */
export function createDemoState() {
  const createdAt = '2026-12-05T04:00:00.000Z';
  return {
    version: 1,
    items: demoItems.map((item, index) => ({
      ...item,
      brand: '示範單品',
      createdAt: new Date(Date.parse(createdAt) + index * 60000).toISOString(),
      source: 'demo',
    })),
    outfits: [
      { id: 'demo-outfit-1', name: '輕鬆出門的週末', itemIds: ['demo-2', 'demo-4', 'demo-9', 'demo-12'], createdAt },
      { id: 'demo-outfit-2', name: '剛剛好的通勤日', itemIds: ['demo-1', 'demo-5', 'demo-7', 'demo-10', 'demo-11'], createdAt },
      { id: 'demo-outfit-3', name: '午後散步與咖啡', itemIds: ['demo-8', 'demo-9', 'demo-11'], createdAt },
    ],
    logs: [],
  };
}
