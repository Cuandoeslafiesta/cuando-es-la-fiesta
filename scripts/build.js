const fs = require("node:fs");
const path = require("node:path");
function build(out, env) {
  const preview = env.VERCEL_ENV !== "production";
  const dir = path.join(out, "assets");
  fs.mkdirSync(dir, { recursive: true });
  for (const name of fs.readdirSync("assets")) {
    if (/\.(js|css|jpg)$/.test(name) || name === "ine.json")
      fs.copyFileSync(path.join("assets", name), path.join(dir, name));
  }
  let html = fs.readFileSync("index.html", "utf8");
  if (preview) {
    html = html
      .replace(
        "</head>",
        '<meta name="robots" content="noindex,nofollow"></head>',
      )
      .replace(
        "<body>",
        '<body><aside style="padding:10px;background:#ffe69a;color:#243148;text-align:center;font:600 14px system-ui">FIE.004 · Pruebas · Usa solo datos ficticios. El envío de correos está desactivado.</aside>',
      );
  }
  fs.writeFileSync(path.join(out, "index.html"), html);
}
if (require.main === module) build("dist", process.env);
module.exports = build;
