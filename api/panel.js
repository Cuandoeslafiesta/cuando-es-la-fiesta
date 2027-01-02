// Panel privado visual de «¿Cuándo es la fiesta de?» para la web pública.
//
// Este archivo va en la raíz del repositorio público (carpeta `api/`), junto
// a `api/fiestas.js`. Vercel lo convierte en el endpoint /api/panel.
//
// Seguridad:
// - Solo funciona si en Vercel existen BASEROW_PANEL_TOKEN (clave de Baserow
//   con permiso de crear/leer/actualizar, distinta de la de solo lectura de
//   la web) y PANEL_PASSWORD (clave personal del propietario).
// - Ninguna de las dos llega al navegador. Tras iniciar sesión se entrega una
//   cookie HttpOnly firmada; sin ella no se leen borradores ni solicitudes
//   y no se puede guardar nada.
// - La web pública sigue leyendo solo fiestas «Publicada» con la clave de
//   solo lectura de `api/fiestas.js`.
const env = require("./_entorno")(process.env);
const {resolve} = require("./_lugares");
const compat = require("./_compat");
const aprobacion = require("./_aprobacion");
const ciclo = require("./_ciclo");
const crypto = require("crypto");

const BASEROW_API = "https://api.baserow.io";
const FIESTAS_TABLE_ID = env.fiestas;
const SOLICITUDES_TABLE_ID = env.solicitudes;
const COOKIE_NAME = "panel_fiestas_session";
const SESSION_SECONDS = 8 * 60 * 60;
const MAX_BODY_BYTES = 4_200_000;
const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio",
  "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];

