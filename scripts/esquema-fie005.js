// FIE.005 · Prepara el esquema específico de aprobación en Baserow.
//
// Uso seguro por defecto (solo muestra el plan, no escribe):
//   node scripts/esquema-fie005.js
//
// Aplicación únicamente en un entorno autorizado de pruebas:
//   BASEROW_JWT=... FIE005_TEST_FIESTAS_TABLE_ID=... \
//   FIE005_TEST_SOLICITUDES_TABLE_ID=... \
//   node scripts/esquema-fie005.js --aplicar-ensayo
//
// Crear campos requiere un JWT de usuario con acceso al espacio; un token de
// base de datos solo manipula filas. El script rechaza las tablas conocidas
// de producción y nunca imprime credenciales.
const PRODUCTION_TABLE_IDS = new Set(["1407199", "1407200"]);
const FIELDS = [
  {
    name: "Estado aprobación interna",
    type: "single_select",
    select_options: [
      { value: "Pendiente", color: "orange" },
      { value: "Aprobada", color: "green" },
      { value: "Retirada", color: "red" },
    ],
    description: "FIE.005: estado de aprobación interna de la ficha.",
  },
  {
    name: "Fecha y hora aprobación interna",
    type: "date",
    date_format: "ISO",
    date_include_time: true,
    date_time_format: "24",
    description: "FIE.005: fecha y hora de la última aprobación interna.",
  },
  {
    name: "Responsable aprobación interna",
    type: "text",
    description: "FIE.005: persona responsable de la aprobación interna.",
  },
  {
    name: "Huella contenido aprobado",
    type: "text",
    description: "FIE.005: SHA-256 del contenido exacto aprobado.",
  },
  {
    name: "Versión publicada FIE005",
    type: "long_text",
    description: "FIE.005: JSON de la última versión visible para el lector.",
  },
  {
    name: "Historial cambios FIE005",
    type: "long_text",
    description: "FIE.005: JSON permanente de aprobaciones, retiradas, borradores y publicaciones.",
  },
  {
    name: "Revisión pendiente FIE005",
    type: "boolean",
    description: "FIE.005: verdadero cuando la ficha espera aprobación interna.",
  },
];

function plan() {
  return {
    fiestas: FIELDS,
    solicitudes: FIELDS.filter((field) => field.name !== "Versión publicada FIE005"),
  };
}
async function baserow(jwt, path, options = {}) {
  const response = await fetch("https://api.baserow.io" + path, {
    ...options,
    redirect: "error",
    signal: AbortSignal.timeout(20000),
    headers: {
      Authorization: "JWT " + jwt,
      Accept: "application/json",
      ...(options.body ? { "Content-Type": "application/json" } : {}),
    },
  });
  const text = await response.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch {}
  if (!response.ok) throw Error(`Baserow respondió ${response.status} en ${path}`);
  return data;
}
async function applyToTable(jwt, tableId, fields) {
  if (!/^\d+$/.test(String(tableId || ""))) throw Error("Falta un ID de tabla de ensayo válido.");
  if (PRODUCTION_TABLE_IDS.has(String(tableId)))
    throw Error("Bloqueado: ese ID es una tabla de producción conocida.");
  const existing = await baserow(jwt, `/api/database/fields/table/${tableId}/`);
  const names = new Set((Array.isArray(existing) ? existing : []).map((field) => field.name));
  const created = [];
  for (const field of fields) {
    if (names.has(field.name)) continue;
    await baserow(jwt, `/api/database/fields/table/${tableId}/`, {
      method: "POST",
      body: JSON.stringify(field),
    });
    created.push(field.name);
  }
  return created;
}
async function main() {
  if (!process.argv.includes("--aplicar-ensayo")) {
    console.log(JSON.stringify({
      modo: "solo-plan",
      aviso: "No se ha escrito nada. Aplica solo en tablas de ensayo autorizadas.",
      ...plan(),
    }, null, 2));
    return;
  }
  const jwt = process.env.BASEROW_JWT;
  if (!jwt) throw Error("Falta BASEROW_JWT de un usuario autorizado del espacio de ensayo.");
  const fiestas = process.env.FIE005_TEST_FIESTAS_TABLE_ID;
  const solicitudes = process.env.FIE005_TEST_SOLICITUDES_TABLE_ID;
  if (!fiestas || !solicitudes || fiestas === solicitudes)
    throw Error("Configura dos tablas de ensayo distintas.");
  const createdFiestas = await applyToTable(jwt, fiestas, plan().fiestas);
  const createdSolicitudes = await applyToTable(jwt, solicitudes, plan().solicitudes);
  console.log(JSON.stringify({ ok: true, createdFiestas, createdSolicitudes }, null, 2));
}
if (require.main === module) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
module.exports = { FIELDS, plan, applyToTable, PRODUCTION_TABLE_IDS };
