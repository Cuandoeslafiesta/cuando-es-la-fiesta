const nodemailer = require("nodemailer");
const cuenta = "cuandoeslafiestade@gmail.com";

async function notificar(solicitud, estado) {
  if (require("./_entorno")(process.env).preview) return false;
  const pass = process.env.GMAIL_APP_PASSWORD;
  if (!pass) return false;
  const nueva = estado === "recibida";
  const to = nueva ? cuenta : solicitud.contactEmail;
  if (!/^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/i.test(to)) return false;
  try {
    const smtp = transport(pass);
    const subject = "Solicitud #" + solicitud.id + " " + estado;
    await smtp.sendMail({
      from: cuenta,
      to,
      subject,
      text: nueva
        ? subject +
          ". Revisa la solicitud en el panel privado de ¿Cuándo es la fiesta de…?"
        : "Tu solicitud #" +
          solicitud.id +
          " en ¿Cuándo es la fiesta de…? ha sido " +
          estado +
          ". Si necesitas más información, responde a este mensaje.",
    });
    return true;
  } catch {
    console.warn("Fallo de entrega de correo para la solicitud", solicitud.id);
    return false;
  }
}
module.exports = notificar;

function transport(pass) {
  return nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: { user: cuenta, pass: pass.replace(/\s/g, "") },
    connectionTimeout: 5000,
    greetingTimeout: 5000,
    socketTimeout: 10000,
  });
}
module.exports.transport = transport;
