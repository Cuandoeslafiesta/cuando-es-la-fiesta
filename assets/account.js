const keys=["fiestas-fav","gusto","visitas","fiesta-pass","fechas-fav"]
export function memory(user){
 const storage=user?sessionStorage:localStorage
 const key=k=>user?"fiesta:"+user.id+":"+k:k
 return {
 get(k,fallback){try{return JSON.parse(storage.getItem(key(k)))??fallback}catch{return fallback}},
 set(k,v){storage.setItem(key(k),JSON.stringify(v))},
 clear(){keys.forEach(k=>storage.removeItem(key(k)))}
 }
}
export async function membership(client,user){
 if(!user)return null
 const rows=await client.entities.AccesoFiesta.filter({usuario:user.id},"-updated_date",1)
 const row=rows[0]
 return row?.usuario===user.id&&/^\d{4}-\d{2}-\d{2}$/.test(row.hasta)&&row.hasta>=new Date().toLocaleDateString("sv-SE",{timeZone:"Europe/Madrid"})?row:null
}
const escape=s=>String(s??"").replace(/[&<>"']/g,c=>"&#"+c.charCodeAt()+";")
const contact="cuandoeslafiestade@gmail.com"
const notice=`<details><summary>Privacidad y derechos</summary>
<p>Responsable del tratamiento: Heaclef Diaz, Olías del Rey, Toledo, España. Servicio ¿Cuándo es la fiesta de…? · <a href="mailto:${contact}">${contact}</a>.</p>
<p>Cuenta opcional. Base44 gestiona el acceso, la verificación y la recuperación de contraseña. Utilizamos el correo, un identificador técnico y, si corresponde, el plan y su vigencia para prestar el servicio solicitado (art. 6.1.b RGPD). No usamos el alta para publicidad.</p>
<p>La sesión utiliza almacenamiento del navegador. Sin cuenta, tus preferencias quedan en este navegador hasta borrarlas. Con cuenta, la agenda local dura esta sesión de pestaña. Solo si pulsas «Guardar favoritas en mi cuenta» se guardan sus identificadores en Base44 hasta que los borres o se suprima la cuenta. Las visitas y gustos no se sincronizan. No uses un equipo compartido sin cerrar sesión.</p>
<p>La ubicación es opcional, con tu permiso (art. 6.1.a RGPD). Se calcula la distancia en el dispositivo. Puedes quitar la ubicación y revocar el permiso en el navegador. Los calendarios y archivos descargados quedan bajo tu control.</p>
<p>El alojamiento y las funciones técnicas pueden implicar tratamiento de datos de conexión por Base44 o Vercel. Las solicitudes de publicación se gestionan por separado con Baserow y Gmail para revisarlas y responder. Los datos de contacto no forman parte de la ficha pública. No incluyas datos privados en textos ni adjuntos destinados a publicación.</p>
<p>Puedes pedir acceso, rectificación, supresión, limitación, oposición y portabilidad, o retirar tu consentimiento, escribiendo desde tu correo registrado. Puedes reclamar ante la <a href="https://www.aepd.es/" target="_blank" rel="noreferrer">AEPD</a>. La supresión de la cuenta requiere verificación y puede estar sujeta a conservación legal.</p>
</details>`
export async function account(client,user){
 const dialog=document.createElement("dialog")
 dialog.className="cuenta-fiesta"
 document.body.append(dialog)
 const mem=memory(user),auth=client.auth
 let mode="login",email="",busy=false
 const button=(action,label)=>'<button type="button" data-action="'+action+'">'+label+'</button>'
 function paint(message=""){
 const otp=mode==="otp",signup=mode==="signup",reset=mode==="reset"
 const title=user?"Mi cuenta":otp?"Verificar correo":signup?"Crear cuenta":reset?"Recuperar acceso":"Iniciar sesión"
 dialog.innerHTML='<div class="club">'+button("close","Cerrar ×")+'<h2>'+title+'</h2>'+
 (user?'<p>'+escape(user.email)+'</p><p id="plan">Consultando suscripción…</p>'+button("logout","Cerrar sesión")+(user.role==="admin"?'<details><summary>Administrar accesos manuales</summary><label>Identificador de socio<input id="subscriber" maxlength="100"></label><label>Plan<select id="tier"></select></label><label>Hasta<input id="endDate" type="date"></label>'+button("grant","Asignar plan")+button("revoke","Revocar acceso")+'</details>':"")+
 '<details><summary>Mi identificador de socio</summary><p>'+escape(user.id)+'</p></details><h3>Mis favoritas</h3><p>Solo se copian los identificadores de fiestas. Guardar o recuperar combina ambas listas. El resto de la agenda permanece en la pestaña.</p>'+
 button("save","Guardar favoritas en mi cuenta")+button("load","Recuperar favoritas")+button("export","Descargar mis datos de agenda")+button("erase","Borrar favoritas de la nube")+
 '<p><a href="mailto:'+contact+'?subject=Solicitud%20de%20supresi%C3%B3n%20de%20cuenta">Solicitar eliminación de cuenta</a></p><p>Envía la petición desde el correo registrado. No adjuntes documentos ni contraseñas. La solicitud no cancela suscripciones de tiendas externas.</p>':
 '<p>Puedes explorar sin registrarte. Base44 utiliza tu correo para gestionar el acceso y la recuperación. Sin mensajes comerciales.</p>'+
 '<form><label>Correo electrónico<input name="email" type="email" autocomplete="email" maxlength="254" value="'+escape(email)+'" required></label>'+
 (otp?'<label>Código del correo<input name="otp" autocomplete="one-time-code" inputmode="numeric" required></label>':reset?"":'<label>Contraseña<input name="password" type="password" autocomplete="'+(signup?"new-password":"current-password")+'" '+(signup?'minlength="8"':"")+' required></label>')+
 notice+'<button type="submit">'+title+'</button></form>'+
 (mode!=="login"?button("login","Volver al inicio de sesión"):button("signup","Crear cuenta")+button("reset","Olvidé mi contraseña")+button("otp","Ya tengo un código"))+(otp?button("resend","Reenviar código"):""))+
 (user?notice:"")+button("clear","Borrar agenda local")+'<p role="status">'+escape(message)+'</p></div>'
 }
 const status=s=>{dialog.querySelector('[role=status]').textContent=s}
 const refresh=()=>window.dispatchEvent(new Event("fiesta-fav"))
 async function run(action){
 if(busy)return
 busy=true
 const form=dialog.querySelector("form")
 if(form)email=form.elements.email.value.trim()
 try{
 if(action==="close")return dialog.close()
 if(["login","signup","reset","otp"].includes(action)){mode=action;return paint()}
 if(action==="clear"){
 if(confirm("¿Borrar las favoritas, visitas, preferencias y códigos de esta agenda local?")){mem.clear();refresh();status("Agenda local borrada.")}
 return
 }
 if(action==="logout"){
 try{mem.clear()}finally{auth.logout(location.origin)}
 return
 }
 status("Procesando…")
 if(action==="resend"){if(!form.elements.email.reportValidity())return;await auth.resendOtp(email);return status("Comprueba tu correo.")}
 if(action==="submit"){
 if(mode==="signup"){
 await auth.register({email,password:form.elements.password.value})
 mode="otp";return paint("Consulta tu correo para verificar la cuenta.")
 }
 if(mode==="otp"){await auth.verifyOtp({email,otpCode:form.elements.otp.value.trim()});mode="login";return paint("Correo verificado. Inicia sesión.")}
 if(mode==="reset"){await auth.resetPasswordRequest(email);return status("Si existe una cuenta, recibirás instrucciones por correo.")}
 const session=await auth.loginViaEmailPassword(email,form.elements.password.value)
 if(!session?.access_token)throw Error()
 location.reload();return
 }
 if(user?.role==="admin"&&["grant","revoke"].includes(action)){
 const usuario=dialog.querySelector("#subscriber").value.trim()
 const plan=dialog.querySelector("#tier").value,hasta=dialog.querySelector("#endDate").value
 if(!/^[a-zA-Z0-9_-]{8,100}$/.test(usuario))return status("Usa el identificador de socio, nunca el correo.")
 if(action==="grant"&&(!plan||hasta<new Date().toLocaleDateString("sv-SE")))return status("Revisa el plan y la fecha.")
 const api=client.entities.AccesoFiesta
 const rows=await api.filter({usuario})
 if(!confirm((action==="grant"?"¿Asignar el plan a ":"¿Revocar el acceso de ")+usuario+"?"))return status("Sin cambios.")
 if(action==="revoke"){for(const row of rows)await api.delete(row.id)}
 else if(rows.length)await api.update(rows[0].id,{usuario,plan,hasta})
 else await api.create({usuario,plan,hasta})
 return status("Operación completada. Abre de nuevo Premium para actualizar.")
 }
 if(!user||!["load","save","erase","export"].includes(action))return
 const api=client.entities.PerfilFiesta
 if((await auth.me()).id!==user.id)throw Error()
 const rows=await api.filter({usuario:user.id})
 if(rows.some(r=>r.usuario!==user.id||r.created_by_id!==user.id))throw Error()
 const saved=rows.flatMap(r=>r.favoritas||[]).filter(Number.isSafeInteger)
 const local=mem.get("fiestas-fav",[])
 const favoritas=[...new Set([...local,...saved])].filter(Number.isSafeInteger)
 if(action==="save"){
 if(!local.length)return status("Primero guarda una fiesta.")
 if(rows.length)await api.update(rows[0].id,{favoritas})
 else await api.create({usuario:user.id,favoritas})
 return status("Favoritas guardadas en tu cuenta.")
 }
 if(action==="load"){mem.set("fiestas-fav",favoritas);refresh();return status("Favoritas recuperadas. Total "+favoritas.length)}
 if(action==="erase"){
 if(confirm("¿Eliminar las favoritas de tu cuenta? La copia de esta pestaña se conserva.")){
 for(const r of rows)await api.delete(r.id)
 status("Favoritas eliminadas de la cuenta.")
 }else status("Sin cambios.")
 return
 }
 const a=document.createElement("a")
 a.href=URL.createObjectURL(new Blob([JSON.stringify({correo:user.email,favoritasNube:saved,favoritasLocales:local,visitas:mem.get("visitas",[]),gusto:mem.get("gusto","")},null,2)],{type:"application/json"}))
 a.download="mi-agenda.json";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);status("Descarga solicitada.")
 }catch{status(action==="submit"&&mode==="reset"?"Si existe una cuenta, recibirás instrucciones por correo.":"No se pudo completar. Revisa los datos y la conexión. Si ya tienes cuenta, inicia sesión o recupera el acceso.")}
 finally{busy=false}
 }
 dialog.onsubmit=e=>{e.preventDefault();run("submit")}
 dialog.onclick=e=>{const action=e.target.closest("[data-action]")?.dataset.action;if(action)run(action)}
 dialog.onclose=()=>dialog.remove()
 paint();dialog.showModal()
 if(user){
 const el=dialog.querySelector("#plan")
 try{
 const access=await membership(client,user)
 const [row]=await client.entities.CatalogoPlanes.list("-created_date",1)
 if(user.role==="admin"&&row)for(const p of JSON.parse(row.catalogo).plans.slice(1))dialog.querySelector("#tier").add(new Option(p.name,p.id))
 const plan=access&&JSON.parse(row?.catalogo||'{"plans":[]}').plans.find(p=>p.id===access.plan)
 el.textContent=plan?plan.name+" · Hasta "+access.hasta:access?"Plan pendiente de revisión":"Plan gratuito"
 }catch{el.textContent="No se pudo comprobar el plan."}
 }
}
