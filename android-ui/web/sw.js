const CACHE='yildiz-ciftlik-web-128';
const assets=["index.html", "logo-512.png", "logo.png", "manifest.json?v=128", "style.css?v=128", "mobile.css?v=128", "login.css?v=128", "firebase-app-compat.js?v=128", "firebase-auth-compat.js?v=128", "firebase-database-compat.js?v=128", "offline-store.js?v=128", "besi-core.js?v=128", "excel.js?v=128", "script.js?v=128", "login.js?v=128", "mobile.js?v=128", "site.js?v=128"];
const scope=self.registration.scope;
const known=new Set(assets.map(a=>new URL(a,scope).href));
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  await cache.addAll(assets.map(a=>new Request(new URL(a,scope),{cache:'reload'})));
  await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const k of await caches.keys())if(k.startsWith('yildiz-ciftlik-')&&k!==CACHE)await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET'||!request.url.startsWith(scope))return;
  const url=new URL(request.url);url.search='';url.hash='';
  if(request.mode==='navigate'&&(url.href===scope||url.href===new URL('index.html',scope).href)){
    event.respondWith(fetch(request).catch(async()=> (await caches.open(CACHE)).match('index.html')));
  }else if(known.has(request.url)){
    event.respondWith(caches.open(CACHE).then(async cache=>(await cache.match(request))||fetch(request)));
  }
});
