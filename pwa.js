if('serviceWorker' in navigator && !location.hash.includes('panel')) navigator.serviceWorker.register('/sw.js').catch(()=>{});
let deferred=null;
addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferred=e;showBtn()});
function showBtn(){
 if(matchMedia('(display-mode: standalone)').matches||document.getElementById('btn-instalar')) return;
 const b=document.createElement('button');b.id='btn-instalar';b.textContent='Instalar aplicación';
 b.style.cssText='display:block;margin:24px auto;background:#0b2a5b;color:#fff;border:0;border-radius:999px;padding:12px 22px;font:700 15px system-ui;cursor:pointer';
 b.onclick=async()=>{if(deferred){deferred.prompt();const r=await deferred.userChoice;if(r.outcome!=='accepted')localStorage.setItem('pwa-no',String(Date.now()))}else{alert('En iPhone: toca Compartir y luego «Añadir a pantalla de inicio».')}};
 const f=document.querySelector('footer'); if(f)f.parentNode.insertBefore(b,f); else document.body.appendChild(b);
}
if(/iphone|ipad/i.test(navigator.userAgent)&&!matchMedia('(display-mode: standalone)').matches) addEventListener('load',showBtn);
addEventListener('offline',()=>{const d=document.createElement('div');d.id='pwa-off';d.textContent='Sin conexión: puede que la información no esté actualizada.';d.style.cssText='position:fixed;top:0;left:0;right:0;z-index:9999;background:#ffe69a;text-align:center;padding:8px;font:600 14px system-ui';document.body.appendChild(d)});
addEventListener('online',()=>document.getElementById('pwa-off')?.remove());
// Cinta de fiestas cercanas: sustituye los nombres fijos por las próximas en fecha.
(async()=>{try{
 const r=await fetch('/api/fiestas?year='+new Date().getFullYear()); if(!r.ok) return;
 const d=await r.json(); const list=(d.fiestas||d||[]).filter(f=>f&&(f.name||f.nombre));
 const now=new Date(); const scored=list.map(f=>{
   const m=f.month||f.mes, day=f.day||f.dia; if(!m||!day) return null;
   let dt=new Date(now.getFullYear(),m-1,day); const hoy=new Date(now.getFullYear(),now.getMonth(),now.getDate()); if(dt<hoy) dt=new Date(now.getFullYear()+1,m-1,day);
   return {name:f.name||f.nombre,dt};
 }).filter(Boolean).sort((a,b)=>a.dt-b.dt).slice(0,12);
 if(!scored.length) return;
 const names=scored.map(s=>s.name);
 const apply=()=>{const el=document.querySelector('.marquee'); if(!el) return false;
   el.querySelectorAll('span').forEach(sp=>{sp.innerHTML=names.map(n=>'<span>'+n.replace(/</g,'&lt;')+'</span>').join('<span>✦</span>')});
   return true};
 if(!apply()){const iv=setInterval(()=>{if(apply())clearInterval(iv)},500); setTimeout(()=>clearInterval(iv),10000)}
}catch(e){}})();
// Legibilidad: textos corridos en grafía normal, títulos y botones en mayúsculas.
(()=>{const st=document.createElement('style');st.textContent='body,p,li,span,div{text-transform:none}h1,h2,h3,h4,button,.font-display{text-transform:uppercase}';document.head.appendChild(st)})();
// Estadísticas de visitas (Vercel Analytics, sin cookies).
(()=>{if(location.hash.includes('panel'))return;const s=document.createElement('script');s.defer=true;s.src='/_vercel/insights/script.js';document.head.appendChild(s)})();
// Foto de portada elegida por Heaclef en su panel (ficha PORTADA PRINCIPAL).
(async()=>{try{const r=await fetch('/api/portada');const d=await r.json();if(!d.url)return;
 const apply=()=>{const img=[...document.images].find(i=>i.src.includes('feria-abril'));if(img){img.src=d.url;return true}return false};
 if(!apply()){const iv=setInterval(()=>{if(apply())clearInterval(iv)},500);setTimeout(()=>clearInterval(iv),10000)}
}catch(e){}})();
// Botón compartir la app.
(()=>{if(location.hash.includes('panel'))return;const b=document.createElement('button');b.textContent='↗ Compartir la app';
b.style.cssText='position:fixed;right:16px;bottom:16px;z-index:9999;background:#c1272d;color:#fff;border:0;border-radius:999px;padding:14px 20px;font-weight:800;font-size:15px;box-shadow:0 8px 24px rgba(0,0,0,.35);cursor:pointer';
b.onclick=async()=>{const data={title:'¿Cuándo es la fiesta de?',text:'Todas las fiestas de España, que no se te pase ninguna',url:'https://cuando-es-la-fiesta.vercel.app/'};
 if(navigator.share){try{await navigator.share(data)}catch(e){}}else{await navigator.clipboard.writeText(data.url);b.textContent='✓ Enlace copiado';setTimeout(()=>b.textContent='↗ Compartir la app',2000)}};
let sx=null;b.addEventListener('touchstart',e=>sx=e.touches[0].clientX,{passive:true});
b.addEventListener('touchmove',e=>{if(sx!==null&&Math.abs(e.touches[0].clientX-sx)>60){b.style.transition='transform .3s,opacity .3s';b.style.transform='translateX(120%)';b.style.opacity='0';setTimeout(()=>b.remove(),320);sx=null}},{passive:true});
document.body.appendChild(b)})();
