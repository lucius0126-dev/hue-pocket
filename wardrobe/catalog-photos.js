// The item viewer and the try-on worker share this exact-host allowlist.
const hosts = new Set([
  'images.airspaceonline.com','www.naturally-jojo.com','aape.com','img.91app.com',
  'image.uniqlo.com','realyou.com.tw','img.yec.tw','www.prada.com',
  'media.assets.burberry.com','www.longchamp.com','assets.hermes.com',
  'www.miumiu.com','s7e5a.scene7.com','static.nike.com',
  's7d2.scene7.com','www.tumi.com.tw','www.ll-porter.com',
  'www.charleskeith.com','shoplineimg.com',
  'pics.meierq.com','pics.mercci22.tw','pics.mouggan.com','pics.pzcdn.tw',
  'photo.queenshop.com.tw','static.daf-shoes.com','photo.robinmaybag.com',
]);

export function allowsCatalogPhoto(url) {
  return url.protocol==='https:' && !url.username && !url.password &&
    !url.port && hosts.has(url.hostname);
}
