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
function formFromFiesta(fiesta, overrides = {}) {
  return {
    id: fiesta.id, name: fiesta.name, comunidad: fiesta.comunidad,
    provincia: fiesta.provincia, municipio: fiesta.municipio, month: fiesta.month,
    day: fiesta.day, year: fiesta.year, dateLabel: fiesta.dateLabel, tipo: fiesta.tipo,
    ambito: fiesta.ambito, estadoFecha: fiesta.estadoFecha,
    description: fiesta.description, highlight: fiesta.highlight, tip: fiesta.tip,
    sourceUrl: fiesta.sourceUrl, organizer: fiesta.organizer || "",
    featured: fiesta.featured, hidden: false,
    endYear: fiesta.endYear, endMonth: fiesta.endMonth, endDay: fiesta.endDay,
    fechaInicio: fiesta.fechaInicio, fechaFin: fiesta.fechaFin,
    recurrente: fiesta.recurrente, ...overrides,
  };
}
async function approveAndPublish(body) {
  const approved = await call("aprobar-ficha", body);
  assert.equal(approved.fiesta.approvalStatus, "aprobada");
  assert.equal(approved.fiesta.pendingApproval, false);
  return call("guardar-fiesta", {
    form: formFromFiesta(approved.fiesta, { hidden: false }),
    modo: "publicar",
  });
}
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
  await call("guardar-fiesta", {
    form: { ...form, id, hidden: false }, modo: "publicar",
  }, 403);
  for (const ambito of ["Regional", "Nacional", "Municipal"]) {
    const edit = await approveAndPublish({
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
test("solicitud, bloqueo de pago, aprobación, conflicto y rechazo", async () => {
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
  await call("revisar-solicitud", { id, decision: "pagada" },409);
  assert.notEqual(tables[2][0].Pagada, true);
  const reviewed = await call("revisar-solicitud", { id, decision: "aprobar" });
  assert.equal(mail[1].to, data.contactEmail);
  assert.equal(reviewed.fiesta.pendingApproval, true);
  assert.equal((await call("public")).total, 0);
  await approveAndPublish({ form: formFromFiesta(reviewed.fiesta) });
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
  await call("solicitar", data, 409);
  data.plan="basica";
  const { id } = await call("solicitar", data, 201);
  const request = tables[2].at(-1);
  assert.equal(request.Estado.value, "Nueva");
  assert.equal(request["Fecha propuesta"], "2027-08-03");
  request["Notas internas"] += "\nAnotación manual";
  await call("revisar-solicitud", { id, decision: "pagada" },409);
  assert.match(request["Notas internas"], /Anotación manual/);
  const saved = await call("revisar-solicitud", { id, decision: "aprobar" });
  assert.equal(request.Estado.value, "Aprobada");
  assert.equal(request["Fiesta creada"][0].id, saved.fiesta.id);
  assert.equal(saved.fiesta.municipio, "Toledo");
  assert.equal(saved.fiesta.featured, false);
  assert.equal(saved.fiesta.pendingApproval, true);
  assert.equal((await call("public")).fiestas.some((f) => f.id === saved.fiesta.id), false);
  await call("revisar-solicitud",{id,decision:"pagada"},409);
  await approveAndPublish({ form: formFromFiesta(saved.fiesta) });
  assert.equal(request.Estado.value, "Publicada");
  const published = (await call("public")).fiestas.find(
    (f) => f.id === saved.fiesta.id,
  );
  assert.equal(published.programaPdf[0].url, request["Programa PDF"][0].url);
  assert.equal(published.cartel[0].url, request.Cartel[0].url);
  assert.equal(published.enlaceOficial, data.website);
  assert.equal(published.provincia, "Toledo");
  assert.doesNotMatch(
    JSON.stringify(published),
    /test@example|Anotación manual|FIE.004|FIE.005/,
  );
  const row = tables[1].at(-1);
  row["Solicitudes de publicación"] = [{ id }];
  await call("duplicar-fiesta", { id: row.id });
  assert.equal(tables[1].at(-1)["Solicitudes de publicación"], undefined);
  const regional = await approveAndPublish({
    form: { ...form, ambito: "Regional", hidden: false },
  });
  assert.equal(regional.fiesta.comunidad, form.comunidad);
  delete process.env.TEST_SCHEMA;
});
test("906884: adjuntos, copia, sustitución y retirada de programas", async (t) => {
  process.env.TEST_SCHEMA = "906884";
  t.after(() => delete process.env.TEST_SCHEMA);
  const { fiesta } = await approveAndPublish({
    form: { ...form, name: "Fiesta local", hidden: false },
    programa: pdf, galeria: [png, png],
  });
  assert.equal(fiesta.galeriaUrls.length, 2);
  const edit = { ...form, id: fiesta.id, hidden: false };
  const saved = await approveAndPublish({ form: edit });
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
  assert.equal((await download(fiesta.galeriaUrls[0])).code, 404); // FIE.005 sirve la instantánea publicada, no la fila alterada
  row["Programa PDF"] = original;
  const changed = await approveAndPublish({form: edit, programa: pdf, quitarGaleria: true});
  assert.deepEqual(changed.fiesta.galeriaUrls, []);
  assert.notEqual(changed.fiesta.programaUrl, fiesta.programaUrl);
  assert.equal((await download(fiesta.programaUrl)).code, 404);
  await approveAndPublish({form: edit, quitarPrograma: true});
  assert.equal((await download(changed.fiesta.programaUrl)).code, 404);
});

test("FIE.005: aprobación permanente, invalidación, retirada e instantánea publicada", async () => {
  delete process.env.TEST_SCHEMA;
  const draftForm = {
    ...form, name: "Fiesta FIE005", hidden: true,
    description: "Versión inicial aprobada y publicada.",
  };
  const draft = await call("guardar-fiesta", { form: draftForm, modo: "borrador" });
  assert.equal(draft.fiesta.pendingApproval, true);
  await call("guardar-fiesta", {
    form: { ...draftForm, id: draft.fiesta.id, hidden: false }, modo: "publicar",
  }, 403);

  const approved = await call("aprobar-ficha", {
    form: { ...draftForm, id: draft.fiesta.id, hidden: false },
  });
  assert.equal(approved.fiesta.approvalStatus, "aprobada");
  assert.equal(approved.fiesta.approvedBy, "Heaclef Díaz");
  assert.match(approved.fiesta.approvedAt, /^\d{4}-\d{2}-\d{2}T/);
  const row = tables[1].find((item) => item.id === draft.fiesta.id);
  assert.equal(row["Estado aprobación interna"], "Aprobada");
  assert.equal(row["Responsable aprobación interna"], "Heaclef Díaz");
  assert.match(row["Huella contenido aprobado"], /^[a-f0-9]{64}$/);
  assert.match(row.Consejo, /\[FIE\.005\]/);

  const published = await call("guardar-fiesta", {
    form: formFromFiesta(approved.fiesta), modo: "publicar",
  });
  assert.equal(published.fiesta.hasPublishedVersion, true);
  assert.ok(JSON.parse(row["Versión publicada FIE005"]));
  let publicFiesta = (await call("public")).fiestas.find((f) => f.id === draft.fiesta.id);
  assert.equal(publicFiesta.descripcion, draftForm.description);
  assert.doesNotMatch(JSON.stringify(publicFiesta), /FIE\.005|Huella|Historial/);

  const changedForm = formFromFiesta(published.fiesta, {
    description: "Versión modificada todavía sin aprobar.",
  });
  const changed = await call("guardar-fiesta", { form: changedForm, modo: "borrador" });
  assert.equal(changed.fiesta.pendingApproval, true);
  assert.equal(changed.fiesta.hasPublishedVersion, true);
  assert.ok(changed.fiesta.history.some((item) => item.action === "aprobacion-invalidada-por-modificacion"));
  publicFiesta = (await call("public")).fiestas.find((f) => f.id === draft.fiesta.id);
  assert.equal(publicFiesta.descripcion, draftForm.description);
  await call("guardar-fiesta", { form: changedForm, modo: "publicar" }, 403);

  const withdrawn = await call("retirar-aprobacion", { form: changedForm });
  assert.equal(withdrawn.fiesta.approvalStatus, "retirada");
  assert.ok(withdrawn.fiesta.history.some((item) => item.action === "aprobacion-retirada"));
  publicFiesta = (await call("public")).fiestas.find((f) => f.id === draft.fiesta.id);
  assert.equal(publicFiesta.descripcion, draftForm.description);

  const data = await call("datos");
  assert.ok(data.fiestas.filter((f) => f.pendingApproval).length >= 1);
  const copy = await call("duplicar-fiesta", { id: draft.fiesta.id });
  assert.equal(copy.fiesta.pendingApproval, true);
  assert.equal(copy.fiesta.hasPublishedVersion, false);

  const reapproved = await call("aprobar-ficha", { form: changedForm });
  await call("guardar-fiesta", {
    form: formFromFiesta(reapproved.fiesta), modo: "publicar",
  });
  publicFiesta = (await call("public")).fiestas.find((f) => f.id === draft.fiesta.id);
  assert.equal(publicFiesta.descripcion, changedForm.description);

  const schema = require("../scripts/esquema-fie005");
  assert.equal(schema.plan().fiestas.length, 7);
  assert.equal(schema.plan().solicitudes.length, 6);
  await assert.rejects(schema.applyToTable("jwt-de-prueba", "1407199", []), /producción/);
});


test("FIE.006: cola circular, ocultación, fases, archivo y reactivación", async () => {
  const ciclo = require("../api/_ciclo");
  assert.equal(ciclo.phaseForNext("2028-01-03", "2027-07-02"), "cola");
  assert.equal(ciclo.phaseForNext("2028-01-03", "2027-07-03"), "observacion");
  assert.equal(ciclo.phaseForNext("2028-01-03", "2027-09-03"), "preparacion-activa");
  assert.equal(ciclo.phaseForNext("2028-01-03", "2027-10-03"), "actualizacion");
  assert.equal(ciclo.phaseForNext("2028-01-03", "2027-11-19"), "pendiente-aprobacion");
  assert.equal(ciclo.phaseForNext("2028-01-03", "2027-12-19"), "urgente");
  assert.deepEqual(
    ciclo.parseDateLabel("Del 30 de diciembre de 2027 al 2 de enero de 2028"),
    { startDate: "2027-12-30", endDate: "2028-01-02" });

  const today = ciclo.todayMadrid();
  const start = ciclo.addDays(today, -3);
  const end = ciclo.addDays(today, -1);
  const startParts = ciclo.parts(start);
  const id = 900001;
  tables[1].push({
    id, Nombre: "Fiesta realizada en cola", Comunidad: "Castilla-La Mancha",
    Provincia: "Toledo", Municipio: "Toledo", Ámbito: "Municipal",
    Mes: startParts.month, Día: startParts.day, Año: startParts.year,
    Fecha: "Edición anterior", "Estado fecha": "Confirmada", Tipo: "Feria",
    Descripción: "Información del año anterior que no debe volver sola.",
    Consejo: "Consejo anterior", Enlace: "", Destacada: false,
    Organizador: "Organizador", Estado: "Publicada", Slug: "fiesta-realizada-en-cola",
    "Fecha de inicio": start, "Fecha de fin": end,
  });
  let publicFiesta = (await call("public")).fiestas.find((f) => f.id === id);
  assert.equal(publicFiesta, undefined);
  let data = await call("datos");
  let queued = data.fiestas.find((f) => f.id === id);
  assert.equal(queued.inQueue, true);
  assert.equal(queued.hidden, true);
  assert.equal(queued.pendingApproval, true);
  assert.equal(queued.approvalExpired, true);
  assert.equal(queued.cyclePhase, "cola");
  assert.ok(queued.queuePosition >= 1);
  assert.equal(queued.nextStartDate, ciclo.addYears(start, 1));

  await call("aprobar-ficha", { form: formFromFiesta(queued) }, 409);
  const nextYear = startParts.year + 1;
  const updatedForm = formFromFiesta(queued, {
    year: nextYear, month: startParts.month, day: startParts.day,
    endYear: nextYear, endMonth: startParts.month,
    endDay: ciclo.parts(ciclo.addDays(ciclo.addYears(start, 1), 2)).day,
    fechaInicio: ciclo.addYears(start, 1),
    fechaFin: ciclo.addDays(ciclo.addYears(start, 1), 2),
    dateLabel: "Próxima edición actualizada",
    description: "Información nueva revisada para la próxima edición.",
  });
  const published = await approveAndPublish({ form: updatedForm });
  assert.equal(published.fiesta.inQueue, false);
  assert.equal(published.fiesta.hidden, false);
  publicFiesta = (await call("public")).fiestas.find((f) => f.id === id);
  assert.equal(publicFiesta.descripcion, updatedForm.description);

  const archived = await call("ciclo-fiesta", { id, decision: "archivar" });
  assert.equal(archived.fiesta.archived, true);
  assert.equal((await call("public")).fiestas.some((f) => f.id === id), false);
  const reactivated = await call("ciclo-fiesta", { id, decision: "reactivar" });
  assert.equal(reactivated.fiesta.archived, false);
  assert.equal(reactivated.fiesta.pendingApproval, true);
  assert.equal((await call("public")).fiestas.some((f) => f.id === id), false);

  const oneOffId = 900002;
  tables[1].push({
    id: oneOffId, Nombre: "Fiesta única realizada", Comunidad: "Castilla-La Mancha",
    Provincia: "Toledo", Municipio: "Toledo", Ámbito: "Municipal",
    Mes: startParts.month, Día: startParts.day, Año: startParts.year,
    Fecha: "Edición única", "Estado fecha": "Confirmada", Tipo: "Feria",
    Descripción: "Evento de una sola vez ya realizado.", Consejo: "Consejo",
    Estado: "Publicada", Slug: "fiesta-unica-realizada",
    "Fecha de inicio": start, "Fecha de fin": end, Recurrente: false,
  });
  data = await call("datos");
  const oneOff = data.fiestas.find((f) => f.id === oneOffId);
  assert.equal(oneOff.archived, true);
  assert.equal(oneOff.inQueue, false);
  assert.equal((await call("public")).fiestas.some((f) => f.id === oneOffId), false);
});
