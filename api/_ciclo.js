// FIE.006 · Cola circular anual de fiestas.
//
// Una edición publicada se oculta automáticamente al terminar su fecha de
// fin. Si es recurrente entra en la cola interna para la siguiente edición y
// avanza por fases (6/4/3 meses, 45 y 15 días) hasta que Heaclef revisa,
// aprueba y publica la nueva edición. La información anterior nunca vuelve
// sola a la web.
const { norm } = require("./_campos");

const MONTHS = {
  enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6,
  julio: 7, agosto: 8, septiembre: 9, setiembre: 9, octubre: 10,
  noviembre: 11, diciembre: 12,
};
const PHASE_LABELS = {
  publicada: "Publicada",
  "en-curso": "En curso",
  cola: "En cola",
  observacion: "En observación",
  "preparacion-activa": "Preparación activa",
  actualizacion: "Actualización de la ficha",
  "pendiente-aprobacion": "Pendiente de aprobación",
  urgente: "Urgente",
  archivada: "Archivada",
  borrador: "Borrador",
  aprobada: "Aprobada · sin publicar",
};

function pad(value) { return String(value).padStart(2, "0"); }
function iso(year, month, day) {
  if (![year, month, day].every(Number.isInteger)) return null;
  if (year < 1900 || year > 2200 || month < 1 || month > 12) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 ||
      date.getUTCDate() !== day) return null;
  return `${year}-${pad(month)}-${pad(day)}`;
}
function parseIso(value) {
  const match = String(value || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  return match ? iso(Number(match[1]), Number(match[2]), Number(match[3])) : null;
}
function parts(value) {
  const parsed = parseIso(value);
  if (!parsed) return null;
  const [year, month, day] = parsed.split("-").map(Number);
  return { year, month, day };
}
function addDays(value, days) {
  const p = parts(value);
  if (!p) return null;
  const date = new Date(Date.UTC(p.year, p.month - 1, p.day + days));
  return iso(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
}
function addMonths(value, months) {
  const p = parts(value);
  if (!p) return null;
  const target = new Date(Date.UTC(p.year, p.month - 1 + months, 1));
  const lastDay = new Date(Date.UTC(
    target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  return iso(target.getUTCFullYear(), target.getUTCMonth() + 1,
    Math.min(p.day, lastDay));
}
function addYears(value, years) { return addMonths(value, years * 12); }
function diffDays(from, to) {
  const a = parts(from), b = parts(to);
  if (!a || !b) return null;
  return Math.round((Date.UTC(b.year, b.month - 1, b.day) -
    Date.UTC(a.year, a.month - 1, a.day)) / 86400000);
}
function todayMadrid(now = new Date()) {
  const values = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(now).map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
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
function rowMap(row) {
  return new Map(Object.entries(row || {}).map(([key, value]) => [norm(key), value]));
}
function field(map, aliases) {
  for (const alias of aliases) {
    const value = map.get(norm(alias));
    if (value !== undefined && value !== null && textValue(value) !== "") return value;
  }
  return undefined;
}
function numberField(map, aliases) {
  const value = field(map, aliases);
  const number = typeof value === "number" ? value : Number(textValue(value).replace(",", "."));
  return Number.isFinite(number) ? Math.round(number) : null;
}
function monthField(map) {
  const value = field(map, ["mes", "mes principal"]);
  const number = numberField(map, ["mes", "mes principal"]);
  if (number >= 1 && number <= 12) return number;
  return MONTHS[norm(textValue(value))] || null;
}
function parseDateLabel(label, fallbackYear, fallbackMonth) {
  const text = norm(label);
  if (!text) return {};
  const monthPattern = Object.keys(MONTHS).join("|");
  let match = text.match(new RegExp(
    `(\\d{1,2}) de (${monthPattern})(?: de (\\d{4}))?\\s+(?:al|a|hasta)\\s+(\\d{1,2}) de (${monthPattern})(?: de (\\d{4}))?`));
  if (match) {
    const endYear = Number(match[6] || fallbackYear);
    const startYear = Number(match[3] || (MONTHS[match[2]] > MONTHS[match[5]] ? endYear - 1 : endYear));
    return {
      startDate: iso(startYear, MONTHS[match[2]], Number(match[1])),
      endDate: iso(endYear, MONTHS[match[5]], Number(match[4])),
    };
  }
  match = text.match(new RegExp(
    `(?:del\\s+)?(\\d{1,2})\\s+(?:al|a|hasta|-)\\s+(\\d{1,2}) de (${monthPattern})(?: de (\\d{4}))?`));
  if (match) {
    const year = Number(match[4] || fallbackYear);
    return {
      startDate: iso(year, MONTHS[match[3]], Number(match[1])),
      endDate: iso(year, MONTHS[match[3]], Number(match[2])),
    };
  }
  match = text.match(new RegExp(`(\\d{1,2}) de (${monthPattern})(?: de (\\d{4}))?`));
  if (match) {
    const date = iso(Number(match[3] || fallbackYear), MONTHS[match[2]], Number(match[1]));
    return { startDate: date, endDate: date };
  }
  const year = Number(text.match(/\b(20\d{2})\b/)?.[1] || fallbackYear);
  return year && fallbackMonth ? { year } : {};
}
function normalizeCycle(value) {
  const data = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  return {
    state: ["activa", "cola", "archivada"].includes(data.state) ? data.state : null,
    recurrente: data.recurrente !== false,
    editionYear: Number.isInteger(data.editionYear) ? data.editionYear : null,
    startDate: parseIso(data.startDate),
    endDate: parseIso(data.endDate),
    nextStartDate: parseIso(data.nextStartDate),
    nextEndDate: parseIso(data.nextEndDate),
    queueSince: typeof data.queueSince === "string" ? data.queueSince : null,
    completedAt: typeof data.completedAt === "string" ? data.completedAt : null,
    archivedAt: typeof data.archivedAt === "string" ? data.archivedAt : null,
  };
}
function rowDates(row, meta) {
  const map = rowMap(row);
  const cycle = normalizeCycle(meta?.cycle);
  const month = monthField(map);
  const day = numberField(map, ["dia", "dia de inicio", "dia principal"]);
  let year = numberField(map, ["ano", "ano de la edicion", "edicion"]) ||
    cycle.editionYear || parts(field(map, ["fecha de inicio"]))?.year || null;
  const label = textValue(field(map,
    ["fecha", "fechas", "fecha texto", "fecha en texto", "fecha habitual", "cuando"]));
  const fromLabel = parseDateLabel(label, year, month);
  year = year || fromLabel.year || parts(fromLabel.startDate)?.year || null;
  const startDate = cycle.startDate || parseIso(field(map, ["fecha de inicio"])) ||
    fromLabel.startDate || (year && month && day ? iso(year, month, day) : null);
  let endDate = cycle.endDate || parseIso(field(map, ["fecha de fin", "fecha fin"])) ||
    fromLabel.endDate || startDate;
  if (startDate && endDate && endDate < startDate) endDate = startDate;
  const recurrenteField = field(map, ["recurrente", "se repite cada ano", "anual"]);
  const unicaField = field(map, ["fiesta unica", "una sola vez", "no recurrente"]);
  let recurrente = cycle.recurrente;
  if (recurrenteField !== undefined)
    recurrente = !["no", "false", "0"].includes(norm(textValue(recurrenteField)));
  if (unicaField !== undefined && ["si", "true", "1"].includes(norm(textValue(unicaField))))
    recurrente = false;
  return { startDate, endDate, year: parts(startDate)?.year || year, month, day, recurrente, cycle };
}
function phaseForNext(nextStartDate, today) {
  if (!nextStartDate) return "cola";
  if (today >= addDays(nextStartDate, -15)) return "urgente";
  if (today >= addDays(nextStartDate, -45)) return "pendiente-aprobacion";
  if (today >= addMonths(nextStartDate, -3)) return "actualizacion";
  if (today >= addMonths(nextStartDate, -4)) return "preparacion-activa";
  if (today >= addMonths(nextStartDate, -6)) return "observacion";
  return "cola";
}
function cycleForRow(row, meta, options = {}) {
  const today = options.today || todayMadrid(options.now);
  const dates = rowDates(row, meta);
  const archived = dates.cycle.state === "archivada";
  const realized = Boolean(dates.endDate && dates.endDate < today);
  const inCourse = Boolean(dates.startDate && dates.endDate &&
    dates.startDate <= today && today <= dates.endDate);
  const live = Boolean(options.live);
  let state, phase, nextStartDate = null, nextEndDate = null;
  if (archived) {
    state = "archivada"; phase = "archivada";
  } else if (realized && !dates.recurrente) {
    state = "archivada"; phase = "archivada";
  } else if (realized) {
    state = "cola";
    const duration = Math.max(0, diffDays(dates.startDate, dates.endDate) || 0);
    nextStartDate = dates.cycle.nextStartDate && dates.cycle.nextStartDate > dates.endDate
      ? dates.cycle.nextStartDate : addYears(dates.startDate, 1);
    // Si la fecha estimada también quedó atrás sin aprobar, se conserva como
    // urgente: no se salta automáticamente a otro año con datos viejos.
    nextEndDate = dates.cycle.nextEndDate && dates.cycle.nextEndDate >= nextStartDate
      ? dates.cycle.nextEndDate : addDays(nextStartDate, duration);
    phase = phaseForNext(nextStartDate, today);
  } else if (live) {
    state = "publicada"; phase = inCourse ? "en-curso" : "publicada";
  } else if (options.approved) {
    state = "aprobada"; phase = "aprobada";
  } else {
    state = "borrador"; phase = "borrador";
  }
  const targetDate = state === "cola" ? nextStartDate : dates.startDate;
  return {
    today,
    state,
    phase,
    phaseLabel: PHASE_LABELS[phase],
    inQueue: state === "cola",
    archived: state === "archivada",
    realized,
    inCourse,
    recurrente: dates.recurrente,
    editionYear: dates.year,
    startDate: dates.startDate,
    endDate: dates.endDate,
    nextStartDate,
    nextEndDate,
    nextEditionYear: parts(nextStartDate)?.year || null,
    daysUntil: targetDate ? diffDays(today, targetDate) : null,
    publicVisible: Boolean(live && !archived && !realized),
    approvalExpired: realized || archived,
    queueSince: dates.cycle.queueSince,
  };
}
function isPublic(row, legacyPublished, meta, options = {}) {
  const aprobacion = require("./_aprobacion");
  const actualMeta = meta || aprobacion.metaFromRow(row, "Consejo");
  const live = aprobacion.isLive(row, legacyPublished);
  const publicRow = aprobacion.publicRow(row);
  return cycleForRow(publicRow, actualMeta, { ...options, live }).publicVisible;
}
module.exports = {
  PHASE_LABELS,
  iso, parseIso, parts, addDays, addMonths, addYears, diffDays,
  todayMadrid, parseDateLabel, normalizeCycle, rowDates, phaseForNext,
  cycleForRow, isPublic,
};
