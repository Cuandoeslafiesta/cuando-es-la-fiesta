const { test } = require("node:test");
const assert = require("node:assert/strict");
const config = require("../api/_entorno");
const { resolve } = require("../api/_lugares");
const inspect = require("../scripts/esquema");
const fs = require("node:fs");
test("Preview sin herencia de secretos, credenciales repetidas ni tablas reales", () => {
  const vars = {
    VERCEL_ENV: "preview",
    BASEROW_API_TOKEN: "public",
    BASEROW_PANEL_TOKEN: "private",
    PANEL_PASSWORD: "pw",
  };
  assert.equal(config(vars).api, undefined);
  assert.equal(config(vars).password, undefined);
  assert.equal(config({ ...vars, VERCEL_ENV: undefined }).panel, undefined);
  Object.assign(vars, {
    PREVIEW_BASEROW_API_TOKEN: "read",
    PREVIEW_BASEROW_PANEL_TOKEN: "write",
    PREVIEW_BASEROW_FIESTAS_TABLE_ID: "61",
    PREVIEW_BASEROW_SOLICITUDES_TABLE_ID: "62",
  });
  assert.equal(config(vars).api, "read");
  assert.equal(
    config({ ...vars, PREVIEW_BASEROW_PANEL_TOKEN: "private" }).panel,
    undefined,
  );
  for (const id of [...Object.values(require("../api/_tablas")), "61", "a/b"])
    assert.equal(
      config({ ...vars, PREVIEW_BASEROW_SOLICITUDES_TABLE_ID: id }).panel,
      undefined,
    );
  assert.equal(config({ ...vars, VERCEL_ENV: "production" }).panel, "private");
});
test("sin acceso externo en Preview sin configuración", async () => {
  for (const name of Object.keys(process.env))
    if (name.startsWith("PREVIEW_")) delete process.env[name];
  process.env.VERCEL_ENV = "preview";
  process.env.GMAIL_APP_PASSWORD = "fake";
  process.env.BASEROW_PANEL_TOKEN = "fake";
  process.env.PANEL_PASSWORD = "example-only";
  process.env.BASEROW_API_TOKEN = "fake";
  let calls = 0;
  global.fetch = async () => {
    calls++;
    throw Error("unexpected network");
  };
  const mail = require("../api/_correo");
  const nodemailer = require("nodemailer");
  nodemailer.createTransport = () => {
    calls++;
    throw Error("unexpected smtp");
  };
  assert.equal(await mail({ id: 1 }, "recibida"), false);
  const res = {
    setHeader() {},
    status(code) {
      this.code = code;
      return this;
    },
    end() {},
    json() {},
  };
  await require("../api/panel")(
    { method: "POST", query: { action: "solicitar" } },
    res,
  );
  assert.equal(res.code, 503);
  await require("../api/fiestas")({ method: "GET", query: {} }, res);
  assert.equal(res.code, 503);
  assert.equal(calls, 0);
});
test("territorios históricos y lugares compuestos", () => {
  assert.equal(
    resolve("Regional", "", "", "Villalar de los Comuneros").comunidad,
    "Castilla y León",
  );
  assert.equal(
    resolve("Municipal", "", "", "Alicante").provincia,
    "Alicante/Alacant",
  );
  assert.equal(
    resolve("Municipal", "", "", "Toledo").comunidad,
    "Castilla-La Mancha",
  );
  assert.deepEqual(resolve("Municipal", "", "Cádiz", "Toledo"), {});
  assert.deepEqual(resolve("Municipal", "", "Cádiz", "Guadix y Baza"), {});
});
test("Áreas históricas sin asignar un municipio arbitrario", () => {
  for (const [area, provincia] of [["Guadix y Baza","Granada"],
    ["Valle del Jerte","Cáceres"], ["Valle del Ambroz","Cáceres"],
    ["Arriondas y Ribadesella","Asturias"]]) {
    const place = resolve("Municipal", "", "", area);
    assert.equal(place.provincia, provincia);
    assert.ok(require("../assets/ine.json")[place.comunidad][provincia]);
    assert.equal(place.municipio, undefined);
  }
});
test("metadatos de tipos, enlaces y opciones insuficientes", () => {
  const fields = [
    {
      name: "Ámbito",
      type: "single_select",
      select_options: [{ value: "Nacional" }],
    },
    { name: "Municipio", type: "link_row", link_row_table_id: 23 },
    { name: "Estado", type: "boolean" },
  ];
  const issues = inspect(fields, false, { BASEROW_MUNICIPIOS_TABLE_ID: "25" });
  assert.ok(issues.some((s) => s.includes("regional")));
  assert.ok(issues.some((s) => s.includes("enlazada 23")));
  assert.ok(
    inspect(fields, true).some((s) => s.includes("estado: revisar tipo")),
  );
});
test("la salida pública contiene solo HTML y recursos estáticos", () => {
  assert.deepEqual(fs.readdirSync("dist").sort(), ["assets", "index.html","legal.html","manifest.webmanifest","pwa.js","sw.js"]);
  const legal=fs.readFileSync("dist/legal.html","utf8");
  assert.match(legal,/Heaclef Diaz/);
  assert.match(legal,/No se solicitan transferencias/);
  for(const file of ["club-web.js","club.js","account.js","customer.js"])assert.equal(fs.existsSync("dist/assets/"+file),false);
  const html = fs.readFileSync("dist/index.html", "utf8");
  assert.match(html, /noindex/);
  for (const [, file] of html.matchAll(/(?:src|href)="\.\/(assets\/[^"]+)"/g))
    assert.ok(fs.existsSync("dist/" + file));
});
test("Gmail usa TLS y la cuenta prevista sin conexiones reales", () => {
  const nodemailer = require("nodemailer");
  let config;
  nodemailer.createTransport = (opts) => {
    config = opts;
    return {};
  };
  require("../api/_correo").transport("prueba local");
  assert.equal(config.host, "smtp.gmail.com");
  assert.equal(config.port, 465);
  assert.equal(config.secure, true);
  assert.equal(config.auth.user, "cuandoeslafiestade@gmail.com");
  assert.equal(config.auth.pass, "pruebalocal");
});
test("el inventario rechaza paginación incompleta sin escribir", async () => {
  Object.assign(process.env, {
    BASEROW_AUDIT_TOKEN: "read-only",
    BASEROW_COMUNIDADES_TABLE_ID: "10",
    BASEROW_PROVINCIAS_TABLE_ID: "11",
    BASEROW_MUNICIPIOS_TABLE_ID: "12",
  });
  const calls = [];
  global.fetch = async (url, options) => {
    calls.push(options.method);
    if (url.includes("/fields/"))
      return Response.json([{ name: "Nombre", type: "text", primary: true }]);
    return Response.json({
      count: 2,
      next: null,
      results: [{ id: 1, Nombre: "Madrid" }],
    });
  };
  await assert.rejects(
    require("../scripts/territorios").main(false),
    /Paginación inconsistente/,
  );
  assert.deepEqual(calls, ["GET", "GET"]);
});
test("las tablas reales solo se admiten para inventario", async () => {
  const { main } = require("../scripts/territorios");
  const ids = require("../api/_tablas");
  Object.assign(process.env, ids, {
    BASEROW_SYNC_TOKEN: "mock",
    BASEROW_AUDIT_TOKEN: "mock",
  });
  const calls = [];
  global.fetch = async (url, options) => {
    calls.push([url, options.method]);
    return Response.json([], { status: 401 });
  };
  await assert.rejects(main(true), /identificadores/);
  assert.equal(calls.length, 0);
  for (const key of Object.keys(ids)) delete process.env[key];
  await assert.rejects(main(false), /401/);
  assert.deepEqual(calls, [
    ["https://api.baserow.io/api/database/fields/table/1407196/", "GET"],
  ]);
});
test("Comunidades 906884 conserva Código y verifica ambos sentidos del enlace", () => {
  const { checkRegions, checkLinks } = require("../scripts/territorios");
  const fields = [
    { id: 13452404, name: "Nombre", type: "text", primary: true },
    { id: 13452409, name: "Código", type: "text" },
    { id: 13452410, name: "Slug", type: "text" },
    { id: 13452411, name: "Activa", type: "boolean" },
    {
      id: 13452416,
      name: "Provincias",
      type: "link_row",
      link_row_table_id: 1407197,
    },
  ];
  checkRegions(fields, "1407197");
  assert.throws(() => checkRegions(fields, "1407198"), /Provincias/);
  const regions = { rows: [{ id: 1, Código: "AND", Provincias: [{ id: 2 }] }] };
  const provinces = {
    link: "Comunidad",
    rows: [{ id: 2, Comunidad: [{ id: 1 }] }],
  };
  checkLinks(regions, provinces);
  assert.equal(regions.rows[0].Código, "AND");
  provinces.rows[0].Comunidad = [{ id: 3 }];
  assert.throws(() => checkLinks(regions, provinces), /inconsistente/);
});
test("Diagnóstico privado de Preview sin filas, escrituras ni secretos", async t => {
  const { diagnose } = require("../api/_ensayo");
  const env = {preview:true, fiestas:"61", solicitudes:"62", api:"fake-read",
    panel:"fake-panel", password:"fake-password"};
  const schema = structuredClone(require("./base906884"));
  for (const f of new Set([...schema[1], ...schema[2]]))
    if (f.type === "link_row") f.link_row_table_id = ({1407198:63,1407199:61,1407200:62})[f.link_row_table_id];
  const towns = [{name:"Nombre",type:"text"},{name:"Código INE",type:"text"},
    {name:"Activo",type:"boolean"},{name:"Provincia",type:"link_row",link_row_table_id:64}];
  const calls = [];
  t.mock.method(global, "fetch", async (url, opts) => {
    calls.push([url, opts.method, opts.redirect, opts.headers.Authorization]);
    return Response.json(({61:schema[1],62:schema[2],63:towns})[url.split("/").at(-2)]);
  });
  assert.equal((await diagnose({...env,preview:false})).ok,false);
  assert.equal((await diagnose({...env,panel:env.api})).ok,false);
  assert.equal(calls.length,0);
  const result = await diagnose(env);
  assert.equal(result.ok,true,JSON.stringify(result));
  assert.deepEqual(calls,[61,61,62,63].map((id,i)=>[
    "https://api.baserow.io/api/database/fields/table/"+id+"/","GET","error",
    "Token "+(i ? env.panel : env.api)]));
  schema[1][0].name = "Ausente";
  assert.equal((await diagnose(env)).ok,false);
  towns.at(-1).link_row_table_id = 1407197;
  const blocked = await diagnose(env);
  assert.match(blocked.error,/Municipios/);
  assert.doesNotMatch(JSON.stringify([result,blocked]),/fake-|Token/);
});
test("La ruta de diagnóstico exige sesión y separa las claves", async t => {
  const vars = {
    VERCEL_ENV: "preview",
    PREVIEW_BASEROW_API_TOKEN: "fake-read",
    PREVIEW_BASEROW_PANEL_TOKEN: "fake-write",
    PREVIEW_BASEROW_FIESTAS_TABLE_ID: "61",
    PREVIEW_BASEROW_SOLICITUDES_TABLE_ID: "62",
    PREVIEW_PANEL_PASSWORD: "fake-password",
  };
  assert.equal(config({...vars, PREVIEW_PANEL_PASSWORD:"fake-write"}).panel,undefined);
  const old = process.env;
  const path = require.resolve("../api/panel");
  const cached = require.cache[path];
  t.after(() => { process.env = old; require.cache[path] = cached; });
  process.env = {...vars};
  delete require.cache[path];
  const handler = require("../api/panel");
  const check = t.mock.method(require("../api/_ensayo"), "diagnose", async () => ({ok:true}));
  let cookie;
  const res = {
    setHeader(name,value) { if(name === "Set-Cookie") cookie = value.split(";")[0]; },
    status(code) { this.code = code; },
    end(data) { this.data = JSON.parse(data); },
  };
  const query = {action:"diagnostico"};
  await handler({method:"GET", query, headers:{}},res);
  assert.equal(res.code,401);
  assert.equal(check.mock.callCount(),0);
  await handler({method:"POST",query:{action:"login"},headers:{},
    body:{password:vars.PREVIEW_PANEL_PASSWORD}},res);
  assert.ok(cookie);
  await handler({method:"GET",query,headers:{cookie}},res);
  assert.equal(res.code,200);
  assert.equal(check.mock.callCount(),1);
  assert.deepEqual(res.data,{ok:true});
});
test("El aviso de demostración se limita al entorno sin panel y oculta las claves", t => {
  const build = require("../scripts/build");
  const dir = fs.mkdtempSync(require("node:path").join(require("node:os").tmpdir(),"fie-build-"));
  t.after(() => fs.rmSync(dir, {recursive:true,force:true}));
  const html = () => fs.readFileSync(dir+"/index.html","utf8");
  const vars = {VERCEL_ENV:"preview",PREVIEW_PANEL_PASSWORD:"private-example"};
  build(dir, vars);
  assert.match(html(),/Demostración · El panel/);
  Object.assign(vars,{PREVIEW_BASEROW_PANEL_TOKEN:"private-token",
    PREVIEW_BASEROW_FIESTAS_TABLE_ID:"61",PREVIEW_BASEROW_SOLICITUDES_TABLE_ID:"62"});
  build(dir,vars);
  assert.match(html(),/Usa solo datos ficticios/);
  assert.doesNotMatch(html(),/private-example|private-token/);
  build(dir,{VERCEL_ENV:"production"});
  assert.equal(html(),fs.readFileSync("index.html","utf8"));
});
test("la fase libre no caduca ni permite anotar transferencias",()=>{
  const etapa=require("../api/_etapa");
  assert.equal(etapa.suscripciones,false);
  for(const plan of ["basica","destacada","premium"]){
    for(const status of ["pendiente","rechazada","aprobada"]){
      assert.equal(etapa.permiteCobro({status,plan}),false);
      assert.equal(etapa.registroManualValido({status,plan}),status==="aprobada"&&plan!=="basica");
    }
  }
});
