const fs = require("node:fs");
const path = require("node:path");
function build(out, env) {
  const preview = env.VERCEL_ENV !== "production";
  const dir = path.join(out, "assets");
  fs.mkdirSync(dir, { recursive: true });
  fs.copyFileSync("node_modules/exceljs/dist/exceljs.min.js",path.join(dir,"exceljs.min.js"));
  for (const name of fs.readdirSync("assets")) {
    if (/\.(js|css|jpg)$/.test(name) || name === "ine.json" || name === "geo.json" || name === "plantilla-fiestas.xlsx")
      fs.copyFileSync(path.join("assets", name), path.join(dir, name));
  }
  require("esbuild").buildSync({entryPoints:["src/customer.js"],bundle:true,minify:true,format:"esm",outfile:path.join(dir,"customer.js")});
  let html = fs.readFileSync("index.html", "utf8");
  if (preview) {
    const config = require("../api/_entorno")({ ...env, VERCEL_ENV: "preview" });
    const message = config.panel && config.password?.length >= 8
      ? "Pruebas · Usa solo datos ficticios. El envío de correos está desactivado."
      : "Demostración · El panel y las solicitudes están desactivados. No se guardan datos ni se envían correos.";
    html = html
      .replace(
        "</head>",
        '<meta name="robots" content="noindex,nofollow"></head>',
      )
      .replace(
        "<body>",
        '<body><aside style="padding:10px;background:#ffe69a;color:#243148;text-align:center;font:600 14px system-ui">FIE.004 · ' + message + '</aside>',
      );
  }
  fs.writeFileSync(path.join(out, "index.html"), html);
}
if (require.main === module) build("dist", process.env);
module.exports = build;
