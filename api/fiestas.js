// Función de Vercel de la web pública «¿Cuándo es la fiesta de?».
//
// Este archivo va en la raíz del repositorio público (carpeta `api/`), junto
// al index.html. Vercel lo convierte en el endpoint /api/fiestas.
//
// Lee la tabla Fiestas de Baserow con la clave de solo lectura guardada en
// Vercel como variable de entorno BASEROW_API_TOKEN. La clave nunca llega al
// navegador: el visitante solo recibe las fiestas marcadas como publicadas,
// con cartel, galería y programa PDF. Al agregar o modificar una fiesta en
// Baserow y marcarla «Publicada», aparece en la web en menos de un minuto.
//
// También descarga el programa: /api/fiestas?programa=<url de Baserow>
// devuelve el PDF como archivo descargable con nombre legible.

// Tabla «Fiestas» de la base Fiestas en Baserow. Se puede cambiar sin tocar
// código con la variable BASEROW_FIESTAS_TABLE_ID en Vercel.
const env = require("./_entorno")(process.env);
const {resolve} = require("./_lugares");
const TABLE_ID = env.fiestas;
const BASEROW_API = "https://api.baserow.io";

// Solo estos campos salen a la web; cualquier nota interna de la tabla
// queda dentro de Baserow. Se aceptan variantes de nombre sin acentos.
const CAMPOS = {
  id: ["id"],
  slug: ["slug"],
  nombre: ["nombre", "nombre de la fiesta", "fiesta", "titulo", "name"],
  comunidad: ["comunidad de ambito", "comunidad", "comunidad autonoma", "region"],
  provincia: ["provincia"],
  municipio: ["municipio", "localidad", "pueblo", "ciudad"],
  ambito: ["ambito"],
  mes: ["mes", "mes principal"],
  dia: ["dia", "dia de inicio", "dia principal"],
  fecha: ["fecha", "fechas", "fecha texto", "fecha en texto", "fecha habitual", "cuando"],
  estadoFecha: ["estado de la fecha", "estado fecha", "fecha estado"],
  tipo: ["tipo", "tipo de fiesta", "categoria"],
  descripcion: ["descripcion", "descripcion de la fiesta"],
  noTePierdas: ["que no perderse", "no te pierdas", "destacado", "acto principal"],
  consejo: ["consejo", "consejo practico", "recomendacion"],
  enlaceOficial: ["enlace oficial", "sitio web", "web oficial", "fuente", "enlace", "web", "url"],
  destacada: ["destacada", "destacado en portada", "premium"],
  organizador: ["organizador", "organiza", "entidad"],
  imagen: ["imagen", "foto", "fotografia"],
  cartel: ["cartel", "cartel oficial"],
  programaPdf: ["programa pdf", "programa", "programacion", "programacion pdf"],
  fotosCreditos: ["fotosCreditos"], galeria: ["galeria", "galeria de imagenes", "fotos", "imagenes"],
  estado: ["estado", "estado de publicacion", "publicacion", "publicado", "publicada", "visible en la web", "visible"],
  fechaInicio: ["fecha de inicio", "fecha inicio"],
  fechaFin: ["fecha de fin", "fecha fin"],
  recurrente: ["recurrente", "se repite cada ano", "anual"],
};

