const env=require("./_entorno")(process.env);
module.exports=async(req,res)=>{
 res.setHeader("Cache-Control","no-store");
 if(env.preview||!env.api) return res.status(200).json({url:null});
 try{
  const r=await fetch(`https://api.baserow.io/api/database/rows/table/${env.fiestas}/?user_field_names=true&search=PORTADA%20PRINCIPAL&size=5`,{headers:{Authorization:`Token ${env.api}`}});
  const d=await r.json(); const row=(d.results||[])[0]; let url=null;
  if(row) for(const v of Object.values(row)){ if(Array.isArray(v)) for(const f of v){ if(f&&f.url&&/\.(jpe?g|png|webp)/i.test(f.url+f.visible_name||"")){url=f.url;break} } if(url)break }
  return res.status(200).json({url});
 }catch(e){ return res.status(200).json({url:null}) }
};
