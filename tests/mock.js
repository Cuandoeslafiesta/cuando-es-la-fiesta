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
  "Nombre|Comunidad|Provincia|Municipio|Ámbito|Mes|Día|Fecha|Estado fecha|Tipo|Descripción|Consejo|Enlace|Destacada|Organizador|Estado|Slug|Cartel|Programa|Galería|Qué no perderse|Correo|Contacto|Plan|Tipo de organizador|Año|Teléfono|Pagada".split(
    "|",
  );
let sequence = 0;
global.fetch = async (url, options = {}) => {
  const [, kind, table, id] =
    url.match(/database\/(fields|rows)\/table\/(\d+)\/(\d+)?/) || [];
  if (!kind && url.includes("upload-file"))
    return Response.json({ name: "upload.pdf" });
  if (!kind) throw Error("unexpected request");
  if (kind === "fields")
    return Response.json(
      names.map((name) => ({
        name,
        type: ["Mes", "Día", "Año"].includes(name)
          ? "number"
          : ["Pagada", "Destacada"].includes(name)
            ? "boolean"
            : ["Cartel", "Programa", "Galería"].includes(name)
              ? "file"
              : "text",
      })),
    );
  const rows = tables[table];
  if (!options.method) return Response.json({ results: rows, next: null });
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
