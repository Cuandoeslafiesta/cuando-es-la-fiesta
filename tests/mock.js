const nodemailer = require("nodemailer");
const mail = [];
nodemailer.createTransport = (options) => ({
  sendMail: async (message) => mail.push(message),
});
delete process.env.VERCEL;
delete process.env.VERCEL_ENV;
Object.assign(process.env, {
  FIE_LOCAL_TEST: "1",
  BASEROW_PANEL_TOKEN: "test",
  BASEROW_API_TOKEN: "test",
  PANEL_PASSWORD: "test-only",
  BASEROW_FIESTAS_TABLE_ID: "1",
  BASEROW_SOLICITUDES_TABLE_ID: "2",
  GMAIL_APP_PASSWORD: "test",
});
const tables = { 1: [], 2: [] };
const names =
  "Nombre|Comunidad|Provincia|Municipio|Ámbito|Mes|Día|Fecha|Estado fecha|Tipo|Descripción|Consejo|Enlace|Destacada|Organizador|Estado|Slug|Cartel|Programa|Galería|Qué no perderse|Correo|Contacto|Plan|Tipo de organizador|Año|Teléfono|Pagada|Estado aprobación interna|Fecha y hora aprobación interna|Responsable aprobación interna|Huella contenido aprobado|Versión publicada FIE005|Historial cambios FIE005|Revisión pendiente FIE005|Notas internas".split(
    "|",
  );
let sequence = 0;
const files = new Map();
global.fetch = async (url, options = {}) => {
  if (url instanceof URL) {
    const file = [...files.values()].find(item => item.info.url === url.href);
    if (!file) throw Error("Archivo desconocido");
    return new Response(file.blob);
  }
  const [, kind, table, id] =
    url.match(/database\/(fields|rows)\/table\/(\d+)\/(\d+)?/) || [];
  if (!kind && url.includes("upload-file")) {
    const blob = options.body.get("file");
    const name = files.size + "-" + blob.name;
    const info = { name, visible_name: blob.name, mime_type: blob.type,
      url: "https://files.baserow.io/media/" + name };
    files.set(name, { info, blob });
    return Response.json(info);
  }
  if(url.includes("/batch/")){
    const items=[];
    for(const row of JSON.parse(options.body).items)
      items.push(await (await global.fetch(url.replace("/batch/","/"),{method:"POST",body:JSON.stringify(row)})).json());
    return Response.json({items});
  }
  if (!kind) throw Error("unexpected request");
  if (process.env.TEST_SCHEMA === "906884") {
    if (table === "1407198" && !options.method)
      return Response.json({ results: [], next: null });
    const fields = require("./base906884")[table];
    if (kind === "fields") return Response.json(fields);
    if (options.body) {
      const data = JSON.parse(options.body);
      for (const [key, value] of Object.entries(data)) {
        const field = fields.find((item) => item.name === key);
        if (!field) throw Error("Campo desconocido " + key);
        if (field.type === "single_select") {
          data[key] = field.select_options.find(
            (opt) => opt.value === value || opt.id === value,
          );
          if (!data[key]) throw Error("Opción desconocida " + value);
        }
        if (field.type === "file")
          data[key] = value.map(file => files.get(file.name).info);
        if (field.type === "link_row") data[key] = value.map((id) => ({ id }));
      }
      options.body = JSON.stringify(data);
    }
  }
  if (kind === "fields")
    return Response.json(
      names.map((name) => ({
        name,
        type: ["Mes", "Día", "Año"].includes(name)
          ? "number"
          : ["Pagada", "Destacada", "Revisión pendiente FIE005"].includes(name)
            ? "boolean"
            : ["Cartel", "Programa", "Galería"].includes(name)
              ? "file"
              : "text",
      })),
    );
  const rows = tables[table];
  if (!options.method) {
    const u=new URL(url), size=Number(u.searchParams.get("size"))||100;
    const page=Number(u.searchParams.get("page"))||1;
    u.searchParams.set("page",page+1);
    return Response.json({count:rows.length,results:rows.slice((page-1)*size,page*size),next:page*size<rows.length?u.href:null});
  }
  const index = rows.findIndex((item) => item.id === Number(id));
  if (options.method === "DELETE") {
    if (index < 0) return new Response(null, { status: 404 });
    rows.splice(index, 1);
    return new Response(null, { status: 204 });
  }
  const row = JSON.parse(options.body);
  if (options.method === "POST") {
    row.id = ++sequence;
    rows.push(row);
    return Response.json(row);
  }
  return Response.json(Object.assign(rows[index], row));
};
module.exports = { tables, mail };
