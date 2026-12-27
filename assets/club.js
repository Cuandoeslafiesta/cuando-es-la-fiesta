const starter=()=>({
 limit:5,
 plans:[{id:"free",name:"Gratis",price:"0 €"},{id:"premium",name:"Premium",price:"19,99 €/año"}],
 features:Object.entries({
 trips:"Planificar escapadas",gps:"Fiestas cerca de mí",calendar:"Calendario y recordatorios",passport:"Pasaporte festivo",recommend:"Recomendaciones por gustos",pdf:"Descargar programas PDF",changes:"Cambios en favoritas al abrir la agenda",unlimited:"Favoritas ilimitadas",push:"Avisos automáticos en segundo plano",offers:"Descuentos de colaboradores",ads:"Sin publicidad comercial"
 }).map(([id,name])=>({id,name,active:!["push","offers","ads"].includes(id),plans:["premium"],url:""})),
 passes:[]
})
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>"&#"+c.charCodeAt()+";")
const val=v=>Array.isArray(v)?v.map(val).join(", "):String(v?.value??v??"")
const norm=s=>val(s).normalize("NFD").replace(/\p{M}/gu,"").trim().toLowerCase()
const link=s=>/^https:\/\//i.test(s)?esc(s):""
const guid=()=>crypto.randomUUID()
const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s))),n=>n.toString(16).padStart(2,"0")).join("")
const day=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-")
function km([a,b],[x,y]){
 const r=Math.PI/180
 return 12742*Math.asin(Math.min(1,Math.sqrt(Math.sin((a-x)*r/2)**2+Math.cos(a*r)*Math.cos(x*r)*Math.sin((b-y)*r/2)**2)))
}
function agenda(f,start){
 const m=+f.mes,d=+f.dia
 if(!Number.isInteger(m)||!Number.isInteger(d)||m<1||m>12||d<1||d>31)return ""
 const y=Number(val(f.fecha).match(/\b20\d\d\b/)?.[0])
 let t=new Date(y||+start.slice(0,4),m-1,d)
 if(!y&&day(t)<start)t.setFullYear(t.getFullYear()+1)
 return t.getMonth()===m-1&&t.getDate()===d?day(t):""
}
function calendar(events){
 const clean=s=>s.replace(/\\/g,"\\\\").replace(/[\r\n]+/g," ").replace(/[,;]/g,"\\$&")
 const stamp=new Date().toISOString().replace(/[-:]/g,"").split(".")[0]+"Z"
 const rows=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Fiesta//Agenda ES//ES"]
 for(const {f,date} of events)rows.push("BEGIN:VEVENT","UID:"+clean(String(f.id))+"-"+date+"@cuando-es-la-fiesta.vercel.app","DTSTAMP:"+stamp,"DTSTART;VALUE=DATE:"+date.replaceAll("-",""),"SUMMARY:"+clean(val(f.nombre)),"LOCATION:"+clean(val(f.municipio)),"BEGIN:VALARM","ACTION:DISPLAY","DESCRIPTION:Fiesta mañana","TRIGGER:-P1D","END:VALARM","END:VEVENT")
 const a=document.createElement("a")
 a.href=URL.createObjectURL(new Blob([[...rows,"END:VCALENDAR",""].join("\r\n")],{type:"text/calendar"}))
 a.download="mis-fiestas.ics";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
export async function mount(root,{store,member,entity,admin=false,items,base="/assets/",onLimit=()=>{}}={}){
 const read=(k,d)=>{try{return store?store.get(k,d):JSON.parse(localStorage.getItem(k))??d}catch{return d}}
 const write=(k,v)=>store?store.set(k,v):localStorage.setItem(k,JSON.stringify(v))
 let cfg=starter(),record,offline=false
 const load=async()=>entity?entity.list("-created_date",1):fetch("/api/planes",{cache:"no-store"}).then(r=>{if(!r.ok)throw Error();return r.json()})
 try{[record]=await load();if(record)cfg=JSON.parse(record.catalogo)}catch{offline=true}
 let draft=structuredClone(cfg),trial="",position=null,geo,filter="",start=day(new Date()),end="",radius=50,mode="plans",taste=read("gusto","")
 let access=read("fiesta-pass","")
 const current=()=>cfg.plans.find(p=>p.id===(admin&&trial||member?.plan||cfg.passes.find(x=>x.key===access&&x.until>=day(new Date()))?.plan))||cfg.plans[0]
 const has=id=>cfg.features.some(f=>f.id===id&&f.active&&f.plans.includes(current().id))
 const $=s=>root.querySelector(s)
 const btn=(act,label)=>'<button type="button" data-do="'+esc(act)+'">'+esc(label)+'</button>'
 const checkbox=(act,on,label)=>'<input aria-label="'+esc(label)+'" type="checkbox" data-do="'+act+'" '+(on?"checked":"")+'>'
 const field=(k,v,h)=>'<input aria-label="'+esc(h)+'" placeholder="'+esc(h)+'" data-k="'+k+'" value="'+esc(v)+'">'
 function editor(){
 const {plans,features,passes}=draft
 return '<h3>Administrar suscripciones</h3><p>Los cambios se aplican al guardar. Los precios son informativos. Las ventajas nuevas permiten texto o enlaces públicos HTTPS. No incluyas claves ni datos personales.</p>'+
 '<label>Máximo de favoritas sin acceso ilimitado <input type="number" min="0" max="10000" data-k="limit" value="'+esc(draft.limit??5)+'"></label>'+
 plans.map((p,i)=>'<div class="line">'+field('p:'+i+':name',p.name,"Plan")+field('p:'+i+':price',p.price,"Precio")+(i?btn('delplan:'+i,'Eliminar plan'):"")+'</div>').join("")+btn("plan","+ Plan")+
 '<h3>Funciones por plan</h3><p>Activa cada ventaja y marca quién puede usarla. Las integraciones pendientes solo se muestran como previstas.</p>'+
 features.map((f,i)=>'<fieldset><legend>'+esc(f.name)+'</legend>'+field('f:'+i+':name',f.name,'Nombre')+(f.custom?field('f:'+i+':url',f.url,'Enlace opcional HTTPS'):"")+
 (["push","offers","ads"].includes(f.id)?'<p>Integración pendiente</p>':'<label>'+checkbox("active:"+i,f.active,"Activa "+f.name)+' Activa</label>')+
 plans.map(p=>'<label>'+checkbox("allow:"+i+":"+p.id,f.plans.includes(p.id),f.name+" · "+p.name)+' '+esc(p.name)+'</label>').join("")+btn('remove:'+i,'Quitar')+'</fieldset>').join("")+
 btn("feature","+ Ventaja")+btn("restore","Recuperar funciones originales ausentes")+
 '<h3>Accesos manuales</h3><p>Un código permite usar un plan hasta la fecha elegida. Puede compartirse. Guarda los cambios antes de entregarlo.</p><select aria-label="Plan de acceso" id="grant">'+plans.slice(1).map(p=>'<option value="'+p.id+'">'+esc(p.name)+'</option>').join("")+'</select><input aria-label="Caducidad" id="until" type="date" min="'+day(new Date())+'">'+btn("grant","Crear código")+
 passes.map((x,i)=>'<p>'+esc(plans.find(p=>p.id===x.plan)?.name)+' · '+esc(x.until)+' · '+esc(x.key.slice(0,8))+btn("revoke:"+i,"Revocar")+'</p>').join("")+
 '<div class="save">'+btn("save","Guardar cambios")+btn("discard","Descartar")+'</div>'
 }
 function render(){
 onLimit(has("unlimited"))
 const plan=current()
 root.innerHTML='<div class="club"><div class="top"><small>MI CUENTA · '+esc(plan.name)+'</small><h2>Fiestas Premium</h2><p>Organiza tu próxima escapada</p></div>'+
 (offline?'<p role="alert">Sin conexión a los planes. Se muestra la propuesta inicial.</p>':'')+
 btn("plans","Planes")+btn("tools","Mi agenda")+(admin&&!offline?btn("edit","Administrar"):"")+
 (admin?'<p>Simular '+cfg.plans.map(p=>btn("preview:"+p.id,p.name)).join("")+btn("preview","Salir de prueba")+'</p>':"")+
 (mode==="edit"?editor():mode==="plans"?'<div class="scroll"><table><thead><tr><th>Ventajas</th>'+cfg.plans.map(p=>'<th>'+esc(p.name)+'<br>'+esc(p.price)+'</th>').join("")+'</tr></thead><tbody>'+
 cfg.features.filter(f=>f.active).map(f=>'<tr><td>'+esc(f.name)+'</td>'+cfg.plans.map(p=>'<td>'+(f.plans.includes(p.id)?"✓":"—")+'</td>').join("")+'</tr>').join("")+'</tbody></table></div><p>Sin la ventaja de favoritas ilimitadas puedes guardar hasta '+esc(cfg.limit??5)+' fiestas. Venta aún no disponible. Las herramientas de la agenda guardan tus preferencias en este dispositivo.</p>'+
 (access?btn("exit","Desactivar código aquí"):'<input id="code" aria-label="Código de acceso" placeholder="Código de acceso">'+btn("redeem","Activar código")):
 '<div id="agenda"></div>')+'</div>'
 if(mode==="tools")tools()
 }
 let events=[]
 function tools(){
 const visits=read("visitas",[]),fav=read("fiestas-fav",[]),past=read("fechas-fav",{})
 const canSearch=has("trips"),gps=has("gps")
 const custom=cfg.features.filter(f=>f.custom&&has(f.id))
 $("#agenda").innerHTML=custom.map(f=>'<p>'+(link(f.url)?'<a rel="noopener noreferrer" target="_blank" href="'+link(f.url)+'">'+esc(f.name)+' ↗</a>':esc(f.name))+'</p>').join("")+
 (has("passport")?'<h3>Mi pasaporte · '+visits.length+(visits.length===1?" visita":" visitas")+'</h3><p>'+(visits.length>=50?"Explorador de oro":visits.length>=10?"Primeras 10 fiestas":"Próxima insignia · 10 fiestas")+btn("visited","Ver visitas")+'</p>':"")+
 (canSearch?'<label>Destino'+field("filter",filter,"Municipio o provincia")+'</label><label>Desde <input type="date" id="start" value="'+esc(start)+'"></label><label>Hasta <input type="date" id="end" value="'+esc(end)+'"></label>':"")+
 (has("recommend")?'<label>Me interesa '+field("taste",taste,"Ej. carnaval")+'</label>':"")+
 (gps?'<select id="radius" aria-label="Radio">'+[25,50,100,200].map(n=>'<option '+(radius===n?"selected":"")+' value="'+n+'">'+n+' km</option>').join("")+'</select>'+btn("gps","Cerca de mí")+(position?btn("clear","Quitar ubicación"):"")+'<p>Al pulsar Cerca de mí autorizas el cálculo local de distancias. No guardamos tu ubicación. Distancias aproximadas al centro municipal · <a href="https://www.geonames.org/" target="_blank" rel="noreferrer">GeoNames</a> (CC BY 4.0)</p>':"")+
 btn("search","Ver agenda")+btn("favorites","Mis favoritas")+
 (has("changes")?btn("changes","Cambios en favoritas"):"")+
 '<p>Fechas orientativas cuando falta el año. Confirma la programación oficial antes de viajar.</p><div id="results"></div>'
 if(!items){$("#results").textContent="Agenda no disponible.";return}
 function list(kind){
 const a=canSearch?start:day(new Date())
 if(!a||canSearch&&end&&end<a){$("#results").textContent="Revisa las fechas.";return}
 const snapshot={}
 events=items.map(f=>{
 const place=[val(f.municipio),val(f.provincia)].join(" · ")
 const date=agenda(f,a)
 let distance
 if(gps&&position){
 const coord=geo.get(norm(f.provincia)+"|"+norm(f.municipio))
 if(coord)distance=km(position,coord)
 }
 const stamp=[f.fecha,f.dia,f.mes,f.estadoFecha,f.programaPdf?.[0]?.url].map(val).join("|")
 if(fav.includes(f.id))snapshot[f.id]=stamp
 return {f,place,date,distance,changed:past[f.id]&&past[f.id]!==stamp}
 }).filter(({f,place,date,distance,changed})=>{
 if(kind==="visited")return visits.includes(f.id)
 if(kind==="favorites"||kind==="changes")return fav.includes(f.id)&&(kind!=="changes"||changed)
 return (!canSearch||norm(place).includes(norm(filter))&&(!end||date&&date>=a&&date<=end))&&(!has("recommend")||norm([val(f.nombre),val(f.tipo),place].join(" ")).includes(norm(taste)))&&(!gps||!position||distance<=radius)
 }).sort((a,b)=>(a.distance-b.distance)||(a.date||"z").localeCompare(b.date||"z"))
 const missing=Object.keys(past).filter(k=>fav.includes(+k)&&!(k in snapshot)).length
 $("#results").innerHTML='<h3>'+events.length+' fiestas</h3>'+
 (has("changes")?'<p>'+Object.keys(snapshot).filter(k=>past[k]&&past[k]!==snapshot[k]).length+' favoritas actualizadas · '+missing+' ya no disponibles. '+btn("ack","Actualizar referencia")+'</p>':"")+
 events.map(({f,date,place,distance},i)=>'<section><b>'+esc(f.nombre)+'</b><p>'+esc(place)+(distance!=null?" · "+distance.toFixed(1)+" km":"")+'<br>'+esc(date?date.split("-").reverse().join("/"):"Fecha por confirmar")+'</p>'+
 btn("fav:"+i,fav.includes(f.id)?"♥ Guardada":"♡ Guardar")+
 (has("passport")?btn("visit:"+i,visits.includes(f.id)?"Quitar visita":"He ido"):"")+
 (has("calendar")&&date?btn("ics:"+i,"Calendario + aviso"):"")+
 (has("pdf")&&link(f.programaPdf?.[0]?.url)?'<a href="'+link(f.programaPdf[0].url)+'" target="_blank" rel="noreferrer" download>Guardar PDF ↗</a>':"")+'</section>').join("")
 if(has("changes")&&(!Object.keys(past).length||kind==="ack"))write("fechas-fav",snapshot)
 }
 list("search")
 root.refreshList=list
 }
 function input(e){
 const el=e.target,[group,i,key]=(el.dataset.k||"").split(":")
 if(group==="p"||group==="f")(group==="p"?draft.plans:draft.features)[+i][key]=el.value
 if(group==="limit")draft.limit=el.valueAsNumber
 if(group==="filter")filter=el.value
 if(group==="taste")taste=el.value
 if(el.id==="start")start=el.value
 if(el.id==="end")end=el.value
 if(el.id==="radius")radius=+el.value
 }
 let busy=false
 async function click(e){
 const el=e.target.closest("[data-do]")
 if(!el||busy)return
 const [op,i,k]=el.dataset.do.split(":")
 const {plans,features,passes}=draft
 const feature=features[+i]
 try{
 busy=true
 if(op==="plans"||op==="tools"||op==="edit"&&admin)mode=op
 else if(op==="preview"&&admin){trial=i||"";mode="tools"}
 else if(op==="redeem"){
 const digest=await hash($("#code").value.trim())
 if(!cfg.passes.some(x=>x.key===digest&&x.until>=day(new Date())))return alert("Código no válido o caducado.")
 access=digest;write("fiesta-pass",access);mode="tools"
 }else if(op==="exit"){access="";write("fiesta-pass","")}
 else if(mode==="edit"&&admin){
 if(op==="active"){feature.active=el.checked;return}
 if(op==="allow"){feature.plans=feature.plans.filter(p=>p!==k);if(el.checked)feature.plans.push(k);return}
 if(op==="plan")plans.push({id:guid(),name:"Nuevo plan",price:"0 €"})
 if(op==="feature")features.push({id:guid(),name:"Nueva ventaja",plans:[],custom:true,active:true,url:""})
 if(op==="remove"&&confirm("¿Quitar esta función de todos los planes?"))features.splice(+i,1)
 if(op==="restore")for(const f of starter().features)if(!features.some(x=>x.id===f.id))features.push({...f,plans:[]})
 if(op==="delplan"&&+i>0&&confirm("¿Retirar el plan y revocar sus códigos?")){
 const id=plans.splice(+i,1)[0].id
 features.forEach(f=>f.plans=f.plans.filter(p=>p!==id))
 draft.passes=passes.filter(x=>x.plan!==id)
 }
 if(op==="grant"){
 const plan=$("#grant").value,until=$("#until").value
 if(!plan||until<day(new Date()))return alert("Elige plan y caducidad.")
 const code=guid()+guid(),key=await hash(code)
 passes.push({plan,until,key})
 prompt("Copia el código "+key.slice(0,8)+" ahora y después guarda los cambios.",code)
 }
 if(op==="revoke"&&confirm("¿Revocar el acceso al guardar?"))passes.splice(+i,1)
 if(op==="discard")draft=structuredClone(cfg)
 if(op==="save"){
 if(!Number.isInteger(draft.limit)||draft.limit<0||draft.limit>10000)return alert("El límite debe estar entre 0 y 10.000.")
 for(const rows of [plans,features])if(rows.some(p=>!p.name.trim()||p.url&&!link(p.url))||new Set(rows.map(p=>norm(p.name))).size!==rows.length)return alert("Revisa nombres vacíos, repetidos o enlaces sin HTTPS.")
 const [latest]=await load()
 if(latest?.catalogo!==record?.catalogo)return alert("Cambios desde otro dispositivo. Vuelve a abrir la sección.")
 const data={catalogo:JSON.stringify(draft)}
 record=record?await entity.update(record.id,data):await entity.create(data)
 cfg=structuredClone(draft);trial="";mode="plans"
 }
 }else if(mode==="tools"){
 if(["search","visited","favorites","changes","ack"].includes(op)){
 if(has("recommend"))write("gusto",taste)
 root.refreshList(op);return
 }
 if(op==="clear")position=null
 if(op==="gps"&&has("gps")){
 const pos=await new Promise((ok,err)=>navigator.geolocation.getCurrentPosition(ok,err,{timeout:10000}))
 if(!geo){
 const [ine,points]=await Promise.all(["ine","geo"].map(n=>fetch(base+n+".json").then(r=>r.json())))
 geo=new Map()
 for(const c of Object.values(ine))for(const [p,ms] of Object.entries(c))for(const [m,v] of Object.entries(ms))geo.set(norm(p)+"|"+norm(m),points[v[1]])
 }
 position=[pos.coords.latitude,pos.coords.longitude]
 }
 if(op==="ics"&&has("calendar"))return calendar([events[i]])
 if(op==="fav"||op==="visit"&&has("passport")){
 const key=op==="fav"?"fiestas-fav":"visitas",ids=read(key,[]),id=events[i].f.id
 if(op==="fav"&&!has("unlimited")&&!ids.includes(id)&&ids.length>=(cfg.limit??5))return alert("Has alcanzado el límite de favoritas del plan.")
 write(key,ids.includes(id)?ids.filter(x=>x!==id):[...ids,id])
 window.dispatchEvent(new Event("fiesta-fav"))
 }
 }
 render()
 }catch{alert(op==="gps"?"Comprueba la ubicación y los permisos del navegador.":"No se pudo completar. Comprueba la conexión y el almacenamiento.")}finally{busy=false}
 }
 root.addEventListener("input",input)
 root.addEventListener("click",click)
 render()
 return ()=>{root.removeEventListener("input",input);root.removeEventListener("click",click)}
}
