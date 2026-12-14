import test from 'node:test';
import assert from 'node:assert/strict';
import { SHOWCASES } from '../wardrobe/recommend.js';
import { layout } from '../wardrobe/tryon-lookbook.js';

const inside=([x,y,w,h])=>x>=0&&y>=0&&w>0&&h>0&&x+w<=1620&&y+h<=2160;
const overlap=([x,y,w,h],[a,b,c,d])=>x<a+c&&x+w>a&&y<b+d&&y+h>b;
test('all sample looks have non-overlapping, tappable labels in each view',()=>{
  for(const {items,title} of SHOWCASES){
    for(const angle of ['front','side','back']){
      const slots=layout(items,angle);
      assert.equal(slots.length,items.length);
      slots.forEach((slot,i)=>{
        assert.equal(slot.item,items[i]);
        assert.ok(inside(slot.hit)&&inside(slot.label),title);
        assert.ok(slot.extra.every(inside));
        assert.ok(!slots.slice(i+1).some(other=>overlap(slot.label,other.label)),title);
      });
    }
  }
});
test('both shoes open the chosen SKU, hidden pieces keep labels without a spurious pointer',()=>{
  const {items}=SHOWCASES[6];
  for(const angle of ['front','side','back']){
    const slots=layout(items,angle);
    const shoe=slots.find(slot=>slot.kind==='shoes');
    const [x,y,w,h]=shoe.hit;
    assert.equal(shoe.item.id,'gallery-sneakers-09');
    assert.ok(x<710&&x+w>910&&y<1930&&y+h>2020);
    assert.equal(slots.find(slot=>slot.kind==='top').obscured,angle!=='front');
  }
  const glasses=layout([{category:'配件',name:'太陽眼鏡'}],'back')[0];
  assert.equal(glasses.obscured,true);
});
