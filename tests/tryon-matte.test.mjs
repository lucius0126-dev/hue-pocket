import test from 'node:test';
import assert from 'node:assert/strict';
import { matte } from '../wardrobe/tryon-matte.js';

const w=360,h=480;
const grey=[172,175,190],hair=[34,25,33],skin=[225,171,153];
function scene(){
  const rgba=new Uint8ClampedArray(w*h*4);
  function rect(x,y,width,height,color){
    for(let row=y;row<y+height;row++)for(let col=x;col<x+width;col++){
      rgba.set([...color,255],4*(row*w+col));
    }
  }
  rect(0,0,w,h,grey);
  const at=(x,y)=>[...rgba.slice(4*(y*w+x),4*(y*w+x+1))];
  return {rgba,rect,at};
}

test('thin foreground details survive regardless of the width used for label anchors',()=>{
  const {rgba,rect,at}=scene();
  rect(175,51,36,135,skin);
  rect(136,76,3,46,hair);
  rect(153,30,4,10,hair);
  const limits=matte(rgba,w,h);
  assert.equal(limits[35],undefined);
  assert.ok(at(154,35)[3]>245);
  assert.ok(at(137,100)[3]>245);
  assert.ok(at(165,100)[3]<5);
});
test('the space under the chin stays continuous through the narrowest row',()=>{
  const {rgba,rect,at}=scene();
  rect(150,46,56,41,skin);
  rect(153,87,4,3,skin);
  rect(184,81,32,72,skin);
  matte(rgba,w,h);
  assert.ok(at(154,88)[3]>240);
  assert.ok(at(163,88)[3]<8);
  assert.ok(at(164,90)[3]<8);
});
test('garment seams surrounded by fabric stay intact, with soft hair edges',()=>{
  const {rgba,rect,at}=scene();
  rect(118,130,124,125,[160,159,157]);
  rect(123,159,39,1,grey);
  rect(170,40,20,50,hair);
  rect(169,40,1,50,[103,100,111]);
  matte(rgba,w,h);
  assert.deepEqual(at(138,159),[...grey,255]);
  assert.ok(at(169,55)[3]>50&&at(169,55)[3]<210);
  assert.deepEqual(at(190,194),[160,159,157,255]);
});
test('non-studio photos use the soft frame and keep the centre intact',()=>{
  const {rgba,rect,at}=scene();
  rect(0,0,w,h,[245,241,231]);
  rect(155,115,56,202,grey);
  assert.deepEqual(matte(rgba,w,h),[]);
  assert.equal(at(0,100)[3],0);
  assert.deepEqual(at(178,206),[...grey,255]);
});
