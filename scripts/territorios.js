// Importación aditiva para tablas enlazadas. Nunca se ejecuta desde la web.
const ine = require("../assets/ine.json");
const root = "https://api.baserow.io/api/database/";
const normalize = (name) =>
  String(name).normalize("NFD").replace(/\p{M}/gu, "").trim().toLowerCase();
async function request(path, body) {
  const res = await fetch(root + path, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: "Token " + process.env.BASEROW_PANEL_TOKEN,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw Error("Error de Baserow " + res.status + " en " + path);
  return res.json();
}
async function load(id, parent) {
  if (!/^\d+$/.test(id))
    throw Error("Falta un identificador de tabla territorial.");
  const fields = await request("fields/table/" + id + "/");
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
  if (name?.type !== "text" || (parent && !link) || name === code)
    throw Error("Revisa el campo principal y los enlaces de la tabla " + id);
  const rows = [];
  const path = "rows/table/" + id + "/?user_field_names=true";
  for (let page = 1; ; page++) {
    const data = await request(path + "&size=200&page=" + page);
    rows.push(...data.results);
    if (!data.next) break;
    if (page >= 100) throw Error("Demasiadas filas en " + id);
  }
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
      (!row && candidates.some((r) => r[table.link]?.length !== 1))
    )
      throw Error(
        "Conflicto territorial en " + entry.name + " (" + entry.code + ")",
      );
    entry.id = row?.id;
  }
  return entries.filter((e) => !e.id);
}
async function main(apply) {
  if (!process.env.BASEROW_PANEL_TOKEN)
    throw Error("Falta BASEROW_PANEL_TOKEN");
  const regions = await load(process.env.BASEROW_COMUNIDADES_TABLE_ID);
  regions.label = "comunidad";
  const provinces = await load(
    process.env.BASEROW_PROVINCIAS_TABLE_ID,
    regions,
  );
  provinces.label = "provincia";
  const towns = await load(process.env.BASEROW_MUNICIPIOS_TABLE_ID, provinces);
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
  if (!apply) return;
  for (const [table, list] of batches) {
    for (const entry of list) {
      const body = { [table.name]: entry.name };
      if (table.active) body[table.active] = true;
      if (table.code) body[table.code] = entry.code;
      if (table.link) body[table.link] = [entry.parent.id];
      const saved = await request(table.path, body);
      if (!saved.id) throw Error("No se pudo verificar el alta.");
      entry.id = saved.id;
    }
  }
}
if (require.main === module)
  main(process.argv[2] === "--aplicar").catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  });
module.exports = { plan, main };
