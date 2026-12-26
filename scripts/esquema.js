const real = require("../api/_tablas");
// Solo GET de metadatos. No se consultan filas de fiestas ni de solicitudes.
const { ALIASES, norm } = require("../api/_campos");
const requestNames = {
  nombre: ["nombre de la fiesta", "fiesta", "nombre", "titulo"],
  organizador: [
    "organizador",
    "entidad",
    "empresa",
    "ayuntamiento",
    "nombre del organizador",
  ],
  entidad: ["tipo de organizador", "tipo organizador", "organizador tipo"],
  contacto: [
    "contacto",
    "persona de contacto",
    "nombre de contacto",
    "tu nombre",
  ],
  correo: ["correo", "correo electronico", "email", "e mail"],
  telefono: ["telefono", "telefono de contacto", "movil"],
  plan: ["plan", "plan elegido"],
  estado: ["estado", "estado de la solicitud", "revision", "aprobacion"],
  pagada: ["pagada", "pagado", "pago"],
  enlace: ["web", "web oficial", "enlace oficial", "enlace", "url"],
};
const required =
  "nombre comunidad provincia municipio mes fecha tipo descripcion estado cartel programa organizador enlace".split(
    " ",
  );
const placeIds = {
  comunidad: "COMUNIDADES",
  provincia: "PROVINCIAS",
  municipio: "MUNICIPIOS",
  creada: "FIESTAS",
};
function inspect(fields, requests = false, env = { ...real, ...process.env }) {
  const issues = [];
  const lookup = new Map(fields.map((f) => [norm(f.name), f]));
  const aliases = {
    propuesta: ["municipio propuesto"],
    territorio: ["provincia propuesta"],
    inicio: ["fecha propuesta"],
    notas: ["notas internas"],
    creada: ["fiesta creada"],
    fechaInicio: ["fecha de inicio"],
    ...ALIASES,
    ...(requests ? requestNames : {}),
    comunidad: ["comunidad de ambito", ...ALIASES.comunidad],
    ano: ["ano", "ano de la edicion", "edicion"],
  };
  const extra = requests
    ? ["entidad", "contacto", "correo", "telefono", "plan", "pagada", "ano"]
    : [
        "ambito",
        "dia",
        "estadoFecha",
        "destacada",
        "galeria",
        "highlight",
        "consejo",
      ];
  const selected = {};
  const compact = requests
    ? lookup.has("municipio propuesto")
    : lookup.has("fecha de inicio") &&
      !lookup.has("comunidad") &&
      lookup.has("consejo");
  const keys =
    compact && requests
      ? "nombre propuesta territorio inicio descripcion contacto correo telefono estado notas municipio creada cartel programa".split(
          " ",
        )
      : compact
        ? "nombre ambito municipio mes dia fecha fechaInicio tipo descripcion estado cartel programa enlace destacada galeria consejo estadoFecha".split(
            " ",
          )
        : [...required, ...extra];
  for (const key of keys) {
    const field = aliases[key].map((a) => lookup.get(norm(a))).find(Boolean);
    if (!field) {
      issues.push(key + ": ausente");
      continue;
    }
    selected[key] = field;
    const type = field.type;
    const types = {
      inicio: ["date"],
      fechaInicio: ["date"],
      notas: ["long_text"],
      creada: ["link_row"],
      propuesta: ["text"],
      territorio: ["text"],
      cartel: ["file"],
      programa: ["file"],
      galeria: ["file"],
      estado: requests
        ? ["text", "single_select"]
        : ["text", "single_select", "boolean"],
      mes: ["number", "text", "single_select"],
      dia: ["number", "text"],
      ano: ["number", "text", "single_select"],
      destacada: ["boolean", "single_select"],
      pagada: ["boolean", "single_select"],
      correo: ["text", "email"],
      telefono: ["text", "phone_number"],
      enlace: ["text", "url"],
      fecha: requests ? ["text", "long_text"] : ["text", "long_text", "date"],
    };
    const accepted =
      types[key] ||
      (placeIds[key]
        ? ["text", "link_row", "single_select"]
        : ["text", "long_text", "single_select"]);
    if (!accepted.includes(type) && !(key === "provincia" && type === "lookup"))
      issues.push(key + ": revisar tipo " + type);
    if (type === "link_row" && placeIds[key]) {
      const id = env["BASEROW_" + placeIds[key] + "_TABLE_ID"];
      if (!id || String(field.link_row_table_id) !== id)
        issues.push(
          key + ": verificar tabla enlazada " + field.link_row_table_id,
        );
    }
    if (type === "single_select") {
      const options = field.select_options.map((o) => norm(o.value));
      const groups = {
        estado: requests
          ? [
              ["nueva", "pendiente", "pendiente de revision"],
              ["aprobada", "aprobado", "aceptada", "publicada"],
              ["rechazada", "rechazado", "no aprobada"],
            ]
          : [
              ["borrador", "oculta", "no publicada", "pendiente", "no"],
              ["publicada", "publicado", "visible", "activa", "aprobada", "si"],
            ],
        ambito: [
          ["municipal"],
          ["regional", "autonomico", "autonomica"],
          ["nacional"],
        ],
        plan: [["basica"], ["destacada"], ["premium", "premium ayuntamiento"]],
        entidad: [
          ["ayuntamiento"],
          ["empresa", "empresa privada"],
          ["solidario", "evento solidario"],
        ],
        mes: "enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre"
          .split(" ")
          .map((m, i) => [m, String(i + 1)]),
      };
      for (const group of groups[key] || [])
        if (!group.some((v) => options.includes(v)))
          issues.push(key + ": falta opción " + group[0]);
    }
  }
  if (
    selected.provincia?.type === "lookup" &&
    selected.municipio?.type !== "link_row"
  )
    issues.push("provincia: verificar origen del lookup");
  return issues;
}
async function main() {
  const token = process.env.BASEROW_AUDIT_TOKEN;
  if (!token) throw Error("Falta BASEROW_AUDIT_TOKEN de lectura");
  const ids = [
    process.env.BASEROW_FIESTAS_TABLE_ID || real.BASEROW_FIESTAS_TABLE_ID,
    process.env.BASEROW_SOLICITUDES_TABLE_ID ||
      real.BASEROW_SOLICITUDES_TABLE_ID,
  ];
  if (ids[0] === ids[1] || ids.some((id) => !/^\d+$/.test(id)))
    throw Error("Revisar identificadores");
  for (const [i, id] of ids.entries()) {
    const res = await fetch(
      "https://api.baserow.io/api/database/fields/table/" + id + "/",
      {
        method: "GET",
        redirect: "error",
        signal: AbortSignal.timeout(15000),
        headers: { Authorization: "Token " + token },
      },
    );
    if (!res.ok) {
      console.error(id, "HTTP", res.status);
      process.exitCode = 1;
      continue;
    }
    const issues = inspect(await res.json(), i === 1);
    console.log(
      id,
      issues.length ? issues : "Sin discrepancias detectadas en metadatos",
    );
    if (issues.length) process.exitCode = 1;
  }
}
if (require.main === module)
  main().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
module.exports = inspect;
