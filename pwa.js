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
setInterval(()=>{document.querySelectorAll('*').forEach(el=>{const t=el.textContent.trim();if(t.length<22&&/faltan? [0-9]+ d/i.test(t)&&(!el.closest('#cuenta-regresiva')&&!el.dataset.dias))el.style.setProperty('display','none','important')})},800);// Sección cuenta regresiva fiestas más próximas
(async()=>{return;if(location.hash.includes('panel')||document.getElementById('cuenta-regresiva'))return;
try{const d=await(await fetch('/api/fiestas?year='+new Date().getFullYear())).json();
const hoy=new Date();hoy.setHours(0,0,0,0);
const list=(d.fiestas||[]).map(f=>{let dt=new Date(hoy.getFullYear(),+f.mes-1,+f.dia);if(dt<hoy)dt=new Date(hoy.getFullYear()+1,+f.mes-1,+f.dia);return{f,dt,dias:Math.round((dt-hoy)/864e5)}}).sort((a,b)=>a.dias-b.dias).slice(0,5);
const sec=document.createElement('section');sec.id='cuenta-regresiva';sec.style.cssText='max-width:1100px;margin:24px auto;padding:0 16px';
sec.innerHTML='<h2 style="font-size:28px;margin:0 0 14px">⏳ Cuenta regresiva</h2>'+list.map(x=>'<div data-fiesta="'+x.f.nombre+'" data-fecha="'+x.dt.toLocaleDateString('es-ES',{day:'numeric',month:'long'})+'" style="cursor:pointer;display:flex;justify-content:space-between;gap:12px;align-items:center;background:var(--surface,#1c1c1c);border-radius:18px;padding:16px;margin:10px 0"><div style="flex:1"><b style="font-size:18px">'+x.f.nombre+'</b><br><span style="opacity:.8">'+x.dt.toLocaleDateString('es-ES',{day:'numeric',month:'long'})+'</span></div><span style="background:#f2b705;color:#111;font-weight:800;border-radius:999px;padding:10px 16px;white-space:nowrap;min-width:150px;text-align:center">'+(x.dias===0?'¡Es hoy!':x.dias===1?'Falta 1 día':'Faltan '+x.dias+' días')+'</span></div>').join('');
sec.querySelectorAll('[data-fiesta]').forEach(r=>r.onclick=()=>{const inp=[...document.querySelectorAll('input')].find(i=>/TOLEDO/i.test(i.placeholder||''));if(inp){inp.focus();document.execCommand('selectAll',false,null);document.execCommand('insertText',false,r.dataset.fiesta);inp.dispatchEvent(new Event('input',{bubbles:true}));let n=0;const iv=setInterval(()=>{const cards=[...document.querySelectorAll('*')].filter(e=>e.children.length===0&&e.textContent.trim().toLowerCase().replace(/[^a-záéíóúñ ]/g,'').trim()===r.dataset.fiesta.toLowerCase());const btn=cards.map(c=>{let a=c;for(let k=0;k<6&&a;k++){const b=[...a.querySelectorAll('button,a')].find(x=>/ver ficha/i.test(x.textContent));if(b&&a.textContent.includes(r.dataset.fecha))return b;a=a.parentElement}return null}).find(Boolean);if(btn){clearInterval(iv);btn.click()}else if(++n>20){clearInterval(iv);inp.scrollIntoView({behavior:'smooth',block:'center'})}},300)}});
const place=()=>{const inp=[...document.querySelectorAll('input')].find(i=>/TOLEDO/i.test(i.placeholder||''));const t=inp&&inp.closest('section,div');if(t&&t.parentNode){t.parentNode.insertBefore(sec,t);return true}return false};
if(!place()){const iv=setInterval(()=>{if(place())clearInterval(iv)},600);setTimeout(()=>clearInterval(iv),10000)}
}catch(e){}})();

