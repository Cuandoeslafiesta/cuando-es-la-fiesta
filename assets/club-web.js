import {account,memory,membership} from "./account.js"
async function identity(){
 const {client}=await import("./customer.js")
 const user=client.auth.hasToken()?await client.auth.me().catch(()=>null):null
 return {client,user}
}
window.openFiestaAccount=async()=>{
 try{const {client,user}=await identity();await account(client,user)}
 catch{alert("No se pudo abrir la cuenta. Inténtalo de nuevo.")}
}
import {mount} from "./club.js"
window.openFiestaClub=async()=>{
 const dialog=document.createElement("dialog")
 dialog.id="club-modal"
 dialog.innerHTML='<button type="button">Cerrar ×</button><div>Cargando planes…</div>'
 document.body.append(dialog)
 dialog.querySelector("button").onclick=()=>dialog.close()
 dialog.onclose=()=>dialog.remove()
 dialog.showModal()
 const root=dialog.querySelector("div")
 try{
 const catalog=await fetch("/api/fiestas").then(r=>r.json()).catch(()=>({}))
 const {client,user}=await identity()
 const member=await membership(client,user)
 await mount(root,{store:memory(user),member,items:catalog.fiestas})
 }catch{root.textContent="No se pudo abrir la agenda."}
}