function claveNorm(s) {
  return String(s)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function textoValor(v) {
  if (typeof v === "string") return v.trim();
  if (typeof v === "number") return String(v);
  if (typeof v === "boolean") return v ? "Sí" : "No";
  if (Array.isArray(v)) return v.map(textoValor).filter(Boolean).join(", ");
  if (v && typeof v === "object") {
    if ("value" in v) return textoValor(v.value);
    if (typeof v.name === "string") return v.name.trim();
  }
  return "";
}

function estaPublicada(estado) {
  if (typeof estado === "boolean") return estado;
  return ["publicada","publicado","visible","activa","aprobada","si","true"].includes(claveNorm(textoValor(estado)));
}

function limpiarFila(fila) {
  fila=require("./_aprobacion").publicRow(fila);
  fila=require("./_compat").publicData(fila);
  const porClave = new Map(
    Object.entries(fila).map(([k, v]) => [claveNorm(k), v]),
  );
  const limpia = {};
  for (const [destino, nombres] of Object.entries(CAMPOS)) {
    for (const nombre of nombres) {
      const v = porClave.get(claveNorm(nombre));
      if (v !== undefined && v !== null && (textoValor(v) !== "" || (Array.isArray(v) && v.length))) {
        limpia[destino] = v;
        break;
      }
    }
  }
  if (limpia.id === undefined && fila.id !== undefined) limpia.id = fila.id;
  const place = resolve(...["ambito","comunidad","provincia","municipio"].map(k=>textoValor(limpia[k])));
  if (!limpia.comunidad && place.comunidad) limpia.comunidad=place.comunidad;
  if (!limpia.provincia && place.provincia) limpia.provincia=place.provincia;
  const redes=require("./_aprobacion").socialDe(fila);if(redes&&redes.confirmed){if(redes.instagram)limpia.instagram=redes.instagram;if(redes.tiktok)limpia.tiktok=redes.tiktok;}return limpia;
}

async function leerTodasLasFiestas(token) {
  const filas = [];
  for (let pagina = 1; pagina <= 100; pagina++) {
    const url =
      `${BASEROW_API}/api/database/rows/table/${encodeURIComponent(TABLE_ID)}/` +
      `?user_field_names=true&size=200&page=${pagina}`;
    const res = await fetch(url, {
      headers: {
        Authorization: `Token ${token}`,
        Accept: "application/json",
      },
    });
    if (!res.ok) {
      const error = new Error(`Baserow respondió ${res.status}`);
      error.status = res.status;
      throw error;
    }
    const data = await res.json();
    const resultados = Array.isArray(data?.results) ? data.results : [];
    filas.push(...resultados);
    const total = Number(data?.count);
    if (resultados.length < 200 || (Number.isFinite(total) && filas.length >= total)) return filas;
  }
  throw Error("Paginación incompleta");
}

function nombreDescarga(nombre) {
  const limpio = String(nombre || "programa.pdf")
    .replace(/[\\/:*?"<>|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 90);
  return /\.pdf$/i.test(limpio) ? limpio : `${limpio || "programa"}.pdf`;
}

async function descargarPrograma(req, res, programaUrl) {
  let destino;
  try {
    destino = new URL(programaUrl);
  } catch {
    return res.status(400).json({ error: "Dirección de programa no válida." });
  }
  // Solo archivos alojados en Baserow: nada de usar la web como proxy libre.
  // Las redirecciones se siguen a mano y cada destino se valida igual, para
  // que un enlace de Baserow no pueda saltar a un servidor ajeno.
  const esBaserow = (u) =>
    u.protocol === "https:" && !u.port && !u.username && !u.password &&
    (u.hostname === "baserow.io" || u.hostname.endsWith(".baserow.io"));
  if (!esBaserow(destino)) {
    return res.status(400).json({ error: "El programa debe estar alojado en Baserow." });
  }
  const signal = AbortSignal.timeout(12000);
  let upstream = null;
  for (let salto = 0; salto < 5; salto++) {
    upstream = await fetch(destino, { redirect: "manual", signal });
    if (upstream.status < 300 || upstream.status >= 400) break;
    await upstream.body?.cancel();
    const siguiente = upstream.headers.get("location");
    if (!siguiente) break;
    try { destino = new URL(siguiente, destino); } catch { destino = null; }
    if (!destino || !esBaserow(destino)) {
      return res.status(400).json({ error: "El programa debe estar alojado en Baserow." });
    }
    upstream = null;
  }
  if (!upstream) {
    return res.status(502).json({ error: "No se pudo descargar el programa. Inténtalo de nuevo." });
  }
  if (!upstream.ok || !upstream.body) {
    return res.status(502).json({ error: "No se pudo descargar el programa. Inténtalo de nuevo." });
  }
  const nombre = nombreDescarga(req.query?.nombre);
  const limit = 4200000;
  const chunks = [];
  let size = 0;
  for await (const chunk of upstream.body) {
    size += chunk.length;
    if (size > limit) return res.status(413).json({ error: "El programa supera 4,2 MB." });
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks);
  if (!bytes.subarray(0, 5).equals(Buffer.from("%PDF-")))
    return res.status(415).json({ error: "El archivo no es un PDF." });
  const fallback = nombre.replace(/[^a-zA-Z0-9._ -]/g, "_");
  const encoded = encodeURIComponent(nombre.toWellFormed()).replace(/'/g, "%27");
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Content-Disposition",
    `attachment; filename="${fallback}"; filename*=UTF-8''${encoded}`);
  res.setHeader("Content-Length", String(bytes.length));
  res.setHeader("Cache-Control", "no-store");
  res.status(200);
  res.end(bytes);
}

// CommonJS a propósito: el repositorio público no lleva package.json, y así
// Vercel carga la función sin depender de "type": "module".
module.exports = async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Método no permitido." });
  }

  try {
    const token = env.api;
    if (!token) {
      // Sin clave, la web usa su catálogo incluido; este aviso queda en la
      // respuesta para poder diagnosticarlo sin exponer ningún secreto.
      return res.status(503).json({
        error: env.preview ? "Catálogo local de demostración." : "Falta BASEROW_API_TOKEN en Vercel.",
      });
    }

    const filas = await leerTodasLasFiestas(token);
    const ciclo = require("./_ciclo");
    const fiestas = filas
      .filter((fila) => ciclo.isPublic(fila, estaPublicada(limpiarFila(fila).estado)))
      .map(limpiarFila)
      .filter((f) => f.nombre);

    if (req.query?.programa) {
      const url = String(req.query.programa);
      if (!fiestas.some(f => Array.isArray(f.programaPdf) &&
          f.programaPdf.some(file => file?.url === url)))
        return res.status(404).json({ error: "Programa no publicado." });
      return await descargarPrograma(req, res, url);
    }
    // Evita servir fichas retiradas después de guardar en el panel.
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).json({
      fiestas,
      total: fiestas.length,
      actualizado: new Date().toISOString(),
    });
  } catch (error) {
    const status = error?.status === 401 || error?.status === 403 ? 502 : 502;
    return res.status(status).json({
      error:
        error?.status === 401 || error?.status === 403
          ? "La clave de Baserow no tiene permiso de lectura sobre la tabla Fiestas."
          : "No se pudieron leer las fiestas de Baserow.",
    });
  }
}

CAMPOS.galeria.push('galeria de imagenes','imagenes');CAMPOS.cartel.push('cartel portada','portada','imagen','foto');