(()=>{if(location.hash.includes('panel'))return;const f=()=>{document.querySelectorAll('span,div,p').forEach(el=>{return;if(el.children.length)return;const m=el.textContent.trim().match(/^(?:En (\d+) días?|¡Es hoy!)$/);if(!m)return;const n=m[1]==null?0:+m[1];el.dataset.dias='1';el.textContent=n===0?'¡Es hoy!':n===1?'Falta 1 día':'Faltan '+n+' días';el.style.cssText+=';background:#f6c453;color:#0B2A5B;border-radius:999px;padding:4px 12px;font-weight:800;display:inline-block'});};f();setInterval(f,1000)})(); (()=>{if(location.hash.includes('panel'))return;const f=()=>{const h=[...document.querySelectorAll('h1,h2,h3,div,span')].find(e=>e.children.length===0&&/Y JUSTO DESPUÉS/i.test(e.textContent));if(!h)return;const sec=h.closest('section')||h.parentElement;sec.querySelectorAll('button').forEach(b=>{if(b.dataset.diasOk)return;const w=document.createTreeWalker(b,NodeFilter.SHOW_TEXT);let nd;while(nd=w.nextNode()){const m=nd.nodeValue.match(/En (\d+) días?/);if(m){const n=+m[1];const s=document.createElement('span');s.dataset.dias='1';s.textContent=n===0?'¡Es hoy!':n===1?'Falta 1 día':'Faltan '+n+' días';s.style.cssText='background:#f6c453;color:#0B2A5B;border-radius:999px;padding:4px 12px;font-weight:800;display:inline-block;margin-left:8px';const parts=nd.nodeValue.split(m[0]);nd.nodeValue=parts[0].replace(/·\s*$/,'');nd.parentNode.insertBefore(s,nd.nextSibling);if(parts[1])s.after(document.createTextNode(parts[1]));b.dataset.diasOk='1';break}}})};f();setInterval(f,1000)})(); (()=>{const norm=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();if(location.hash.includes('panel')){let datos=null,sug=null;const load=async()=>{try{if(!datos){const r=await fetch('/api/panel?action=datos',{headers:{'X-Panel-Fiestas':'1'}});if(r.ok)datos=(await r.json()).fiestas||[]}if(!sug){const t=await(await fetch('/assets/usuarios-entes-organizaciones.csv')).text();const ls=t.trim().split(String.fromCharCode(10));const d=ls[0].includes(';')?';':',';sug=ls.slice(1).map(l=>l.split(d))}}catch(e){}};const tick=async()=>{if(document.getElementById('redes-oficiales'))return;const guardar=[...document.querySelectorAll('button')].find(b=>/GUARDAR BORRADOR/i.test(b.textContent));if(!guardar)return;await load();if(!datos)return;const vals=[...document.querySelectorAll('input')].map(i=>norm(i.value));const f=datos.find(x=>vals.includes(norm(x.name||x.nombre)));if(!f||document.getElementById('redes-oficiales'))return;const s=(sug||[]).find(r=>norm(r[0])===norm(f.name||f.nombre)&&norm(r[1])===norm(f.municipio))||(sug||[]).find(r=>norm(r[0])===norm(f.name||f.nombre));const box=document.createElement('div');box.id='redes-oficiales';box.style.cssText='background:#fff3d6;color:#0B2A5B;border:3px solid #c1272d;border-radius:16px;padding:16px;margin:16px 0;width:100%;grid-column:1/-1;justify-self:stretch;box-sizing:border-box;font-size:18px';box.innerHTML='<strong>Redes sociales oficiales</strong> <span id="redes-estado"></span><label style="display:block;margin-top:10px">Instagram oficial (@usuario)<input id="redes-ig" style="width:100%;box-sizing:border-box;padding:12px;margin-top:4px;font-size:17px;background:#fff;border:2px solid #0B2A5B;border-radius:10px;color:#0B2A5B"></label><label style="display:block;margin-top:10px">TikTok oficial (@usuario)<input id="redes-tt" style="width:100%;box-sizing:border-box;padding:12px;margin-top:4px;font-size:17px;background:#fff;border:2px solid #0B2A5B;border-radius:10px;color:#0B2A5B"></label><button type="button" id="redes-confirmar" style="margin-top:12px;background:#0B2A5B;color:#fff;border:0;border-radius:999px;padding:12px 20px;font-weight:800">Confirmar usuario</button><div id="redes-msg"></div>';const tit=[...document.querySelectorAll('h1,h2,h3')].find(e=>/MODIFICANDO|EDITAR FIESTA|NUEVA FIESTA/i.test(e.textContent));if(tit&&tit.parentNode)tit.after(box);else guardar.parentNode.insertBefore(box,guardar);box.scrollIntoView({block:'center'});const ig=box.querySelector('#redes-ig'),tt=box.querySelector('#redes-tt'),est=box.querySelector('#redes-estado'),msg=box.querySelector('#redes-msg');ig.value=f.redesConfirmadas?(f.instagram||''):(s?s[5]||'':'');tt.value=f.redesConfirmadas?(f.tiktok||''):(s?s[6]||'':'');est.textContent=f.redesConfirmadas?'✅ Confirmado':'⏳ Pendiente de confirmar';box.querySelector('#redes-confirmar').onclick=async()=>{msg.textContent='Guardando…';try{const r=await fetch('/api/panel?action=guardar-redes',{method:'POST',headers:{'Content-Type':'application/json','X-Panel-Fiestas':'1'},body:JSON.stringify({id:f.id,instagram:ig.value,tiktok:tt.value})});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'Error');f.redesConfirmadas=true;f.instagram=d.fiesta.instagram;f.tiktok=d.fiesta.tiktok;est.textContent='✅ Confirmado';msg.textContent='Usuarios confirmados y guardados.';}catch(e){msg.textContent='No se pudo guardar.'}};};setInterval(tick,1200);tick();}else{let map=null;const load=async()=>{if(map)return;try{const d=await(await fetch('/api/fiestas')).json();map={};(d.fiestas||[]).forEach(f=>{if(f.instagram||f.tiktok)map[norm(f.name||f.nombre)]=f})}catch(e){map={}}};const tick=async()=>{await load();if(!map||!Object.keys(map).length)return;document.querySelectorAll('h1,h2,h3').forEach(h=>{const f=map[norm(h.textContent)];if(!f)return;let c=h;for(let i=0;i<6&&c;i++){if(/Compartir|No te pierdas|calendario/i.test(c.textContent||''))break;c=c.parentElement}if(!c||c.querySelector('.redes-publicas'))return;const d=document.createElement('div');d.className='redes-publicas';d.style.cssText='display:flex;gap:10px;flex-wrap:wrap;margin:12px 0';if(f.instagram)d.innerHTML+='<a target="_blank" rel="noopener" href="https://www.instagram.com/'+f.instagram+'/">📸 Instagram @'+f.instagram+'</a>';if(f.tiktok)d.innerHTML+='<a target="_blank" rel="noopener" href="https://www.tiktok.com/@'+f.tiktok+'">🎵 TikTok @'+f.tiktok+'</a>';h.after(d);})};setInterval(tick,1200);}})(); // Selector de años: solo año actual y 24 meses por delante
(function(){const fix=()=>{const y=new Date().getFullYear();document.querySelectorAll('select').forEach(s=>{[...s.options].forEach(o=>{const v=parseInt(o.value||o.textContent);if(v>=2020&&v<=2100&&(v<y||v>y+2))o.remove()})})};setInterval(fix,1000);fix()})();

