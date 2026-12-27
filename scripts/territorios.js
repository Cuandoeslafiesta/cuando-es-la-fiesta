const real = require("../api/_tablas");
// Importación aditiva para tablas enlazadas. Nunca se ejecuta desde la web.
const ine = require("../assets/ine.json");
const root = "https://api.baserow.io/api/database/";
const normalize = (name) =>
  String(name).normalize("NFD").replace(/\p{M}/gu, "").trim().toLowerCase();
async function request(path, token, body) {
  const res = await fetch(root + path, {
    redirect: "error",
    signal: AbortSignal.timeout(20000),
    method: body ? "POST" : "GET",
    headers: {
      Authorization: "Token " + token,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw Error("Error de Baserow " + res.status + " en " + path);
  return res.json();
}
// Esquema documentado de Comunidades, base 906884. Código es texto libre.
function checkRegions(fields, provinceId) {
  for (const [id, name, type] of [
    [13452404, "Nombre", "text"],
    [13452409, "Código", "text"],
    [13452410, "Slug", "text"],
    [13452411, "Activa", "boolean"],
    [13452416, "Provincias", "link_row"],
  ]) {
    const field = fields.find((f) => f.id === id);
    if (
      field?.name !== name ||
      field.type !== type ||
      (name === "Nombre" && !field.primary) ||
      (name === "Provincias" &&
        String(field.link_row_table_id) !== String(provinceId))
    )
      throw Error("Revisar el campo de Comunidades " + name);
  }
}
function checkLinks(regions, provinces, reverse = "Provincias") {
  const owners = new Map();
  for (const region of regions.rows) {
    if (!Array.isArray(region[reverse]))
      throw Error("Falta la relación " + reverse);
    for (const { id } of region[reverse]) {
      if (owners.has(id))
        throw Error("Enlace repetido en " + reverse + ": " + id);
      owners.set(id, region.id);
    }
  }
  for (const row of provinces.rows) {
    const parent = row[provinces.link];
    if (
      !owners.has(row.id) ||
      !Array.isArray(parent) ||
      parent.length !== 1 ||
      owners.get(row.id) !== parent[0].id
    )
      throw Error(
        "Relación territorial inconsistente en " + reverse + " " + row.id,
      );
    owners.delete(row.id);
  }
  if (owners.size) throw Error("Enlaces fuera del inventario en " + reverse);
}
async function load(id, token, parent, apply) {
  if (!/^\d+$/.test(id))
    throw Error("Falta un identificador de tabla territorial.");
  const fields = await request("fields/table/" + id + "/", token);
  if (id === real.BASEROW_COMUNIDADES_TABLE_ID)
    checkRegions(fields, real.BASEROW_PROVINCIAS_TABLE_ID);
  const expected = {
    [real.BASEROW_PROVINCIAS_TABLE_ID]: [
      [13452405, "Nombre", "text"],
      [13452412, "Código", "text"],
      [13452413, "Slug", "text"],
      [13452414, "Activa", "boolean"],
      [13452415, "Comunidad", "link_row", 1407196],
      [13452423, "Municipios", "link_row", 1407198],
    ],
    [real.BASEROW_MUNICIPIOS_TABLE_ID]: [
      [13452406, "Nombre", "text"],
      [13452417, "Código INE", "text"],
      [13452418, "Slug", "text"],
      [13452419, "Latitud", "number"],
      [13452420, "Longitud", "number"],
      [13452421, "Activo", "boolean"],
      [13452422, "Provincia", "link_row", 1407197],
      [13452434, "Fiestas", "link_row", 1407199],
      [13452445, "Solicitudes de publicación", "link_row", 1407200],
    ],
  };
  for (const [fieldId, label, type, target] of expected[id] || []) {
    const f = fields.find((item) => item.id === fieldId);
    if (
      f?.name !== label ||
      f.type !== type ||
      (target && Number(f.link_row_table_id) !== target)
    )
      throw Error("Revisar " + label + " en " + id);
  }
  if (apply && fields.some(f => f.type === "link_row" &&
      Object.values(real).includes(String(f.link_row_table_id))))
    throw Error("La tabla de ensayo enlaza con una tabla real en " + id);
  const name = fields.find((f) => f.primary);
  const link =
    parent &&
    fields.find(
      (f) =>
        f.type === "link_row" &&
        String(f.link_row_table_id) === String(parent.id) &&
        normalize(f.name) === parent.label,
    );
  const active = fields.find(
    (f) =>
      f.type === "boolean" && ["activo", "activa"].includes(normalize(f.name)),
  );
  const code = fields.find(
    (f) => f.type === "text" && normalize(f.name) === "codigo ine",
  );
  const incompatible = fields.some(
    (f) =>
      (normalize(f.name) === "codigo ine" && f.type !== "text") ||
      (["activo", "activa"].includes(normalize(f.name)) &&
        f.type !== "boolean"),
  );
  if (
    incompatible ||
    name?.type !== "text" ||
    (parent && !link) ||
    name === code
  )
    throw Error("Revisa el campo principal y los enlaces de la tabla " + id);
  const rows = [];
  const path = "rows/table/" + id + "/?user_field_names=true";
  let count;
  for (let page = 1; ; page++) {
    const data = await request(path + "&size=200&page=" + page, token);
    if (!Array.isArray(data.results)) throw Error("Respuesta incompleta");
    if (page === 1) count = data.count;
    if (count !== data.count || (apply && !Number.isSafeInteger(count)) ||
        (data.next && !data.results.length))
      throw Error("Paginación inconsistente en " + id);
    rows.push(...data.results);
    if (!data.next && data.count != null && rows.length !== data.count)
      throw Error("Paginación inconsistente en " + id);
    if (!data.next) break;
    if (page >= 100) throw Error("Demasiadas filas en " + id);
  }
  if (
    rows.some((r) => !Number.isSafeInteger(r.id) || r.id <= 0) ||
    new Set(rows.map((r) => r.id)).size !== rows.length
  )
    throw Error("Filas repetidas en " + id);
  return {
    id,
    path,
    rows,
    name: name.name,
    link: link?.name,
    active: active?.name,
    code: code?.name,
  };
}
function plan(table, entries) {
  const byName = new Map(),
    byCode = new Map();
  for (const row of table.rows) {
    const key = normalize(row[table.name]);
    if (!byName.has(key)) byName.set(key, []);
    byName.get(key).push(row);
    if (table.code && row[table.code]) {
      if (byCode.has(row[table.code]))
        throw Error("Código duplicado " + row[table.code]);
      byCode.set(row[table.code], row);
    }
  }
  for (const entry of entries) {
    const candidates = byName.get(normalize(entry.name)) || [];
    const matches = candidates.filter(
      (r) =>
        !table.link ||
        (entry.parent.id &&
          r[table.link]?.length === 1 &&
          r[table.link][0].id === entry.parent.id),
    );
    const row = matches[0];
    const coded = byCode.get(entry.code);
    if (
      matches.length > 1 ||
      (coded && coded !== row) ||
      (row && table.active && row[table.active] === false) ||
      (row &&
        table.code &&
        row[table.code] &&
        row[table.code] !== entry.code) ||
      (table.link && candidates.some((r) => r[table.link]?.length !== 1))
    )
      throw Error(
        "Conflicto territorial en " + entry.name + " (" + entry.code + ")",
      );
    entry.id = row?.id;
  }
  return entries.filter((e) => !e.id);
}
async function main(apply) {
  const token = apply
    ? process.env.BASEROW_SYNC_TOKEN
    : process.env.BASEROW_AUDIT_TOKEN;
  if (!token)
    throw Error(
      apply ? "Falta BASEROW_SYNC_TOKEN" : "Falta BASEROW_AUDIT_TOKEN",
    );
  const ids = ["COMUNIDADES", "PROVINCIAS", "MUNICIPIOS"].map((key) => {
    const field = "BASEROW_" + key + "_TABLE_ID";
    return process.env[field] || (!apply && real[field]);
  });
  if (
    new Set(ids).size !== 3 ||
    ids.some(
      (id) =>
        !/^[1-9]\d*$/.test(id) ||
        (apply && Object.values(real).includes(id)) ||
        [
          "1407199",
          "1407200",
          process.env.BASEROW_FIESTAS_TABLE_ID,
          process.env.BASEROW_SOLICITUDES_TABLE_ID,
        ].includes(id),
    )
  )
    throw Error("Revisa los tres identificadores territoriales");
  const regions = await load(ids[0], token, null, apply);
  regions.label = "comunidad";
  const provinces = await load(ids[1], token, regions, apply);
  if (ids[0] === real.BASEROW_COMUNIDADES_TABLE_ID)
    checkLinks(regions, provinces);
  provinces.label = "provincia";
  const towns = await load(ids[2], token, provinces, apply);
  if (ids[1] === real.BASEROW_PROVINCIAS_TABLE_ID)
    checkLinks(provinces, towns, "Municipios");
  const a = [],
    b = [],
    c = [];
  for (const [name, group] of Object.entries(ine)) {
    const region = { name, code: Object.values(Object.values(group)[0])[0][0] };
    a.push(region);
    for (const [name, items] of Object.entries(group)) {
      const province = {
        name,
        parent: region,
        code: Object.values(items)[0][1].slice(0, 2),
      };
      b.push(province);
      for (const [name, [, code]] of Object.entries(items))
        c.push({ name, code, parent: province });
    }
  }
  const batches = [
    [regions, a],
    [provinces, b],
    [towns, c],
  ].map(([table, entries]) => [table, plan(table, entries)]);
  for (const [table, list] of batches)
    console.log("Tabla", table.id, "faltan", list.length);
  // Un nombre histórico sin correspondencia podría duplicarse como alta nueva.
  let pending = 0;
  for (const [table, entries] of [
    [regions, a],
    [provinces, b],
    [towns, c],
  ]) {
    const linked = entries.map((e) => e.id).filter(Boolean);
    const matched = new Set(linked);
    if (matched.size !== linked.length)
      throw Error("Dos códigos comparten fila en la tabla " + table.id);
    const unknown = table.rows.filter((row) => !matched.has(row.id));
    if (unknown.length)
      console.warn(
        "Revisar tabla",
        table.id,
        "IDs sin correspondencia",
        unknown.map((r) => r.id).join(","),
      );
    pending += unknown.length;
  }
  if (pending)
    throw Error(
      "Existen registros sin conciliar. No se ha escrito ninguna fila.",
    );
  const required = batches.reduce((sum, [, list]) => sum + list.length, 0);
  console.log("Filas libres necesarias", required);
  if (!apply || required === 0) return;
  const free = process.env.BASEROW_FREE_ROWS;
  if (!/^(0|[1-9]\d*)$/.test(free) || !Number.isSafeInteger(Number(free)))
    throw Error("Indica las filas libres del espacio de ensayo en BASEROW_FREE_ROWS");
  if (required > Number(free))
    throw Error("Capacidad insuficiente. Faltan " + (required - Number(free)) + " filas libres.");
  for (const [table, list] of batches) {
    const seen = new Set(table.rows.map(row => row.id));
    for (const entry of list) {
      const body = { [table.name]: entry.name };
      if (table.active) body[table.active] = true;
      if (table.code) body[table.code] = entry.code;
      if (table.link) body[table.link] = [entry.parent.id];
      const saved = await request(table.path, token, body);
      if (!Number.isSafeInteger(saved.id) || saved.id < 1 || seen.has(saved.id) ||
          saved[table.name] !== entry.name ||
          (table.code && saved[table.code] !== entry.code) ||
          (table.active && saved[table.active] !== true) ||
          (table.link && (saved[table.link]?.length !== 1 ||
            saved[table.link][0]?.id !== entry.parent.id)))
        throw Error("Alta sin verificar en " + table.id + ". Repetir el inventario.");
      seen.add(saved.id);
      entry.id = saved.id;
    }
  }
}
if (require.main === module)
  main(process.argv[2] === "--aplicar").catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  });
module.exports = { plan, main, checkRegions, checkLinks };
