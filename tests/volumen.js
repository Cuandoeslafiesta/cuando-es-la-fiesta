const assert=require("node:assert/strict");
process.env.TEST_SCHEMA="906884";
const {tables}=require("./mock");
const panel=require("../api/panel");
let cookie;
async function call(action,body,ip,page){
 let data,status;
 await panel({method:body?"POST":"GET",query:{action,page},body,
 headers:{cookie,"x-vercel-forwarded-for":ip,"x-panel-fiestas":"1","content-type":"application/json"}},
 {setHeader(k,v){if(k==="Set-Cookie") cookie=v.split(";")[0]},status(code){status=code;return this},end(s){data=JSON.parse(s)}});
 return {status,data}
}
(async()=>{
 assert.equal((await call("pagina-solicitudes",null,null,1)).status,401)
 assert.equal((await call("importar-solicitudes",{items:[]})).status,401)
 for(let i=0;i<1000;i++){
 const r=await call("solicitar",{fiestaName:"Fiesta "+i,contactName:i?"Prueba":"",contactEmail:"persona"+i+"@example.org",organizerName:"Entidad",plan:"basica",organizerType:"empresa",month:8,year:2027,day:15,dateLabel:"15 de agosto",tipo:"Feria",comunidad:"Andalucía",provincia:"Jaén",municipio:"Aldeaquemada",description:"Descripción de prueba de ".padEnd(5000,"x")},"192.0."+Math.floor(i/250)+"."+i%250)
 assert.equal(r.status,201)
 }
 assert.equal(tables[2].length,1000)
 await call("login",{password:"test-only"})
 const ids=new Set()
 for(let page=1;page<=10;page++){
 const {data}=await call(page===1?"datos":"pagina-solicitudes",null,null,page)
 assert.equal(data.totalSolicitudes,1000)
 assert.equal(data.solicitudes.length,100)
 assert.ok(Buffer.byteLength(JSON.stringify(data))<4200000)
 data.solicitudes.forEach(s=>ids.add(s.id))
 }
 assert.equal(ids.size,1000)
 console.log("OK · 1000 remitentes, 1000 solicitudes diferentes en 10 respuestas privadas")
})()
;(async()=>{
 const Excel=require('exceljs'), {review,template}=await import('../assets/lotes.js')
 const b=new Excel.Workbook()
 await b.xlsx.load(await template(Excel))
 const s=b.worksheets[0], row=["Ejemplo","Jaén","Aldeaquemada","15/08/2027","Celebración de prueba con música","Feria","","","Entidad","Ana","test@example.org"]
 const file=async()=>new File([await b.xlsx.writeBuffer()],"prueba.xlsx")
 s.addRow(row);s.addRow(row);s.addRow(row).getCell(4).value="31/02/2027"
 s.addRow(row).getCell(2).value="Granada"
 s.addRow(row).getCell(1).value={formula:"1+2"}
 const data=await review(Excel,await file(),require('../assets/ine.json'),[],1000)
 assert.equal(data.filter(x=>x.form).length,1)
 assert.match(data[1].status,/duplicado/)
 assert.match(data[2].status,/Fecha/)
 assert.match(data[3].status,/Municipio/)
 assert.match(data[4].status,/fórmulas/)
 for(let i=5;i<1001;i++)s.addRow(row)
 await assert.rejects(review(Excel,await file(),require('../assets/ine.json'),[],1000),/hasta 1000/)
 console.log("OK · duplicados, fecha, municipio, fórmula y límite de 1000")
})()
