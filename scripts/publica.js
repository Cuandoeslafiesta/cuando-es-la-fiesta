const { resolve } = require("../api/_lugares");
// Diagnóstico agregado. Nunca guarda filas ni imprime el contenido de las fichas.
const ine = require("../assets/ine.json");
const base = "https://cuando-es-la-fiesta.vercel.app";
function value(field) {
  if (Array.isArray(field)) return field.map(value).join(", ");
  return String(field?.value ?? field ?? "").trim();
}
function inspect(rows) {
  const result = {
    total: rows.length,
    scopes: {},
    missing: 0,
    unmatched: 0,
    invalidDate: 0,
    unknownState: 0,
    pending: 0,
  };
  for (const row of rows) {
    const scope = value(row.ambito);
    result.scopes[scope] = (result.scopes[scope] || 0) + 1;
    const c = value(row.comunidad),
      p = value(row.provincia),
      m = value(row.municipio);
    if (!c && scope !== "Nacional" && !resolve(scope, c, p, m).comunidad)
      result.pending++;
    if (/municipal|local/i.test(scope)) {
      if (!c || !p || !m) result.missing++;
      else if (!ine[c]?.[p]?.[m]) result.unmatched++;
    }
    const month = Number(value(row.mes)),
      day = Number(value(row.dia));
    if (
      !Number.isInteger(month) ||
      month < 1 ||
      month > 12 ||
      !Number.isInteger(day) ||
      day < 1 ||
      day > new Date(Date.UTC(2024, month, 0)).getUTCDate()
    )
      result.invalidDate++;
    if (
      !/^(publicada|publicado|visible|activa|aprobada|sí|si|true)$/i.test(
        value(row.estado),
      )
    )
      result.unknownState++;
  }
  return result;
}
async function main() {
  const res = await fetch(base + "/api/fiestas", {
    redirect: "error",
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw Error("HTTP " + res.status);
  const { fiestas, total } = await res.json();
  if (!Array.isArray(fiestas) || fiestas.length !== total)
    throw Error("Respuesta incompleta");
  console.log(inspect(fiestas));
}
if (require.main === module)
  main().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
module.exports = inspect;
