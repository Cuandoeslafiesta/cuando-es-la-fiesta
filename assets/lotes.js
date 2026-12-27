const headers=['Nombre','Provincia','Municipio','Fecha de inicio','Descripción','Tipo','Fechas visibles','Web oficial','Entidad','Contacto','Correo','Teléfono','Organizador','Plan']
const types=['Patronal','Feria','Carnaval','Semana Santa','Romería','Fuego','Tradición','Histórica','Gastronómica','Religiosa','Música','Deportiva','Popular','Navidad','Cultural','Otra']
const norm=s=>String(s??'').trim().toLowerCase().replace(/\s+/g,' ').normalize('NFD').replace(/[\u0300-\u0302\u0308]/g,'')
const match=(names,v)=>{const a=names.filter(x=>norm(x)===norm(v));return a.length===1?a[0]:null}
export async function template(Excel){
 const book=new Excel.Workbook(),s=book.addWorksheet('Fiestas',{views:[{state:'frozen',ySplit:1}]})
 const widths=[35,24,28,21,56,22,32,40,32,28,38,20,23,20]
 headers.forEach((h,i)=>{s.getColumn(i+1).width=widths[i]})
 s.addRow(headers)
 s.getColumn(4).numFmt='dd/mm/yyyy'
 s.dataValidations.add('F2:F1001',{type:'list',allowBlank:true,formulae:['"'+types.join(',')+'"'],showErrorMessage:true,error:'Elige un tipo de la lista'})
 s.getColumn(12).numFmt='@'
 const help=book.addWorksheet('Guía')
 help.getColumn(1).width=115
 for(const x of ['Una fiesta por fila en la hoja Fiestas','Obligatorios · Nombre, Provincia, Municipio, Fecha de inicio, Descripción (mínimo 20 caracteres), Entidad, Contacto y Correo.','Usa nombres oficiales del INE. La comunidad se completa a partir de la provincia.','Fecha de inicio · día/mes/año. Si dura varios días, indica el periodo en Fechas visibles.','Organizador · ayuntamiento (por defecto), empresa o solidario. Plan · básica (por defecto), destacada o premium.','Tipo, Fechas visibles y Web oficial son opcionales. Usa valores sin fórmulas ni imágenes.','Hasta 1.000 fiestas por archivo. Revisa antes de confirmar.','Ejemplo · Feria de verano | Jaén | Aldeaquemada | 15/08/2027 | Música y actividades en la plaza mayor.']) help.addRow([x])
 for(const sheet of [s,help]){const r=sheet.getRow(1);r.height=30;r.eachCell(c=>{c.font={bold:true,color:{argb:'FFFFFFFF'}};c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF002046'}};c.alignment={vertical:'middle'}})}
 return book.xlsx.writeBuffer()
}
function dateParts(x){
 if(x instanceof Date)x=x.toISOString().slice(0,10)
 const a=String(x).match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/),b=String(x).match(/^(\d{4})-(\d{2})-(\d{2})$/)
 if(!a&&!b)throw Error('Fecha inválida. Usa dd/mm/aaaa.')
 const [day,month,year]=(a?a.slice(1):b.slice(1).reverse()).map(Number)
 if(year<1900||year>2200||month<1||month>12||day<1||day>new Date(Date.UTC(year,month,0)).getUTCDate())throw Error('Fecha inexistente')
 return {day,month,year}
}
export async function review(Excel,file,ine,existing,max){
 if(!file||!file.name.toLowerCase().endsWith('.xlsx')||file.size>1500000)throw Error('Usa un archivo .xlsx de hasta 1,5 MB.')
 const book=new Excel.Workbook()
 const bytes=await file.arrayBuffer()
 const view=new DataView(bytes)
 let total=0
 for(let i=0;i+46<=view.byteLength;i++)if(view.getUint32(i,true)===0x02014b50){
 total+=view.getUint32(i+24,true)
 if(total>24000000)throw Error('El libro contiene demasiados datos. Usa la plantilla sin imágenes.')
 }
 try{await book.xlsx.load(bytes)}catch{throw Error('No se pudo leer el Excel. Comprueba que no tenga contraseña.')}
 const s=book.getWorksheet('Fiestas')||book.worksheets[0]
 if(!s||headers.some((x,i)=>norm(s.getCell(1,i+1).text)!==norm(x)))throw Error('Usa la plantilla y conserva las cabeceras en su orden.')
 const provinces=Object.entries(ine).flatMap(([c,group])=>Object.keys(group).map(p=>[p,c]))
 const seen=new Set(),out=[]
 const byName=new Map()
 for(const f of existing){const k=norm(f.name);if(!byName.has(k))byName.set(k,[]);byName.get(k).push(f)}
 s.eachRow((row,n)=>{
 if(n===1)return
 if(out.length>=max)throw Error('El lote admite hasta '+max+' fiestas.')
 const r={n,label:row.getCell(1).text.slice(0,100),status:''};out.push(r)
 try{
 if(row.actualCellCount>14||row.cellCount>14&&row.values.slice(15).some(x=>x!=null))throw Error('Hay datos fuera de la plantilla')
 const [name,p,m,start,description,t,label,url,entity,person,email,phone,org,plan]=headers.map((_,i)=>{
 let x=row.getCell(i+1).value
 if(i===3&&x instanceof Date)return x
 if(i===11&&x?.hyperlink)x=x.text
 if(i===7&&x?.hyperlink)x=x.hyperlink
 if(i===12&&typeof x==='number')x=String(x)
 if(x!=null&&typeof x!=='string')throw Error('Revisa '+headers[i]+' (sin fórmulas)')
 return (x||'').trim()
 })
 if(name.length<3||name.length>120)throw Error('Nombre de 3 a 120 caracteres')
 const provincia=match(provinces.map(x=>x[0]),p)
 if(!provincia)throw Error('Provincia no reconocida')
 const comunidad=provinces.find(x=>x[0]===provincia)[1],municipio=match(Object.keys(ine[comunidad][provincia]),m)
 if(!municipio)throw Error('Municipio incorrecto para '+provincia)
 const {day,month,year}=dateParts(start)
 if(description.length<20||description.length>5000)throw Error('Descripción de 20 a 5000 caracteres')
 const tipo=match(types,t||'Otra')
 if(!tipo)throw Error('Tipo de fiesta no reconocido')
 if(label&&(label.length<3||label.length>120))throw Error('Revisa las fechas visibles')
 if(url&&(url.length>300||!/^https?:\/\//i.test(url)||!URL.canParse(url)))throw Error('Web no válida')
 const key=[name,provincia,municipio,year].map(norm).join('|')
 if(seen.has(key)||(byName.get(norm(name))||[]).some(f=>norm(f.name)===norm(name)&&norm(f.municipio)===norm(municipio)&&(!f.provincia||norm(f.provincia)===norm(provincia))&&(!f.year||+f.year===year)))throw Error('Posible duplicado')
 const organizerType=norm(org)||'ayuntamiento',tariff=norm(plan)||'basica'
 if(!['ayuntamiento','solidario','empresa'].includes(organizerType)||!['basica','destacada','premium'].includes(tariff))throw Error('Revisa organizador y plan')
 if(!/^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/i.test(email)||email.length>254||entity.length<2||entity.length>160||person.length<2||person.length>120||phone.length>30)throw Error('Revisa entidad, contacto, correo y teléfono')
 r.contact={organizerName:entity,contactName:person,contactEmail:email,contactPhone:phone,organizerType,plan:tariff}
 seen.add(key);r.key=key;r.form={name,provincia,municipio,comunidad,day,month,year,description,tipo,dateLabel:label||[day,month,year].join('/'),sourceUrl:url,hidden:true,ambito:'Municipal'}
 r.label=name+' · '+municipio+' ('+provincia+') · '+r.form.dateLabel
 }catch(e){r.status=e.message}
 })
 if(!out.length)throw Error('Añade una fiesta por fila.')
 return out
}
export function openBatch(Excel,{existing,send,done}){
 const max=1000,d=document.createElement('dialog')
 d.style.cssText='width:min(94vw,620px);max-height:88dvh;overflow:auto;margin:auto;padding:20px;border:1px solid #ccc;border-radius:20px;background:white;color:#002046;font:15px/1.5 system-ui'
 d.innerHTML=`<style>dialog.lotes::backdrop{background:#00173899}.lotes button,.lotes input,.lotes select{border:1px solid #bdd0df;padding:10px;border-radius:10px;color:#002046;background:#f5faff;cursor:pointer}.lotes input,.lotes select{width:100%;margin-bottom:10px}.lotes button:disabled{opacity:.5}.lotes li{padding:9px 0;border-bottom:1px solid #ddd;overflow-wrap:anywhere}.lotes p{margin:12px 0}</style>
 <button style="float:right" type="button">Cerrar</button><h2 style="font-size:21px;font-weight:bold">Importar Excel</h2>
 <p>Hasta ${max} fiestas por archivo. Se guardan como solicitudes pendientes, sin enviar correos ni publicar. Los posibles duplicados y las filas con errores se omiten.</p>
 <button type="button">Descargar plantilla .xlsx</button>
 <form><fieldset style="min-width:0;border:0;padding:0;margin:12px 0">

 <label>Selecciona el Excel<input required type="file" accept=".xlsx"></label></fieldset>
 <p role="status"></p><ul></ul>
 <button disabled style="background:#002046;color:white;width:100%;margin-top:12px">Confirmar</button></form>`
 d.className='lotes'
 document.body.append(d);d.showModal()
 const [close,download,confirm]=d.querySelectorAll('button'),form=d.querySelector('form'),fields=d.querySelector('fieldset'),file=d.querySelector('[type=file]'),msg=d.querySelector('[role=status]'),list=d.querySelector('ul')
 let rows=[],busy=false,changed=false
 function lock(v){busy=v;close.disabled=v;fields.disabled=v;confirm.disabled=v}
 d.oncancel=e=>{if(busy)e.preventDefault()}
 close.onclick=()=>d.close()
 d.onclose=()=>{d.remove();if(changed)done?.()}
 download.onclick=async()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([await template(Excel)]));a.download='Plantilla-fiestas.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)}
 function render(){
 const count=rows.filter(x=>x.form&&!x.status).length
 msg.textContent=count+' listas de '+rows.length+' · '+rows.filter(x=>!x.form).length+' omitidas · '+rows.filter(x=>x.sent).length+' guardadas'
 confirm.disabled=busy||!count
 confirm.textContent='Guardar '+count+' solicitudes pendientes'
 list.replaceChildren(...rows.map(r=>{const li=document.createElement('li');li.textContent='Fila '+r.n+' · '+r.label+' — '+(r.status||'Lista');li.style.color=r.sent?'#007549':r.status?'#ad3216':'#002046';return li}))
 }

 file.onchange=async()=>{
 rows=[];list.replaceChildren();lock(true);msg.textContent='Comprobando filas…'
 try{
 const [ine,known]=await Promise.all([fetch('/assets/ine.json').then(r=>r.json()),existing()])
 rows=await review(Excel,file.files[0],ine,known,max)
 }catch(e){msg.textContent=e.message}
 finally{lock(false);confirm.disabled=true;if(rows.length)render()}
 }
 form.onsubmit=async e=>{
 e.preventDefault();if(busy||confirm.disabled)return
 lock(true)
 const ready=rows.filter(x=>x.form&&!x.status)
 for(let i=0;i<ready.length;i+=50){
 const block=ready.slice(i,i+50)
 try{
 const ids=await send(block.map(({form:{name,sourceUrl,...rest},contact})=>({...rest,...contact,fiestaName:name,website:sourceUrl})))
 changed=true
 block.forEach((r,k)=>{r.sent=true;r.status='Guardada #'+ids[k]})
 render()
 }catch(err){
 changed=true
 lock(false);confirm.disabled=true;file.disabled=true
 msg.textContent='Se ha detenido el lote. '+rows.filter(r=>r.sent).length+' confirmadas. Comprueba el panel antes de repetir. '+err.message
 return
 }
 }
 lock(false);render();file.disabled=true;confirm.textContent='Importación terminada';d.scrollTop=0
 }
}
