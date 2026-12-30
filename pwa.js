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
// Fase 1: fiestas cerca de ti + sello fecha verificada.
(()=>{if(location.hash.includes('panel'))return;
const CAP={'Toledo':[39.86,-4.02],'Madrid':[40.42,-3.7],'Sevilla':[37.39,-5.99],'Valencia':[39.47,-0.38],'Alicante':[38.35,-0.48],'Zaragoza':[41.65,-0.89],'Cantabria':[43.46,-3.81],'Illes Balears':[39.57,2.65],'Santa Cruz de Tenerife':[28.47,-16.25],'Las Palmas':[28.12,-15.43],'Cádiz':[36.53,-6.29],'Córdoba':[37.88,-4.77],'Huelva':[37.26,-6.95],'Navarra':[42.81,-1.64],'Murcia':[37.99,-1.13],'Pontevedra':[42.43,-8.64],'A Coruña':[43.36,-8.4],'Asturias':[43.36,-5.85],'León':[42.6,-5.57],'Salamanca':[40.97,-5.66],'Cáceres':[39.47,-6.37],'Badajoz':[38.88,-6.97],'Albacete':[38.99,-1.86],'Ciudad Real':[38.98,-3.93],'Cuenca':[40.07,-2.13],'Guadalajara':[40.63,-3.17],'Segovia':[40.95,-4.11],'Ávila':[40.65,-4.7],'Burgos':[42.34,-3.7],'Palencia':[42.01,-4.53],'Valladolid':[41.65,-4.72],'Zamora':[41.5,-5.74],'Soria':[41.76,-2.47],'La Rioja':[42.47,-2.45],'Álava':[42.85,-2.67],'Bizkaia':[43.26,-2.93],'Gipuzkoa':[43.32,-1.98],'Barcelona':[41.39,2.17],'Girona':[41.98,2.82],'Lleida':[41.61,0.62],'Tarragona':[41.12,1.24],'Huesca':[42.14,-0.41],'Teruel':[40.35,-1.11],'Castellón':[39.99,-0.05],'Almería':[36.84,-2.46],'Granada':[37.18,-3.6],'Jaén':[37.77,-3.79],'Málaga':[36.72,-4.42],'Ourense':[42.34,-7.86],'Lugo':[43.01,-7.56]};
const sec=document.createElement('section');sec.style.cssText='max-width:1100px;margin:28px auto;padding:0 16px';
sec.innerHTML='<button id="cerca" style="width:100%;background:#0b6e7f;color:#fff;border:0;border-radius:999px;padding:16px;font-weight:800;font-size:17px;cursor:pointer">📍 Fiestas cerca de ti esta semana</button><div id="cerca-res" style="margin-top:14px"></div>';
sec.querySelectorAll('[data-fiesta]').forEach(r=>r.onclick=()=>{const inp=[...document.querySelectorAll('input')].find(i=>/TOLEDO/i.test(i.placeholder||''));if(inp){inp.focus();document.execCommand('selectAll',false,null);document.execCommand('insertText',false,r.dataset.fiesta);inp.dispatchEvent(new Event('input',{bubbles:true}));let n=0;const iv=setInterval(()=>{const cards=[...document.querySelectorAll('*')].filter(e=>e.children.length===0&&e.textContent.trim().toLowerCase().replace(/[^a-záéíóúñ ]/g,'').trim()===r.dataset.fiesta.toLowerCase());const btn=cards.map(c=>{let a=c;for(let k=0;k<6&&a;k++){const b=[...a.querySelectorAll('button,a')].find(x=>/ver ficha/i.test(x.textContent));if(b&&a.textContent.includes(r.dataset.fecha))return b;a=a.parentElement}return null}).find(Boolean);if(btn){clearInterval(iv);btn.click()}else if(++n>20){clearInterval(iv);inp.scrollIntoView({behavior:'smooth',block:'center'})}},300)}});
const place=()=>{const inp=[...document.querySelectorAll('input')].find(i=>/TOLEDO/i.test(i.placeholder||''));const t=inp&&inp.closest('section,div');if(t&&t.parentNode){t.parentNode.insertBefore(sec,t);sec.style.padding='0';return true}return false};
if(!place()){const iv=setInterval(()=>{if(place())clearInterval(iv)},600);setTimeout(()=>clearInterval(iv),10000)}
sec.querySelector('#cerca').onclick=()=>{
 const res=sec.querySelector('#cerca-res');res.textContent='Buscando tu ubicación…';
 const timer=setTimeout(()=>{res.innerHTML='No llegó tu ubicación. Elige tu provincia: <select id="cerca-prov" style="padding:10px;border-radius:10px">'+Object.keys(CAP).sort().map(p=>'<option>'+p+'</option>').join('')+'</select> <button id="cerca-go" style="padding:10px 16px;border-radius:999px;border:0;background:#0b6e7f;color:#fff;font-weight:700">Ver</button>';res.querySelector('#cerca-go').onclick=()=>show(CAP[res.querySelector('#cerca-prov').value])},8000);
 const show=async c=>{clearTimeout(timer);const la=c[0],lo=c[1];
  const d=await (await fetch('/api/fiestas?year='+new Date().getFullYear())).json();
  const now=new Date(),hoy=new Date(now.getFullYear(),now.getMonth(),now.getDate());
  const dist=(a,b)=>{const R=6371,t=x=>x*Math.PI/180;const h=Math.sin(t(b[0]-a[0])/2)**2+Math.cos(t(a[0]))*Math.cos(t(b[0]))*Math.sin(t(b[1]-a[1])/2)**2;return 2*R*Math.asin(Math.sqrt(h))};
  const list=(d.fiestas||[]).map(f=>{let dt=new Date(hoy.getFullYear(),+f.mes-1,+f.dia);if(dt<hoy)dt=new Date(hoy.getFullYear()+1,+f.mes-1,+f.dia);
   const cap=CAP[f.provincia]||CAP[f.comunidad];return{f,dt,km:cap?Math.round(dist([la,lo],cap)):9999}})
   .filter(x=>(x.dt-hoy)/864e5<=7&&x.km<=100).sort((a,b)=>a.km-b.km).slice(0,6);
  res.innerHTML=list.length?list.map(x=>'<div style="background:var(--surface,#222);border-radius:16px;padding:14px;margin:8px 0"><b>'+x.f.nombre+'</b> · '+x.dt.toLocaleDateString('es-ES',{day:'numeric',month:'long'})+' · a unos '+x.km+' km</div>').join('')
   :'<p>No hay fiestas publicadas esta semana a menos de 100 km. Mira las más cercanas en la cinta amarilla.</p>';
 };
 navigator.geolocation.getCurrentPosition(pos=>show([pos.coords.latitude,pos.coords.longitude]),()=>{clearTimeout(timer);res.textContent='Ubicación no disponible. Pulsa de nuevo y elige tu provincia.'},{timeout:8000,maximumAge:600000});
};
// Sello verificada en tarjetas con fecha confirmada
const seal=()=>document.querySelectorAll('span,div').forEach(el=>{if(el.children.length===0&&/Fecha \d{4} confirmada/.test(el.textContent)&&!el.dataset.v){el.dataset.v=1;el.textContent+=' · ✓ Verificada'}});
setInterval(seal,1500);seal();
})();
// Ocultar pastilla amarilla que tapaba la roja
setInterval(()=>{document.querySelectorAll('*').forEach(el=>{const t=el.textContent.trim();if(t.length<22&&/faltan? [0-9]+ d/i.test(t)&&!el.closest('#cuenta-regresiva'))el.style.setProperty('display','none','important')})},800);// Sección cuenta regresiva fiestas más próximas
(async()=>{if(location.hash.includes('panel')||document.getElementById('cuenta-regresiva'))return;
try{const d=await(await fetch('/api/fiestas?year='+new Date().getFullYear())).json();
const hoy=new Date();hoy.setHours(0,0,0,0);
const list=(d.fiestas||[]).map(f=>{let dt=new Date(hoy.getFullYear(),+f.mes-1,+f.dia);if(dt<hoy)dt=new Date(hoy.getFullYear()+1,+f.mes-1,+f.dia);return{f,dt,dias:Math.round((dt-hoy)/864e5)}}).sort((a,b)=>a.dias-b.dias).slice(0,5);
const sec=document.createElement('section');sec.id='cuenta-regresiva';sec.style.cssText='max-width:1100px;margin:24px auto;padding:0 16px';
sec.innerHTML='<h2 style="font-size:28px;margin:0 0 14px">⏳ Cuenta regresiva</h2>'+list.map(x=>'<div data-fiesta="'+x.f.nombre+'" data-fecha="'+x.dt.toLocaleDateString('es-ES',{day:'numeric',month:'long'})+'" style="cursor:pointer;display:flex;justify-content:space-between;gap:12px;align-items:center;background:var(--surface,#1c1c1c);border-radius:18px;padding:16px;margin:10px 0"><div style="flex:1"><b style="font-size:18px">'+x.f.nombre+'</b><br><span style="opacity:.8">'+x.dt.toLocaleDateString('es-ES',{day:'numeric',month:'long'})+'</span></div><span style="background:#f2b705;color:#111;font-weight:800;border-radius:999px;padding:10px 16px;white-space:nowrap;min-width:150px;text-align:center">'+(x.dias===0?'¡Es hoy!':x.dias===1?'Falta 1 día':'Faltan '+x.dias+' días')+'</span></div>').join('');
sec.querySelectorAll('[data-fiesta]').forEach(r=>r.onclick=()=>{const inp=[...document.querySelectorAll('input')].find(i=>/TOLEDO/i.test(i.placeholder||''));if(inp){inp.focus();document.execCommand('selectAll',false,null);document.execCommand('insertText',false,r.dataset.fiesta);inp.dispatchEvent(new Event('input',{bubbles:true}));let n=0;const iv=setInterval(()=>{const cards=[...document.querySelectorAll('*')].filter(e=>e.children.length===0&&e.textContent.trim().toLowerCase().replace(/[^a-záéíóúñ ]/g,'').trim()===r.dataset.fiesta.toLowerCase());const btn=cards.map(c=>{let a=c;for(let k=0;k<6&&a;k++){const b=[...a.querySelectorAll('button,a')].find(x=>/ver ficha/i.test(x.textContent));if(b&&a.textContent.includes(r.dataset.fecha))return b;a=a.parentElement}return null}).find(Boolean);if(btn){clearInterval(iv);btn.click()}else if(++n>20){clearInterval(iv);inp.scrollIntoView({behavior:'smooth',block:'center'})}},300)}});
const place=()=>{const inp=[...document.querySelectorAll('input')].find(i=>/TOLEDO/i.test(i.placeholder||''));const t=inp&&inp.closest('section,div');if(t&&t.parentNode){t.parentNode.insertBefore(sec,t);return true}return false};
if(!place()){const iv=setInterval(()=>{if(place())clearInterval(iv)},600);setTimeout(()=>clearInterval(iv),10000)}
}catch(e){}})();

// Selector de años: solo año actual y 24 meses por delante
(function(){const fix=()=>{const y=new Date().getFullYear();document.querySelectorAll('select').forEach(s=>{[...s.options].forEach(o=>{const v=parseInt(o.value||o.textContent);if(v>=2020&&v<=2100&&(v<y||v>y+2))o.remove()})})};setInterval(fix,1000);fix()})();
