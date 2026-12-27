const { chromium } = require("playwright");
const fs = require("node:fs");
const assert = require("node:assert/strict");
process.env.TEST_SCHEMA = "906884";
const demo = process.argv.includes("--demo");
const { tables } = require("./mock");
if (demo) {
  for (const key of Object.keys(process.env))
    if (key.startsWith("PREVIEW_")) delete process.env[key];
  process.env.VERCEL_ENV = "preview";
  process.env.PREVIEW_PANEL_PASSWORD = "only-a-test";
  require("../scripts/build")("dist", process.env);
  global.fetch = async () => { throw Error("Acceso externo inesperado"); };
}
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
    args: ["--no-sandbox"],
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
    });
    page.setDefaultTimeout(3500);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/*", async (route) => {
      const req = route.request(),
        url = new URL(req.url());
      if (url.host !== "local.test") return route.abort();
      if (url.pathname === "/" || url.pathname.startsWith("/assets/"))
        return route.fulfill({
          path:
            url.pathname === "/" ? "dist/index.html" : "dist" + url.pathname,
        });
      if (!["/api/fiestas", "/api/panel"].includes(url.pathname))
        return route.fulfill({ status: 404 });
      const headers = {};
      let status, body;
      await require(".." + url.pathname)(
        {
          method: req.method(),
          headers: await req.allHeaders(),
          query: Object.fromEntries(url.searchParams),
          body: req.postData(),
        },
        {
          setHeader(k, v) {
            headers[k] = v;
          },
          status(code) {
            status = code;
            return this;
          },
          end(str) {
            body = str;
          },
          json(data) {
            body = JSON.stringify(data);
          },
        },
      );
      return route.fulfill({
        status,
        headers,
        body,
        contentType: "application/json",
      });
    });
    const checkNav = async () => {
      const nav = page.getByRole("navigation", {name:"Secciones"});
      await nav.waitFor();
      assert.deepEqual(await nav.getByRole("button").allTextContents(),
        ["Explorar", "Por meses", "Publica tu fiesta", "Aviso legal y privacidad"]);
    };
    if (demo) {
      await page.goto("https://local.test/#explorar");
      await page.getByText(/Demostración · El panel/).waitFor();
      await page.getByText("Las Fallas de San José", {exact:true}).first().waitFor();
      const checks = await page.evaluate(async () => {
        const responses = [];
        for (const [url, method] of [["fiestas","GET"], ["panel?action=estado","GET"],
          ["panel?action=solicitar","POST"], ["panel?action=login","POST"]]) {
          const res = await fetch("/api/" + url, {method});
          responses.push([res.status, (await res.json()).configured]);
        }
        return responses;
      });
      assert.deepEqual(checks, [[503,undefined],[200,false],[503,false],[503,false]]);
      assert.deepEqual(errors, []);
      console.log("OK · catálogo local y bloqueo de escrituras sin tablas de ensayo");
      return;
    }
    await page.goto("https://local.test/#publicar");
    await checkNav();
    assert.equal(await page.getByText(/Elige plan|Mi cuenta|★ Premium|[0-9] €|[0-9]€/).count(),0)
    assert.equal(await page.locator('a[href="/legal.html#publicar"]').count(),1)
    const fill = async (values) => {
      for (const [name, value] of Object.entries(values))
        await page.locator('[name="' + name + '"]').fill(value);
    };
    const button = (text) =>
      page.getByRole("button", { name: text }).first().click();
    await page.waitForTimeout(500);
    await fill({
      fiestaName: "Fiesta del río",
      organizerName: "Ayuntamiento",
      contactName: "María",
      contactEmail: "test@example.org",
      day: "4",
      dateLabel: "4 de agosto",
      description: "Desfile de las barcas por el río.",
    });
    await page.selectOption("[name=provincia]", "Toledo");
    await page.selectOption("[name=municipio]", "Toledo");
    await button("Enviar solicitud");
    await page.getByText("Solicitud recibida").waitFor();
    assert.equal(tables[2].length, 1);
    await page.goto("https://local.test/#panel");
    await page.locator("input[type=password]").fill("test-only");
    await page.locator("input[type=password]").press("Enter");
    await button(/Solicitudes/);
    if(process.argv.includes("--lote")){
      page.setDefaultTimeout(25000);
      const Excel=require("exceljs"),{template}=await import("../assets/lotes.js");
      const book=new Excel.Workbook();
      await book.xlsx.load(await template(Excel));
      for(let i=1;i<=1000;i++)book.worksheets[0].addRow(["Evento "+i,"Jaén","Aldeaquemada","15/08/2027","Celebración de prueba con música","Feria","","","Entidad","Ana","test@example.org"]);
      await button("Importar Excel");
      await page.locator("dialog input[type=file]").setInputFiles({name:"prueba.xlsx",mimeType:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",buffer:await book.xlsx.writeBuffer()});
      await button("Guardar 1000 solicitudes pendientes");
      await page.getByText(/1000 guardadas/).waitFor();
      assert.equal(tables[2].length,1001);
      await page.getByRole("button",{name:"Cerrar",exact:true}).click();
      await page.getByText(/1001 de 1001 solicitudes/).waitFor();
      await page.getByLabel("Página de solicitudes").selectOption("41");
      await page.getByText("Fiesta del río",{exact:true}).first().waitFor();
      await page.getByLabel("Buscar solicitudes").fill("Evento 735");
      await page.getByText(/1 de 1001 solicitudes/).waitFor();
      assert.deepEqual(errors,[]);
      console.log("OK · 1000 filas Excel y una solicitud web, 41 páginas y búsqueda");
      return;
    }
    await button(/Aprobar solicitud y crear ficha pendiente/);
    await page.waitForTimeout(400);
    assert.equal(tables[1].length, 1);
    assert.equal(tables[1][0].Estado.value, "Borrador");
    await button(/🎉 Fiestas/);
    await page.getByText(/Cola circular \(0\)/).first().waitFor();
    await page.getByText(/Pendientes de aprobación \(1\)/).first().waitFor();
    await button(/Pendientes de aprobación/);
    await page.getByText("Pendiente de aprobación", {exact:true}).first().waitFor();
    await button(/Editar y previsualizar Fiesta del río/);
    await page.getByLabel("Fecha de fin de la fiesta").waitFor();
    await page.getByText(/Se repite cada año/).waitFor();
    await page.getByLabel(/Visible en la web/).check();
    assert.equal(await page.getByRole("button", {name:"Guardar y publicar"}).isDisabled(), true);
    await button("Aprobar ficha");
    await page.getByText(/Ficha aprobada y registrada en Baserow/).waitFor();
    assert.equal(await page.getByRole("button", {name:"Guardar y publicar"}).isDisabled(), false);
    await button("Guardar y publicar");
    await page.waitForTimeout(400);
    assert.equal(tables[1][0].Estado.value, "Publicada");
    await button(/Todas \(/);
    await button("Duplicar");
    await page.waitForTimeout(350);
    assert.equal(tables[1].length, 2);
    await fill({ name: "Nueva feria" });
    await button("Guardar borrador");
    await page.waitForTimeout(300);
    assert.equal(tables[1][1].Nombre, "Nueva feria");
    page.on("dialog", (dialog) => dialog.accept());
    await button("Eliminar");
    await page.waitForTimeout(300);
    assert.equal(tables[1].length, 1);
    await page.setViewportSize({ width: 1280, height: 840 });
    await button("Añadir fiesta nueva");
    await page.getByLabel("Ámbito web").selectOption("Nacional");
    await fill({
      name: "Día de prueba",
      dateLabel: "15 de agosto",
      description: "Celebración nacional en todas las comunidades.",
    });
    await page.getByLabel(/Visible en la web/).check();
    await page.getByLabel("Subir programa en PDF").setInputFiles({
      name: "feria.pdf", mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n%%EOF"),
    });
    assert.equal(await page.getByRole("button", {name:"Guardar y publicar"}).isDisabled(), true);
    await button("Aprobar ficha");
    await page.getByText(/Ficha aprobada y registrada en Baserow/).waitFor();
    await button("Guardar y publicar");
    await page.waitForTimeout(500);
    assert.ok(
      tables[1].some(
        (row) =>
          row.Nombre === "Día de prueba" && row["Programa PDF"]?.length === 1 && row.Estado.value === "Publicada",
      ),
    );
    await page.goto("https://local.test/#explorar");
    await page.getByText("Día de prueba", { exact: true }).first().waitFor();
    tables[1].push(
      {id:125,Nombre:"La Vijanera infantil",Comunidad:"Cantabria",Provincia:"Cantabria",Municipio:"Silió (Molledo)",Mes:1,Día:2,Fecha:"2 de enero 12:00",Estado:"Publicada",Slug:"vijanera",Descripción:"Ficha infantil de prueba."},
      {id:185,Nombre:"La Vijanera",Comunidad:"Cantabria",Provincia:"Cantabria",Municipio:"Silió (Molledo)",Mes:1,Día:3,Fecha:"3 de enero 12:00",Estado:"Publicada",Slug:"la-vijanera-infantil-copia-19095b3a95",Descripción:"Ficha principal de prueba."},
    );
    await page.reload();
    await page.getByLabel("Buscar fiesta, pueblo o provincia").fill("Vijanera");
    await page.locator("button",{hasText:"Ficha principal de prueba."}).first().click();
    await page.getByRole("heading",{name:"La Vijanera",exact:true}).waitFor();
    const dialog=page.getByRole("dialog",{name:"Ficha de La Vijanera"});
    await dialog.getByText("Ficha principal de prueba.").waitFor();
    assert.equal(await dialog.getByText("Ficha infantil de prueba.").count(),0);
    await page.keyboard.press("Escape");
    await checkNav();
    assert.deepEqual(errors, []);
    console.log(
      "OK · solicitud y panel móvil, alta nacional y consulta en escritorio",
    );
  } finally {
    await browser.close();
  }
})();
