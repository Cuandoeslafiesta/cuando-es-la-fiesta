// SMTP local con credenciales ficticias y certificado temporal.
const test = require("node:test");
const assert = require("node:assert/strict");
const tls = require("node:tls");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { once } = require("node:events");
const mailer = require("nodemailer");
const { transport } = require("../api/_correo");

test("SMTP local con TLS, autenticación positiva y negativa sin envío", async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fie-smtp-"));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes",
    "-subj", "/CN=localhost", "-addext", "subjectAltName=DNS:localhost",
    "-days", "1", "-keyout", "key.pem", "-out", "cert.pem"],
    {cwd: dir, stdio: "ignore"});
  const cert = fs.readFileSync(path.join(dir, "cert.pem"));
  const commands = [];
  const server = tls.createServer({
    cert, key: fs.readFileSync(path.join(dir, "key.pem")),
  }, socket => {
    socket.write("220 localhost SMTP\r\n");
    let buffer = "";
    socket.on("data", chunk => {
      buffer += chunk;
      while (buffer.includes("\r\n")) {
        const line = buffer.slice(0, buffer.indexOf("\r\n"));
        buffer = buffer.slice(line.length + 2);
        const [cmd, method, data] = line.split(" ");
        commands.push(cmd);
        if (cmd === "EHLO") socket.write("250-localhost\r\n250 AUTH PLAIN\r\n");
        else if (cmd === "AUTH" && method === "PLAIN") {
          const valid = Buffer.from(data, "base64").toString() ===
            "\0cuandoeslafiestade@gmail.com\0pruebalocal";
          socket.write(valid ? "235 OK\r\n" : "535 Invalid\r\n");
        } else socket.end("221 Bye\r\n");
      }
    });
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const create = mailer.createTransport;
  t.mock.method(mailer, "createTransport", config => {
    assert.equal(config.host, "smtp.gmail.com");
    assert.equal(config.port, 465);
    assert.equal(config.secure, true);
    return create({...config, host: "127.0.0.1", port: server.address().port,
      tls: {ca: cert, servername: "localhost"}});
  });
  assert.equal(await transport("prueba local").verify(), true);
  await assert.rejects(transport("incorrecta").verify(), {code: "EAUTH"});
  assert.deepEqual(commands.filter(cmd => cmd !== "QUIT"), ["EHLO","AUTH","EHLO","AUTH"]);
});