// Filtros combinables del panel (solo en #panel; no afecta a la web pública ni a guardar/publicar).
(()=>{
if(!location.hash.includes('panel'))return;
const norm=s=>(s||'').toString().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const MESES=['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
const TIPOS=['Patronal','Feria','Carnaval','Semana Santa','Romería','Fuego','Tradición','Histórica','Gastronómica','Religiosa','Música','Deportiva','Popular','Navidad','Cultural','Otra'];
const AMBITOS=['Municipal','Regional','Nacional'];
const COMUNIDAD={'Almería':'Andalucía','Cádiz':'Andalucía','Córdoba':'Andalucía','Granada':'Andalucía','Huelva':'Andalucía','Jaén':'Andalucía','Málaga':'Andalucía','Sevilla':'Andalucía','Huesca':'Aragón','Teruel':'Aragón','Zaragoza':'Aragón','Asturias':'Principado de Asturias','Illes Balears':'Illes Balears','Baleares':'Illes Balears','Las Palmas':'Canarias','Santa Cruz de Tenerife':'Canarias','Cantabria':'Cantabria','Albacete':'Castilla-La Mancha','Ciudad Real':'Castilla-La Mancha','Cuenca':'Castilla-La Mancha','Guadalajara':'Castilla-La Mancha','Toledo':'Castilla-La Mancha','Ávila':'Castilla y León','Burgos':'Castilla y León','León':'Castilla y León','Palencia':'Castilla y León','Salamanca':'Castilla y León','Segovia':'Castilla y León','Soria':'Castilla y León','Valladolid':'Castilla y León','Zamora':'Castilla y León','Barcelona':'Cataluña','Girona':'Cataluña','Lleida':'Cataluña','Tarragona':'Cataluña','Alicante/Alacant':'Comunitat Valenciana','Alicante':'Comunitat Valenciana','Castellón/Castelló':'Comunitat Valenciana','Castellón':'Comunitat Valenciana','Valencia/València':'Comunitat Valenciana','Valencia':'Comunitat Valenciana','Badajoz':'Extremadura','Cáceres':'Extremadura','A Coruña':'Galicia','Lugo':'Galicia','Ourense':'Galicia','Pontevedra':'Galicia','Madrid':'Comunidad de Madrid','Murcia':'Región de Murcia','Navarra':'Comunidad Foral de Navarra','Álava':'País Vasco','Araba':'País Vasco','Bizkaia':'País Vasco','Gipuzkoa':'País Vasco','La Rioja':'La Rioja','Ceuta':'Ceuta','Melilla':'Melilla'};
const estado={orden:'defecto',mes:'',tipo:'',provincia:'',comunidad:'',municipio:'',ambito:'',fechaEstado:'',imagen:'',pdf:'',destacada:''};
let datosApi={},bar=null,contador=null,selects={},aplicando=false,ultimaFirma='';
const campo=(f,claves)=>{for(const k of claves){let v=f&&f[k];if(v!=null&&v!==''){if(typeof v==='object')v=v.value||v.nombre||v.name||v.label||v.texto||'';if(v!=='')return v;}}return '';};
fetch('/api/fiestas?year=2027').then(r=>r.json()).then(d=>{(d.fiestas||[]).forEach(f=>{datosApi[norm(f.nombre||f.name)]=f;});ultimaFirma='';aplicar();}).catch(()=>{});
function tarjetas(){
 return [...document.querySelectorAll('article')].map(art=>{try{
  const btn=art.querySelector('button[aria-label^="Editar y previsualizar"]');if(!btn)return null;
  const nombre=btn.getAttribute('aria-label').replace(/^Editar y previsualizar\s*/,'');
  const api=datosApi[norm(nombre)]||{};
  const texto=art.innerText||'';const lineas=texto.split('\n').map(s=>s.trim()).filter(Boolean);
  const lugar=lineas.find(l=>l.includes('·')&&!/confirmada|festivo|revisión|publicada|pendiente|borrador|destacada/i.test(l))||'';
  const partes=lugar.split('·').map(s=>s.trim());
  const municipio=campo(api,['municipio','localidad','pueblo'])||partes[0]||'';
  const provincia=campo(api,['provincia'])||partes[1]||'';
  const comunidad=campo(api,['comunidad','comunidadAutonoma','region'])||COMUNIDAD[provincia]||'';
  const tipo=campo(api,['tipo','tipoFiesta','categoria'])||TIPOS.find(t=>lineas.some(l=>norm(l)===norm(t)))||'';
  const ambito=campo(api,['ambito','ámbito'])||AMBITOS.find(t=>lineas.some(l=>norm(l)===norm(t)))||'';
  const fechaTexto=campo(api,['fechaTexto','fechas','fecha'])||lineas[lineas.length-1]||'';
  let mes=parseInt(campo(api,['mes','month']))||0,dia=parseInt(campo(api,['dia','day']))||0;
  if(!mes){const m=norm(fechaTexto).match(/(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)/);if(m){mes=MESES.findIndex(x=>norm(x)===m[1])+1;const antes=norm(fechaTexto).slice(0,m.index);const nums=antes.match(/\d+/g);dia=nums?parseInt(nums[nums.length-1]):1;}}
  const anio=parseInt((fechaTexto.match(/20\d\d/)||[])[0])||2027;
  const img=art.querySelector('img');const src=img?img.src:'';
  const imagen=!!(campo(api,['imagen','cartel','foto','image'])||(src&&!/logo|placeholder|sin-imagen/i.test(src)));
  const pdf=!!(campo(api,['pdf','programaPdf','programa','pdfUrl'])||/\bPDF\b/.test(texto));
  const destacada=!!(api.destacada===true||api.destacada==='true'||/★\s*Destacada/i.test(texto));
  let fechaEstado=norm(campo(api,['estadoFecha','fechaEstado','estadoDeFecha','confirmacion']));
  if(!fechaEstado&&api.fechaConfirmada===true)fechaEstado='confirmada';
  if(!fechaEstado&&api.confirmada===true)fechaEstado='confirmada';
  if(!fechaEstado&&/provisional|previst/i.test(fechaTexto))fechaEstado='prevista';
  if(/confirm/.test(fechaEstado))fechaEstado='confirmada';else if(/previst/.test(fechaEstado))fechaEstado='prevista';else if(/pendient/.test(fechaEstado))fechaEstado='pendiente';else if(fechaEstado)fechaEstado='';
  let envoltura=art;
  while(envoltura.parentElement&&envoltura.parentElement!==document.body&&envoltura.parentElement.querySelectorAll('article').length===1&&(envoltura.parentElement.innerText||'').length<(texto.length+140))envoltura=envoltura.parentElement;
  return {art,envoltura,nombre,municipio,provincia,comunidad,tipo,ambito,mes,dia:dia||1,fechaClave:anio*10000+(mes||13)*100+(dia||1),imagen,pdf,destacada,fechaEstado};
 }catch(e){return null;}}).filter(Boolean);
}
function opciones(sel,vals,etiqueta){
 const limpios=[...new Set(vals.filter(Boolean).map(v=>String(v)))].sort((a,b)=>a.localeCompare(b,'es'));
 const firma=etiqueta+'|'+limpios.join('|');if(sel.dataset.firma===firma)return;sel.dataset.firma=firma;
 const actual=sel.value;sel.innerHTML='';
 const o=document.createElement('option');o.value='';o.textContent=etiqueta;sel.appendChild(o);
 limpios.forEach(v=>{const op=document.createElement('option');op.value=v;op.textContent=v;sel.appendChild(op);});
 sel.value=limpios.includes(actual)?actual:'';
}
function crearBarra(){
 const buscador=document.querySelector('input[aria-label="Buscar fiesta en el panel web"]');
 if(!buscador||document.getElementById('panel-filtros-extra'))return !!document.getElementById('panel-filtros-extra');
 bar=document.createElement('div');bar.id='panel-filtros-extra';
 bar.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin:12px 0;padding:12px;background:#fff3d6;color:#0b2a5b;border:2px solid #d9a400;border-radius:16px';
 const titulo=document.createElement('div');titulo.textContent='🔎 Filtros combinables';titulo.style.cssText='grid-column:1/-1;font-weight:900;font-size:18px;color:#0b2a5b';bar.appendChild(titulo);
 const defs=[['orden','Ordenar por',[['defecto','Orden actual'],['fecha-asc','Fecha: antes → después'],['fecha-desc','Fecha: después → antes'],['az','Alfabeto A-Z'],['za','Alfabeto Z-A']]],['mes','Mes',MESES.map((m,i)=>[String(i+1),m])],['tipo','Tipo de fiesta',[]],['comunidad','Comunidad',[]],['provincia','Provincia',[]],['municipio','Municipio',[]],['ambito','Ámbito',AMBITOS.map(a=>[a,a])],['fechaEstado','Estado de la fecha',[['confirmada','✓ Confirmada'],['prevista','Prevista'],['pendiente','⏳ Pendiente']]],['imagen','Imagen',[['si','Con imagen'],['no','Sin imagen']]],['pdf','Programa PDF',[['si','Con PDF'],['no','Sin PDF']]],['destacada','Destacada',[['si','★ Destacada'],['no','No destacada']]]];
 defs.forEach(([clave,etiqueta,ops])=>{
  const lab=document.createElement('label');lab.style.cssText='display:flex;flex-direction:column;gap:4px;font-weight:900;font-size:14px;color:#0b2a5b';lab.textContent=etiqueta;
  const sel=document.createElement('select');sel.id='panel-filtro-'+clave;sel.setAttribute('aria-label',etiqueta);
  sel.style.cssText='padding:10px;border-radius:10px;border:2px solid #0b2a5b;background:#ffffff;color:#0b2a5b;font-weight:800;font-size:16px;min-height:48px';
  if(clave!=='orden'){const o=document.createElement('option');o.value='';o.textContent='Todos';sel.appendChild(o);}
  ops.forEach(([v,t])=>{const o=document.createElement('option');o.value=v;o.textContent=t;sel.appendChild(o);});
  sel.value=estado[clave];
  sel.addEventListener('change',()=>{estado[clave]=sel.value;ultimaFirma='';aplicar();});
  lab.appendChild(sel);bar.appendChild(lab);selects[clave]=sel;
 });
 const limpiar=document.createElement('button');limpiar.type='button';limpiar.textContent='🧹 Limpiar filtros';
 limpiar.style.cssText='align-self:end;padding:11px;border-radius:999px;border:0;background:#0b2a5b;color:#fff;font-weight:900;cursor:pointer;min-height:44px';
 limpiar.onclick=()=>{Object.keys(estado).forEach(k=>estado[k]=k==='orden'?'defecto':'');Object.entries(selects).forEach(([k,s])=>s.value=estado[k]);ultimaFirma='';aplicar();};
 bar.appendChild(limpiar);
 contador=document.createElement('div');contador.id='panel-filtros-contador';contador.style.cssText='grid-column:1/-1;font-weight:900;font-size:15px;color:#0b2a5b';bar.appendChild(contador);
 buscador.insertAdjacentElement('afterend',bar);
 return true;
}
function aplicar(){
 if(aplicando||!location.hash.includes('panel'))return;
 if(!crearBarra())return;
 const lista=tarjetas();if(!lista.length){if(contador)contador.textContent='Resultados con estos filtros: 0 tarjetas detectadas';return;}
 const firma=lista.map(t=>t.nombre).join('|')+JSON.stringify(estado)+(window.__aprobPend?'|AP':'');
 if(firma===ultimaFirma&&contador&&contador.textContent)return;ultimaFirma=firma;aplicando=true;
 try{
  opciones(selects.tipo,lista.map(t=>t.tipo),'Todos');
  opciones(selects.comunidad,lista.map(t=>t.comunidad),'Todas');
  opciones(selects.provincia,lista.map(t=>t.provincia),'Todas');
  opciones(selects.municipio,lista.map(t=>t.municipio),'Todos');
  ['tipo','comunidad','provincia','municipio'].forEach(k=>{if(estado[k]&&selects[k].value!==estado[k])estado[k]=selects[k].value;});
  let visibles=0;
  lista.forEach(t=>{
   const ok=(!window.__aprobPend||window.__aprobPend.has(norm(t.nombre)))&&(!estado.mes||t.mes===parseInt(estado.mes))&&(!estado.tipo||norm(t.tipo)===norm(estado.tipo))&&(!estado.comunidad||norm(t.comunidad)===norm(estado.comunidad))&&(!estado.provincia||norm(t.provincia)===norm(estado.provincia))&&(!estado.municipio||norm(t.municipio)===norm(estado.municipio))&&(!estado.ambito||norm(t.ambito)===norm(estado.ambito))&&(!estado.fechaEstado||t.fechaEstado===estado.fechaEstado)&&(!estado.imagen||t.imagen===(estado.imagen==='si'))&&(!estado.pdf||t.pdf===(estado.pdf==='si'))&&(!estado.destacada||t.destacada===(estado.destacada==='si'));
   t.envoltura.style.display=ok?'':'none';if(ok)visibles++;
  });
  if(estado.orden!=='defecto'&&lista[0].envoltura.parentElement){
   const ordenadas=[...lista].sort((a,b)=>{
    if(estado.orden==='fecha-asc')return a.fechaClave-b.fechaClave||a.nombre.localeCompare(b.nombre,'es');
    if(estado.orden==='fecha-desc')return b.fechaClave-a.fechaClave||a.nombre.localeCompare(b.nombre,'es');
    if(estado.orden==='az')return a.nombre.localeCompare(b.nombre,'es');
    return b.nombre.localeCompare(a.nombre,'es');
   });
   const padre=lista[0].envoltura.parentElement;ordenadas.forEach(t=>padre.appendChild(t.envoltura));
  }
  if(contador)contador.textContent='Resultados con estos filtros: '+visibles+' de '+lista.length+' fiestas de esta lista';
 }catch(e){if(contador)contador.textContent='Error en filtros: '+e.message;ultimaFirma='';}finally{aplicando=false;}
}
new MutationObserver(()=>{clearTimeout(window.__panelFiltrosT);window.__panelFiltrosT=setTimeout(aplicar,250);}).observe(document.body,{childList:true,subtree:true});
setInterval(aplicar,1500);aplicar();(()=>{const st=document.createElement('style');st.textContent='@media (max-width:760px){.pf-cab{display:flex!important;flex-direction:column!important;align-items:stretch!important;gap:10px!important;width:100%!important;max-width:100%!important;box-sizing:border-box!important}.pf-cab-nivel{display:block!important;width:100%!important;max-width:100%!important;min-width:0!important;grid-template-columns:1fr!important;box-sizing:border-box!important}.pf-cab *{min-width:0!important;max-width:100%!important;box-sizing:border-box!important}.pf-cab>*{width:100%!important;flex:1 1 100%!important;min-width:0!important;max-width:100%!important}.pf-cab div:has(.pf-titulo),.pf-cab div:has(.pf-pastilla),.pf-cab div:has(.pf-texto){display:block!important;width:100%!important;grid-template-columns:1fr!important;flex-direction:column!important}.pf-titulo{display:block!important;font-size:28px!important;line-height:1.15!important;white-space:normal!important;word-break:normal!important;overflow-wrap:normal!important;width:100%!important}.pf-texto{width:100%!important;max-width:100%!important;white-space:normal!important;word-break:normal!important;line-height:1.45!important}.pf-pastilla{display:inline-block!important;width:auto!important;max-width:100%!important;height:auto!important;border-radius:999px!important;padding:8px 14px!important;white-space:normal!important;text-align:center!important;align-self:flex-start!important}.pf-logo{width:96px!important;height:auto!important;max-width:40vw!important;margin:0 auto!important;display:block!important}.pf-cerrar{width:auto!important;max-width:100%!important;align-self:flex-start!important;white-space:normal!important}.pf-enlace{display:block!important;width:100%!important;max-width:100%!important;box-sizing:border-box!important;border-radius:16px!important;padding:10px 14px!important;word-break:break-all!important;white-space:normal!important;text-align:center!important}}';document.head.appendChild(st);const marcar=()=>{const h=[...document.querySelectorAll('h1,h2,h3')].find(e=>/TU PANEL VISUAL/i.test(e.textContent));if(!h)return;h.classList.add('pf-titulo');let cab=h.parentElement;while(cab&&cab!==document.body&&!(cab.textContent||'').includes('CERRAR SESIÓN')&&cab.parentElement&&(cab.parentElement.textContent||'').length<900)cab=cab.parentElement;if(cab&&cab!==document.body)cab.classList.add('pf-cab');let nv=cab;for(let i=0;i<5&&nv.parentElement;i++){nv=nv.parentElement;nv.classList.add('pf-cab-nivel');}const raiz=cab&&cab!==document.body?cab:document;raiz.querySelectorAll('img').forEach(i=>i.classList.add('pf-logo'));[...raiz.querySelectorAll('button')].filter(b=>/CERRAR SESIÓN/i.test(b.textContent)).forEach(b=>b.classList.add('pf-cerrar'));[...raiz.querySelectorAll('p,div,span')].forEach(e=>{const t=(e.textContent||'').trim();if(t.length>20&&t.length<260&&/Solo para ti|Trabaja como en tu web/i.test(t)&&e.children.length<=2)e.classList.add(t.startsWith('Solo para ti')?'pf-pastilla':'pf-texto');});document.querySelectorAll('a[href$="#panel"]').forEach(a=>a.classList.add('pf-enlace'));};new MutationObserver(()=>{clearTimeout(window.__pfCabT);window.__pfCabT=setTimeout(marcar,250);}).observe(document.body,{childList:true,subtree:true});setInterval(marcar,1500);try{marcar()}catch(e){}(()=>{let nombres=new Set(),total=0;const cargar=async()=>{try{const d=await(await fetch('/api/panel?action=datos',{headers:{'X-Panel-Fiestas':'1'}})).json();const l=(d.fiestas||[]).filter(f=>f.approvalStatus==='aprobada'&&f.hidden);nombres=new Set(l.map(f=>norm(f.name)));total=l.length;if(window.__aprobPend)window.__aprobPend=nombres;}catch(e){}};cargar();setInterval(cargar,30000);const poner=()=>{const ref=[...document.querySelectorAll('button')].find(b=>/APROBADAS/.test(b.textContent)&&!/pendientes de publicación/i.test(b.textContent))||document.getElementById('panel-filtros-extra');if(!ref||document.getElementById('btn-aprob-pend'))return;const b=document.createElement('button');b.id='btn-aprob-pend';b.type='button';b.textContent='✓ Aprobadas pendientes de publicación ('+total+')';b.style.cssText='padding:10px 14px;border-radius:999px;border:2px solid #0b2a5b;background:#fff;color:#0b2a5b;font-weight:900;cursor:pointer';b.onclick=()=>{window.__aprobPend=window.__aprobPend?null:nombres;b.style.background=window.__aprobPend?'#0b2a5b':'#fff';b.style.color=window.__aprobPend?'#fff':'#0b2a5b';};ref.insertAdjacentElement('afterend',b);const c=document.createElement('button');c.id='btn-aprobar-publicadas';c.type='button';c.textContent='✓ Aprobar las ya publicadas';c.style.cssText='padding:10px 14px;border-radius:999px;border:2px solid #0b6e7f;background:#0b6e7f;color:#fff;font-weight:900;cursor:pointer;margin-left:8px';c.onclick=async()=>{c.disabled=true;let hechas=0;try{for(let i=0;i<30;i++){const r=await fetch('/api/panel?action=aprobar-publicadas',{method:'POST',headers:{'Content-Type':'application/json','X-Panel-Fiestas':'1'},body:JSON.stringify({limite:20})});const d=await r.json();if(!r.ok)throw new Error(d.error||r.status);hechas+=d.aprobadas||0;c.textContent='Aprobando publicadas… '+hechas+' hechas, quedan '+(d.restantes||0);if(!d.restantes)break;if(!d.aprobadas)throw new Error('Sin avance: '+JSON.stringify(d.errores||[]));}c.textContent='✓ Publicadas aprobadas: '+hechas;setTimeout(()=>location.reload(),1200);}catch(e){c.disabled=false;c.textContent='Error al aprobar publicadas: '+e.message;}};b.insertAdjacentElement('afterend',c);};setInterval(poner,1500);poner();})();})(); (()=>{if(!location.hash.includes('panel'))return;const of=window.fetch.bind(window);let limpiando=false;window.fetch=async(...a)=>{try{const uu=String((a[0]&&a[0].url)||a[0]||'');const caja=document.getElementById('redes-oficiales');if(uu.includes('action=guardar-fiesta')&&caja&&caja.dataset.limpia){const ig=caja.querySelector('#redes-nueva-instagram'),tt=caja.querySelector('#redes-nueva-tiktok');const limpia=v=>String(v||'').trim().replace(/^@+/,'');const instagram=limpia(ig&&ig.value),tiktok=limpia(tt&&tt.value);if(a[1]&&typeof a[1].body==='string'){try{const datos=JSON.parse(a[1].body);datos.instagram=instagram;datos.tiktok=tiktok;a[1]={...a[1],body:JSON.stringify(datos)}}catch(e){}}else if(a[1]&&a[1].body&&a[1].body.set){a[1].body.set('instagram',instagram);a[1].body.set('tiktok',tiktok)}}}catch(e){}const r=await of(...a);try{const u=String((a[0]&&a[0].url)||a[0]||'');const bd=a[1]&&a[1].body;const cuerpo=typeof bd==='string'?bd:(bd&&bd.get?String(bd.get('modo')||''):'');if(u.includes('action=guardar-fiesta')&&r.ok&&(/"modo"\s*:\s*"publicar"/.test(cuerpo)||cuerpo==='publicar')&&!limpiando){limpiando=true;setTimeout(limpiarEditor,900)}}catch(e){}return r};function limpiarEditor(){const caja=document.getElementById('redes-oficiales');if(caja)caja.remove();const b=[...document.querySelectorAll('button')].find(x=>/CANCELAR Y CREAR OTRA/i.test(x.textContent));if(b)b.click();setTimeout(()=>{limpiando=false;const h=[...document.querySelectorAll('h1,h2,h3')].find(e=>/NUEVA FIESTA|FIESTA NUEVA|MODIFICANDO/i.test(e.textContent));if(h)h.scrollIntoView({block:'start'})},700)}let dueno=null;const vigilar=()=>{const h=[...document.querySelectorAll('h1,h2,h3')].find(e=>/MODIFICANDO:|NUEVA FIESTA|FIESTA NUEVA/i.test(e.textContent));if(!h)return;const titulo=h.textContent.trim().toUpperCase(),nueva=(titulo.includes('NUEVA FIESTA')||titulo.includes('FIESTA NUEVA'));let box=document.getElementById('redes-oficiales');document.querySelectorAll('#redes-oficiales').forEach((x,i)=>{if(i>0)x.remove()});if(box&&((box.dataset.limpia&&!nueva)||(!box.dataset.limpia&&dueno&&dueno!==titulo))){box.remove();box=null;dueno=null}if(box&&!box.dataset.limpia&&!dueno)dueno=titulo;if(!box&&!nueva)dueno=null;if(nueva&&!box){box=document.createElement('div');box.id='redes-oficiales';box.dataset.limpia='1';box.style.cssText='background:#fff3d6;color:#0B2A5B;border:3px solid #c1272d;border-radius:16px;padding:16px;margin:16px 0;width:100%;grid-column:1/-1;justify-self:stretch;box-sizing:border-box;font-size:18px';box.innerHTML='<strong>Redes sociales oficiales</strong> <span>Se guardarán como confirmadas al guardar la ficha</span><label style="display:block;margin-top:10px">Instagram oficial (@usuario)<input id="redes-nueva-instagram" autocomplete="off" placeholder="@usuario" style="width:100%;box-sizing:border-box;padding:12px;margin-top:4px;font-size:17px;background:#fff;border:2px solid #0B2A5B;border-radius:10px"></label>';box.innerHTML+='<label style="display:block;margin-top:10px">TikTok oficial (@usuario)<input id="redes-nueva-tiktok" autocomplete="off" placeholder="@usuario" style="width:100%;box-sizing:border-box;padding:12px;margin-top:4px;font-size:17px;background:#fff;border:2px solid #0B2A5B;border-radius:10px"></label><button type="button" disabled style="margin-top:12px;background:#0B2A5B;color:#fff;border:0;border-radius:999px;padding:12px 20px;font-weight:800;opacity:.55">Confirmar usuario</button>';h.after(box);box.querySelectorAll('label').forEach((l,i)=>{l.style.display='inline-block';l.style.width=innerWidth<700?'100%':'calc(50% - 8px)';l.style.verticalAlign='top';l.style.boxSizing='border-box';if(i&&innerWidth>=700)l.style.marginLeft='12px'});const btn=box.querySelector('button');if(btn)btn.remove();const nota=document.createElement('p');nota.textContent='Puedes escribirlos con o sin @. Déjalos vacíos si no los conoces.';nota.style.cssText='margin:12px 0 0;font-size:15px';box.appendChild(nota);}};document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('button');if(b&&/AÑADIR FIESTA NUEVA|CANCELAR Y CREAR OTRA/i.test(b.textContent)){const caja=document.getElementById('redes-oficiales');if(caja&&caja.dataset.limpia)caja.remove()}});setInterval(vigilar,500);vigilar();})();
})();

