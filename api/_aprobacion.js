// FIE.005 · Aprobación interna permanente.
//
// La fuente preferente son los campos específicos de Baserow descritos en
// FIE.005.md. Mientras una tabla de ensayo/producción no los tenga, el mismo
// registro se conserva en una línea JSON [FIE.005] dentro de Consejo (Fiestas)
// o Notas internas (Solicitudes). Nunca se expone esa línea al lector.
const crypto = require("crypto");
const { norm } = require("./_campos");
const { normalizeCycle } = require("./_ciclo");

const MARKER = "[FIE.005] ";
const RESPONSABLE = "Heaclef Díaz";
const FIELD_ALIASES = {
  estado: ["estado aprobacion interna", "estado de aprobacion interna", "aprobacion interna"],
  fechaHora: ["fecha y hora aprobacion interna", "fecha aprobacion interna", "aprobada el"],
  responsable: ["responsable aprobacion interna", "aprobada por", "responsable de aprobacion"],
  huella: ["huella contenido aprobado", "huella de aprobacion", "hash aprobacion"],
  versionPublicada: ["version publicada fie005", "version publicada", "ultima version publicada"],
  historial: ["historial cambios fie005", "historial de cambios", "historial"],
  revisionPendiente: ["revision pendiente fie005", "revision pendiente"],
};

function clone(value) {
  return value == null ? value : JSON.parse(JSON.stringify(value));
}
function cleanHistory(history) {
  return (Array.isArray(history) ? history : []).filter((item) =>
    item && typeof item === "object" && typeof item.at === "string" && typeof item.action === "string");
}
function cleanSocial(value){const s=String(value||'').trim().replace(/^https?:\/\/(www\.)?(instagram|tiktok)\.com\//i,'').replace(/^@/,'').split(/[/?#\s]/)[0];return /^[A-Za-z0-9._-]{1,30}$/.test(s)?s:'';} function normalizeMeta(value) {
  }function normalizeMeta(value){const data = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  return {
    v: 1,
    status: ["aprobada", "retirada"].includes(data.status) ? data.status : "pendiente",
    approvedAt: typeof data.approvedAt === "string" ? data.approvedAt : null,
    approvedBy: typeof data.approvedBy === "string" ? data.approvedBy : null,
    approvedHash: typeof data.approvedHash === "string" ? data.approvedHash : null,
    revisionHash: typeof data.revisionHash === "string" ? data.revisionHash : null,
    live: data.live === true,
    publishedAt: typeof data.publishedAt === "string" ? data.publishedAt : null,
    publishedBy: typeof data.publishedBy === "string" ? data.publishedBy : null,
    publishedVersion: data.publishedVersion && typeof data.publishedVersion === "object"
      ? clone(data.publishedVersion) : null,
    solicitudId: Number.isSafeInteger(data.solicitudId) ? data.solicitudId : null,
    cycle: normalizeCycle(data.cycle),
    history: cleanHistory(data.history), social:{instagram:cleanSocial(data.social&&data.social.instagram),tiktok:cleanSocial(data.social&&data.social.tiktok),confirmed:Boolean(data.social&&data.social.confirmed&&(data.social.instagram||data.social.tiktok)),confirmedAt:typeof(data.social&&data.social.confirmedAt)==='string'?data.social.confirmedAt:null},
  };
}
function stripMeta(text) {
  const lines = String(text || "").split("\n");
  let meta = null;
  const kept = [];
  for (const line of lines) {
    if (line.startsWith(MARKER)) {
      try { meta = JSON.parse(line.slice(MARKER.length)); } catch {}
    } else kept.push(line);
  }
  return { text: kept.join("\n"), meta: meta ? normalizeMeta(meta) : null };
}
function packMeta(text, meta) {
  const clean = stripMeta(text).text;
  return (clean ? clean + "\n" : "") + MARKER + JSON.stringify(normalizeMeta(meta));
}
function fieldValue(row, aliases) {
  const map = new Map(Object.entries(row || {}).map(([key, value]) => [norm(key), value]));
  for (const alias of aliases) {
    const value = map.get(norm(alias));
    if (value !== undefined && value !== null && value !== "") return value;
  }
  return undefined;
}
function textOf(value) {
  if (typeof value === "string") return value.trim();
  if (value && typeof value === "object" && "value" in value) return textOf(value.value);
  return value == null ? "" : String(value).trim();
}
function parseJson(value) {
  if (value && typeof value === "object") return value;
  if (typeof value !== "string" || !value.trim()) return null;
  try { return JSON.parse(value); } catch { return null; }
}
function metaFromRow(row, textField = "Consejo") {
  const packed = stripMeta(row?.[textField]).meta;
  const version = parseJson(fieldValue(row, FIELD_ALIASES.versionPublicada));
  const history = parseJson(fieldValue(row, FIELD_ALIASES.historial));
  const estado = norm(textOf(fieldValue(row, FIELD_ALIASES.estado)));
  const fechaHora = textOf(fieldValue(row, FIELD_ALIASES.fechaHora));
  const responsable = textOf(fieldValue(row, FIELD_ALIASES.responsable));
  const huella = textOf(fieldValue(row, FIELD_ALIASES.huella));
  if (!packed && !version && !history && !estado && !fechaHora && !responsable && !huella) return null;
  return normalizeMeta({
    ...(packed || {}),
    status: estado.includes("aprobad") ? "aprobada"
      : estado.includes("retirad") ? "retirada" : packed?.status,
    approvedAt: fechaHora || packed?.approvedAt,
    approvedBy: responsable || packed?.approvedBy,
    approvedHash: huella || packed?.approvedHash,
    publishedVersion: version || packed?.publishedVersion,
    history: Array.isArray(history) && history.length ? history : packed?.history,
  });
}
function addHistory(meta, action, details = "", at = new Date().toISOString(), by = RESPONSABLE) {
  const next = normalizeMeta(meta);
  next.history = [...next.history, { at, by, action, ...(details ? { details } : {}) }];
  return next;
}
function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonical(value[key])]));
  }
  return value;
}
function contentHash(content) {
  return crypto.createHash("sha256").update(JSON.stringify(canonical(content))).digest("hex");
}
function snapshotFromRow(row) {
  const out = {};
  const internal = new Set(Object.values(FIELD_ALIASES).flat().map(norm));
  for (const [key, value] of Object.entries(row || {})) {
    if (internal.has(norm(key)) || norm(key) === "solicitudes de publicacion") continue;
    if (norm(key) === "consejo") out[key] = stripMeta(value).text;
    else if (norm(key) === "notas internas") continue;
    else out[key] = clone(value);
  }
  if ("Estado" in out) {
    out.Estado = out.Estado && typeof out.Estado === "object"
      ? { ...out.Estado, value: "Publicada" } : "Publicada";
  }
  return out;
}
function publicRow(row) {
  const meta = metaFromRow(row, "Consejo");
  if (meta?.publishedVersion && meta.live) return clone(meta.publishedVersion);
  return row;
}
function socialDe(row){const m=metaFromRow(row,'Consejo');return m&&m.social?m.social:{instagram:'',tiktok:''};} function isLive(row, legacyPublished) {
  const meta = metaFromRow(row, "Consejo");
  if (meta?.publishedVersion) return meta.live;
  return Boolean(legacyPublished);
}
function isLive(row,legacy){const m=metaFromRow(row,'Consejo');return m&&m.publishedVersion?m.live:Boolean(legacy);}
  module.exports={MARKER,
  RESPONSABLE,
  FIELD_ALIASES,
  normalizeMeta,
  stripMeta,
  packMeta,
  metaFromRow,
  addHistory,
  contentHash,
  snapshotFromRow,
  publicRow,
  isLive,cleanSocial,socialDe,
};

