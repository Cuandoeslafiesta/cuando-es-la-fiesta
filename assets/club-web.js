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
 await mount(root,{items:catalog.fiestas})
 }catch{root.textContent="No se pudo abrir la agenda."}
}
