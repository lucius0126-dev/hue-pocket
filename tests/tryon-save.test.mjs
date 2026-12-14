import assert from 'node:assert/strict';
import test from 'node:test';
import { jpegFile, canSharePhoto } from '../wardrobe/tryon-save.js';

const bytes = Buffer.from([0xff,0xd8,0xff,0xfe,0,6,0,0x7f,0x80,0xfe,0xff,0xd9]);
const url = 'data:image/jpeg;base64,' + bytes.toString('base64');

test('JPEG export preserves binary bytes, filename and MIME type', async () => {
  const file = jpegFile(url);
  assert.ok(file instanceof File);
  assert.equal(file.name, 'wardrobe-tryon.jpg');
  assert.equal(jpegFile(url, 'side').name, 'wardrobe-tryon-side.jpg');
  assert.equal(jpegFile(url, 'back').name, 'wardrobe-tryon-back.jpg');
  assert.equal(jpegFile(url, 'other').name, 'wardrobe-tryon.jpg');
  assert.equal(file.type, 'image/jpeg');
  assert.deepEqual(Buffer.from(await file.arrayBuffer()), bytes);
});

test('JPEG export rejects non-JPEG data URLs and ordinary URLs', () => {
  for (const input of [url.replace('image/jpeg','image/png'), 'data:text/plain;base64,QQ==', 'https://example.org/picture.jpg']) {
    assert.throws(() => jpegFile(input));
  }
});

test('share support is checked with the exported file without opening the share sheet', () => {
  const file = jpegFile(url);
  let payload;
  const nav = { share:assert.fail, canShare(data) { payload = data; return true; } };
  assert.equal(canSharePhoto(nav,file), true);
  assert.deepEqual(payload, {files:[file]});
  assert.equal(payload.files[0], file);
});

test('unavailable, unsupported and throwing file sharing checks fall back safely', () => {
  const file = jpegFile(url);
  const share = assert.fail;
  for (const nav of [{}, {share}, {canShare:()=>true}, {share,canShare:()=>false},
    {share,canShare(){ throw new TypeError('File sharing unavailable'); }}]) {
    assert.equal(canSharePhoto(nav,file), false);
  }
});
