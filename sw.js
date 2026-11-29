const CACHE_NAME = 'yildiz-ciftlik-v23';
const CORE = ['index.html','offline-store.js','besi-core.js','ration-advisor.js','script.js?v=23','style.css?v=23','manifest.json','logo.png','logo-512.png'];
const SDK = ['app','auth','database'].map(x=>'https://www.gstatic.com/firebasejs/10.8.0/firebase-'+x+'-compat.js');
self.addEventListener('install', e=>e.waitUntil((async()=>{const c=await caches.open(CACHE_NAME); await c.addAll(CORE); await Promise.all(SDK.map(u=>c.add(u))); await self.skipWaiting();})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys()) if(k.startsWith('yildiz-ciftlik-')&&k!==CACHE_NAME) await caches.delete(k); await self.clients.claim();})()));
self.addEventListener('fetch',e=>{
 const r=e.request,u=new URL(r.url); if(r.method!=='GET') return;
 const sdk=SDK.includes(r.url); if(!sdk && u.origin!==self.location.origin) return;
 if(!sdk && r.mode!=='navigate' && !CORE.some(x=>new URL(x,self.registration.scope).href===r.url)) return;
 e.respondWith((async()=>{const c=await caches.open(CACHE_NAME); try {if(sdk){const hit=await c.match(r);if(hit)return hit;} const res=await fetch(r); if(res.ok) await c.put(r,res.clone()); return res;} catch(err){const cached=await c.match(r); if(cached) return cached; if(r.mode==='navigate') return c.match('index.html'); throw err;}})());
});
