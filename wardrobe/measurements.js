const KEY = 'wardrobe-optional-measures-v1';
const fields = [
  ['height','身高','赤腳直立，從頭頂量到地面'],
  ['shoulder','肩寬','經背部從左肩點量到右肩點'],
  ['chest','胸圍','沿胸部最豐滿處水平繞一圈'],
  ['waist','腰圍','沿自然腰線水平繞一圈'],
  ['hip','臀圍','沿臀部最寬處水平繞一圈'],
  ['inseam','褲內長','從合身長褲的褲襠沿內側量到褲腳'],
  ['arm','袖長','從肩點經微彎手肘量到手腕'],
  ['thigh','大腿圍','繞大腿最寬處水平量一圈'],
  ['foot','足長','站立量腳跟到最長腳趾，兩腳取較長值'],
  ['width','足寬','站立平量前腳掌最寬處'],
];
const ease=['合身','適中','寬鬆'];
const sizes=['XXS','XS','S','M','L','XL','2XL','3XL','4XL'];
const preferences=[['fit','偏好版型',ease],['top','常穿上衣',sizes],['bottom','常穿下身',sizes]];
function read() {
  try {
    const saved=JSON.parse(localStorage.getItem(KEY));
    return saved && typeof saved==='object'?saved:{};
  } catch { return {}; }
}
function shownValues(profile) {
  return [...fields.filter(([key])=>Number.isFinite(profile[key])).map(([key,label])=>label+' '+profile[key]+' cm'),
    ...preferences.filter(([key,,options])=>options.includes(profile[key])).map(([key,label])=>label+' '+profile[key])];
}
export function summary() {
  return shownValues(read()).join('　');
}
export function measurementsDialog(openModal) {
  const data=read();
  openModal('我的尺寸',`<form id="measures-form">
    <div class="modal-body">
      <p class="fit-note">全部選填，單位為公分。圍度量一整圈，皮尺貼身留出自然呼吸空間。</p>
      <div class="form-grid">${fields.map(([key,label,hint])=>`<label class="field">${label}
        <input type="number" inputmode="decimal" name="${key}" min="0.1" max="350" step="0.1" placeholder="cm" value="${Number.isFinite(data[key])?data[key]:''}">
        <small>${hint}</small></label>`).join('')}
      ${preferences.map(([key,label,values])=>`<label class="field">${label}<select name="${key}"><option value="">未填寫</option>
        ${values.map(v=>`<option ${data[key]===v?'selected':''}>${v}</option>`).join('')}</select></label>`).join('')}</div>
      <p class="form-hint">只保存在此瀏覽器，不會上傳給品牌或包含在衣櫥備份中。可在「品牌選品」對照各家尺寸表。</p>
    </div>
    <div class="modal-footer"><button type="button" class="button ghost danger" data-action="erase-measures">清除尺寸</button>
      <button type="submit" class="button primary">儲存尺寸</button></div></form>`);
}
export function storeMeasurements(form) {
  if (!form) {localStorage.removeItem(KEY);return;}
  const data=new FormData(form),profile={};
  for(const [key] of fields) {
    const n=Number(data.get(key));
    if (Number.isFinite(n) && n>0 && n<=350) profile[key]=n;
  }
  for(const [key,,options] of preferences) if(options.includes(data.get(key))) profile[key]=data.get(key);
  if(shownValues(profile).length) localStorage.setItem(KEY,JSON.stringify(profile));
  else localStorage.removeItem(KEY);
}