;(()=>{if(!location.hash.includes('panel'))return;const RAW='https://raw.githubusercontent.com/Cuandoeslafiesta/cuando-es-la-fiesta/main/assets/';const norm=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ').trim();function crear(){if(document.getElementById('importar-candidatas'))return;const b=document.querySelector('input[aria-label="Buscar fiesta en el panel web"]');if(!b)return;const d=document.createElement('div');d.id='importar-candidatas';d.style.cssText='display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:10px 0;padding:10px;background:#fff3d6;border-radius:12px;color:#0b2a5b;font-weight:800';d.innerHTML='<span>Importar candidatas borrador</span><label>Desde <input id=imp-desde type=number value=1 min=1 max=61 style=width:64px></label><label>Hasta <input id=imp-hasta type=number value=10 min=1 max=61 style=width:64px></label><button id=imp-btn type=button>Importar tanda</button><span id=imp-msg></span>';b.insertAdjacentElement('afterend',d);document.getElementById('imp-btn').onclick=importar;}async function importar(){const btn=document.getElementById('imp-btn'),msg=document.getElementById('imp-msg');btn.disabled=true;let creadas=0,saltadas=0;const errores=[];try{const desde=+document.getElementById('imp-desde').value,hasta=+document.getElementById('imp-hasta').value;msg.textContent='Importando '+desde+'-'+hasta+'...';const lista=await(await fetch(RAW+'candidatas-nuevas-2027-01-02-importar.json')).json();const datos=await(await fetch('/api/panel?action=datos',{headers:{'X-Panel-Fiestas':'1'}})).json();const existentes=new Set((datos.fiestas||[]).map(f=>norm(f.name)+'|'+norm(f.municipality)));for(const it of lista.slice(desde-1,hasta)){const clave=norm(it.name)+'|'+norm(it.municipality);if(existentes.has(clave)){saltadas++;continue;}try{const blob=await(await fetch(RAW+it.cartelArchivo)).blob();if(!blob.type.startsWith('image'))throw new Error('cartel no disponible');const bmp=await createImageBitmap(blob);const cv=document.createElement('canvas');const esc=Math.min(1,1200/bmp.width);cv.width=Math.round(bmp.width*esc);cv.height=Math.round(bmp.height*esc);cv.getContext('2d').drawImage(bmp,0,0,cv.width,cv.height);const dataUrl=cv.toDataURL('image/jpeg',0.88);const form={...it,hidden:true,featured:false};delete form.cartelArchivo;const resp=await fetch('/api/panel?action=guardar-fiesta',{method:'POST',headers:{'Content-Type':'application/json','X-Panel-Fiestas':'1'},body:JSON.stringify({form,modo:'borrador',instagram:'',tiktok:'',cartel:{name:it.cartelArchivo,mimeType:'image/jpeg',dataBase64:String(dataUrl).split(',')[1]}})});const out=await resp.json().catch(()=>({}));if(!resp.ok||out.ok===false)throw new Error(out.error||out.message||('HTTP '+resp.status));creadas++;existentes.add(clave);msg.textContent='Importando... creadas '+creadas+', saltadas '+saltadas;}catch(e){errores.push(it.name+': '+e.message);}}msg.textContent='IMPORTACION TANDA '+desde+'-'+hasta+': '+creadas+' CREADAS EN BORRADOR, '+saltadas+' SALTADAS, '+errores.length+' ERRORES'+(errores.length?' - '+errores.join(' | '):'');}catch(e){msg.textContent='ERROR IMPORTACION: '+e.message;}btn.disabled=false;}new MutationObserver(crear).observe(document.body,{childList:true,subtree:true});crear();})();

;(()=>{if(!location.hash.includes('panel'))return;
const normA=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ').trim();
let fiestasA=null,cargandoA=false;
async function cargarA(){if(fiestasA||cargandoA)return;cargandoA=true;try{const r=await fetch('/api/panel?action=datos',{headers:{'X-Panel-Fiestas':'1'}});const d=await r.json();fiestasA=Array.isArray(d.fiestas)?d.fiestas:[];}catch{fiestasA=[];}cargandoA=false;}
function nombreEditor(){const labs=[...document.querySelectorAll('label')];const lab=labs.find(l=>normA(l.textContent).startsWith('nombre de la fiesta'));const inp=lab&&(lab.querySelector('input')||document.getElementById(lab.htmlFor));return inp?inp.value:'';}
function valoresA(){const g=id=>document.getElementById(id)?.value.trim()||'';return{correo:g('ayto-correo'),telefono:g('ayto-telefono'),web:g('ayto-web')};}
function crearCajaA(){
const redes=document.getElementById('redes-oficiales');if(!redes)return;
let caja=document.getElementById('ayuntamiento-privado');
if(!caja){caja=document.createElement('div');caja.id='ayuntamiento-privado';
caja.style.cssText='grid-column:1/-1;width:100%;box-sizing:border-box;background:#eef4ff;color:#0B2A5B;border:2px dashed #0B2A5B;border-radius:14px;padding:14px;margin:10px 0;font-size:15px';
caja.innerHTML='<div style="font-weight:900;font-size:17px">🔒 Datos del ayuntamiento (privado)</div>'
+'<div style="margin:4px 0 10px">Solo para ti en el panel. No se muestra en la web pública.</div>'
+'<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px">'
+'<label>Correo del ayuntamiento<input id="ayto-correo" type="email" autocomplete="off" style="display:block;width:100%;box-sizing:border-box;margin-top:4px;padding:11px;border-radius:10px;border:2px solid #0B2A5B;font-size:16px;background:#fff;color:#0B2A5B"></label>'
+'<label>Teléfono del ayuntamiento<input id="ayto-telefono" type="tel" autocomplete="off" style="display:block;width:100%;box-sizing:border-box;margin-top:4px;padding:11px;border-radius:10px;border:2px solid #0B2A5B;font-size:16px;background:#fff;color:#0B2A5B"></label>'
+'<label>Web del ayuntamiento<input id="ayto-web" type="url" autocomplete="off" placeholder="https://..." style="display:block;width:100%;box-sizing:border-box;margin-top:4px;padding:11px;border-radius:10px;border:2px solid #0B2A5B;font-size:16px;background:#fff;color:#0B2A5B"></label></div>'
+'<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:10px"><button type="button" id="ayto-guardar" style="padding:11px 16px;border-radius:999px;border:0;background:#0B2A5B;color:#fff;font-weight:900;cursor:pointer">GUARDAR DATOS PRIVADOS</button><span id="ayto-estado"></span></div>';
redes.insertAdjacentElement('afterend',caja);
caja.querySelector('#ayto-guardar').onclick=async()=>{
const est=caja.querySelector('#ayto-estado');const id=Number(caja.dataset.fiestaId||0);
if(!id){est.textContent='Se guardará al guardar la ficha nueva.';return;}
est.textContent='Guardando…';
try{const r=await fetch('/api/panel?action=guardar-ayuntamiento',{method:'POST',headers:{'Content-Type':'application/json','X-Panel-Fiestas':'1'},body:JSON.stringify({id,ayuntamiento:valoresA()})});
const d=await r.json();if(!r.ok)throw new Error(d.error||'No se pudo guardar.');
const f=(fiestasA||[]).find(x=>Number(x.id)===id);if(f)f.ayuntamiento=d.ayuntamiento;
est.textContent='✅ Datos privados guardados.';}catch(e){est.textContent='⚠️ '+e.message;}};
}
async function sincronizarA(){
const redes=document.getElementById('redes-oficiales');if(!redes)return;
crearCajaA();await cargarA();
const caja=document.getElementById('ayuntamiento-privado');if(!caja)return;
const esNueva=Boolean(redes.dataset.limpia);
const nombre=nombreEditor();
const fiesta=esNueva?null:(fiestasA||[]).find(f=>normA(f.name)===normA(nombre));
const clave=fiesta?String(fiesta.id):'nueva';
if(caja.dataset.clave===clave)return;
caja.dataset.clave=clave;caja.dataset.fiestaId=fiesta?String(fiesta.id):'';
const a=fiesta?.ayuntamiento||{correo:'',telefono:'',web:''};
document.getElementById('ayto-correo').value=a.correo||'';
document.getElementById('ayto-telefono').value=a.telefono||'';
document.getElementById('ayto-web').value=a.web||'';
caja.querySelector('#ayto-estado').textContent=fiesta?'':'Se guardará al guardar la ficha nueva.';
}
const fetchBaseA=window.fetch.bind(window);
window.fetch=async(input,init)=>{
try{const url=typeof input==='string'?input:input.url;
if(url&&/action=(guardar-fiesta|aprobar-ficha|retirar-aprobacion)/.test(url)&&init&&typeof init.body==='string'&&document.getElementById('ayuntamiento-privado')){
const body=JSON.parse(init.body);body.ayuntamiento=valoresA();init={...init,body:JSON.stringify(body)};
}}catch{}
const r=await fetchBaseA(input,init);
try{const url=typeof input==='string'?input:input.url;if(url&&url.includes('action=guardar-fiesta')&&r.ok){fiestasA=null;const caja=document.getElementById('ayuntamiento-privado');if(caja)caja.dataset.clave='';setTimeout(sincronizarA,800);}}catch{}
return r;};
setInterval(sincronizarA,1200);sincronizarA();
})();

;(()=>{if(!location.hash.includes('panel'))return;
const normB=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ').trim();
let fiestasB=null;
async function syncB(){
const inp=document.querySelector('input[aria-label="Nombre de la fiesta web"]');if(!inp)return;
let caja=document.getElementById('ayuntamiento-privado');
if(!caja){caja=document.createElement('div');caja.id='ayuntamiento-privado';
caja.style.cssText='grid-column:1/-1;width:100%;box-sizing:border-box;background:#eef4ff;color:#0B2A5B;border:2px dashed #0B2A5B;border-radius:14px;padding:14px;margin:10px 0;font-size:15px';
const campo=(id,txt,tipo)=>'<label>'+txt+'<input id="'+id+'" type="'+tipo+'" autocomplete="off" style="display:block;width:100%;box-sizing:border-box;margin-top:4px;padding:11px;border-radius:10px;border:2px solid #0B2A5B;font-size:16px;background:#fff;color:#0B2A5B"></label>';
caja.innerHTML='<div style="font-weight:900;font-size:17px">🔒 Datos del ayuntamiento (privado)</div><div style="margin:4px 0 10px">Solo para ti en el panel. No se muestra en la web pública.</div><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px">'
+campo('ayto-correo','Correo del ayuntamiento','email')+campo('ayto-telefono','Teléfono del ayuntamiento','tel')+campo('ayto-web','Web del ayuntamiento','url')+'</div>'
+'<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:10px"><button type="button" id="ayto-guardar" style="padding:11px 16px;border-radius:999px;border:0;background:#0B2A5B;color:#fff;font-weight:900;cursor:pointer">GUARDAR DATOS PRIVADOS</button><span id="ayto-estado"></span></div>';
const ancla=inp.closest('label')||inp.parentElement;ancla.insertAdjacentElement('beforebegin',caja);
caja.querySelector('#ayto-guardar').onclick=async()=>{const est=caja.querySelector('#ayto-estado');const id=Number(caja.dataset.fiestaId||0);
if(!id){est.textContent='Se guardará al guardar la ficha nueva.';return;}est.textContent='Guardando…';
const g=x=>document.getElementById(x)?.value.trim()||'';
try{const r=await fetch('/api/panel?action=guardar-ayuntamiento',{method:'POST',headers:{'Content-Type':'application/json','X-Panel-Fiestas':'1'},body:JSON.stringify({id,ayuntamiento:{correo:g('ayto-correo'),telefono:g('ayto-telefono'),web:g('ayto-web')}})});
const d=await r.json();if(!r.ok)throw new Error(d.error||'No se pudo guardar.');
const f=(fiestasB||[]).find(x=>Number(x.id)===id);if(f)f.ayuntamiento=d.ayuntamiento;est.textContent='✅ Datos privados guardados.';}catch(e){est.textContent='⚠️ '+e.message;}};
}
if(!fiestasB){try{const r=await fetch('/api/panel?action=datos',{headers:{'X-Panel-Fiestas':'1'}});const d=await r.json();fiestasB=Array.isArray(d.fiestas)?d.fiestas:[];}catch{fiestasB=[];}}
const esNueva=[...document.querySelectorAll('h3')].some(h=>h.textContent.trim()==='FIESTA NUEVA');
const fiesta=esNueva?null:(fiestasB||[]).find(f=>normB(f.name)===normB(inp.value));
const clave=fiesta?String(fiesta.id):'nueva';
if(caja.dataset.claveB===clave)return;caja.dataset.claveB=clave;caja.dataset.clave=clave;caja.dataset.fiestaId=fiesta?String(fiesta.id):'';
const a=fiesta?.ayuntamiento||{correo:'',telefono:'',web:''};
document.getElementById('ayto-correo').value=a.correo||'';document.getElementById('ayto-telefono').value=a.telefono||'';document.getElementById('ayto-web').value=a.web||'';
caja.querySelector('#ayto-estado').textContent=fiesta?'':'Se guardará al guardar la ficha nueva.';
}
setInterval(syncB,1200);syncB();
})();
