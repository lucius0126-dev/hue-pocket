const CACHE='hue-pocket-v8';const assets=['./','./index.html','./style.css','./app.js','./color.mjs','./recommendations.mjs','./trend-news.json','./manifest.webmanifest','./icon.svg','./icon-192.png','./icon-512.png'];
// The separate wardrobe app owns its requests. Never serve Hue Pocket's
// cached shell (or cache its large ML runtime) for this sibling route.
const wardrobePath=new URL('./wardrobe/',self.registration.scope).pathname;
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(assets))));
self.addEventListener('message',e=>{if(e.data==='SKIP_WAITING')self.skipWaiting()});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('hue-pocket-')&&k!==CACHE).map(k=>caches.delete(k))))));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(u.pathname===wardrobePath.slice(0,-1)||u.pathname.startsWith(wardrobePath))return;if(u.pathname===new URL('./trend-news.json',self.registration.scope).pathname)return;if(e.request.method!=='GET'||u.origin!==location.origin||!assets.some(a=>new URL(a,self.registration.scope).pathname===u.pathname))return;e.respondWith(fetch(e.request).then(r=>{if(r.ok&&r.type==='basic'&&!r.redirected){const copy=r.clone();caches.open(CACHE).then(c=>c.put(e.request,copy))}return r}).catch(()=>caches.match(e.request)))});
