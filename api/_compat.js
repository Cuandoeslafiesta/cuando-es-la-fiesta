// Extensiones para el esquema de 906884. Se conservan las notas y el consejo
// escritos por personas. Nunca trasladar notas privadas a una ficha pública.
const marker = "[FIE.004] ";
function unpack(text) {
  const raw = typeof text === "string" ? text : "";
  const lines = raw.split("\n").filter((line) => !line.startsWith("[FIE.005] "));
  const index = lines.findLastIndex((line) => line.startsWith(marker));
  if (index >= 0) {
    try {
      const data = JSON.parse(lines[index].slice(marker.length));
      if (data && typeof data === "object" && !Array.isArray(data)) {
        lines.splice(index, 1);
        return { text: lines.join("\n"), data };
      }
    } catch {}
  }
  return { text: lines.join("\n"), data: {} };
}
function pack(text, data) {
  return (text ? text + "\n" : "") + marker + JSON.stringify(data);
}
function iso(form) {
  return [
    form.year,
    String(form.month).padStart(2, "0"),
    String(form.day).padStart(2, "0"),
  ].join("-");
}
function requestData(row) {
  const data = unpack(row["Notas internas"]).data;
  const [year, month, day] = String(row["Fecha propuesta"] || "")
    .slice(0, 10)
    .split("-")
    .map(Number);
  return {
    organizerType: data.organizerType,
    organizerName: data.organizerName,
    plan: data.plan,
    comunidad: data.comunidad,
    provincia: row["Provincia propuesta"],
    municipio: row["Municipio propuesto"],
    dateLabel: data.dateLabel,
    tipo: data.tipo,
    website: data.website,
    paid: data.paid === true,
    year,
    month,
    day,
  };
}
function publicData(row) {
  const { text, data } = unpack(row.Consejo);
  if (data.format !== "fiesta") return text === row.Consejo ? row : { ...row, Consejo: text };
  const out = { ...row, Consejo: text };
  for (const k of [
    "Comunidad",
    "Provincia",
    "Municipio",
    "Organizador",
    "Qué no perderse",
  ]) {
    if (typeof data[k] === "string" && !out[k]?.length) out[k] = data[k];
  }
  return out;
}
module.exports = { pack, unpack, iso, requestData, publicData };