const {ALIASES,norm} = require("./_campos");
function slugify(value) {
  return norm(value).replace(/ /g, "-").slice(0, 70) || "fiesta";
}
function textValue(value) {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number") return String(value);
  if (typeof value === "boolean") return value ? "Sí" : "No";
  if (Array.isArray(value)) return value.map(textValue).filter(Boolean).join(", ");
  if (value && typeof value === "object") {
    if ("value" in value) return textValue(value.value);
    if (typeof value.name === "string") return value.name.trim();
  }
  return "";
}
function numberValue(value) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  const text = textValue(value);
  const number = Number(text.replace(",", "."));
  return text && Number.isFinite(number) ? number : null;
}
function boolValue(value, fallback = false) {
  if (typeof value === "boolean") return value;
  const text = norm(textValue(value));
  if (["si", "true", "1", "destacada", "publicada", "publicado", "visible", "pagada", "pagado"].includes(text)) return true;
  if (["no", "false", "0", "borrador", "oculta", "oculto", "pendiente", "rechazada"].includes(text)) return false;
  return fallback;
}
function filesValue(value) {
  const list = Array.isArray(value) ? value : value ? [value] : [];
  return list.flatMap((item) => {
    if (typeof item === "string" && /^https?:\/\//i.test(item)) {
      return [{ url: item, name: "", visibleName: "", mime: "" }];
    }
    if (!item || typeof item !== "object") return [];
    const url = typeof item.url === "string" ? item.url : "";
    if (!/^https?:\/\//i.test(url)) return [];
    return [{
      url,
      name: typeof item.name === "string" ? item.name : "",
      visibleName: typeof item.visible_name === "string" ? item.visible_name : "",
      mime: typeof item.mime_type === "string" ? item.mime_type : "",
    }];
  });
}
const isImageFile = (file) =>
  file.mime.startsWith("image/") || /\.(jpe?g|png|gif|webp)(\?|$)/i.test(file.url);
const isPdfFile = (file) =>
  file.mime === "application/pdf" || /\.pdf(\?|$)/i.test(file.url) || /\.pdf$/i.test(file.visibleName);

function rowByNorm(row) {
  return new Map(Object.entries(row || {}).map(([key, value]) => [norm(key), value]));
}
function getFieldValue(rowMap, aliases) {
  for (const alias of aliases) {
    const value = rowMap.get(norm(alias));
    if (value !== undefined && value !== null && (textValue(value) !== "" || (Array.isArray(value) && value.length))) {
      return value;
    }
  }
  return undefined;
}
function fieldByNorm(fields) {
  return new Map((fields || []).map((field) => [norm(field.name), field]));
}
function findField(fieldsMap, aliases) {
  for (const alias of aliases) {
    const field = fieldsMap.get(norm(alias));
    if (field) return field;
  }
  return null;
}
const READ_ONLY_TYPES = new Set([
  "formula", "lookup", "rollup", "count", "created_on", "last_modified",
  "uuid", "autonumber", "created_by", "last_modified_by",
]);
function selectOption(field, desiredValues) {
  const options = Array.isArray(field?.select_options) ? field.select_options : [];
  for (const desired of desiredValues) {
    const exact = options.find((option) => norm(option.value) === norm(desired));
    if (exact) return exact.value;
  }
  return null;
}
function setPayloadField(payload, field, value, selectDesired = []) {
  if (!field || READ_ONLY_TYPES.has(field.type)) return false;
  if (value === undefined) return false;
  if (field.type === "single_select") {
    const option = selectOption(field, selectDesired.length ? selectDesired : [value]);
    if (option === null) return false;
    payload[field.name] = option;
    return true;
  }
  if (field.type === "multiple_select") {
    const values = Array.isArray(value) ? value : [value];
    const options = values
      .map((item) => selectOption(field, [item]))
      .filter((item) => item !== null);
    if (!options.length) return false;
    payload[field.name] = options;
    return true;
  }
  if (field.type === "boolean") {
    payload[field.name] = Boolean(value);
    return true;
  }
  if (field.type === "number" || field.type === "rating") {
    const number = numberValue(value);
    if (number === null) return false;
    payload[field.name] = number;
    return true;
  }
  if (field.type === "link_row") {
    const ids = (Array.isArray(value) ? value : [value])
      .map((item) => numberValue(item))
      .filter((item) => item !== null);
    if (!ids.length) return false;
    payload[field.name] = ids;
    return true;
  }
  if (field.type === "file") {
    const files = (Array.isArray(value) ? value : [value])
      .filter((item) => item && typeof item === "object" && typeof item.name === "string" && item.name)
      .map((item) => ({ name: item.name }));
    payload[field.name] = files;
    return true;
  }
  payload[field.name] = value === null ? null : String(value);
  return true;
}

function configured() {
  return Boolean(
    env.panel &&
    env.password &&
    env.password.length >= 8,
  );
}
function sessionSecret() {
  return crypto.createHash("sha256")
    .update(`${env.panel || ""}\n${env.password || ""}`)
    .digest();
}
function signSession(expires) {
  return crypto.createHmac("sha256", sessionSecret()).update(String(expires)).digest("base64url");
}
function makeCookie() {
  const expires = Math.floor(Date.now() / 1000) + SESSION_SECONDS;
  return `${COOKIE_NAME}=${expires}.${signSession(expires)}; Path=/; Max-Age=${SESSION_SECONDS}; HttpOnly; Secure; SameSite=Lax`;
}
function clearCookie() {
  return `${COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;
}
function authenticated(req) {
  if (!configured()) return false;
  const cookie = String(req.headers?.cookie || "");
  const match = new RegExp(`(?:^|;\\s*)${COOKIE_NAME}=([^;]+)`).exec(cookie);
  if (!match) return false;
  const [expiresText, signature] = decodeURIComponent(match[1]).split(".");
  const expires = Number(expiresText);
  if (!Number.isFinite(expires) || expires < Math.floor(Date.now() / 1000) || !signature) return false;
  const expected = signSession(expires);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function passwordOk(password) {
  const given = crypto.createHash("sha256").update(String(password || "")).digest();
  const expected = crypto.createHash("sha256").update(env.password || "").digest();
  return crypto.timingSafeEqual(given, expected);
}

function send(res, status, body, extraHeaders = {}) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  for (const [key, value] of Object.entries(extraHeaders)) res.setHeader(key, value);
  res.status(status);
  res.end(JSON.stringify(body));
}
async function readBody(req) {
  if (req.body && typeof req.body === "object") {
    if (Buffer.byteLength(JSON.stringify(req.body)) > MAX_BODY_BYTES) throw httpError(413,"Reduce el tamaño total de los archivos.");
    return req.body;
  }
  if (typeof req.body === "string") {
    if (Buffer.byteLength(req.body) > MAX_BODY_BYTES) throw httpError(413, "Los archivos son demasiado grandes para subirlos juntos. Reduce el cartel, la galería o el PDF.");
    return req.body ? JSON.parse(req.body) : {};
  }
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buffer.length;
    if (total > MAX_BODY_BYTES) {
      throw httpError(413, "Los archivos son demasiado grandes para subirlos juntos. Reduce el cartel, la galería o el PDF.");
    }
    chunks.push(buffer);
  }
  const text = Buffer.concat(chunks).toString("utf8");
  return text ? JSON.parse(text) : {};
}
function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

async function baserow(path, options = {}) {
  const response = await fetch(`${BASEROW_API}${path}`, {
    ...options,
    redirect: "error",
    headers: {
      Authorization: `Token ${env.panel}`,
      Accept: "application/json",
      ...(options.headers || {}),
    },
  });
  const text = await response.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = null; }
  if (!response.ok) {
    const detail = textValue(data?.error);
    const error = httpError(
      response.status === 401 || response.status === 403 ? 502 : 502,
      response.status === 401 || response.status === 403
        ? "La clave del panel no tiene permiso para trabajar en Baserow. Revisa BASEROW_PANEL_TOKEN en Vercel."
        : `Baserow no aceptó el cambio${detail ? `: ${detail.slice(0, 240)}` : "."}`,
    );
    error.baserowStatus = response.status;
    throw error;
  }
  return data;
}
async function getFields(tableId) {
  const data = await baserow(`/api/database/fields/table/${encodeURIComponent(tableId)}/`);
  if (env.preview && !require("./_ensayo").isolated(data))
    throw httpError(409, "Revisa los enlaces de las tablas de ensayo.");
  return Array.isArray(data) ? data : [];
}
async function getRows(tableId, search = "",include="") {
  const rows = [];
  for (let page = 1; page <= 100; page++) {
    let url = `/api/database/rows/table/${encodeURIComponent(tableId)}/?user_field_names=true&size=200&page=${page}`;
    if(include)url+="&include="+encodeURIComponent(include);
    if (search) url += "&search=" + encodeURIComponent(search);
    const data = await baserow(url);
    const results = Array.isArray(data?.results) ? data.results : [];
    rows.push(...results);
    const total = Number(data?.count);
    if (results.length < 200 || (Number.isFinite(total) && rows.length >= total)) return rows;
  }
  throw httpError(502, "Catálogo incompleto: límite de paginación alcanzado.");
}
async function createRow(tableId, payload) {
  return baserow(`/api/database/rows/table/${encodeURIComponent(tableId)}/?user_field_names=true`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}
async function updateRow(tableId, rowId, payload) {
  return baserow(
    `/api/database/rows/table/${encodeURIComponent(tableId)}/${encodeURIComponent(rowId)}/?user_field_names=true`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );
}

function decodeUpload(upload, kind) {
  if (!upload || typeof upload !== "object") throw httpError(400, "Falta un archivo por subir.");
  const mime = String(upload.mimeType || "").toLowerCase();
  const imageMimes = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
  if (kind === "imagen" && !imageMimes.has(mime)) {
    throw httpError(400, "El cartel y las fotos deben ser JPG, PNG, WebP o GIF.");
  }
  if (kind === "pdf" && mime !== "application/pdf") {
    throw httpError(400, "El programa debe ser un archivo PDF.");
  }
  const clean = String(upload.dataBase64 || "").replace(/^data:[^,]+,/, "").replace(/\s/g, "");
  const bytes = Buffer.from(clean, "base64");
  const max = kind === "pdf" ? 3_000_000 : 2_200_000;
  if (!bytes.length || bytes.length > max) {
    throw httpError(413, kind === "pdf"
      ? "El programa PDF no puede superar 3 MB en el panel web."
      : "Cada imagen no puede superar 2,2 MB en el panel web.");
  }
  const head = bytes.subarray(0, 12);
  const isJpeg = head[0] === 0xff && head[1] === 0xd8;
  const isPng = head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47;
  const isGif = head.subarray(0, 3).toString("ascii") === "GIF";
  const isWebp = head.subarray(0, 4).toString("ascii") === "RIFF" && head.subarray(8, 12).toString("ascii") === "WEBP";
  const isPdf = head.subarray(0, 5).equals(Buffer.from("%PDF-"));
  if (kind === "imagen" && !({"image/jpeg":isJpeg,"image/png":isPng,"image/gif":isGif,"image/webp":isWebp})[mime]) {
    throw httpError(400, "Ese archivo no parece una imagen válida.");
  }
  if (kind === "pdf" && !isPdf) throw httpError(400, "Ese archivo no parece un PDF válido.");
  const extension = mime === "image/jpeg" ? "jpg" : mime.split("/")[1];
  return {bytes,mime,name:slugify(String(upload.name || kind).replace(/\.[^.]*$/,""))+"."+extension};
}
async function uploadToBaserow(upload, kind) {
  const { bytes, mime, name } = decodeUpload(upload, kind);
  const form = new FormData();
  form.append("file", new Blob([bytes], { type: mime }), name);
  const data = await baserow("/api/user-files/upload-file/", { method: "POST", body: form });
  if (!data?.name) throw httpError(502, "Baserow no devolvió el archivo subido.");
  return { name: data.name };
}

function monthValue(value, fallback = 1) {
  const number = numberValue(value);
  if (number !== null && number >= 1 && number <= 12) return Math.round(number);
  const text = norm(textValue(value));
  const index = MESES.findIndex((month) => norm(month) === text || text.startsWith(norm(month)));
  return index >= 0 ? index + 1 : fallback;
}
function estadoFechaValue(value, fallback = "prevista") {
  const text = norm(textValue(value));
  if (text.includes("pendiente") || text.includes("sin confirmar")) return "pendiente";
  if (text.includes("confirm")) return "confirmada";
  if (text.includes("previst") || text.includes("habitual")) return "prevista";
  return fallback;
}
function ambitoValue(value, comunidad) {
  const text = norm(textValue(value));
  if (text.includes("nacional")) return "Nacional";
  if (text.includes("regional") || text.includes("autonom")) return "Regional";
  if (text.includes("municipal") || text.includes("local")) return "Municipal";
  return norm(comunidad) === "toda espana" ? "Nacional" : "Municipal";
}
function isPublished(rowMap) {
  const value = getFieldValue(rowMap, ALIASES.estado);
  if (typeof value === "boolean") return value;
  return ["publicada","publicado","visible","activa","aprobada","si","true"].includes(norm(textValue(value)));
}
function normalizeFiesta(row) {
  const meta = aprobacion.metaFromRow(row, "Consejo");
  const legacyPublished = isPublished(rowByNorm(row));
  const liveRaw = meta?.publishedVersion ? meta.live : legacyPublished;
  const cycle = ciclo.cycleForRow(row, meta, {
    live: liveRaw,
    approved: meta?.status === "aprobada",
  });
  row=compat.publicData(row);
  const map = rowByNorm(row);
  const read = keys => textValue(getFieldValue(map, keys));
  const c = read(["comunidad de ambito", ...ALIASES.comunidad]);
  const p = read(ALIASES.provincia);
  const m = read(ALIASES.municipio);
  const place = resolve(read(ALIASES.ambito),c,p,m);
  const comunidad = place.comunidad || c || (m ? "" : "Toda España");
  const provincia = place.provincia || p || (m ? "" : comunidad);
  const municipio = place.municipio || m || provincia;
  const month = monthValue(getFieldValue(map, ALIASES.mes), 1);
  const day = Math.min(31, Math.max(1, Math.round(numberValue(getFieldValue(map, ALIASES.dia)) ?? 15)));
  const cartelFiles = filesValue(getFieldValue(map, ALIASES.cartel));
  const programaFiles = filesValue(getFieldValue(map, ALIASES.programa));
  const galeriaFiles = filesValue(getFieldValue(map, ALIASES.galeria)).filter(isImageFile);
  const name = textValue(getFieldValue(map, ALIASES.nombre));
  return {
    id: numberValue(row.id) ?? 0,
    slug: textValue(getFieldValue(map, ALIASES.slug)) || slugify(`${name} ${municipio}`),
    name,
    comunidad,
    provincia,
    municipio,
    month,
    day,
    year: cycle.editionYear || numberValue(getFieldValue(map, ["ano","ano de la edicion","edicion"])) || Number(String(row["Fecha de inicio"]||"").slice(0,4)) || Number(textValue(getFieldValue(map, ALIASES.fecha)).match(/^(\d{4})-/)?.[1]) || undefined,
    endYear: ciclo.parts(cycle.endDate)?.year || cycle.editionYear || undefined,
    endMonth: ciclo.parts(cycle.endDate)?.month || month,
    endDay: ciclo.parts(cycle.endDate)?.day || day,
    fechaInicio: cycle.startDate,
    fechaFin: cycle.endDate,
    recurrente: cycle.recurrente,
    cycleState: cycle.state,
    cyclePhase: cycle.phase,
    cyclePhaseLabel: cycle.phaseLabel,
    inQueue: cycle.inQueue,
    queuePosition: null,
    nextStartDate: cycle.nextStartDate,
    nextEndDate: cycle.nextEndDate,
    nextEditionYear: cycle.nextEditionYear,
    daysUntilCycle: cycle.daysUntil,
    realized: cycle.realized,
    archived: cycle.archived,
    approvalExpired: cycle.approvalExpired,
    dateLabel: textValue(getFieldValue(map, ALIASES.fecha)) || `${day} de ${(MESES[month - 1] || "").toLowerCase()}`,
    tipo: textValue(getFieldValue(map, ALIASES.tipo)) || "Otra",
    ambito: ambitoValue(getFieldValue(map, ALIASES.ambito), comunidad),
    estadoFecha: estadoFechaValue(getFieldValue(map, ALIASES.estadoFecha)),
    description: textValue(getFieldValue(map, ALIASES.descripcion)),
    highlight: textValue(getFieldValue(map, ALIASES.highlight)),
    tip: textValue(getFieldValue(map, ALIASES.consejo)),
    sourceUrl: textValue(getFieldValue(map, ALIASES.enlace)),
    imageKey: null,
    featured: boolValue(getFieldValue(map, ALIASES.destacada), false),
    organizer: textValue(getFieldValue(map, ALIASES.organizador)) || null,
    hidden: !cycle.publicVisible,
    approvalStatus: cycle.archived ? "retirada"
      : cycle.approvalExpired ? "pendiente"
      : meta?.status || (legacyPublished ? "aprobada" : "pendiente"),
    approvalLegacy: !meta && legacyPublished && !cycle.approvalExpired,
    approvedAt: cycle.approvalExpired ? null : meta?.approvedAt || null,
    approvedBy: cycle.approvalExpired ? null
      : meta?.approvedBy || (legacyPublished ? "Publicación anterior a FIE.005" : null),
    pendingApproval: !cycle.archived &&
      (cycle.inQueue || (meta ? meta.status !== "aprobada" : !legacyPublished)),
    hasPublishedVersion: cycle.publicVisible &&
      (Boolean(meta?.publishedVersion && meta.live) || (!meta && legacyPublished)),
    publishedAt: meta?.publishedAt || null,
    publishedBy: meta?.publishedBy || null,
    history: meta?.history || [],
    ownerEdited: true, instagram: meta?.social?.instagram || "", tiktok: meta?.social?.tiktok || "", redesConfirmadas:Boolean(meta?.social?.confirmed),
    inCatalog: false,
    cartelUrl: (cartelFiles.find(isImageFile) || cartelFiles[0])?.url || null,
    programaUrl: (programaFiles.find(isPdfFile) || programaFiles[0])?.url || null,
    galeriaUrls: galeriaFiles.map((file) => file.url),
  };
}
function normalizeSolicitud(row) {
  const approvalMeta = aprobacion.metaFromRow(row, "Notas internas");
  if ("Fecha propuesta" in row || "Municipio propuesto" in row) {
    const data=compat.requestData(row);
    row={...row};
    for (const [k,v] of Object.entries({
      Organizador:data.organizerName,"Tipo de organizador":data.organizerType,
      Plan:data.plan,Comunidad:data.comunidad,Provincia:data.provincia,
      Mes:data.month,Día:data.day,Año:data.year,Fecha:data.dateLabel||row["Fecha propuesta"],
      Tipo:data.tipo,Web:data.website,Pagada:data.paid
    })) if(row[k]==null && v!=null)row[k]=v;
    if(data.municipio)row.Municipio=data.municipio;
  }
  const map = rowByNorm(row);
  const get = (aliases) => textValue(getFieldValue(map, aliases));
  const cartel = filesValue(getFieldValue(map, ALIASES.cartel));
  const programa = filesValue(getFieldValue(map, ALIASES.programa));
  const estado = get(["estado", "estado de la solicitud", "revision", "aprobacion"]);
  const estadoNorm = norm(estado);
  return {
    id: numberValue(row.id) ?? 0,
    organizerType: get(["tipo de organizador", "tipo organizador", "organizador tipo"]) || "Organizador",
    organizerName: get(["organizador", "entidad", "empresa", "ayuntamiento", "nombre del organizador"]),
    contactName: get(["contacto", "persona de contacto", "nombre de contacto", "tu nombre"]),
    contactEmail: get(["correo", "correo electronico", "email", "e mail"]),
    contactPhone: get(["telefono", "telefono de contacto", "movil"]),
    plan: get(["plan", "plan elegido"]) || "basica",
    fiestaName: get(["nombre de la fiesta", "fiesta", "nombre", "titulo"]),
    comunidad: get(["comunidad de ambito", ...ALIASES.comunidad]),
    provincia: get(ALIASES.provincia),
    municipio: get(ALIASES.municipio),
    month: monthValue(getFieldValue(map, ALIASES.mes), 1),
    year: Math.round(numberValue(getFieldValue(map, ["ano", "ano de la edicion", "edicion"])) ?? new Date().getFullYear()),
    dateLabel: get(ALIASES.fecha).replace(/^Día \d+ · /,""),
    tipo: get(ALIASES.tipo) || "Patronal",
    description: get(ALIASES.descripcion),
    website: get(["web", "web oficial", "enlace oficial", "enlace", "url"]),
    day: numberValue(getFieldValue(map, ALIASES.dia)) || Number(get(ALIASES.fecha).match(/^Día (\d+) · /)?.[1]) || null,
    status: ["aprobada","aprobado","publicada","aceptada"].includes(estadoNorm)
      ? "aprobada"
      : estadoNorm.includes("rechaz") || estadoNorm === "no aprobada"
        ? "rechazada"
        : "pendiente",
    estadoTexto: estado || "Pendiente",
    paid: boolValue(getFieldValue(map, ["pagada", "pagado", "pago"]), false),
    cartelUrl: (cartel.find(isImageFile) || cartel[0])?.url || null,
    programaUrl: (programa.find(isPdfFile) || programa[0])?.url || null,
    approvalStatus: approvalMeta?.status || "pendiente",
    approvedAt: approvalMeta?.approvedAt || null,
    approvedBy: approvalMeta?.approvedBy || null,
    pendingApproval: approvalMeta ? approvalMeta.status !== "aprobada" : true,
    history: approvalMeta?.history || [],
  };
}

// El catálogo territorial se administra por separado: guardar una fiesta nunca crea lugares.
async function ensureLinkedRow(tableId, name, parent = null) {
  const fields = await getFields(tableId);
  const fieldsMap = fieldByNorm(fields);
  const nameField = findField(fieldsMap, ["nombre", "name", "titulo"])
    || fields.find((field) => field.primary);
  if (!nameField) throw httpError(502, "No se encontró el nombre del catálogo territorial.");
  let matches = (await getRows(tableId, name)).filter((row) =>
    norm(textValue(row[nameField.name])) === norm(name));
  if (parent?.name) {
    const field = findField(fieldsMap, parent.aliases);
    if (!field) throw httpError(409, "No se puede verificar la relación territorial.");
    if (field.type === "link_row" && field.link_row_table_id) {
      const parentId = await ensureLinkedRow(field.link_row_table_id, parent.name, parent.parent || null);
      matches = matches.filter((row) => Array.isArray(row[field.name]) &&
        row[field.name].some((item) => Number(item?.id ?? item) === parentId));
    } else {
      matches = matches.filter((row) => norm(textValue(row[field.name])) === norm(parent.name));
    }
  }
  if (matches.length !== 1) throw httpError(409, matches.length
    ? "Lugar ambiguo en el catálogo territorial. Revisa sus relaciones."
    : "Lugar no encontrado en el catálogo territorial. Regístralo y verifica sus relaciones antes de guardar la fiesta.");
  const activeField = findField(fieldsMap, ["activo", "activa"]);
  if (activeField && matches[0][activeField.name] === false)
    throw httpError(409, "El lugar está inactivo en el catálogo territorial.");
  const id = numberValue(matches[0].id);
  if (!id) throw httpError(502, "Identificador territorial no válido.");
  return id;
}

async function resolvePlaces(fieldsMap, form) {
  const comunidadField = findField(fieldsMap, ["comunidad de ambito", ...ALIASES.comunidad]);
  const provinciaField = findField(fieldsMap, ALIASES.provincia);
  const municipioField = findField(fieldsMap, ALIASES.municipio);
  const ids = { comunidad: null, provincia: null, municipio: null };

  if (form.ambito === "Municipal" && municipioField?.type === "link_row" && municipioField.link_row_table_id) {
    ids.municipio = await ensureLinkedRow(municipioField.link_row_table_id, form.municipio, {
      name: form.provincia,
      aliases: ALIASES.provincia,
      parent: { name: form.comunidad, aliases: ALIASES.comunidad },
    });
  }
  if (form.ambito === "Municipal" && provinciaField?.type === "link_row" && provinciaField.link_row_table_id) {
    ids.provincia = await ensureLinkedRow(provinciaField.link_row_table_id, form.provincia, {
      name: form.comunidad,
      aliases: ALIASES.comunidad,
    });
  }
  if (form.ambito !== "Nacional" && comunidadField?.type === "link_row" && comunidadField.link_row_table_id) {
    ids.comunidad = await ensureLinkedRow(comunidadField.link_row_table_id, form.comunidad);
  }
  return { comunidadField, provinciaField, municipioField, ids };
}

const ine = require("../assets/ine.json");
const notificar = require("./_correo");
const limite = new Map();

async function solicitar(req, res) {
  if (req.headers["x-panel-fiestas"] !== "1" || !req.headers["content-type"]?.startsWith("application/json"))
    return send(res, 403, {error:"Petición no válida."});
  const ip = req.headers["x-vercel-forwarded-for"] || req.socket?.remoteAddress;
  const ahora = Date.now();
  for (const [key, value] of limite) if (value.fin <= ahora) limite.delete(key);
  const cuota = limite.get(ip) || {fin:ahora+600000, total:0};
  limite.set(ip, cuota);
  if (++cuota.total > 10) throw httpError(429,"Demasiadas solicitudes. Vuelve a intentarlo en unos minutos.");
  const body = await readBody(req);
  const payload = await requestPayload(body);
  const saved = await createRow(SOLICITUDES_TABLE_ID,payload);
  const aviso = await notificar(saved,"recibida");
  return send(res,201,{id:saved.id,aviso});
}

async function requestPayload(body, schema) {
  if(!require("./_etapa").transferencias && body.plan!=="basica")
    throw httpError(409,"Solo está disponible la publicación básica gratuita. Actualiza el formulario.");
  function leer(key, max, min=1) {
    const value = typeof body[key] === "string" ? body[key].trim() : "";
    if (value.length < min || value.length > max) throw httpError(400,"Revisa el campo " + key);
    return value;
  }
  const email = leer("contactEmail",254);
  if (!/^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/i.test(email)) throw httpError(400,"Correo no válido.");
  if (!["basica","destacada","premium"].includes(body.plan) ||
      !["ayuntamiento","empresa","solidario"].includes(body.organizerType))
    throw httpError(400,"Plan u organizador no válido.");
  const form = cleanForm({
    name:leer("fiestaName",120,3), comunidad:leer("comunidad",80),
    provincia:leer("provincia",80), municipio:leer("municipio",100),
    month:body.month, year:body.year, day:body.day,
    tipo:leer("tipo",60), dateLabel:leer("dateLabel",120,3),
    description:leer("description",5000,20), sourceUrl:leer("website",300,0)
  });
  const fields = schema || fieldByNorm(await getFields(SOLICITUDES_TABLE_ID));
  const payload = {};
  function write(names,value,choices=[]) {
    const field = findField(fields,names);
    if (field?.type === "boolean") throw httpError(503,"Configuración incompatible.");
    if (!setPayloadField(payload,field,value,choices))
      throw httpError(503,"No se pudo registrar el campo " + names[0] + ". Contacta con el administrador.");
  }
  write(["nombre de la fiesta","fiesta","nombre","titulo"],form.name);
  if(body.contactName?.trim()) write(["contacto","persona de contacto","nombre de contacto","tu nombre"],leer("contactName",120,0));
  write(["correo","correo electronico","email","e mail"],email);
  if (body.contactPhone) write(["telefono","telefono de contacto","movil"],leer("contactPhone",30));
  write(ALIASES.descripcion,form.description);
  if (fields.has("municipio propuesto")) {
    write(["municipio propuesto"],form.municipio);
    write(["provincia propuesta"],form.provincia);
    write(["fecha propuesta"],compat.iso(form));
    write(["estado"],"Nueva",["Nueva","Pendiente"]);
    write(["notas internas"],compat.pack("",{
      organizerName:leer("organizerName",160,2),organizerType:body.organizerType,
      plan:body.plan,comunidad:form.comunidad,tipo:form.tipo,
      dateLabel:form.dateLabel,website:form.sourceUrl,paid:false
    }));
  } else {
    write(["organizador","entidad","empresa","ayuntamiento","nombre del organizador"],leer("organizerName",160,2));
    write(["tipo de organizador","tipo organizador","organizador tipo"],body.organizerType,
      [body.organizerType,{empresa:"Empresa privada",solidario:"Evento solidario"}[body.organizerType]||"Ayuntamiento"]);
    write(["plan","plan elegido"],body.plan,[body.plan,body.plan==="premium"?"Premium ayuntamiento":body.plan]);
    write(["estado","estado de la solicitud","revision","aprobacion"],"Pendiente",["Pendiente","Pendiente de revisión"]);
    write(ALIASES.mes,form.month,[MESES[form.month-1],String(form.month)]);
    const tieneDia = Boolean(findField(fields, ALIASES.dia));
    if (tieneDia) write(ALIASES.dia,form.day);
    write(["ano","ano de la edicion","edicion"],form.year);
    write(ALIASES.fecha,tieneDia ? form.dateLabel : "Día " + form.day + " · " + form.dateLabel);
    write(ALIASES.tipo,form.tipo);
    if (form.sourceUrl) write(["web","web oficial","enlace oficial","enlace","url"],form.sourceUrl);
    const places = await resolvePlaces(fields, form);
    for (const key of ["comunidad","provincia","municipio"]) {
      const field = places[key+"Field"];
      if (field && READ_ONLY_TYPES.has(field.type) && key!=="municipio") continue;
      if (field?.type==="link_row" && !places.ids[key]) throw httpError(503,"Enlace territorial no disponible.");
      write(key==="comunidad"?["comunidad de ambito",...ALIASES.comunidad]:ALIASES[key],places.ids[key] || form[key]);
    }
  }
  for (const [key,kind] of [["cartel","imagen"],["programa","pdf"]]) {
    if (!body[key]) continue;
    if (findField(fields,ALIASES[key])?.type!=="file") throw httpError(503,"Campo de archivos no disponible.");
    write(ALIASES[key],[await uploadToBaserow(body[key],kind)]);
  }
  return payload;
}

// Solo el panel autenticado puede importar. Cada bloque se valida antes de escribir.
async function importRequests(body) {
  const items = body.items;
  if (!Array.isArray(items) || !items.length || items.length > 50)
    throw httpError(400,"Envía bloques de 1 a 50 solicitudes.");
  const schema = fieldByNorm(await getFields(SOLICITUDES_TABLE_ID));
  if (!schema.has("municipio propuesto")) throw httpError(409,"Revisa el esquema de solicitudes.");
  const payload = [];
  for (const item of items) {
    if (!item || item.cartel || item.programa) throw httpError(400,"Revisa las filas del lote.");
    payload.push(await requestPayload(item, schema));
  }
  const result = await baserow("/api/database/rows/table/"+SOLICITUDES_TABLE_ID+"/batch/?user_field_names=true", {
    method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({items:payload})
  });
  const ids=result?.items?.map(r=>r.id);
  if(ids?.length!==items.length || ids.some(id=>!Number.isSafeInteger(id)||id<1)||new Set(ids).size!==ids.length)
    throw httpError(502,"Respuesta incompleta. Revisa las solicitudes antes de repetir.");
  return {ok:true,ids};
}

function cleanForm(input, options = {}) {
  const {month,day,year} = input;
  if (![month,day,year].every(Number.isInteger) || year<1900 || year>2200 ||
      month<1 || month>12 || day<1 || day>new Date(Date.UTC(year,month,0)).getUTCDate())
    throw httpError(400,"Revisa el día, mes y año de la fiesta.");
  const endParts = ciclo.parts(input.fechaFin) || {
    year: Number.isInteger(input.endYear) ? input.endYear : year,
    month: Number.isInteger(input.endMonth) ? input.endMonth : month,
    day: Number.isInteger(input.endDay) ? input.endDay : day,
  };
  const startDate = ciclo.iso(year, month, day);
  const endDate = ciclo.iso(endParts.year, endParts.month, endParts.day);
  if (!endDate || endDate < startDate || ciclo.diffDays(startDate, endDate) > 366)
    throw httpError(400,"Revisa la fecha de fin: debe ser igual o posterior a la de inicio.");
  if (input.id != null && (!Number.isSafeInteger(input.id)||input.id<1)) throw httpError(400,"Identificador no válido.");
  if (input.ambito && !["Nacional","Regional","Municipal"].includes(input.ambito))
    throw httpError(400,"Ámbito no válido.");
  const form = {
    id: numberValue(input?.id),
    name: String(input?.name || "").trim(),
    comunidad: String(input?.comunidad || "").trim(),
    provincia: String(input?.provincia || "").trim(),
    municipio: String(input?.municipio || "").trim(),
    month: Math.min(12, Math.max(1, Math.round(numberValue(input?.month) ?? 1))),
    day: Math.min(31, Math.max(1, Math.round(numberValue(input?.day) ?? 15))),
    dateLabel: String(input?.dateLabel || "").trim(),
    tipo: String(input?.tipo || "Patronal").trim(),
    ambito: ["Nacional", "Regional", "Municipal"].includes(input?.ambito) ? input.ambito : "Municipal",
    estadoFecha: ["confirmada", "prevista", "pendiente"].includes(input?.estadoFecha)
      ? input.estadoFecha : "prevista",
    description: String(input?.description || "").trim(),
    highlight: String(input?.highlight || "").trim() ||
      "Consulta el programa oficial para ver los actos principales.",
    tip: String(input?.tip || "").trim() ||
      "Confirma horarios en el programa oficial del organizador.",
    sourceUrl: String(input?.sourceUrl || "").trim(),
    organizer: String(input?.organizer || "").trim(),
    featured: Boolean(input?.featured),
    hidden: input.hidden !== false,
    year: Math.round(numberValue(input?.year) ?? new Date().getFullYear()),
    endYear: endParts.year,
    endMonth: endParts.month,
    endDay: endParts.day,
    fechaInicio: startDate,
    fechaFin: endDate,
    recurrente: input?.recurrente !== false,
  };
  if (form.name.length < 3) throw httpError(400, "Escribe el nombre de la fiesta.");
  if (form.ambito === "Nacional") {
    form.comunidad = ""; form.provincia = ""; form.municipio = "";
  } else if (form.ambito === "Regional") {
    if (form.comunidad.length < 2) throw httpError(400, "Selecciona la comunidad autónoma.");
    form.provincia = ""; form.municipio = "";
  } else if (form.comunidad.length < 2 || form.provincia.length < 2 || form.municipio.length < 2) {
    throw httpError(400, "Completa comunidad, provincia y municipio.");
  }
  if (!options.preserveTerritory && form.ambito !== "Nacional" && (!Object.hasOwn(ine,form.comunidad) ||
      (form.ambito === "Municipal" && !Object.hasOwn(ine[form.comunidad][form.provincia] || {},form.municipio))))
    throw httpError(400,"Selecciona un territorio del catálogo del INE.");
  if (form.sourceUrl && !URL.canParse(form.sourceUrl)) throw httpError(400,"URL no válida.");
  if (form.dateLabel.length < 3) throw httpError(400, "Escribe las fechas tal como se verán.");
  if (form.description.length < 10) throw httpError(400, "Cuenta un poco qué se celebra.");
  if (form.sourceUrl && !/^https?:\/\//i.test(form.sourceUrl)) {
    throw httpError(400, "El enlace oficial debe empezar por https://.");
  }
  return form;
}

async function buildFiestaPayload(form, options = {}) {
  const fields = await getFields(FIESTAS_TABLE_ID);
  const fieldsMap = fieldByNorm(fields);
  const payload = {};
  const previous = options.existingRow && normalizeFiesta(options.existingRow);
  const unchanged = previous && previous.ambito===form.ambito &&
    (form.ambito==="Nacional" || (previous.comunidad===form.comunidad &&
    (form.ambito==="Regional" || (previous.provincia===form.provincia && previous.municipio===form.municipio))));
  setPayloadField(payload, findField(fieldsMap, ALIASES.nombre), form.name);
  // El esquema original solo tiene el enlace Municipio. El catálogo oficial
  // permite guardar lugares sin fila, sin crear registros territoriales.
  const compact = !findField(fieldsMap,["comunidad de ambito",...ALIASES.comunidad])
    && findField(fieldsMap,ALIASES.municipio)?.type==="link_row" && fieldsMap.has("consejo");
  if (compact && !unchanged) {
    const link=findField(fieldsMap,ALIASES.municipio);
    const matches=[];
    if(form.ambito==="Municipal"){
      const code=ine[form.comunidad][form.provincia][form.municipio][1];
      for(const row of await getRows(link.link_row_table_id,"","Nombre,Código INE,Activo,Provincia")){
        const linked=resolve("Municipal","","",textValue(row.Nombre));
        const stored=textValue(row["Código INE"]);
        if(stored ? stored!==code : linked.municipio!==form.municipio || linked.provincia!==form.provincia)continue;
        const parent=textValue(row.Provincia);
        const aliases=form.provincia.split("/").map(norm);
        if(parent && norm(parent)!==norm(form.provincia) && !aliases.includes(norm(parent)))continue;
        if(!stored && !parent)continue;
        if(row.Activo===false || (stored && linked.municipio && linked.municipio!==form.municipio))throw httpError(409,"Revisa el municipio inactivo o su código INE.");
        matches.push(row.id);
      }
    }
    if(matches.length>1)throw httpError(409,"Municipio duplicado en Baserow.");
    payload[link.name]=matches;
  } else if (!unchanged) {
    const places = await resolvePlaces(fieldsMap, form);
    if (form.ambito === "Municipal" && (!places.municipioField || READ_ONLY_TYPES.has(places.municipioField.type)))
      throw httpError(409,"Falta un municipio editable en Baserow.");
    if (form.ambito === "Regional" && (!places.comunidadField || READ_ONLY_TYPES.has(places.comunidadField.type))) {
      throw httpError(409, "Falta un campo editable de comunidad de ámbito en Baserow. No se ha guardado la fiesta.");
    }

    for (const [key, field, value] of [
      ["comunidad", places.comunidadField, form.comunidad],
      ["provincia", places.provinciaField, form.provincia],
      ["municipio", places.municipioField, form.municipio],
    ]) {
      if (!field || READ_ONLY_TYPES.has(field.type)) continue;
      if (field.type === "link_row") {
        if (value && !places.ids[key]) throw httpError(409,"Enlace territorial no disponible.");
        payload[field.name] = places.ids[key] ? [places.ids[key]] : [];
      }
      else if (!value) payload[field.name] = field.type === "multiple_select" ? [] : null;
      else if (!setPayloadField(payload, field, value)) throw httpError(409,"Lugar no disponible en Baserow.");
    }
  }
  if (!setPayloadField(payload, findField(fieldsMap, ALIASES.ambito), form.ambito, form.ambito === "Regional" ? ["Regional", "Autonómico", "Autonómica"] : [form.ambito])) throw httpError(409, "El ámbito no está configurado en Baserow.");
  setPayloadField(payload, findField(fieldsMap, ALIASES.tipo), form.tipo);
  const monthField = findField(fieldsMap, ALIASES.mes);
  if (monthField?.type === "single_select" || monthField?.type === "multiple_select") {
    setPayloadField(payload, monthField, MESES[form.month - 1], [MESES[form.month - 1], String(form.month)]);
  } else {
    setPayloadField(payload, monthField, form.month);
  }
  setPayloadField(payload, findField(fieldsMap, ALIASES.dia), form.day);
  setPayloadField(payload, findField(fieldsMap, ["ano","ano de la edicion","edicion"]), form.year);
  const start=fieldsMap.get("fecha de inicio");
  if(start?.type==="date") payload[start.name]=form.fechaInicio;
  const endField=fieldsMap.get("fecha de fin") || fieldsMap.get("fecha fin");
  if(endField?.type==="date") payload[endField.name]=form.fechaFin;
  const recurrenteField=findField(fieldsMap,["recurrente","se repite cada ano","anual"]);
  if(recurrenteField) setPayloadField(payload,recurrenteField,form.recurrente,
    form.recurrente ? ["Sí","Recurrente","Anual"] : ["No","Única","Una sola vez"]);
  const fechaField = findField(fieldsMap, ALIASES.fecha);
  if (fechaField?.type === "date") {
    const iso = `${form.year}-${String(form.month).padStart(2, "0")}-${String(form.day).padStart(2, "0")}`;
    setPayloadField(payload, fechaField, iso);
  } else {
    setPayloadField(payload, fechaField, form.dateLabel);
  }
  const estadoFechaField = findField(fieldsMap, ALIASES.estadoFecha);
  const estadoFechaTexto = form.estadoFecha === "confirmada"
    ? "Confirmada" : form.estadoFecha === "pendiente" ? "Pendiente de confirmar" : "Prevista";
  setPayloadField(payload, estadoFechaField, estadoFechaTexto, [estadoFechaTexto, form.estadoFecha]);
  setPayloadField(payload, findField(fieldsMap, ALIASES.descripcion), form.description);
  setPayloadField(payload, findField(fieldsMap, ALIASES.highlight),
    form.highlight || "Consulta el programa oficial para ver los actos principales.");
  setPayloadField(payload, findField(fieldsMap, ALIASES.consejo),
    form.tip || "Confirma horarios en el programa oficial del organizador.");
  setPayloadField(payload, findField(fieldsMap, ALIASES.enlace),
    form.sourceUrl || "");
  setPayloadField(payload, findField(fieldsMap, ALIASES.organizador), form.organizer || null);
  if(compact){
    const key=fieldsMap.get("consejo").name;
    payload[key]=compat.pack(form.tip,{
      format:"fiesta",Comunidad:form.comunidad,Provincia:form.provincia,Municipio:form.municipio,
      Organizador:form.organizer,"Qué no perderse":form.highlight
    });
  }
  const destacadaField = findField(fieldsMap, ALIASES.destacada);
  if (destacadaField?.type === "single_select") {
    setPayloadField(payload, destacadaField, form.featured ? "Sí" : "No",
      form.featured ? ["Sí", "Destacada", "True"] : ["No", "False"]);
  } else {
    setPayloadField(payload, destacadaField, form.featured);
  }

  const estadoField = findField(fieldsMap, ALIASES.estado);
  if (!estadoField) {
    throw httpError(502, "En la tabla Fiestas de Baserow falta el campo de estado de publicación.");
  }
  const publicadaEnBaserow = options.estadoPublicada ?? !form.hidden;
  const desired = !publicadaEnBaserow
    ? ["Borrador", "Oculta", "No publicada", "Pendiente", "No"]
    : ["Publicada", "Publicado", "Visible", "Activa", "Aprobada", "Sí"];
  const estadoOk = estadoField.type === "boolean"
    ? setPayloadField(payload, estadoField, publicadaEnBaserow)
    : setPayloadField(payload, estadoField, desired[0], desired);
  if (!estadoOk) {
    throw httpError(502, !publicadaEnBaserow
      ? "En Baserow falta una opción de borrador u oculta en el estado de publicación."
      : "En Baserow falta la opción «Publicada» en el estado de publicación.");
  }

  const slugField = findField(fieldsMap, ALIASES.slug);
  if (slugField && !options.existingRow) {
    setPayloadField(payload, slugField, slugify(`${form.name} ${form.municipio}`));
  }

  // Archivos: se conservan los existentes salvo subida nueva o retirada expresa.
  // Omitir los archivos sin cambios conserva sus nombres y metadatos.
  const fileGroups = [
    ["cartel", ALIASES.cartel, options.cartelFiles, options.quitarCartel],
    ["programa", ALIASES.programa, options.programaFiles, options.quitarPrograma],
    ["galeria", ALIASES.galeria, options.galeriaFiles, options.quitarGaleria],
  ];
  for (const [, aliases, newFiles, quitar] of fileGroups) {
    const field = findField(fieldsMap, aliases);
    if (newFiles && field?.type!=="file") throw httpError(409,"Revisa el campo de archivos "+aliases[0]);
    if (!field) continue;
    if (Array.isArray(newFiles)) {
      setPayloadField(payload, field, newFiles);
    } else if (quitar) {
      setPayloadField(payload, field, []);
    }
  }
  if (options.approvalMeta) {
    const meta = aprobacion.normalizeMeta(options.approvalMeta);
    const writeMeta = (aliases, value, choices = []) => {
      const field = findField(fieldsMap, aliases);
      if (field) setPayloadField(payload, field, value, choices);
    };
    const statusLabel = meta.status === "aprobada" ? "Aprobada"
      : meta.status === "retirada" ? "Retirada" : "Pendiente";
    writeMeta(aprobacion.FIELD_ALIASES.estado, statusLabel, [statusLabel]);
    writeMeta(aprobacion.FIELD_ALIASES.fechaHora, meta.approvedAt);
    writeMeta(aprobacion.FIELD_ALIASES.responsable, meta.approvedBy);
    writeMeta(aprobacion.FIELD_ALIASES.huella, meta.approvedHash);
    writeMeta(aprobacion.FIELD_ALIASES.versionPublicada,
      meta.publishedVersion ? JSON.stringify(meta.publishedVersion) : null);
    writeMeta(aprobacion.FIELD_ALIASES.historial, JSON.stringify(meta.history));
    writeMeta(aprobacion.FIELD_ALIASES.revisionPendiente, meta.status !== "aprobada");
    const consejoField = findField(fieldsMap, ALIASES.consejo);
    if (consejoField) {
      const current = Object.hasOwn(payload, consejoField.name)
        ? payload[consejoField.name]
        : options.existingRow?.[consejoField.name] || form.tip || "";
      payload[consejoField.name] = aprobacion.packMeta(String(current || ""), meta);
    }
  }
  for (const key of ["nombre","mes","dia","fecha","tipo","descripcion"]) {
    if (!Object.hasOwn(payload, findField(fieldsMap, ALIASES[key])?.name))
      throw httpError(409,"Revisa el campo de fiestas en Baserow: "+key);
  }
  return payload;
}

// Fraccionar la respuesta privada evita superar el tamaño de respuesta de Vercel.
async function requestPage(page=1) {
  if(!Number.isSafeInteger(page)||page<1||page>200) throw httpError(400,"Página no válida.");
  const data=await baserow("/api/database/rows/table/"+SOLICITUDES_TABLE_ID+"/?user_field_names=true&size=100&page="+page);
  if(!Array.isArray(data?.results))throw httpError(502,"No se pudieron leer las solicitudes.");
  return {solicitudes:data.results.map(normalizeSolicitud), totalSolicitudes:data.count??data.results.length};
}
async function loadDatos() {
  const [fiestasRows,first] = await Promise.all([getRows(FIESTAS_TABLE_ID),requestPage()]);
  const fiestas = fiestasRows.map(normalizeFiesta).filter(f=>f.name);
  fiestas.filter(f=>f.inQueue)
    .sort((a,b)=>String(a.nextStartDate).localeCompare(String(b.nextStartDate)) ||
      a.name.localeCompare(b.name,"es"))
    .forEach((fiesta,index)=>{ fiesta.queuePosition=index+1; });
  return {
    fiestas: fiestas.sort((a,b)=>a.name.localeCompare(b.name,"es")),
    ...first,
    transferencias:require("./_etapa").transferencias,
    solicitudes:first.solicitudes.sort((a,b)=>b.id-a.id)
  };
}

// Un fallo de lectura posterior no debe inducir a repetir el alta.
async function refreshAfterWrite() {
  try { return await loadDatos(); } catch { return null; }
}

function uploadDescriptor(upload) {
  if (!upload) return null;
  const clean = String(upload.dataBase64 || "").replace(/^data:[^,]+,/, "").replace(/\s/g, "");
  return {
    name: String(upload.name || ""),
    mimeType: String(upload.mimeType || ""),
    sha256: crypto.createHash("sha256").update(clean).digest("hex"),
  };
}
function existingFileNames(row, aliases) {
  if (!row) return [];
  const map = rowByNorm(row);
  return filesValue(getFieldValue(map, aliases)).map((file) => file.name || file.url).sort();
}
function fiestaContent(form, body, existingRow) {
  const media = (key, aliases, quitar) => body?.[key]
    ? [uploadDescriptor(body[key])]
    : quitar ? [] : existingFileNames(existingRow, aliases);
  return {
    form: {
      name: form.name, comunidad: form.comunidad, provincia: form.provincia,
      municipio: form.municipio, month: form.month, day: form.day, year: form.year,
      dateLabel: form.dateLabel, tipo: form.tipo, ambito: form.ambito,
      estadoFecha: form.estadoFecha, description: form.description,
      highlight: form.highlight, tip: form.tip, sourceUrl: form.sourceUrl,
      organizer: form.organizer, featured: form.featured,
      fechaInicio: form.fechaInicio, fechaFin: form.fechaFin,
      recurrente: form.recurrente,
    },
    cartel: media("cartel", ALIASES.cartel, body?.quitarCartel),
    programa: media("programa", ALIASES.programa, body?.quitarPrograma),
    galeria: Array.isArray(body?.galeria) && body.galeria.length
      ? body.galeria.slice(0, 8).map(uploadDescriptor)
      : body?.quitarGaleria ? [] : existingFileNames(existingRow, ALIASES.galeria),
  };
}
function changedFieldNames(existingRow, form, body) {
  if (!existingRow) return ["alta"];
  const previous = normalizeFiesta(existingRow);
  const labels = {
    name: "nombre", comunidad: "comunidad", provincia: "provincia", municipio: "municipio",
    month: "mes", day: "día", year: "año", dateLabel: "fecha visible", tipo: "tipo",
    ambito: "ámbito", estadoFecha: "estado de la fecha", description: "descripción",
    highlight: "qué no perderse", tip: "consejo", sourceUrl: "enlace oficial",
    organizer: "organizador", featured: "destacada", hidden: "visibilidad",
    fechaInicio: "fecha de inicio", fechaFin: "fecha de fin", recurrente: "recurrencia",
  };
  const changed = Object.entries(labels)
    .filter(([key]) => String(previous[key] ?? "") !== String(form[key] ?? ""))
    .map(([, label]) => label);
  if (body?.cartel || body?.quitarCartel) changed.push("cartel");
  if (body?.programa || body?.quitarPrograma) changed.push("programa PDF");
  if (body?.galeria?.length || body?.quitarGaleria) changed.push("galería");
  return changed;
}
async function writeApprovalMeta(row, meta) {
  const fields = await getFields(FIESTAS_TABLE_ID);
  const fieldsMap = fieldByNorm(fields);
  const payload = {};
  const write = (aliases, value, choices = []) => {
    const field = findField(fieldsMap, aliases);
    if (field) setPayloadField(payload, field, value, choices);
  };
  const statusLabel = meta.status === "aprobada" ? "Aprobada"
    : meta.status === "retirada" ? "Retirada" : "Pendiente";
  write(aprobacion.FIELD_ALIASES.estado, statusLabel, [statusLabel]);
  write(aprobacion.FIELD_ALIASES.fechaHora, meta.approvedAt);
  write(aprobacion.FIELD_ALIASES.responsable, meta.approvedBy);
  write(aprobacion.FIELD_ALIASES.huella, meta.approvedHash);
  write(aprobacion.FIELD_ALIASES.versionPublicada,
    meta.publishedVersion ? JSON.stringify(meta.publishedVersion) : null);
  write(aprobacion.FIELD_ALIASES.historial, JSON.stringify(meta.history));
  write(aprobacion.FIELD_ALIASES.revisionPendiente, meta.status !== "aprobada");
  const consejoField = findField(fieldsMap, ALIASES.consejo);
  if (consejoField) payload[consejoField.name] = aprobacion.packMeta(String(row[consejoField.name] || ""), meta);
  return updateRow(FIESTAS_TABLE_ID, row.id, payload);
}
async function syncSolicitudApproval(meta, action) {
  if (!meta?.solicitudId) return null;
  try {
    const [fields, rows] = await Promise.all([
      getFields(SOLICITUDES_TABLE_ID), getRows(SOLICITUDES_TABLE_ID),
    ]);
    const row = rows.find((item) => numberValue(item.id) === meta.solicitudId);
    if (!row) return "No se encontró la solicitud vinculada para actualizar su trazabilidad.";
    const fieldsMap = fieldByNorm(fields);
    const previous = aprobacion.metaFromRow(row, "Notas internas") || aprobacion.normalizeMeta({});
    let next = { ...previous, status: meta.status, approvedAt: meta.approvedAt,
      approvedBy: meta.approvedBy, approvedHash: meta.approvedHash, live: meta.live };
    next = aprobacion.addHistory(next, action, "Ficha interna actualizada");
    const payload = {};
    const write = (aliases, value, choices = []) => {
      const field = findField(fieldsMap, aliases);
      if (field) setPayloadField(payload, field, value, choices);
    };
    const statusLabel = next.status === "aprobada" ? "Aprobada"
      : next.status === "retirada" ? "Retirada" : "Pendiente";
    write(aprobacion.FIELD_ALIASES.estado, statusLabel, [statusLabel]);
    write(aprobacion.FIELD_ALIASES.fechaHora, next.approvedAt);
    write(aprobacion.FIELD_ALIASES.responsable, next.approvedBy);
    write(aprobacion.FIELD_ALIASES.huella, next.approvedHash);
    write(aprobacion.FIELD_ALIASES.historial, JSON.stringify(next.history));
    write(aprobacion.FIELD_ALIASES.revisionPendiente, next.status !== "aprobada");
    if (action === "publicada") {
      const estadoField = findField(fieldsMap, ["estado", "estado de la solicitud", "revision"]);
      if (estadoField) setPayloadField(payload, estadoField, "Publicada", ["Publicada", "Aprobada"]);
    }
    const notasField = findField(fieldsMap, ["notas internas"]);
    if (notasField) payload[notasField.name] = aprobacion.packMeta(String(row[notasField.name] || ""), next);
    if (Object.keys(payload).length) await updateRow(SOLICITUDES_TABLE_ID, row.id, payload);
    return null;
  } catch {
    return "La ficha se guardó, pero no se pudo actualizar la trazabilidad de la solicitud vinculada.";
  }
}
async function guardarFiesta(body, req, modeOverride, options = {}) {
  const form = cleanForm(body?.form || body, options);
  const mode = modeOverride || body?.modo || (form.hidden ? "borrador" : "publicar");
  if (!["borrador", "aprobar", "retirar", "publicar"].includes(mode))
    throw httpError(400, "Acción de ficha no válida.");
  if (mode === "publicar" && form.hidden)
    throw httpError(400, "Marca la ficha como visible antes de publicar.");
  const rows = form.id ? await getRows(FIESTAS_TABLE_ID) : [];
  const existingRow = form.id ? rows.find((row) => numberValue(row.id) === form.id) : null;
  if (form.id && !existingRow) throw httpError(404, "Esa fiesta ya no está en Baserow.");
  const hash = aprobacion.contentHash(fiestaContent(form, body, existingRow));
  const legacyPublished = existingRow ? isPublished(rowByNorm(existingRow)) : false;
  let meta = existingRow ? aprobacion.metaFromRow(existingRow, "Consejo") : null;
  const now = new Date().toISOString();
  if (!meta) {
    meta = aprobacion.normalizeMeta({
      status: "pendiente",
      live: legacyPublished,
      publishedVersion: legacyPublished ? aprobacion.snapshotFromRow(existingRow) : null,
      history: legacyPublished ? [{
        at: now, by: "Sistema FIE.005", action: "version-publicada-heredada",
        details: "Se conserva la versión que ya estaba publicada",
      }] : [],
    });
  }
  if(!form.id&&(body?.instagram!==undefined||body?.tiktok!==undefined)){const instagram=aprobacion.cleanSocial(body.instagram);const tiktok=aprobacion.cleanSocial(body.tiktok);if((String(body.instagram||"").trim()&&!instagram)||(String(body.tiktok||"").trim()&&!tiktok))throw httpError(400,"Revisa los usuarios de Instagram y TikTok: letras, números, puntos, guiones o guiones bajos, con o sin @.");meta=aprobacion.normalizeMeta({...meta,social:{instagram,tiktok,confirmed:Boolean(instagram||tiktok),confirmedAt:instagram||tiktok?now:null}});meta=aprobacion.addHistory(meta,"redes-oficiales",instagram||tiktok?"Redes oficiales confirmadas al crear la ficha":"Sin redes oficiales al crear la ficha");} const changed = changedFieldNames(existingRow, form, body);
  const today = ciclo.todayMadrid();
  const existingCycle = existingRow ? ciclo.cycleForRow(existingRow, meta, {
    live: meta.publishedVersion ? meta.live : legacyPublished,
    approved: meta.status === "aprobada", today,
  }) : null;
  const formRealized = form.fechaFin < today;
  const archived = existingCycle?.archived && meta.cycle?.state === "archivada";
  if (archived && ["aprobar", "publicar"].includes(mode))
    throw httpError(409, "Esta fiesta está archivada. Reactívala antes de aprobarla o publicarla.");
  if (formRealized && ["aprobar", "publicar"].includes(mode))
    throw httpError(409, "Esa edición ya se realizó y está oculta. Actualiza las fechas y la información de la próxima edición antes de aprobarla.");
  const wasLive = Boolean(existingCycle?.publicVisible);
  const nextStartDate = formRealized && form.recurrente ? ciclo.addYears(form.fechaInicio, 1) : null;
  const duration = Math.max(0, ciclo.diffDays(form.fechaInicio, form.fechaFin) || 0);
  meta = { ...meta, cycle: ciclo.normalizeCycle({
    state: archived ? "archivada" : formRealized ? (form.recurrente ? "cola" : "archivada") : "activa",
    recurrente: form.recurrente,
    editionYear: form.year,
    startDate: form.fechaInicio,
    endDate: form.fechaFin,
    nextStartDate,
    nextEndDate: nextStartDate ? ciclo.addDays(nextStartDate, duration) : null,
    queueSince: formRealized && form.recurrente
      ? (meta.cycle?.queueSince || now) : null,
    completedAt: formRealized ? (meta.cycle?.completedAt || now) : null,
    archivedAt: archived || (formRealized && !form.recurrente)
      ? (meta.cycle?.archivedAt || now) : null,
  }) };
  if (formRealized) {
    meta = { ...meta, status: "pendiente", live: false };
    if (existingRow && meta.cycle.state === "cola" &&
        !meta.history.some((item) => item.action === "realizada-en-cola" &&
          item.details?.includes(form.fechaFin)))
      meta = aprobacion.addHistory(meta, "realizada-en-cola",
        `Edición finalizada el ${form.fechaFin}; oculta al público y en cola para ${nextStartDate}`, now);
  }

  if (mode === "publicar") {
    const legacyUnchanged = !aprobacion.metaFromRow(existingRow, "Consejo") && legacyPublished &&
      !existingCycle?.approvalExpired && changed.length === 0;
    if (legacyUnchanged) {
      meta = { ...meta, status: "aprobada", approvedAt: null,
        approvedBy: "Publicación anterior a FIE.005", approvedHash: hash };
    }
    if (meta.status !== "aprobada" || meta.approvedHash !== hash)
      throw httpError(403, "Revisa y aprueba la ficha antes de publicar. Si cambiaste información, vuelve a aprobarla.");
  }
  if (mode === "aprobar") {
    meta = { ...meta, status: "aprobada", approvedAt: now,
      approvedBy: aprobacion.RESPONSABLE, approvedHash: hash, revisionHash: hash };
    meta = aprobacion.addHistory(meta, "aprobada", changed.length ? "Campos: " + changed.join(", ") : "Sin cambios", now);
  } else if (mode === "retirar") {
    meta = { ...meta, status: "retirada", revisionHash: hash };
    meta = aprobacion.addHistory(meta, "aprobacion-retirada", changed.length ? "Campos: " + changed.join(", ") : "", now);
  } else if (mode === "borrador") {
    if (meta.status === "aprobada" && meta.approvedHash !== hash) {
      meta = { ...meta, status: "pendiente", revisionHash: hash };
      meta = aprobacion.addHistory(meta, "aprobacion-invalidada-por-modificacion",
        changed.length ? "Campos: " + changed.join(", ") : "", now);
    } else {
      meta = { ...meta, revisionHash: hash };
    }
    meta = aprobacion.addHistory(meta, existingRow ? "borrador-guardado" : "borrador-creado",
      changed.length ? "Campos: " + changed.join(", ") : "Sin cambios", now);
  } else if (mode === "publicar") {
    meta = { ...meta, revisionHash: hash };
  }

  if (mode === "borrador" && form.hidden && wasLive) {
    meta = { ...meta, live: false };
    meta = aprobacion.addHistory(meta, "retirada-de-publicacion", "La última versión deja de mostrarse", now);
  }
  const estadoPublicada = formRealized || archived ? false
    : mode === "publicar" ? true
    : form.hidden ? false : wasLive;

  const cartelFiles = body?.cartel ? [await uploadToBaserow(body.cartel, "imagen")] : undefined;
  const programaFiles = body?.programa ? [await uploadToBaserow(body.programa, "pdf")] : undefined;
  const galeriaUploads = Array.isArray(body?.galeria) ? body.galeria.slice(0, 8) : [];
  const galeriaFiles = galeriaUploads.length
    ? await Promise.all(galeriaUploads.map((foto) => uploadToBaserow(foto, "imagen")))
    : undefined;

  const payload = await buildFiestaPayload(form, {
    existingRow,
    cartelFiles,
    programaFiles,
    galeriaFiles,
    quitarCartel: Boolean(body?.quitarCartel),
    quitarPrograma: Boolean(body?.quitarPrograma),
    quitarGaleria: Boolean(body?.quitarGaleria),
    approvalMeta: meta,
    estadoPublicada,
  });
  let saved = existingRow
    ? await updateRow(FIESTAS_TABLE_ID, form.id, payload)
    : await createRow(FIESTAS_TABLE_ID, payload);

  if (mode === "aprobar") {
    const savedFiesta = normalizeFiesta(saved);
    const savedHash = aprobacion.contentHash(fiestaContent(cleanForm({
      ...savedFiesta, organizer: savedFiesta.organizer || "", hidden: form.hidden,
    }), {}, saved));
    if (savedHash !== meta.approvedHash) {
      meta = { ...meta, approvedHash: savedHash, revisionHash: savedHash };
      saved = await writeApprovalMeta(saved, meta);
    }
  }
  if (mode === "publicar") {
    meta = { ...meta, live: true, publishedAt: now, publishedBy: aprobacion.RESPONSABLE,
      cycle: { ...meta.cycle, state: "activa", queueSince: null, completedAt: null },
      publishedVersion: aprobacion.snapshotFromRow(saved) };
    meta = aprobacion.addHistory(meta, "publicada", changed.length ? "Campos: " + changed.join(", ") : "Sin cambios", now);
    saved = await writeApprovalMeta(saved, meta);
  }
  const avisoTrazabilidad = await syncSolicitudApproval(meta,
    mode === "publicar" ? "publicada" : mode === "aprobar" ? "aprobada"
      : mode === "retirar" ? "aprobacion-retirada" : "borrador-guardado");
  return { ok: true, fiesta: normalizeFiesta(saved), datos: options.skipRefresh ? null : await refreshAfterWrite(),
    ...(avisoTrazabilidad ? { avisoTrazabilidad } : {}) };
}

async function decidirCicloFiesta(body) {
  const id = numberValue(body?.id);
  const decision = String(body?.decision || "");
  if (!id || !["archivar", "reactivar"].includes(decision))
    throw httpError(400, "Decisión de ciclo no válida.");
  const row = (await getRows(FIESTAS_TABLE_ID)).find((item) => numberValue(item.id) === id);
  if (!row) throw httpError(404, "Fiesta no encontrada.");
  const fields = await getFields(FIESTAS_TABLE_ID);
  const fieldsMap = fieldByNorm(fields);
  const legacyPublished = isPublished(rowByNorm(row));
  let meta = aprobacion.metaFromRow(row, "Consejo") || aprobacion.normalizeMeta({
    live: legacyPublished,
    publishedVersion: legacyPublished ? aprobacion.snapshotFromRow(row) : null,
  });
  const current = normalizeFiesta(row);
  const now = new Date().toISOString();
  if (decision === "archivar") {
    meta = { ...meta, status: "retirada", live: false, cycle: ciclo.normalizeCycle({
      ...meta.cycle, state: "archivada", recurrente: current.recurrente,
      editionYear: current.year, startDate: current.fechaInicio, endDate: current.fechaFin,
      nextStartDate: current.nextStartDate, nextEndDate: current.nextEndDate,
      archivedAt: now,
    }) };
    meta = aprobacion.addHistory(meta, "archivada",
      "Oculta al público y fuera de la cola circular", now);
  } else {
    const realized = current.fechaFin && current.fechaFin < ciclo.todayMadrid();
    meta = { ...meta, status: "pendiente", live: false, cycle: ciclo.normalizeCycle({
      ...meta.cycle, state: realized && current.recurrente ? "cola" : "activa",
      recurrente: current.recurrente, editionYear: current.year,
      startDate: current.fechaInicio, endDate: current.fechaFin,
      nextStartDate: current.nextStartDate, nextEndDate: current.nextEndDate,
      queueSince: realized && current.recurrente ? now : null, archivedAt: null,
    }) };
    meta = aprobacion.addHistory(meta, "reactivada",
      realized ? "Vuelve a la cola; requiere revisión y aprobación" :
        "Vuelve como borrador; requiere aprobación antes de publicar", now);
  }
  const payload = {};
  const estadoField = findField(fieldsMap, ALIASES.estado);
  if (estadoField) setPayloadField(payload, estadoField,
    estadoField.type === "boolean" ? false : "Borrador",
    ["Borrador", "Oculta", "No publicada", "Pendiente", "No"]);
  const write = (aliases, value, choices = []) => {
    const field = findField(fieldsMap, aliases);
    if (field) setPayloadField(payload, field, value, choices);
  };
  write(aprobacion.FIELD_ALIASES.estado, decision === "archivar" ? "Retirada" : "Pendiente",
    [decision === "archivar" ? "Retirada" : "Pendiente"]);
  write(aprobacion.FIELD_ALIASES.historial, JSON.stringify(meta.history));
  write(aprobacion.FIELD_ALIASES.revisionPendiente, decision !== "archivar");
  const consejoField = findField(fieldsMap, ALIASES.consejo);
  if (consejoField) payload[consejoField.name] =
    aprobacion.packMeta(String(row[consejoField.name] || ""), meta);
  const saved = await updateRow(FIESTAS_TABLE_ID, id, payload);
  return { ok: true, fiesta: normalizeFiesta(saved), datos: await refreshAfterWrite() };
}

function solicitudMetaPayload(row, fieldsMap, meta) {
  const payload = {};
  const write = (aliases, value, choices = []) => {
    const field = findField(fieldsMap, aliases);
    if (field) setPayloadField(payload, field, value, choices);
  };
  const statusLabel = meta.status === "aprobada" ? "Aprobada"
    : meta.status === "retirada" ? "Retirada" : "Pendiente";
  write(aprobacion.FIELD_ALIASES.estado, statusLabel, [statusLabel]);
  write(aprobacion.FIELD_ALIASES.fechaHora, meta.approvedAt);
  write(aprobacion.FIELD_ALIASES.responsable, meta.approvedBy);
  write(aprobacion.FIELD_ALIASES.huella, meta.approvedHash);
  write(aprobacion.FIELD_ALIASES.historial, JSON.stringify(meta.history));
  write(aprobacion.FIELD_ALIASES.revisionPendiente, meta.status !== "aprobada");
  const notasField = findField(fieldsMap, ["notas internas"]);
  if (notasField) payload[notasField.name] = aprobacion.packMeta(String(row[notasField.name] || ""), meta);
  return payload;
}
async function revisarSolicitud(body) {
  const id = numberValue(body?.id);
  const decision = String(body?.decision || "");
  if (!id) throw httpError(400, "Falta la solicitud.");
  const [solicitudesFields, solicitudesRows, fiestasRows] = await Promise.all([
    getFields(SOLICITUDES_TABLE_ID),
    getRows(SOLICITUDES_TABLE_ID),
    getRows(FIESTAS_TABLE_ID),
  ]);
  const row = solicitudesRows.find((item) => numberValue(item.id) === id);
  if (!row) throw httpError(404, "Esa solicitud ya no está en Baserow.");
  const fieldsMap = fieldByNorm(solicitudesFields);
  const estadoField = findField(fieldsMap, ["estado", "estado de la solicitud", "revision", "aprobacion"]);
  const solicitud = normalizeSolicitud(row);
  if (["rechazar","aprobar"].includes(decision) && solicitud.status !== "pendiente")
    throw httpError(409,"Esta solicitud ya fue revisada.");

  if (decision === "pagada" || decision === "no-pagada") {
    if(!require("./_etapa").permiteCobro(solicitud))
      throw httpError(409,"Transferencias desactivadas o propuesta sin aprobar.");
    if(body.confirmacion!=="REGISTRO MANUAL") throw httpError(400,"Confirma el registro de la transferencia.");
    const paidField = findField(fieldsMap, ["pagada", "pagado", "pago"]);
    if(!paidField && fieldsMap.has("notas internas")){
      const notes=compat.unpack(row["Notas internas"]);
      await updateRow(SOLICITUDES_TABLE_ID,id,{"Notas internas":compat.pack(notes.text,{...notes.data,paid:decision==="pagada"})});
      return {ok:true,datos:await refreshAfterWrite()};
    }
    if (!paidField) throw httpError(400, "La tabla de solicitudes no tiene campo de pago.");
    const payload = {};
    const ok = paidField.type === "single_select"
      ? setPayloadField(payload, paidField, decision === "pagada" ? "Sí" : "No",
        decision === "pagada" ? ["Sí", "Pagada", "Pagado"] : ["No", "Pendiente"])
      : setPayloadField(payload, paidField, decision === "pagada");
    if (!ok) throw httpError(400, "No se pudo marcar el pago en Baserow.");
    await updateRow(SOLICITUDES_TABLE_ID, id, payload);
    return { ok: true, datos: await refreshAfterWrite() };
  }

  if (decision === "rechazar") {
    if (!estadoField || estadoField.type==="boolean") throw httpError(502, "Revisa el estado de solicitudes.");
    const payload = {};
    const ok = setPayloadField(payload, estadoField, "Rechazada", ["Rechazada", "Rechazado", "No aprobada"]);
    if (!ok) throw httpError(502, "En Baserow falta la opción «Rechazada» en las solicitudes.");
    let meta = aprobacion.metaFromRow(row, "Notas internas") || aprobacion.normalizeMeta({});
    meta = aprobacion.addHistory({ ...meta, status: "retirada" }, "solicitud-rechazada");
    Object.assign(payload, solicitudMetaPayload(row, fieldsMap, meta));
    await updateRow(SOLICITUDES_TABLE_ID, id, payload);
    return { ok: true, aviso: await notificar(solicitud,"rechazada"), datos: await refreshAfterWrite() };
  }

  if (decision !== "aprobar") throw httpError(400, "Acción de solicitud no válida.");
  if(row["Fiesta creada"]?.length)throw httpError(409,"Esta solicitud ya tiene una fiesta vinculada.");
  const form = cleanForm({
    name: solicitud.fiestaName,
    comunidad: solicitud.comunidad || "Toda España",
    provincia: solicitud.provincia || solicitud.comunidad,
    municipio: solicitud.municipio || solicitud.provincia,
    month: solicitud.month,
    day: solicitud.day || Number(body.day),
    dateLabel: solicitud.dateLabel || `${MESES[solicitud.month - 1]} de ${solicitud.year}`,
    tipo: solicitud.tipo,
    ambito: "Municipal",
    estadoFecha: "confirmada",
    description: solicitud.description,
    highlight: "Programa oficial enlazado en esta ficha.",
    tip: "Confirma horarios en el programa oficial del organizador.",
    sourceUrl: solicitud.website,
    organizer: solicitud.organizerName,
    featured: require("./_etapa").transferencias && norm(solicitud.plan) !== "basica",
    hidden: true,
    year: solicitud.year,
  });
  const existingRow = fiestasRows.find((fiestaRow) => {
    const fiesta = normalizeFiesta(fiestaRow);
    return norm(fiesta.name) === norm(form.name) && norm(fiesta.municipio) === norm(form.municipio) && norm(fiesta.provincia) === norm(form.provincia);
  }) || null;
  if (existingRow) throw httpError(409,"Ya existe una fiesta con ese nombre y lugar. Revisa la ficha existente para evitar sobrescribirla.");
  const estadoPayload = {};
  if (estadoField?.type==="boolean" || !setPayloadField(estadoPayload, estadoField, "Aprobada", ["Aprobada", "Aprobado", "Publicada", "Aceptada"]))
    throw httpError(409,"Falta el estado de aprobación en Baserow.");
  const solicitudMap = rowByNorm(row);
  const cartelFiles = filesValue(getFieldValue(solicitudMap, ALIASES.cartel))
    .filter((file) => file.name).map((file) => ({ name: file.name }));
  const programaFiles = filesValue(getFieldValue(solicitudMap, ALIASES.programa))
    .filter((file) => file.name).map((file) => ({ name: file.name }));
  const now = new Date().toISOString();
  let fiestaMeta = aprobacion.normalizeMeta({ status: "pendiente", solicitudId: id, cycle: {
    state: form.fechaFin < ciclo.todayMadrid() ? "cola" : "activa",
    recurrente: form.recurrente, editionYear: form.year,
    startDate: form.fechaInicio, endDate: form.fechaFin,
  } });
  fiestaMeta = aprobacion.addHistory(fiestaMeta,
    "solicitud-aprobada-pendiente-aprobacion-interna",
    "Solicitud externa " + id + " aprobada; falta aprobar la ficha antes de publicar", now);
  const payload = await buildFiestaPayload(form, {
    existingRow,
    cartelFiles: cartelFiles.length ? cartelFiles : undefined,
    programaFiles: programaFiles.length ? programaFiles : undefined,
    approvalMeta: fiestaMeta,
    estadoPublicada: false,
  });
  const saved = await createRow(FIESTAS_TABLE_ID, payload);
  try {
    if(fieldsMap.get("fiesta creada")?.type==="link_row"){
      estadoPayload["Fiesta creada"]=[saved.id];
    }
    let solicitudMeta = aprobacion.metaFromRow(row, "Notas internas") || aprobacion.normalizeMeta({});
    solicitudMeta = aprobacion.addHistory({ ...solicitudMeta, status: "pendiente" },
      "solicitud-aprobada-pendiente-aprobacion-interna",
      "Ficha creada como borrador pendiente de aprobación interna", now);
    Object.assign(estadoPayload, solicitudMetaPayload(row, fieldsMap, solicitudMeta));
    await updateRow(SOLICITUDES_TABLE_ID, id, estadoPayload);
  } catch {
    throw httpError(502,"Ficha creada como borrador pendiente. No se pudo marcar la solicitud como aprobada. Revisa Baserow antes de repetir.");
  }
  return { ok:true, aviso:await notificar(solicitud,"aprobada"), fiesta:normalizeFiesta(saved), datos:await refreshAfterWrite() };
}

async function guardarRedes(body){const id=Number(body&&body.id);if(!Number.isSafeInteger(id)||id<1)throw httpError(400,"Fiesta no válida.");const instagram=aprobacion.cleanSocial(body.instagram),tiktok=aprobacion.cleanSocial(body.tiktok);if((String(body.instagram||'').trim()&&!instagram)||(String(body.tiktok||'').trim()&&!tiktok))throw httpError(400,"Revisa los usuarios.");const rows=await getRows(FIESTAS_TABLE_ID);const row=rows.find(r=>Number(r.id)===id);if(!row)throw httpError(404,"Fiesta no encontrada.");const normRow=rowByNorm(row);let meta=aprobacion.metaFromRow(row,"Consejo")||aprobacion.normalizeMeta({status:isPublished(normRow)?"aprobada":"pendiente",live:isPublished(normRow),publishedVersion:isPublished(normRow)?aprobacion.snapshotFromRow(row):null});meta={...meta,social:{instagram,tiktok,confirmed:Boolean(instagram||tiktok),confirmedAt:new Date().toISOString()}};meta=aprobacion.addHistory(meta,"redes-oficiales","Instagram: "+(instagram?"@"+instagram:"—")+" · TikTok: "+(tiktok?"@"+tiktok:"—"));const saved=await writeApprovalMeta(row,meta);return{ok:true,fiesta:normalizeFiesta(saved)};}async function aprobarPublicadas(body){const limite=Math.min(25,Math.max(1,Number(body&&body.limite)||20));const rows=await getRows(FIESTAS_TABLE_ID);const pend=rows.filter(r=>{const f=normalizeFiesta(r);return !f.hidden&&f.approvalStatus!=="aprobada"});let aprobadas=0;const errores=[];for(const row of pend.slice(0,limite)){try{let meta=aprobacion.metaFromRow(row,"Consejo")||aprobacion.normalizeMeta({});meta={...meta,status:"aprobada",approvedAt:new Date().toISOString(),approvedBy:aprobacion.RESPONSABLE,revisionHash:null,live:true,publishedVersion:aprobacion.snapshotFromRow(row)};meta.approvedHash=aprobacion.contentHash(meta.publishedVersion);meta=aprobacion.addHistory(meta,"aprobada","Ficha ya publicada aprobada en bloque sin cambiar contenido ni visibilidad");await writeApprovalMeta(row,meta);aprobadas++;}catch(e){errores.push({id:row.id,error:String(e&&e.message||e)})}}return{ok:true,aprobadas,restantes:Math.max(0,pend.length-aprobadas),errores};} async function guardarRedes(body){const id=Number(body&&body.id);if(!Number.isSafeInteger(id)||id<1)throw httpError(400,"Fiesta no válida.");const instagram=aprobacion.cleanSocial(body.instagram),tiktok=aprobacion.cleanSocial(body.tiktok);if((String(body.instagram||'').trim()&&!instagram)||(String(body.tiktok||'').trim()&&!tiktok))throw httpError(400,"Revisa los usuarios: solo letras, números, punto, guión y guión bajo.");const rows=await getRows(FIESTAS_TABLE_ID);const row=rows.find((r)=>Number(r.id)===id);if(!row)throw httpError(404,"Fiesta no encontrada.");const normRow=rowByNorm(row);let meta=aprobacion.metaFromRow(row,"Consejo")||aprobacion.normalizeMeta({status:isPublished(normRow)?"aprobada":"pendiente",live:isPublished(normRow),publishedVersion:isPublished(normRow)?aprobacion.snapshotFromRow(row):null});meta={...meta,social:{instagram,tiktok,confirmed:Boolean(instagram||tiktok),confirmedAt:new Date().toISOString()}};meta=aprobacion.addHistory(meta,"redes-oficiales","Instagram: "+(instagram?"@"+instagram:"—")+" · TikTok: "+(tiktok?"@"+tiktok:"—"));const saved=await writeApprovalMeta(row,meta);return{ok:true,fiesta:normalizeFiesta(saved)};} async function guardarRedes(body){const id=Number(body&&body.id);if(!Number.isSafeInteger(id)||id<1)throw httpError(400,"Fiesta no válida.");const instagram=aprobacion.cleanSocial(body.instagram),tiktok=aprobacion.cleanSocial(body.tiktok);if((String(body.instagram||'').trim()&&!instagram)||(String(body.tiktok||'').trim()&&!tiktok))throw httpError(400,"Revisa los usuarios.");const rows=await getRows(FIESTAS_TABLE_ID);const row=rows.find(r=>Number(r.id)===id);if(!row)throw httpError(404,"Fiesta no encontrada.");const normRow=rowByNorm(row);let meta=aprobacion.metaFromRow(row,"Consejo")||aprobacion.normalizeMeta({status:isPublished(normRow)?"aprobada":"pendiente",live:isPublished(normRow),publishedVersion:isPublished(normRow)?aprobacion.snapshotFromRow(row):null});meta={...meta,social:{instagram,tiktok,confirmed:Boolean(instagram||tiktok),confirmedAt:new Date().toISOString()}};meta=aprobacion.addHistory(meta,"redes-oficiales","Instagram: "+(instagram?"@"+instagram:"—")+" · TikTok: "+(tiktok?"@"+tiktok:"—"));const saved=await writeApprovalMeta(row,meta);return{ok:true,fiesta:normalizeFiesta(saved)};}async function aprobarPublicadas(body){const limite=Math.min(25,Math.max(1,Number(body?.limite)||20));const [fields,rows]=await Promise.all([getFields(FIESTAS_TABLE_ID),getRows(FIESTAS_TABLE_ID)]);const fieldsMap=fieldByNorm(fields);const candidatas=rows.map(row=>({row,fiesta:normalizeFiesta(row)})).filter(({fiesta})=>fiesta.name&&!fiesta.hidden&&fiesta.approvalStatus!=="aprobada");const tanda=candidatas.slice(0,limite);let aprobadas=0;const errores=[];for(const {row,fiesta} of tanda){try{const now=new Date().toISOString();let hash;try{hash=aprobacion.contentHash(fiestaContent(cleanForm({...fiesta,organizer:fiesta.organizer||"",hidden:false},{preserveTerritory:true}),{},row));}catch{hash=aprobacion.contentHash(aprobacion.snapshotFromRow(row));}let meta=aprobacion.metaFromRow(row,"Consejo")||aprobacion.normalizeMeta({});meta={...meta,status:"aprobada",approvedAt:now,approvedBy:aprobacion.RESPONSABLE,approvedHash:hash,revisionHash:hash,live:true,publishedAt:meta.publishedAt||now,publishedBy:meta.publishedBy||aprobacion.RESPONSABLE,publishedVersion:meta.publishedVersion||aprobacion.snapshotFromRow(row)};meta=aprobacion.addHistory(meta,"aprobada","Ficha ya publicada aprobada en bloque sin cambiar contenido ni visibilidad",now);const payload={};const write=(aliases,value,choices=[])=>{const field=findField(fieldsMap,aliases);if(field)setPayloadField(payload,field,value,choices);};write(aprobacion.FIELD_ALIASES.estado,"Aprobada",["Aprobada"]);write(aprobacion.FIELD_ALIASES.fechaHora,meta.approvedAt);write(aprobacion.FIELD_ALIASES.responsable,meta.approvedBy);write(aprobacion.FIELD_ALIASES.huella,meta.approvedHash);write(aprobacion.FIELD_ALIASES.versionPublicada,JSON.stringify(meta.publishedVersion));write(aprobacion.FIELD_ALIASES.historial,JSON.stringify(meta.history));write(aprobacion.FIELD_ALIASES.revisionPendiente,false);const consejoField=findField(fieldsMap,ALIASES.consejo);if(consejoField)payload[consejoField.name]=aprobacion.packMeta(String(row[consejoField.name]||""),meta);await updateRow(FIESTAS_TABLE_ID,row.id,payload);aprobadas++;}catch(e){errores.push({id:row.id,nombre:fiesta.name,error:e.message});}}return {ok:true,aprobadas,restantes:Math.max(0,candidatas.length-aprobadas),errores};} module.exports = async function handler(req, res) {
  try{const action = String(req.query?.action || "");
    // La app llama desde el dispositivo para mantener la cuota por visitante.
    if(action==="solicitar" && ["OPTIONS","POST"].includes(req.method) &&
      /^https:\/\/[a-z0-9.-]+\.base44\.(app|com)$/i.test(req.headers?.origin||"")){
      res.setHeader("Access-Control-Allow-Origin",req.headers.origin);
      res.setHeader("Vary","Origin");
      res.setHeader("Access-Control-Allow-Methods","POST");
      res.setHeader("Access-Control-Allow-Headers","Content-Type, X-Panel-Fiestas");
      if(req.method==="OPTIONS"){res.status(204);return res.end();}
    }
    if (req.method === "GET" && action === "estado") {
      return send(res, 200, { configured: configured(), authenticated: authenticated(req) });
    }
    if (!configured()) {
      return send(res, 503, {
        configured: false,
        error: env.preview ? "Vista previa sin tablas de ensayo. No se han guardado datos." : "El panel web aún no está activado: faltan BASEROW_PANEL_TOKEN y PANEL_PASSWORD en Vercel.",
      });
    }
    if (req.method === "POST" && action === "solicitar") {
      try { return await solicitar(req,res); }
      catch (err) {
        if (err.status < 500) throw err;
        return send(res,503,{error:"No se pudo registrar la solicitud. Contacta con cuandoeslafiestade@gmail.com."});
      }
    }
    if (req.method === "POST" && action === "login") {
      const body = await readBody(req);
      if (!passwordOk(body?.password)) {
        await new Promise((resolve) => setTimeout(resolve, 700));
        return send(res, 401, { error: "Clave incorrecta." });
      }
      return send(res, 200, { ok: true, authenticated: true }, { "Set-Cookie": makeCookie() });
    }
    if (req.method === "POST" && action === "logout") {
      return send(res, 200, { ok: true, authenticated: false }, { "Set-Cookie": clearCookie() });
    }
    if (!authenticated(req)) {
      return send(res, 401, { error: "Inicia sesión en tu panel privado." });
    }
    if (env.preview && req.method === "GET" && action === "diagnostico") {
      return send(res, 200, await require("./_ensayo").diagnose(env));
    }
    if (req.method === "GET" && action === "pagina-solicitudes")
      return send(res,200,await requestPage(Number(req.query.page)));
    if (req.method === "GET" && action === "datos") {
      return send(res, 200, await loadDatos());
    }
    if (req.method === "POST") {
      if (req.headers?.["x-panel-fiestas"] !== "1") {
        return send(res, 403, { error: "Petición no válida." });
      }
      const body = await readBody(req);
      if (action === "importar-solicitudes") return send(res,200,await importRequests(body));
      if (action === "reenviar-aviso") {
        const row = (await getRows(SOLICITUDES_TABLE_ID)).find(item=>item.id===body.id);
        if (!row) throw httpError(404,"Solicitud no encontrada.");
        const solicitud = normalizeSolicitud(row);
        const aviso = await notificar(solicitud, solicitud.status==="pendiente"?"recibida":solicitud.status);
        if (!aviso) throw httpError(502,"Comprueba la configuración de Gmail y la dirección de contacto.");
        return send(res,200,{ok:true});
      }
      if (action === "aprobar-ficha") return send(res, 200, await guardarFiesta(body, req, "aprobar")); if (action === "aprobar-publicadas") return send(res, 200, await aprobarPublicadas(body));
      if (action === "retirar-aprobacion") return send(res, 200, await guardarFiesta(body, req, "retirar"));
      if (action === "guardar-fiesta") return send(res, 200, await guardarFiesta(body,req));
      if (action === "duplicar-fiesta") {
        const id = Number(body?.id);
        if (!Number.isSafeInteger(id) || id < 1) throw httpError(400, "Fiesta no válida.");
        const row = (await getRows(FIESTAS_TABLE_ID)).find(item => Number(item.id) === id);
        if (!row) throw httpError(404, "Fiesta no encontrada.");
        const fields = await getFields(FIESTAS_TABLE_ID);
        const map = fieldByNorm(fields);
        const payload = {};
        const approvalFieldNames = new Set(Object.values(aprobacion.FIELD_ALIASES).flat().map(norm));
        for (const field of fields) {
          if (READ_ONLY_TYPES.has(field.type) || row[field.name] == null || norm(field.name)==="solicitudes de publicacion" || approvalFieldNames.has(norm(field.name))) continue;
          const value = row[field.name];
          if (field.type === "link_row") payload[field.name] = value.map(item => item.id);
          else if (field.type === "file") payload[field.name] = value.map(item => ({name:item.name}));
          else if (field.type === "single_select") payload[field.name] = value.id;
          else if (field.type === "multiple_select") payload[field.name] = value.map(item => item.id);
          else if (["text","long_text","url","email","number","boolean","date","phone_number","rating"].includes(field.type)) payload[field.name] = value;
        }
        const name = findField(map, ALIASES.nombre);
        const state = findField(map, ALIASES.estado);
        const slug = findField(map, ALIASES.slug);
        if (!name || !state) throw httpError(409, "Faltan campos necesarios.");
        payload[name.name] = textValue(row[name.name]) + " (copia)";
        if (!setPayloadField(payload,state,state.type === "boolean" ? false : "Borrador",["Borrador","Oculta","No publicada","Pendiente","No"])) throw httpError(409,"No existe estado de borrador.");
        if (slug) payload[slug.name] = slugify(payload[name.name]) + "-" + crypto.randomBytes(5).toString("hex");
        const original = normalizeFiesta(row);
        let duplicateMeta = aprobacion.normalizeMeta({ status: "pendiente", cycle: {
          state: original.realized ? (original.recurrente ? "cola" : "archivada") : "activa",
          recurrente: original.recurrente, editionYear: original.year,
          startDate: original.fechaInicio, endDate: original.fechaFin,
          nextStartDate: original.nextStartDate, nextEndDate: original.nextEndDate,
          queueSince: original.inQueue ? new Date().toISOString() : null,
        } });
        duplicateMeta = aprobacion.addHistory(duplicateMeta, "duplicada-como-borrador",
          "Copia de la ficha " + id + "; requiere aprobación interna antes de publicar");
        const consejoField = findField(map, ALIASES.consejo);
        if (consejoField) payload[consejoField.name] = aprobacion.packMeta(
          String(payload[consejoField.name] || row[consejoField.name] || ""), duplicateMeta);
        const saved = await createRow(FIESTAS_TABLE_ID,payload);
        return send(res,200,{ok:true,fiesta:normalizeFiesta(saved),datos:await refreshAfterWrite()});
      }
      if (action === "eliminar-fiesta" || action === "eliminar-solicitud") {
        const id = Number(body?.id);
        if (!Number.isSafeInteger(id) || id < 1 || body?.confirmacion !== "ELIMINAR")
          throw httpError(400, "Confirma expresamente la eliminación.");
        const table = action === "eliminar-fiesta" ? FIESTAS_TABLE_ID : SOLICITUDES_TABLE_ID;
        await baserow(`/api/database/rows/table/${table}/${id}/`, { method: "DELETE" });
        return send(res, 200, { ok: true, datos: await loadDatos() });
      }
      if(action==="aprobar-publicadas")return send(res,200,await aprobarPublicadas(body));if (action === "guardar-redes") return send(res, 200, await guardarRedes(body)); if (action === "ciclo-fiesta") return send(res, 200, await decidirCicloFiesta(body));
      if (action === "revisar-solicitud") return send(res, 200, await revisarSolicitud(body));
    }
    return send(res, 404, { error: "Acción del panel no encontrada." });
  } catch (error) {
    const status = Number(error?.status) || 500;
    return send(res, status, {
      error: error instanceof Error ? error.message : "No se pudo completar la acción del panel.",
    });
  }
};

const _panelHandlerBase=module.exports;
async function guardarAyuntamientoPriv(id,a){
if(!Number.isSafeInteger(id)||id<1)throw httpError(400,'Fiesta no válida.');
const correo=aprobacion.cleanPriv(a&&a.correo,160),telefono=aprobacion.cleanPriv(a&&a.telefono,60);let web=aprobacion.cleanPriv(a&&a.web,300);
if(correo&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo))throw httpError(400,'Correo del ayuntamiento no válido.');
if(web&&!/^https?:\/\//i.test(web))web='https://'+web;
if(web&&!URL.canParse(web))throw httpError(400,'Web del ayuntamiento no válida.');
const row=(await getRows(FIESTAS_TABLE_ID)).find(r=>Number(r.id)===id);
if(!row)throw httpError(404,'Fiesta no encontrada.');
const legacy=isPublished(rowByNorm(row));
let meta=aprobacion.metaFromRow(row,'Consejo')||aprobacion.normalizeMeta({status:legacy?'aprobada':'pendiente',live:legacy,publishedVersion:legacy?aprobacion.snapshotFromRow(row):null});
meta={...meta,ayuntamiento:{correo,telefono,web}};
const saved=await writeApprovalMeta(row,meta);
return {...normalizeFiesta(saved),ayuntamiento:meta.ayuntamiento};
}
module.exports=async(req,res)=>{
try{
const action=String(req.query?.action||'');
if(req.method==='GET'&&action==='datos'&&authenticated(req)){
const rows=await getRows(FIESTAS_TABLE_ID);
const map=new Map(rows.map(r=>[Number(r.id),aprobacion.ayuntamientoDe(r)]));
const end=res.end.bind(res);
res.end=(chunk)=>{try{const d=JSON.parse(String(chunk));if(d&&Array.isArray(d.fiestas))d.fiestas.forEach(f=>{f.ayuntamiento=map.get(Number(f.id))||{correo:'',telefono:'',web:''};});return end(JSON.stringify(d));}catch{return end(chunk);}};
return _panelHandlerBase(req,res);
}
if(req.method==='POST'&&action==='guardar-ayuntamiento'){
if(!authenticated(req))return send(res,401,{error:'Inicia sesión en tu panel privado.'});
if(req.headers?.['x-panel-fiestas']!=='1')return send(res,403,{error:'Petición no válida.'});
const body=await readBody(req);
const fiesta=await guardarAyuntamientoPriv(Number(body.id),body.ayuntamiento||body);
return send(res,200,{ok:true,fiesta,ayuntamiento:fiesta.ayuntamiento});
}
if(req.method==='POST'&&['guardar-fiesta','aprobar-ficha','retirar-aprobacion'].includes(action)&&authenticated(req)&&req.headers?.['x-panel-fiestas']==='1'){
const body=await readBody(req);req.body=body;
const fid=Number(body?.form?.id||body?.id);
if(body?.ayuntamiento&&fid)await guardarAyuntamientoPriv(fid,body.ayuntamiento);
else if(body?.ayuntamiento){
const end=res.end.bind(res);let done=false;
res.end=(chunk)=>{if(done)return end(chunk);done=true;(async()=>{try{const d=JSON.parse(String(chunk));const id=Number(d?.fiesta?.id);if(id)await guardarAyuntamientoPriv(id,body.ayuntamiento);}catch{}return end(chunk);})();};
}
return _panelHandlerBase(req,res);
}
}catch(e){return send(res,Number(e?.status)||500,{error:e instanceof Error?e.message:'No se pudo guardar el ayuntamiento.'});}
return _panelHandlerBase(req,res);
};




const _panelHandlerCred=module.exports;
async function guardarMetaParche(id,parche){if(!Number.isSafeInteger(id)||id<1)throw httpError(400,'Fiesta no válida.');const row=(await getRows(FIESTAS_TABLE_ID)).find(r=>Number(r.id)===id);if(!row)throw httpError(404,'Fiesta no encontrada.');const legacy=isPublished(rowByNorm(row));let meta=aprobacion.metaFromRow(row,'Consejo')||aprobacion.normalizeMeta({status:legacy?'aprobada':'pendiente'});meta=aprobacion.normalizeMeta({...meta,...parche});const saved=await writeApprovalMeta(row,meta);return{fiesta:normalizeFiesta(saved),meta};}
module.exports=async(req,res)=>{try{const action=String(req.query?.action||'');
if(req.method==='GET'&&action==='datos'&&authenticated(req)){const rows=await getRows(FIESTAS_TABLE_ID);const map=new Map(rows.map(r=>[Number(r.id),aprobacion.creditosDe(r)]));const end=res.end.bind(res);res.end=(chunk)=>{try{const d=JSON.parse(String(chunk));if(d&&Array.isArray(d.fiestas))d.fiestas.forEach(f=>{f.fotosCreditos=map.get(Number(f.id))||[];});return end(JSON.stringify(d));}catch(e){return end(chunk);}};return _panelHandlerCred(req,res);}
if(req.method==='POST'&&(action==='guardar-creditos'||action==='guardar-redes-pendientes')){if(!authenticated(req))return send(res,401,{error:'Inicia sesión en tu panel privado.'});if(req.headers?.['x-panel-fiestas']!=='1')return send(res,403,{error:'Petición no válida.'});const body=await readBody(req);let parche;
if(action==='guardar-creditos')parche={fotosCreditos:Array.isArray(body.fotosCreditos)?body.fotosCreditos.slice(0,8).map(x=>String(x||'').slice(0,300)):[]};
else parche={social:{instagram:aprobacion.cleanSocial(body.instagram),tiktok:aprobacion.cleanSocial(body.tiktok),confirmed:false,confirmedAt:null}};
const r=await guardarMetaParche(Number(body.id),parche);return send(res,200,{ok:true,fiesta:r.fiesta,fotosCreditos:r.meta.fotosCreditos||[],social:r.meta.social||null});}
return _panelHandlerCred(req,res);}catch(e){return send(res,Number(e?.status)||500,{error:e instanceof Error?e.message:'No se pudo guardar.'});}};


const _panelHandlerFoto=module.exports;
async function adjuntarFotoUrl(body){const id=Number(body.id);if(!Number.isSafeInteger(id)||id<1)throw httpError(400,'Fiesta no válida.');let u;try{u=new URL(String(body.url||''));}catch(e){throw httpError(400,'URL no válida.');}const destino=body.destino==='cartel'?'cartel':'galeria';const credito=String(body.credito||'').slice(0,300);if(!credito)throw httpError(400,'Falta el crédito/fuente.');
const wiki=['upload.wikimedia.org','commons.wikimedia.org'].includes(u.hostname);let oficial=false;try{oficial=destino==='cartel'&&body.fuenteOficial&&new URL(String(body.fuenteOficial)).hostname===u.hostname;}catch(e){}
if(u.protocol!=='https:'||(!wiki&&!oficial))throw httpError(403,'Origen no permitido: solo Wikimedia Commons o web oficial verificada para cartel.');
const row=(await getRows(FIESTAS_TABLE_ID)).find(r=>Number(r.id)===id);if(!row)throw httpError(404,'Fiesta no encontrada.');const norm=rowByNorm(row);const actuales=destino==='galeria'?filesValue(getFieldValue(rowByNorm(row),ALIASES.galeria)):[];if(destino==='galeria'&&actuales.length>=5)throw httpError(400,'La galería ya tiene 5 fotos.');
const resp=await fetch(u,{headers:{'User-Agent':'CuandoEsLaFiesta/1.0'}});if(!resp.ok)throw httpError(400,'No se pudo descargar la foto ('+resp.status+').');const mime=String(resp.headers.get('content-type')||'').split(';')[0];if(!['image/jpeg','image/png','image/webp'].includes(mime))throw httpError(400,'La URL no es una imagen JPEG/PNG/WebP.');const buf=Buffer.from(await resp.arrayBuffer());if(buf.length<1000||buf.length>2200000)throw httpError(400,'Tamaño de foto no válido: '+buf.length);
const nombre=(String(body.nombre||'foto').replace(/[^a-zA-Z0-9_-]+/g,'-').slice(0,60)||'foto')+(mime==='image/png'?'.png':mime==='image/webp'?'.webp':'.jpg');const subido=await uploadToBaserow({name:nombre,mimeType:mime,dataBase64:buf.toString('base64')},'imagen');
const fields=await getFields(FIESTAS_TABLE_ID);const campo=findField(fieldByNorm(fields),ALIASES[destino==='cartel'?'cartel':'galeria']);if(!campo)throw httpError(500,'No existe el campo de foto.');const valor=destino==='cartel'?[subido.name]:[...actuales,subido.name];let saved=await updateRow(FIESTAS_TABLE_ID,id,{[campo.name]:valor});
if(destino==='galeria'){const creditos=[...aprobacion.creditosDe(saved)];while(creditos.length<actuales.length)creditos.push('');creditos[actuales.length]=credito;const r=await guardarMetaParche(id,{fotosCreditos:creditos.slice(0,5)});return{fiesta:r.fiesta,fotosCreditos:r.meta.fotosCreditos||[],destino};}
const r=await guardarMetaParche(id,{cartelCredito:credito});return{fiesta:normalizeFiesta(saved),destino,credito};}
module.exports=async(req,res)=>{try{const action=String(req.query?.action||'');if(req.method==='POST'&&action==='adjuntar-foto-url'){if(!authenticated(req))return send(res,401,{error:'Inicia sesión en tu panel privado.'});if(req.headers?.['x-panel-fiestas']!=='1')return send(res,403,{error:'Petición no válida.'});const body=await readBody(req);const r=await adjuntarFotoUrl(body);return send(res,200,{ok:true,...r});}return _panelHandlerFoto(req,res);}catch(e){return send(res,Number(e?.status)||500,{error:e instanceof Error?e.message:'No se pudo adjuntar la foto.'});}};

async function adjuntarFotoUrl(body){const id=Number(body.id);if(!Number.isSafeInteger(id)||id<1)throw httpError(400,'Fiesta no válida.');let u;try{u=new URL(String(body.url||''));}catch(e){throw httpError(400,'URL no válida.');}const destino=body.destino==='cartel'?'cartel':'galeria';const credito=String(body.credito||'').trim().slice(0,300);if(!credito)throw httpError(400,'Falta el crédito/fuente de la foto.');const wiki=['upload.wikimedia.org','commons.wikimedia.org'].includes(u.hostname);let oficial=false;try{oficial=destino==='cartel'&&new URL(String(body.fuenteOficial||'')).hostname===u.hostname;}catch(e){}if(u.protocol!=='https:'||(!wiki&&!oficial))throw httpError(403,'Origen no permitido.');const row=(await getRows(FIESTAS_TABLE_ID)).find(r=>Number(r.id)===id);if(!row)throw httpError(404,'Fiesta no encontrada.');const resp=await fetch(u,{headers:{'User-Agent':'CuandoEsLaFiesta/1.0'}});if(!resp.ok)throw httpError(400,'No se pudo descargar la foto.');const mime=(resp.headers.get('content-type')||'').split(';')[0].trim();if(!['image/jpeg','image/png','image/webp'].includes(mime))throw httpError(400,'La URL no es una imagen válida.');const buf=Buffer.from(await resp.arrayBuffer());if(buf.length<1000||buf.length>2200000)throw httpError(400,'Tamaño de foto no válido.');const nombre=(String(body.nombre||'foto').replace(/[^a-zA-Z0-9_-]+/g,'-').slice(0,60)||'foto')+(mime==='image/png'?'.png':mime==='image/webp'?'.webp':'.jpg');const subido=await uploadToBaserow({name:nombre,mimeType:mime,dataBase64:buf.toString('base64')},'imagen');const fields=await getFields(FIESTAS_TABLE_ID);const campo=findField(fieldByNorm(fields),ALIASES[destino]);if(!campo)throw httpError(500,'Campo de imagen no encontrado.');const actuales=filesValue(getFieldValue(row,campo));if(destino==='galeria'&&actuales.length>=5)throw httpError(400,'La galería ya tiene 5 fotos.');const valor=destino==='galeria'?[...actuales.map(x=>({name:x.name||x})),{name:subido.name}]:[{name:subido.name}];const saved=await updateRow(FIESTAS_TABLE_ID,id,{[campo.name]:valor});const check=(await getRows(FIESTAS_TABLE_ID)).find(r=>Number(r.id)===id);const guardadas=filesValue(getFieldValue(check,campo));if(!guardadas.some(x=>(x.name||x)===subido.name))throw httpError(500,'La foto no quedó guardada en Baserow.');if(destino==='galeria'){const creditos=[...aprobacion.creditosDe(check)];while(creditos.length<actuales.length)creditos.push('');creditos[actuales.length]=credito;const r=await guardarMetaParche(id,{fotosCreditos:creditos.slice(0,5)});return{fiesta:r.fiesta,destino,fotos:guardadas.length};}return{fiesta:normalizeFiesta(check),destino,fotos:guardadas.length};}

async function adjuntarFotoUrl(body){const id=Number(body.id);if(!Number.isSafeInteger(id)||id<1)throw httpError(400,'Fiesta no válida.');let u;try{u=new URL(String(body.url||''));}catch(e){throw httpError(400,'URL no válida.');}const destino=body.destino==='cartel'?'cartel':'galeria';const credito=String(body.credito||'').trim().slice(0,300);if(!credito)throw httpError(400,'Falta el crédito/fuente de la foto.');const wiki=['upload.wikimedia.org','commons.wikimedia.org'].includes(u.hostname);let oficial=false;try{oficial=destino==='cartel'&&new URL(String(body.fuenteOficial||'')).hostname===u.hostname;}catch(e){}if(u.protocol!=='https:'||(!wiki&&!oficial))throw httpError(403,'Origen no permitido.');const row=(await getRows(FIESTAS_TABLE_ID)).find(r=>Number(r.id)===id);if(!row)throw httpError(404,'Fiesta no encontrada.');const resp=await fetch(u,{headers:{'User-Agent':'CuandoEsLaFiesta/1.0'}});if(!resp.ok)throw httpError(400,'No se pudo descargar la foto.');const mime=(resp.headers.get('content-type')||'').split(';')[0].trim();if(!['image/jpeg','image/png','image/webp'].includes(mime))throw httpError(400,'La URL no es una imagen válida.');const buf=Buffer.from(await resp.arrayBuffer());if(buf.length<1000||buf.length>2200000)throw httpError(400,'Tamaño de foto no válido.');const nombre=(String(body.nombre||'foto').replace(/[^a-zA-Z0-9_-]+/g,'-').slice(0,60)||'foto')+(mime==='image/png'?'.png':mime==='image/webp'?'.webp':'.jpg');const subido=await uploadToBaserow({name:nombre,mimeType:mime,dataBase64:buf.toString('base64')},'imagen');const fields=await getFields(FIESTAS_TABLE_ID);const campo=findField(fieldByNorm(fields),ALIASES[destino]);if(!campo)throw httpError(500,'Campo de imagen no encontrado.');const actuales=filesValue(getFieldValue(rowByNorm(row),ALIASES[destino]));if(destino==='galeria'&&actuales.length>=5)throw httpError(400,'La galería ya tiene 5 fotos.');const valor=destino==='galeria'?[...actuales.map(x=>({name:x.name||x})),{name:subido.name}]:[{name:subido.name}];await updateRow(FIESTAS_TABLE_ID,id,{[campo.name]:valor});const check=(await getRows(FIESTAS_TABLE_ID)).find(r=>Number(r.id)===id);const guardadas=filesValue(getFieldValue(rowByNorm(check),ALIASES[destino]));if(!guardadas.some(x=>(x.name||x)===subido.name))throw httpError(500,'La foto no quedó guardada en Baserow.');if(destino==='galeria'){const creditos=[...aprobacion.creditosDe(check)];while(creditos.length<actuales.length)creditos.push('');creditos[actuales.length]=credito;const r=await guardarMetaParche(id,{fotosCreditos:creditos.slice(0,5)});return{fiesta:r.fiesta,destino,fotos:guardadas.length};}return{fiesta:normalizeFiesta(check),destino,fotos:guardadas.length};}
