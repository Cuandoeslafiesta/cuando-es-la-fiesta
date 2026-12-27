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

test("SMTP local TLS · autenticación y notificaciones automáticas del panel", async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fie-smtp-"));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes",
    "-subj", "/CN=localhost", "-addext", "subjectAltName=DNS:localhost",
    "-days", "1", "-keyout", "key.pem", "-out", "cert.pem"],
    {cwd: dir, stdio: "ignore"});
  const cert = fs.readFileSync(path.join(dir, "cert.pem"));
  const commands = [], messages=[];
  const server = tls.createServer({
    cert, key: fs.readFileSync(path.join(dir, "key.pem")),
  }, socket => {
    socket.write("220 localhost SMTP\r\n");
    let buffer = "", body=null, recipient="";
    socket.on("data", chunk => {
      buffer += chunk;
      while (buffer.includes("\r\n")) {
        const line = buffer.slice(0, buffer.indexOf("\r\n"));
        buffer = buffer.slice(line.length + 2);
        if(body!==null){
          if(line==="."){
            messages.push({recipient,body:body.join("\n")})
            body=null
            socket.write("250 OK\r\n")
          }else body.push(line)
          continue
        }
        const [cmd, method, data] = line.split(" ");
        commands.push(cmd);
        if (cmd === "EHLO") socket.write("250-localhost\r\n250 AUTH PLAIN\r\n");
        else if (cmd === "AUTH" && method === "PLAIN") {
          const valid = Buffer.from(data, "base64").toString() ===
            "\0cuandoeslafiestade@gmail.com\0pruebalocal";
          socket.write(valid ? "235 OK\r\n" : "535 Invalid\r\n");
        } else if(cmd==="MAIL") socket.write("250 OK\r\n")
        else if(cmd==="RCPT"){
          recipient=line.split("<")[1].split(">")[0]
          socket.write("250 OK\r\n")
        }else if(cmd==="DATA"){
          body=[]
          socket.write("354 Send data\r\n")
        }else socket.end("221 Bye\r\n");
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

  const localTransport=mailer.createTransport
  const savedFetch=global.fetch
  require("./mock")
  t.after(()=>{global.fetch=savedFetch})
  process.env.GMAIL_APP_PASSWORD="prueba local"
  mailer.createTransport=localTransport
  const panel = require("../api/panel");
  let cookie = "";
  async function call(action, body, status = 200) {
    let result;
    await panel(
      {
        query: { action },
        method: body ? "POST" : "GET",
        headers: {
          cookie,
          "x-panel-fiestas": "1",
          "content-type": "application/json",
        },
        body,
      },
      {
        setHeader(name, value) {
          if (name === "Set-Cookie") cookie = value.split(";")[0];
        },
        status(code) {
          this.code = code;
          return this;
        },
        end(data) {
          this.json(JSON.parse(data));
        },
        json(data) {
          result = data;
          assert.equal(this.code, status, JSON.stringify(data));
        },
      },
    );
    return result;
  }
  const form = {
    name: "Fiesta del río",
    month: 8,
    day: 3,
    year: 2027,
    dateLabel: "3 de agosto",
    tipo: "Feria",
    comunidad: "Castilla-La Mancha",
    provincia: "Toledo",
    municipio: "Toledo",
    description: "Concurso de barcas y desfile en el río.",
  };

  const data={...form,fiestaName:form.name,organizerName:"Asociación",organizerType:"solidario",contactEmail:"ejemplo@example.org",plan:"basica"}
  const first=await call("solicitar",data,201)
  assert.equal(first.aviso,true)
  await call("login",{password:"test-only"})
  await call("revisar-solicitud",{id:first.id,decision:"aprobar"})
  const second=await call("solicitar",data,201)
  await call("revisar-solicitud",{id:second.id,decision:"rechazar"})
  const owner="cuandoeslafiestade@gmail.com"
  assert.deepEqual(messages.map(x=>x.recipient),[owner,data.contactEmail,owner,data.contactEmail])
  for(const [i,state] of ["recibida","aprobada","recibida","rechazada"].entries()){
    assert.match(messages[i].body,new RegExp("Subject: Solicitud #"+(i<2?first.id:second.id)+" "+state))
  }
});
