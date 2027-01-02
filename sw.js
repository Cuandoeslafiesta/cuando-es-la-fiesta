const C='fiesta-pwa-v13';
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(['/','/manifest.webmanifest','/assets/icono-192.png','/assets/icono-512.png'])).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);
 if(e.request.method!=='GET'||u.origin!==location.origin) return;
 if(u.pathname.startsWith('/api/')&&u.pathname!=='/api/fiestas') return;
 if(u.hash.includes('panel')) return;
 e.respondWith(fetch(e.request).then(r=>{if(r.ok){const cp=r.clone();caches.open(C).then(c=>c.put(e.request,cp))}return r}).catch(async()=>{
   const hit=await caches.match(e.request);
   if(hit) return hit;
   if(e.request.mode==='navigate') return new Response('<!doctype html><html lang="es"><meta charset="utf-8"><title>Sin conexión</title><body style="font-family:system-ui;text-align:center;padding:40px"><h1>Sin conexión</h1><p>Estás viendo la versión guardada, que puede no estar actualizada. Vuelve a intentarlo con conexión.</p>',{headers:{'Content-Type':'text/html; charset=utf-8'}});
   return Response.error();
 }));
});