function cleanPriv(v,n){return typeof v==='string'?v.trim().slice(0,n||200):'';}
const _normalizeMetaBase=normalizeMeta;
normalizeMeta=function(value){const m=_normalizeMetaBase(value);const a=value&&typeof value==='object'&&value.ayuntamiento?value.ayuntamiento:{};m.ayuntamiento={correo:cleanPriv(a.correo,160),telefono:cleanPriv(a.telefono,60),web:cleanPriv(a.web,300)};return m;};
function ayuntamientoDe(row){const m=metaFromRow(row);return m&&m.ayuntamiento?m.ayuntamiento:{correo:'',telefono:'',web:''};}
module.exports.cleanPriv=cleanPriv;module.exports.ayuntamientoDe=ayuntamientoDe;module.exports.normalizeMeta=normalizeMeta;

const _nmCred=normalizeMeta;normalizeMeta=function(value){const m=_nmCred(value);const c=value&&Array.isArray(value.fotosCreditos)?value.fotosCreditos.slice(0,8).map(x=>cleanPriv(String(x||''),300)):[];if(c.some(Boolean))m.fotosCreditos=c;return m;};
function creditosDe(row){const m=metaFromRow(row);return m&&Array.isArray(m.fotosCreditos)?m.fotosCreditos:[];}
const _prCred=publicRow;publicRow=function(row){const r=_prCred(row);if(r&&typeof r==='object')r.fotosCreditos=creditosDe(row);return r;};
module.exports.normalizeMeta=normalizeMeta;module.exports.creditosDe=creditosDe;module.exports.publicRow=publicRow;

const _prGal=publicRow;publicRow=function(row){const r=_prGal(row);if(r&&row&&r!==row){const alias=['galeria','galeria de fotos','galeria de imagenes','fotos','imagenes'];for(const k of Object.keys(row)){if(alias.includes(norm(k))&&Array.isArray(row[k])&&row[k].length)r[k]=clone(row[k]);}}return r;};module.exports.publicRow=publicRow;
