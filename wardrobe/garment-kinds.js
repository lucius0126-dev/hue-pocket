// Only these descriptors may leave the browser. Never send the owner's label.
const kinds = new Map([
  ['下身', new Set(['短裙','迷你裙','長裙','中長裙','裙','短褲','牛仔褲','褲','寬褲'])],
  ['外套', new Set(['長袖外套','短袖外套','背心','長大衣','長袖毛絨外套'])],
]);

export function allowedKind(category, name) {
  return kinds.get(category)?.has(name) ? name : undefined;
}

export function garmentKind(item) {
  if (!item || item.source === 'catalog') return;
  const { category, name, tryonKind } = item;
  if (tryonKind === '') return;
  const chosen = allowedKind(category, tryonKind);
  if (chosen) return chosen;
  if (typeof name !== 'string') return;
  const label = name.replace(/\s+/g, '');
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
  }
}
