// Solo para presentar registros antiguos. Nunca asigna ni modifica IDs.
const ine = require("../assets/ine.json");
const key = (s) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/\s*\/\s*/g, "/")
    .trim();
const index = new Map();
const article = (name) => name.replace(/^(.+), (.+)$/, "$2 $1");
for (const [comunidad, provinces] of Object.entries(ine)) {
  for (const [provincia, towns] of Object.entries(provinces)) {
    for (const municipio of Object.keys(towns)) {
      const parts = municipio.split("/").map(article);
      const item = { comunidad, provincia, municipio };
      for (const alias of new Set(
        [municipio, ...parts, parts.join("/")].map(key),
      )) {
        if (!index.has(alias)) index.set(alias, []);
        index.get(alias).push(item);
      }
    }
  }
}
const regions = new Map(Object.keys(ine).map((c) => [key(c), c]));
for (const c of [
  "Principado de Asturias",
  "Comunidad de Madrid",
  "Comunidad Foral de Navarra",
  "Región de Murcia",
])
  regions.set(key(c.split(" ").at(-1)), c);
const aliases = new Map([
  ["sa pobla (mallorca)", "sa pobla"],
  ["soller (mallorca)", "soller"],
  ["silio (molledo)", "molledo"],
  ["sabucedo (a estrada)", "a estrada"],
  ["covadonga (cangas de onis)", "cangas de onis"],
]);
// Estas etiquetas abarcan varios municipios. Conservar el vínculo original.
const areas = new Map([
  ["valle del jerte", ["Extremadura", "Cáceres"]],
  ["valle del ambroz", ["Extremadura", "Cáceres"]],
  ["arriondas y ribadesella", ["Principado de Asturias", "Asturias"]],
  ["guadix y baza", ["Andalucía", "Granada"]],
]);
function resolve(scope, comunidad, provincia, municipio) {
  const regional = /regional|autonom/.test(key(scope));
  if (regional && comunidad)
    return { comunidad: regions.get(key(comunidad)) || comunidad };
  if (regional && regions.has(key(municipio)))
    return { comunidad: regions.get(key(municipio)) };
  if (!regional && !/municipal|local/.test(key(scope))) return {};
  const name = key(municipio);
  if (!regional && areas.has(name)) {
    const [c, p] = areas.get(name);
    if ((comunidad && key(c) !== key(comunidad)) ||
        (provincia && key(p) !== key(provincia))) return {};
    return { comunidad: c, provincia: p };
  }
  const candidates = (index.get(aliases.get(name) || name) || []).filter(
    (item) =>
      (!comunidad || key(item.comunidad) === key(comunidad)) &&
      (!provincia || key(item.provincia) === key(provincia)),
  );
  if (candidates.length !== 1) return {};
  return regional ? { comunidad: candidates[0].comunidad } : candidates[0];
}
module.exports = { resolve };
