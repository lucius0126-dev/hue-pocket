import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createStyling} from '../wardrobe/styling.js';
import {dailyLooks} from '../wardrobe/daily-looks.js';
import {STYLES} from '../wardrobe/gallery-data.js';
import {SHOWCASES} from '../wardrobe/recommend.js';

const bag={id:'public-bag',category:'包款',brand:'Test',name:'托特包',season:'四季',
  color:'黑色',colorHex:'#332e30',source:'catalog',price:500,currency:'TWD',
  url:'https://example.org/product',image:'https://example.org/bag.jpg'};
const personal={...bag,id:'private-item',source:'user'};
const unverified={...bag,id:'unverified',verifyPhoto:true};
const cards=html=>(html.match(/class="look"/g)||[]).length;
const ids=items=>items.map(i=>i.id);

function fixture(catalog={items:[bag,unverified],status:'ready'}) {
  let html,trial,worn;
  const render=()=>{ html=view.show([personal],'looks'); };
  const view=createStyling({catalog,esc:String,icon:()=>'',render,route:()=>'looks',
    trial:look=>{trial=look;},openTryOn:items=>{worn=items;}});
  const act=(action,value)=>view.act({action,value});
  render();
  return {render,act,get html(){return html;},
    filter:value=>view.change({dataset:{fit:'showStyle'},value}),
    check(looks){
      assert.equal(cards(html),looks.length);
      for(const [index,look] of looks.entries()) {
        act('try-look',String(index));
        act('tryon-look',String(index));
        assert.deepEqual(ids(trial.items),ids(look.items));
        assert.deepEqual(ids(worn),ids(look.items));
      }
    }};
}

test('today starts in Taiwan time and preserves style and card actions across batches and classic looks',t=>{
  let now=Date.parse('2026-12-14T15:59:59Z');
  t.mock.method(Date,'now',()=>now);
  const ui=fixture();
  assert.match(ui.html,/data-action="look-source" data-value="daily" aria-pressed="true">今日示範/);
  assert.match(ui.html,/data-action="next-examples"/);
  assert.match(ui.html,/datetime="2026-12-14"/);
  assert.match(ui.html,/data-id="public-bag"/);
  assert.doesNotMatch(ui.html,/private-item|unverified/);
  const first=dailyLooks([bag],'2026-12-14');
  ui.check(first);
  const selected=look=>look.style===STYLES[2];
  ui.filter(STYLES[2]);
  ui.check(first.filter(selected));
  ui.act('next-examples');
  assert.match(ui.html,/第 2 批/);
  const next=dailyLooks([bag],'2026-12-14',1).filter(selected);
  ui.check(next);
  ui.act('look-source','classic');
  assert.match(ui.html,/data-value="classic" aria-pressed="true">經典示範/);
  assert.doesNotMatch(ui.html,/next-examples|第 2 批/);
  ui.check(SHOWCASES.filter(selected));
  ui.act('look-source','daily');
  ui.check(next);
  now+=1000;
  ui.render();
  assert.match(ui.html,/datetime="2026-12-15".*第 1 批/);
  ui.check(dailyLooks([bag],'2026-12-15').filter(selected));
});

test('pending and failed catalogues keep classic looks available and retry restores public products',()=>{
  const catalog={items:[],status:'pending',retry(){this.status='pending';}};
  const ui=fixture(catalog);
  assert.match(ui.html,/正在載入品牌商品/);
  assert.equal(cards(ui.html),0);
  ui.act('look-source','classic');
  ui.check(SHOWCASES);
  assert.doesNotMatch(ui.html,/正在載入品牌商品/);
  catalog.status='failed';
  ui.act('look-source','daily');
  assert.match(ui.html,/data-action="retry-gallery"/);
  assert.equal(cards(ui.html),30);
  ui.act('retry-gallery');
  assert.match(ui.html,/正在載入品牌商品/);
  catalog.status='ready';
  catalog.items=[bag];
  ui.render();
  assert.match(ui.html,/data-id="public-bag"/);
  assert.equal(cards(ui.html),30);
});

test('midnight waits for a visible page and for the active fitting dialog to close',t=>{
  let now=Date.parse('2026-12-14T15:59:59Z'),timer,delay,open=true;
  t.mock.method(Date,'now',()=>now);
  const dialog=new EventTarget();
  const doc=Object.assign(new EventTarget(),{hidden:true,querySelector:()=>open?dialog:null});
  globalThis.document=doc;
  globalThis.window=Object.assign(new EventTarget(),{setTimeout(fn,ms){timer=fn;delay=ms;}});
  t.after(()=>{delete globalThis.window;delete globalThis.document;});
  // Exercise the rollover independently of price-label fetching.
  const ui=fixture({items:[],status:'pending'});
  assert.ok(delay>=1000 && delay<2000);
  now+=2000;
  const previous=timer;
  timer();
  assert.equal(timer,previous);
  doc.hidden=false;
  doc.dispatchEvent(new Event('visibilitychange'));
  assert.equal(timer,previous);
  open=false;
  dialog.dispatchEvent(new Event('close'));
  assert.ok(delay>86000000 && delay<86400000);
});
