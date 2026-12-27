const inspect = require("../scripts/esquema");
const real = new Set(Object.values(require("./_tablas")));

function isolated(fields) {
  return Array.isArray(fields) && fields.length > 0 && fields.every(field =>
    field.type !== "link_row" || (/^[1-9]\d*$/.test(field.link_row_table_id) &&
    !real.has(String(field.link_row_table_id))));
}

// Solo metadatos. Nunca devolver cabeceras, respuestas remotas ni filas.
async function diagnose(env) {
  if (!env.preview || !env.api || !env.panel || !env.password ||
      new Set([env.api, env.panel, env.password]).size !== 3)
    return { ok: false, error: "Revisa las tres claves distintas de Preview." };
  async function fields(id, token) {
    const response = await fetch("https://api.baserow.io/api/database/fields/table/" + id + "/", {
      method: "GET", redirect: "error", signal: AbortSignal.timeout(8000),
      headers: { Authorization: "Token " + token },
    });
    if (!response.ok) throw Error();
    const data = await response.json();
    if (!isolated(data)) throw Error();
    return data;
  }
  let stage = "lectura pública de Fiestas";
  try {
    await fields(env.fiestas, env.api);
    stage = "Fiestas del panel";
    const fiestas = await fields(env.fiestas, env.panel);
    stage = "Solicitudes del panel";
    const requests = await fields(env.solicitudes, env.panel);
    const town = String(fiestas.find(f => f.name === "Municipio")?.link_row_table_id);
    if (!/^[1-9]\d*$/.test(town) || [env.fiestas, env.solicitudes].includes(town))
      return {ok:false, error:"Revisa el enlace Municipio de Fiestas."};
    const ids = { BASEROW_FIESTAS_TABLE_ID: env.fiestas, BASEROW_MUNICIPIOS_TABLE_ID: town };
    const issues = [...inspect(fiestas, false, ids), ...inspect(requests, true, ids)];
    const reverse = fiestas.find(f => f.name === "Solicitudes de publicación");
    if (String(reverse?.link_row_table_id) !== env.solicitudes)
      issues.push("Revisar enlace inverso a Solicitudes");
    stage = "Municipios del panel";
    const towns = await fields(town, env.panel);
    for (const [name, type] of Object.entries({
      Nombre: "text", "Código INE": "text", Activo: "boolean", Provincia: "link_row"
    })) if (!towns.some(f => f.name === name && f.type === type))
      issues.push("Revisar Municipios · " + name);
    return { ok: !issues.length, issues, alcance: "Solo metadatos, sin comprobar escrituras ni SMTP" };
  } catch {
    return { ok: false, error: "Revisa conexión, permisos y enlaces de ensayo en " + stage };
  }
}
module.exports = {isolated, diagnose};
