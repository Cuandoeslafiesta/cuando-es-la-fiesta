const { test } = require("node:test");
const assert = require("node:assert/strict");
const { tables, mail } = require("./mock");
const panel = require("../api/panel");
const catalog = require("../api/fiestas");
let cookie = "";
async function call(action, body, status = 200) {
  let result;
  const handler = action === "public" ? catalog : panel;
  await handler(
    {
      query: { action },
      method: body ? "POST" : "GET",
      headers: {
        cookie,
        "x-panel-fiestas": "1",
        "content-type": "application/json",
      },
      body,
    },
    {
      setHeader(name, value) {
        if (name === "Set-Cookie") cookie = value.split(";")[0];
      },
      status(code) {
        this.code = code;
        return this;
      },
      end(data) {
        this.json(JSON.parse(data));
      },
      json(data) {
        result = data;
        assert.equal(this.code, status, JSON.stringify(data));
      },
    },
  );
  return result;
}
const form = {
  name: "Fiesta del río",
  month: 8,
  day: 3,
  year: 2027,
  dateLabel: "3 de agosto",
  tipo: "Feria",
  comunidad: "Castilla-La Mancha",
  provincia: "Toledo",
  municipio: "Toledo",
  description: "Concurso de barcas y desfile en el río.",
};
test("INE 2026", () => {
  const ine = require("../assets/ine.json");
  const provinces = Object.values(ine).flatMap(Object.values);
  assert.equal(Object.keys(ine).length, 19);
  assert.equal(provinces.length, 52);
  const codes = provinces.flatMap(Object.values).map((x) => x[1]);
  assert.equal(new Set(codes).size, 8132);
  assert.ok(codes.every((code) => /^\d{5}$/.test(code)));
});
test("sesión, territorio, borrador, publicación, copia y eliminación", async () => {
  await call("datos", null, 401);
  await call("login", { password: "test-only" });
  await call(
    "guardar-fiesta",
    { form: { ...form, municipio: "Sevilla" } },
    400,
  );
  await call("guardar-fiesta", { form: { ...form, month: 2, day: 30 } }, 400);
  const saved = await call("guardar-fiesta", { form });
  assert.equal(saved.fiesta.hidden, true);
  assert.equal((await call("public")).total, 0);
  const id = saved.fiesta.id;
  for (const ambito of ["Regional", "Nacional", "Municipal"]) {
    const edit = await call("guardar-fiesta", {
      form: { ...form, id, ambito, hidden: false },
    });
    assert.equal(edit.fiesta.ambito, ambito);
    assert.equal((await call("public")).total, 1);
  }
  const copy = await call("duplicar-fiesta", { id });
  assert.equal(copy.fiesta.hidden, true);
  assert.equal((await call("public")).total, 1);
  await call("eliminar-fiesta", { id }, 400);
  await call("eliminar-fiesta", { id, confirmacion: "ELIMINAR" });
  assert.equal((await call("public")).total, 0);
});
test("solicitud, pago, aprobación, conflicto y rechazo", async () => {
  const data = {
    ...form,
    fiestaName: form.name,
    organizerName: "Asociación",
    organizerType: "solidario",
    contactName: "Ejemplo",
    contactEmail: "ejemplo@example.org",
    plan: "basica",
  };
  await call("logout", {});
  await call("solicitar", { ...data, contactEmail: "mal" }, 400);
  await call(
    "solicitar",
    { ...data, cartel: { mimeType: "image/jpeg", dataBase64: "abcd" } },
    400,
  );
  const { id } = await call("solicitar", data, 201);
  assert.equal(mail[0].to, "cuandoeslafiestade@gmail.com");
  assert.equal((await call("public")).total, 0);
  await call("revisar-solicitud", { id, decision: "aprobar" }, 401);
  await call("login", { password: "test-only" });
  await call("revisar-solicitud", { id, decision: "pagada" });
  assert.equal(tables[2][0].Pagada, true);
  await call("revisar-solicitud", { id, decision: "aprobar" });
  assert.equal(mail[1].to, data.contactEmail);
  assert.equal((await call("public")).total, 1);
  await call("revisar-solicitud", { id, decision: "aprobar" }, 409);
  const next = await call("solicitar", data, 201);
  await call("revisar-solicitud", { id: next.id, decision: "aprobar" }, 409);
  await call("revisar-solicitud", { id: next.id, decision: "rechazar" });
  assert.match(mail.at(-1).subject, /rechazada/);
  assert.equal((await call("public")).total, 1);
});
test("importación conservadora y homónimos", () => {
  const { plan } = require("../scripts/territorios");
  const table = {
    name: "Nombre",
    link: "Provincia",
    active: "Activo",
    code: "INE",
    rows: [
      {
        id: 7,
        Nombre: "Pueblo",
        Provincia: [{ id: 1 }],
        Activo: true,
        INE: "01001",
      },
    ],
  };
  const entry = { name: "Pueblo", parent: { id: 1 }, code: "01001" };
  assert.equal(plan(table, [entry]).length, 0);
  assert.equal(entry.id, 7);
  assert.equal(
    plan(table, [{ name: "Pueblo", parent: { id: 2 }, code: "02001" }]).length,
    1,
  );
  assert.throws(() => plan(table, [{ ...entry, code: "01002" }]), /Conflicto/);
  table.rows[0].Activo = false;
  assert.throws(() => plan(table, [entry]), /Conflicto/);
});
test("sin Gmail se conserva la solicitud y se permite reintentar", async () => {
  delete process.env.GMAIL_APP_PASSWORD;
  const saved = await call(
    "solicitar",
    {
      ...form,
      fiestaName: "Otra fiesta",
      organizerName: "Asociación",
      organizerType: "solidario",
      contactName: "Ejemplo",
      contactEmail: "ejemplo@example.org",
      plan: "basica",
    },
    201,
  );
  assert.equal(saved.aviso, false);
  process.env.GMAIL_APP_PASSWORD = "test";
  await call("reenviar-aviso", { id: saved.id });
  assert.match(mail.at(-1).subject, /recibida/);
  await call("eliminar-solicitud", { id: saved.id, confirmacion: "ELIMINAR" });
});
test("relaciones de Baserow, municipio inactivo y estado pendiente", async () => {
  const original = global.fetch;
  let active = false;
  const link = (name, id) => ({
    name,
    type: "link_row",
    link_row_table_id: id,
  });
  const primary = { name: "Nombre", type: "text", primary: true };
  const catalog = {
    3: [
      [primary, link("Provincia", 4), { name: "Activo", type: "boolean" }],
      [{ id: 30, Nombre: "Toledo", Provincia: [{ id: 40 }] }],
    ],
    4: [
      [primary, link("Comunidad", 5)],
      [{ id: 40, Nombre: "Toledo", Comunidad: [{ id: 50 }] }],
    ],
    5: [[primary], [{ id: 50, Nombre: "Castilla-La Mancha" }]],
  };
  global.fetch = async (url, options) => {
    const [, kind, id] =
      url.match(/database\/(fields|rows)\/table\/(\d+)/) || [];
    if (catalog[id]) {
      assert.ok(!options.method);
      const [fields, rows] = catalog[id];
      catalog[3][1][0].Activo = active;
      return Response.json(kind === "fields" ? fields : { results: rows });
    }
    const response = await original(url, options);
    if (kind === "fields" && id === "1") {
      const fields = await response.json();
      return Response.json([
        ...fields,
        link("Municipio", 3),
        link("Provincia", 4),
        link("Comunidad", 5),
      ]);
    }
    return response;
  };
  try {
    await call("guardar-fiesta", { form }, 409);
    active = true;
    const result = await call("guardar-fiesta", {
      form: { ...form, estadoFecha: "pendiente" },
    });
    assert.equal(result.fiesta.estadoFecha, "pendiente");
    assert.deepEqual(tables[1].at(-1).Municipio, [30]);
    assert.deepEqual(tables[1].at(-1).Provincia, [40]);
    assert.deepEqual(tables[1].at(-1).Comunidad, [50]);
  } finally {
    global.fetch = original;
  }
});
test("carga completa y segunda ejecución sin duplicados", async () => {
  const original = global.fetch;
  const { main } = require("../scripts/territorios");
  const rows = { 3: [], 4: [], 5: [] };
  let interrupt = true;
  let realLink = true;
  Object.assign(process.env, {
    BASEROW_AUDIT_TOKEN: "test-read",
    BASEROW_SYNC_TOKEN: "test-sync",
    BASEROW_COMUNIDADES_TABLE_ID: "3",
    BASEROW_PROVINCIAS_TABLE_ID: "4",
    BASEROW_MUNICIPIOS_TABLE_ID: "5",
  });
  global.fetch = async (url, options) => {
    const [, kind, id] = url.match(/database\/(fields|rows)\/table\/(\d+)/);
    const name = id === "4" ? "Comunidad" : "Provincia";
    const respond = (data) => ({ ok: true, json: async () => data });
    if (kind === "fields")
      return respond([
        { name: "Nombre", type: "text", primary: true },
        { name: "Código INE", type: "text" },
        ...(realLink ? [{name: "Fiestas", type: "link_row", link_row_table_id: 1407199}] : []),
        { name, type: "link_row", link_row_table_id: Number(id) - 1 },
      ]);
    if (options.method === "GET") {
      const start = (Number(new URL(url).searchParams.get("page")) - 1) * 200;
      return respond({ results: rows[id].slice(start, start + 200),
        count: rows[id].length, next: start + 200 < rows[id].length });
    }
    if (interrupt && id === "5" && rows[id].length === 215)
      throw Error("Interrupción simulada");
    const item = JSON.parse(options.body);
    if (id !== "3") item[name] = [{ id: item[name][0] }];
    item.id = rows[id].length + 1;
    rows[id].push(item);
    return respond(item);
  };
  try {
    await main(false);
    await assert.rejects(main(true), /tabla real/);
    realLink = false;
    delete process.env.BASEROW_FREE_ROWS;
    await assert.rejects(main(true), /BASEROW_FREE_ROWS/);
    process.env.BASEROW_FREE_ROWS = "2616";
    await assert.rejects(main(true), /Capacidad insuficiente/);
    assert.deepEqual(rows, { 3: [], 4: [], 5: [] });
    process.env.BASEROW_FREE_ROWS = "8203";
    await assert.rejects(main(true), /Interrupción simulada/);
    assert.equal(rows[5].length, 215);
    const before = structuredClone(rows[5]);
    interrupt = false;
    process.env.BASEROW_FREE_ROWS = String(8132 - 215);
    await main(true);
    assert.deepEqual(rows[5].slice(0, 215), before);
    process.env.BASEROW_FREE_ROWS = "0";
    const previous = structuredClone(rows);
    await main(true);
    assert.deepEqual(rows, previous);
    rows[5].push({
      id: 9000,
      Nombre: "Lugar histórico",
      Provincia: [{ id: 1 }],
    });
    await assert.rejects(main(true), /sin conciliar/);
    rows[5].pop();
    assert.deepEqual(rows, previous);
    assert.deepEqual(
      Object.values(rows).map((r) => r.length),
      [19, 52, 8132],
    );
  } finally {
    global.fetch = original;
  }
});
test("editar una fiesta histórica no sustituye su enlace territorial", async () => {
  const existing = {
    id: 999,
    Nombre: "Prueba",
    Municipio: [{ id: 100, value: "Toledo" }],
    Ámbito: "Municipal",
    Estado: "Borrador",
  };
  tables[1].push(existing);
  const { fiesta } = await call("guardar-fiesta", {
    form: { ...form, id: 999 },
  });
  assert.equal(fiesta.comunidad, "Castilla-La Mancha");
  assert.deepEqual(existing.Municipio, [{ id: 100, value: "Toledo" }]);
  assert.equal(existing.Provincia, undefined);
});
const pdf = { name: "programa.pdf", mimeType: "application/pdf",
  dataBase64: Buffer.from("%PDF-1.4\n%%EOF").toString("base64") };
