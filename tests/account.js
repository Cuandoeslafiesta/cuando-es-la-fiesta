const {chromium}=require("playwright")
const assert=require("node:assert/strict")
const out=require("fs").mkdtempSync(require("path").join(require("os").tmpdir(),"fie-ensayo-"))
require("../scripts/build")(out,process.env,true)
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM||"/usr/bin/chromium",args:["--no-sandbox"]})
 try{
 const p=await b.newPage({viewport:{width:375,height:812}})
 p.setDefaultTimeout(4000)
 const errors=[]
 p.on("pageerror",e=>errors.push(e.message))
 await p.route("**/*",route=>{
 const u=new URL(route.request().url())
 if(u.host!=="local.test")return route.abort()
 if(u.pathname.startsWith("/api/"))return route.fulfill({json:{fiestas:[]}})
 if(u.pathname!=="/"&&!u.pathname.startsWith("/assets/"))return route.abort()
 return route.fulfill({path:out+(u.pathname==="/"?"/index.html":u.pathname)})
 })
 await p.goto("https://local.test/")
 await p.getByText("Mi cuenta",{exact:true}).first().click()
 const action=name=>p.locator('[data-action="'+name+'"]').click()
 await action("signup")
 assert.equal(await p.locator("dialog form input").count(),2)
 assert.match(await p.locator("dialog details").textContent(),/Heaclef Diaz, Olías del Rey, Toledo/)
 await action("close")
 await p.evaluate(async()=>{
 const {account,memory}=await import("/assets/account.js")
 const user={id:"test-001",email:"usuario@example.org"}
 window.mock={calls:[],rows:[],user,memory}
 const api={auth:{me:async()=>user,register:async data=>mock.calls.push(Object.keys(data)),verifyOtp:async()=>mock.calls.push("otp"),resetPasswordRequest:async()=>mock.calls.push("reset"),logout:()=>mock.calls.push("logout")},
 entities:{AccesoFiesta:{filter:async()=>[]},CatalogoPlanes:{list:async()=>[]},PerfilFiesta:{filter:async()=>mock.rows,create:async row=>mock.rows.push({...row,id:1,created_by_id:user.id}),delete:async()=>mock.rows=[]}}}
 window.openMock=u=>account(api,u?user:null)
 await openMock(false)
 })
 const fill=(k,v)=>p.locator('dialog input[name="'+k+'"]').fill(v)
 const submit=()=>p.locator('dialog [type=submit]').click()
 await action("signup");await fill("email","usuario@example.org");await fill("password","SoloPrueba123!");await submit()
 await fill("otp","123456");await submit()
 await action("reset");await submit()
 assert.deepEqual(await p.evaluate(()=>mock.calls),[["email","password"],"otp","reset"])
 await action("close")
 await p.evaluate(async()=>{mock.memory(mock.user).set("fiestas-fav",[11,12]);await openMock(true)})
 assert.equal(await p.locator("#subscriber").count(),0)
 await action("save")
 assert.deepEqual(await p.evaluate(()=>mock.rows[0].favoritas),[11,12])
 assert.deepEqual(await p.evaluate(()=>mock.memory({id:"test-002"}).get("fiestas-fav",[])),[])
 await p.evaluate(()=>mock.memory(mock.user).clear())
 await action("load")
 assert.deepEqual(await p.evaluate(()=>mock.memory(mock.user).get("fiestas-fav",[])),[11,12])
 p.once("dialog",d=>d.accept())
 await action("erase")
 assert.deepEqual(await p.evaluate(()=>mock.rows),[])
 await action("logout")
 assert.deepEqual(await p.evaluate(()=>mock.memory(mock.user).get("fiestas-fav",[])),[])
 await action("close")
 const demo={id:"test-001",email:"usuario@example.org",role:"user"}
 await p.route("https://base44.app/**",route=>{
 const req=route.request(),path=new URL(req.url()).pathname
 const headers={"Access-Control-Allow-Origin":"https://local.test","Access-Control-Allow-Credentials":"true","Access-Control-Allow-Headers":req.headers()["access-control-request-headers"]||"Content-Type, Authorization","Access-Control-Allow-Methods":"GET,POST,OPTIONS"}
 if(req.method()==="OPTIONS")return route.fulfill({status:204,headers})
 if(path.endsWith("/auth/login"))return route.fulfill({headers,json:{user:demo,access_token:"test-only"}})
 if(path.endsWith("/User/me"))return route.fulfill({headers,json:demo})
 return route.fulfill({headers,json:[]})
 })
 await p.getByText("Mi cuenta",{exact:true}).first().click()
 await fill("email",demo.email);await fill("password","SoloPrueba123!")
 await Promise.all([p.waitForEvent("framenavigated"),submit()])
 await p.getByText("Mi cuenta",{exact:true}).first().click()
 await p.getByText(demo.email,{exact:true}).waitFor()
 await p.getByText("Plan gratuito",{exact:true}).waitFor()
 assert.deepEqual(errors,[])
 console.log("OK · SDK web, registro mínimo, OTP, recuperación, separación por usuario, guardar, recuperar, borrar y salir simulados")
 }finally{await b.close();require("fs").rmSync(out,{force:true,recursive:true})}
})()
