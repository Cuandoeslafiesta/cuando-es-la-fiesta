// Verificación SMTP sin destinatario, sin mensaje ni acceso a la bandeja.
const { transport } = require("../api/_correo");
async function main() {
  const pass = process.env.GMAIL_APP_PASSWORD;
  if (!pass) throw Error("Falta GMAIL_APP_PASSWORD");
  const smtp = transport(pass);
  try {
    await smtp.verify();
    console.log("Conexión TLS y autenticación correctas. Sin envío.");
  } catch (error) {
    throw Error("Verificación fallida: " + (error.code || "SMTP"));
  } finally {
    smtp.close();
  }
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
