if('serviceWorker' in navigator && !location.hash.includes('panel')) navigator.serviceWorker.register('/sw.js').catch(()=>{});
let deferred=null;
addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferred=e;showBtn()});
function showBtn(){
 if(localStorage.getItem('pwa-no')||matchMedia('(display-mode: standalone)').matches) return;
 const b=document.createElement('button');b.textContent='Instalar aplicación';
 b.style.cssText='position:fixed;right:16px;bottom:16px;z-index:9999;background:#d7263d;color:#fff;border:0;border-radius:999px;padding:12px 18px;font:700 15px system-ui;box-shadow:0 4px 16px rgba(0,0,0,.25)';
 b.onclick=async()=>{if(deferred){deferred.prompt();const r=await deferred.userChoice;if(r.outcome!=='accepted')localStorage.setItem('pwa-no','1');b.remove()}else{alert('En iPhone: toca Compartir y luego «Añadir a pantalla de inicio».')}};
 document.body.appendChild(b);
}
if(/iphone|ipad/i.test(navigator.userAgent)&&!matchMedia('(display-mode: standalone)').matches) addEventListener('load',showBtn);
addEventListener('offline',()=>{const d=document.createElement('div');d.id='pwa-off';d.textContent='Sin conexión: puede que la información no esté actualizada.';d.style.cssText='position:fixed;top:0;left:0;right:0;z-index:9999;background:#ffe69a;text-align:center;padding:8px;font:600 14px system-ui';document.body.appendChild(d)});
addEventListener('online',()=>document.getElementById('pwa-off')?.remove());