const png = { name: "cartel.png", mimeType: "image/png",
  dataBase64: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=" };
test("906884: alta sin fila territorial, revisión, privacidad y copia", async () => {
  process.env.TEST_SCHEMA = "906884";
  const schema = require("./base906884"),
    inspect = require("../scripts/esquema");
  assert.deepEqual(inspect(schema[1], false, require("../api/_tablas")), []);
  assert.deepEqual(inspect(schema[2], true, require("../api/_tablas")), []);
  const data = {
    ...form,
    fiestaName: "Romería nueva",
    programa: pdf,
    cartel: png,
    organizerType: "ayuntamiento",
    organizerName: "Entidad",
    plan: "destacada",
    contactName: "Prueba",
    contactEmail: "test@example.org",
    website: "https://example.org",
  };
  const { id } = await call("solicitar", data, 201);
  const request = tables[2].at(-1);
  assert.equal(request.Estado.value, "Nueva");
  assert.equal(request["Fecha propuesta"], "2027-08-03");
  request["Notas internas"] += "\nAnotación manual";
  const paid = await call("revisar-solicitud", { id, decision: "pagada" });
  assert.equal(paid.datos.solicitudes.find((s) => s.id === id).paid, true);
  assert.match(request["Notas internas"], /Anotación manual/);
  const saved = await call("revisar-solicitud", { id, decision: "aprobar" });
  assert.equal(request.Estado.value, "Publicada");
  assert.equal(request["Fiesta creada"][0].id, saved.fiesta.id);
  assert.equal(saved.fiesta.municipio, "Toledo");
  assert.equal(saved.fiesta.featured, true);
  const published = (await call("public")).fiestas.find(
    (f) => f.id === saved.fiesta.id,
  );
  assert.equal(published.programaPdf[0].url, request["Programa PDF"][0].url);
  assert.equal(published.cartel[0].url, request.Cartel[0].url);
  assert.equal(published.enlaceOficial, data.website);
  assert.equal(published.provincia, "Toledo");
  assert.doesNotMatch(
    JSON.stringify(published),
    /test@example|Anotación manual|FIE.004/,
  );
  const row = tables[1].at(-1);
  row["Solicitudes de publicación"] = [{ id }];
  await call("duplicar-fiesta", { id: row.id });
  assert.equal(tables[1].at(-1)["Solicitudes de publicación"], undefined);
  const regional = await call("guardar-fiesta", {
    form: { ...form, ambito: "Regional", hidden: false },
  });
  assert.equal(regional.fiesta.comunidad, form.comunidad);
  delete process.env.TEST_SCHEMA;
});
test("906884: adjuntos, copia, sustitución y retirada de programas", async (t) => {
  process.env.TEST_SCHEMA = "906884";
  t.after(() => delete process.env.TEST_SCHEMA);
  const { fiesta } = await call("guardar-fiesta", {
    form: { ...form, name: "Fiesta local", hidden: false },
    programa: pdf, galeria: [png, png],
  });
  assert.equal(fiesta.galeriaUrls.length, 2);
  const edit = { ...form, id: fiesta.id, hidden: false };
  const saved = await call("guardar-fiesta", { form: edit });
  assert.deepEqual(saved.fiesta.galeriaUrls, fiesta.galeriaUrls);
  const copy = await call("duplicar-fiesta", { id: fiesta.id });
  assert.equal(copy.fiesta.programaUrl, fiesta.programaUrl);
  const download = async (programa) => {
    const response = {
      setHeader(k, v) { this[k] = v; },
      status(code) { this.code = code; return this; },
      end(bytes) { this.bytes = bytes; },
      json(data) { this.error = data.error; },
    };
    await catalog({method: "GET", query: {programa, nombre: "Romería 🎉"}}, response);
    return response;
  };
  const result = await download(fiesta.programaUrl);
  assert.equal(result.code, 200);
  assert.deepEqual(result.bytes, Buffer.from(pdf.dataBase64, "base64"));
  assert.match(result["Content-Disposition"], /Romer%C3%ADa/);
  const row = tables[1].find(r => r.id === fiesta.id);
  const original = row["Programa PDF"];
  row["Programa PDF"] = row["Galería"];
  assert.equal((await download(fiesta.galeriaUrls[0])).code, 415);
  row["Programa PDF"] = original;
  const changed = await call("guardar-fiesta", {form: edit, programa: pdf, quitarGaleria: true});
  assert.deepEqual(changed.fiesta.galeriaUrls, []);
  assert.notEqual(changed.fiesta.programaUrl, fiesta.programaUrl);
  assert.equal((await download(fiesta.programaUrl)).code, 404);
  await call("guardar-fiesta", {form: edit, quitarPrograma: true});
  assert.equal((await download(changed.fiesta.programaUrl)).code, 404);
});
test("El panel distingue permisos de lectura, alta, edición y archivos sin revelar datos", async t => {
  const original = global.fetch;
  await call("login", { password: "test-only" });
  const { fiesta } = await call("guardar-fiesta", { form });
  t.after(() => { global.fetch = original; });
  for (const [operation, status, expected, body] of [
    ["fields/table",401,/leer los campos de Fiestas/, {form}],
    ["POST",403,/crear registros en Fiestas/, {form}],
    ["PATCH",403,/actualizar registros en Fiestas/, {form:{...form,id:fiesta.id}}],
    ["upload-file",403,/subir un archivo/, {form,cartel:png}],
  ]) {
    global.fetch = (url, opts) => url.includes(operation) || opts.method === operation
      ? Response.json({error:"dato-privado"}, {status}) : original(url, opts);
    const result = await call("guardar-fiesta", body, 502);
    assert.match(result.error, expected);
    assert.ok(result.error.includes(String(status)));
    assert.doesNotMatch(result.error, /dato-privado|test-only/);
  }
});
