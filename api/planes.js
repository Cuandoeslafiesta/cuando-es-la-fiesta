// Exponer únicamente el catálogo público, sin metadatos de autor de Base44.
module.exports=async(req,res)=>{
 if(!require("./_etapa").suscripciones)return res.status(404).json({error:"Suscripciones inactivas"})
 if(req.method!=="GET")return res.status(405).json({})
 try{
 const response=await fetch("https://app.base44.com/api/apps/6b306df61d83a9010b58a85c/entities/CatalogoPlanes?sort=-created_date&limit=1",{redirect:"error",signal:AbortSignal.timeout(6000)})
 if(!response.ok)throw Error()
 const rows=await response.json()
 if(!Array.isArray(rows))throw Error()
 res.setHeader("Cache-Control","no-store")
 return res.status(200).json(rows.map(({catalogo})=>({catalogo})))
 }catch{return res.status(503).json({error:"Planes no disponibles"})}
}
