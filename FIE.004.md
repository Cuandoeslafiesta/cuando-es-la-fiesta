# FIE.004 · Validación de integraciones

**Estado — Demostración sin escrituras.** Se ha descartado duplicar o exportar Baserow. Las instrucciones sobre una copia de ensayo quedan como referencia opcional. No reutilizar claves de producción en Preview. No se recomienda publicar todavía.

## Cierre de las verificaciones disponibles

- La API pública existente respondió con 178 fiestas. Las 149 municipales carecen de algún dato territorial explícito. Tras aplicar las equivalencias de esta rama quedan cero fichas no nacionales sin comunidad identificable. Esto no acredita una auditoría directa con FIE004-lectura, que no está configurado en este entorno.
- Con la contraseña de Preview como única variable de ensayo, Chromium local mostró el catálogo incluido y el aviso de demostración. La API devolvió 503 para el catálogo remoto, el envío y el inicio de sesión. El estado del panel indicó que está desactivado. La prueba de edición, publicación y retirada se hizo por separado con servicios simulados. El HTML de producción no cambia.
- El acceso remoto sin sesión a Preview devolvió HTTP 302. El despliegue y el recorrido autenticado son verificaciones distintas. La sesión del móvil no está disponible aquí.
- La conexión directa a smtp.gmail.com en el puerto 465 fue rechazada antes de autenticarse. No hay contraseña de aplicación en este entorno. Se verificó el transporte SMTP local con TLS sin entrega de mensajes.
- Antes de producción quedan pendientes la auditoría directa de relaciones, la validación de escrituras y adjuntos en un entorno aislado, la revisión autenticada de Preview y la autenticación real del correo. No se han modificado filas ni enviado avisos reales.


## Resultado comprobado

| Verificación | Resultado |
| --- | --- |
| Integridad de FIE.003 | El commit local y remoto de partida coincide con `a27c535d788bc5164efc42310dfc83d50f0c9b40`. Git fsck correcto. Instalación limpia con npm ci y auditoría sin vulnerabilidades informadas |
| INE | El fichero original de 2026 tiene el SHA-256 documentado en FIE.003. Su regeneración reproduce el JSON sin diferencias |
| Web existente | Consulta pública de 178 fichas, 10 nacionales, 19 regionales y 149 municipales. Los estados públicos y los límites de mes y día pasaron el control |
| Integración privada | Documentación de las cinco tablas consultada con sesión iniciada. No se ha usado un token real para escribir ni se han comprobado todas las relaciones fila a fila |
| Pruebas | 23 comprobaciones en Node y una prueba SMTP local y recorrido en Chromium móvil y escritorio con servicios simulados. Sin correos ni escrituras reales |
| Vercel | [Vista previa protegida](https://cuando-es-la-fiesta-git-fie-004-validacion-cuando-es-la-fiesta.vercel.app/). Vercel informó de un despliegue correcto. La web y la API redirigen a su SSO. La sesión de este entorno no permitió recorrer el despliegue autenticado |
| Gmail | Configurado el transporte TLS y probado con simulación. El entorno rechazó conexiones a 465 y 587. No se ha autenticado la cuenta ni probado la entrega |

## Procedimientos opcionales para futuras pruebas

### 1. Comprobar el esquema sin modificar registros

En [Baserow](https://baserow.io/) abre el espacio que contiene Fiestas. En el menú del espacio entra en **Settings → Database tokens** (en algunas versiones, menú de cuenta → Settings → Database tokens). Usa el token temporal ya creado llamado `FIE004-lectura`. En **Permissions** quita el acceso global y concede solo **Read** en Fiestas, Solicitudes y las tablas territoriales que existan. Deja Create, Update y Delete desactivados. No hace falta una contraseña de usuario ni un JWT de administrador.

La captura de la base Fiestas 906884 confirma los cinco identificadores. Para la auditoría de esta base solo hace falta configurar BASEROW_AUDIT_TOKEN. Los cinco valores restantes ya están incorporados como predeterminados de lectura. El importador bloquea escrituras en esas tablas. Para una copia, abre cada tabla y toma el número que sigue a `/table/` en la URL. Comprueba los dos identificadores de partida. Si hay una sola tabla mixta o faltan niveles, no inventes identificadores ni crees tablas reales. En la copia de trabajo de esta rama, con Node 24, crea un archivo privado `.env.audit` en la raíz, excluido de Git, con estas claves y sus valores. Usa un editor local, sin copiar secretos al chat ni introducirlos en el historial del terminal.

```dotenv
BASEROW_AUDIT_TOKEN=
BASEROW_FIESTAS_TABLE_ID=1407199
BASEROW_SOLICITUDES_TABLE_ID=1407200
BASEROW_COMUNIDADES_TABLE_ID=1407196
BASEROW_PROVINCIAS_TABLE_ID=1407197
BASEROW_MUNICIPIOS_TABLE_ID=1407198
```

Ejecuta `npm ci` y luego los controles de lectura. El segundo requiere las tres tablas territoriales. Para continuar en Cloud también se pueden inyectar estas mismas claves mediante el almacén de secretos del entorno y utilizar `npm run schema` y `npm run inventory`. Si el entorno exige proxy, usa Node 24 con `--use-env-proxy`.

```sh
node --env-file=.env.audit scripts/esquema.js
node --env-file=.env.audit scripts/territorios.js
```

El primer control solicita solo definiciones de campos. Contrasta nombres alternativos, tipos, opciones y destinos de enlaces. Una advertencia señala un punto a revisar, incluso si es un campo opcional. El segundo lee solo las tres tablas territoriales, informa de altas pendientes y bloquea incoherencias. Para compartir el diagnóstico basta con el resumen de discrepancias y recuentos. Revoca el token al terminar. Nunca incluyas archivos .env en un ZIP.

### 2. Conciliar ubicaciones

La respuesta pública omite provincia y comunidad en las 149 fichas municipales y usa el campo Municipio en las 19 regionales. Esto no demuestra que esas columnas falten en la base. El código puede deducir una comunidad para las 168 fichas con ubicación a partir de nombres y equivalencias. La inferencia es para la presentación y no sustituye enlaces. Al editar otros campos se omiten los campos territoriales si el ámbito y lugar se mantienen.

La presentación asigna Cáceres a **Valle del Jerte** y **Valle del Ambroz**, Asturias a **Arriondas y Ribadesella** y Granada a **Guadix y Baza**. Estas cuatro equivalencias no asignan un municipio único. Conservar sus vínculos históricos. Revisar si se requiere más de un municipio o una ubicación comarcal antes de convertirlos. Tampoco se deben convertir las filas regionales en municipios por coincidencia de nombre.

Para el ensayo, usar únicamente una base independiente, sin datos personales ni enlaces a tablas reales. Verificar los límites gratuitos antes de copiar filas. El catálogo completo representa 19 comunidades o ciudades autónomas, 52 códigos provinciales y 8.132 municipios. Si no caben, seguir con el JSON local y la simulación. No contratar ampliaciones.

El importador espera nombre principal de texto, enlace Comunidad en provincias, enlace Provincia en municipios y admite Código INE de texto y Activo booleano. Reutiliza IDs por nombre y padre, contrasta los códigos disponibles y bloquea filas ambiguas, desconocidas o inactivas, códigos en conflicto y lecturas incompletas. Si detecta una tabla mixta hay que conciliarla antes de aplicar. No corrige nombres ni cambia relaciones existentes.

Solo para una futura carga en **copia aislada**, usar `BASEROW_SYNC_TOKEN` con Read y Create en las tres tablas de ensayo, sin Update ni Delete. Usar sus tres IDs en un archivo separado `.env.ensayo`. En Baserow, abrir el resumen de uso del espacio de ensayo y restar las filas usadas del límite total del espacio. Guardar ese saldo en `BASEROW_FREE_ROWS` dentro del mismo archivo. Actualizarlo antes de cada intento. Es una declaración manual, no reserva capacidad. Sin saldo suficiente el importador se detiene antes de la primera alta. También rechaza enlaces a las cinco tablas originales y verifica cada respuesta de creación. El comando con escritura es `node --env-file=.env.ensayo scripts/territorios.js --aplicar`. No se ha ejecutado contra Baserow. No lanzar en paralelo. Las altas son secuenciales y un fallo puede dejar una carga parcial. Repetir el inventario antes de reanudar. Validar que faltan cero altas y comparar los IDs y enlaces previos con la copia de seguridad. En la simulación la repetición no alteró ninguna fila.

### 3. Activar pruebas privadas en Vercel

1. Abre [Deployments](https://vercel.com/cuando-es-la-fiesta/cuando-es-la-fiesta/deployments), filtra por `fie-004-validacion`, comprueba **Preview** y entra en **Visit** con la cuenta del equipo. Mantén activada la protección. La vista previa sin credenciales usa el catálogo incluido y no admite escrituras.
2. En la base de ensayo de Baserow prepara Fiestas y Solicitudes con el esquema de la base 906884 reproducido en [la prueba](tests/base906884.js). Usa solo datos ficticios. Si duplicas el esquema comprueba que todos los enlaces apuntan a la copia. La adaptación para 906884 admite altas regionales sin añadir una columna.
3. En [Settings → Environment Variables](https://vercel.com/cuando-es-la-fiesta/cuando-es-la-fiesta/settings/environment-variables) selecciona **Preview** y limita a **fie-004-validacion**. Marca las claves y la contraseña como sensibles. No cambies valores de Production.

| Variable | Valor o permiso mínimo |
| --- | --- |
| PREVIEW_BASEROW_FIESTAS_TABLE_ID | ID de Fiestas de ensayo |
| PREVIEW_BASEROW_SOLICITUDES_TABLE_ID | ID diferente de Solicitudes de ensayo |
| PREVIEW_BASEROW_API_TOKEN | Token nuevo con Read solo para Fiestas de ensayo |
| PREVIEW_BASEROW_PANEL_TOKEN | Token nuevo con Read, Create y Update en Fiestas y Solicitudes de ensayo y Read territorial. Delete solo en esas dos tablas de ensayo para probar la eliminación |
| PREVIEW_PANEL_PASSWORD | Contraseña exclusiva de prueba, aleatoria y larga |

4. En **Deployments → Preview de la rama → ⋯ → Redeploy**. No usar Promote to Production. En `/#publicar` enviar una solicitud ficticia y en `/#panel` comprobar revisión, publicación, borrador, adjuntos y retirada. No introducir datos reales. Gmail queda desactivado en Preview y el panel puede indicar que no se envió el aviso. La aplicación rechaza los IDs reales conocidos y no hereda los secretos generales. El aislamiento depende también de que los tokens de ensayo estén limitados a la copia.

### 4. Preparar Gmail sin mandar mensajes

Accede con **cuandoeslafiestade@gmail.com** a [Cuenta de Google → Seguridad](https://myaccount.google.com/security). Activa la verificación en dos pasos si procede. Abre [Contraseñas de aplicaciones](https://myaccount.google.com/apppasswords) y crea una con el nombre FIE.004. Si Google no ofrece esa opción, revisar las restricciones de la cuenta sin desactivar protecciones. No usar la contraseña habitual.

Guarda la clave únicamente como `GMAIL_APP_PASSWORD` en un archivo local privado `.env.gmail` en un equipo con salida a smtp.gmail.com por TCP 465. Ejecuta `node --env-file=.env.gmail scripts/gmail.js`. El verificador realiza TLS y autenticación sin destinatario ni envío. No hace falta conectar el buzón al chat. La contraseña de aplicación no ofrece permisos granulares de solo envío. Revócala tras la prueba si no se va a conservar. El alta del secreto del servidor de producción y la prueba real de recepción quedan para una fase autorizada.

## Reproducción local

Con Node 24, `npm ci`, `npm test` y `npm run browser`. Con OpenSSL y permiso para escuchar en la interfaz local, ejecutar además `npm run test:smtp`. El navegador se toma de `CHROMIUM` o de /usr/bin/chromium. `node scripts/publica.js` consulta solo la API pública y muestra recuentos. `npm run build` genera dist con HTML y recursos estáticos. Las funciones de Vercel se mantienen en api. No se requieren tokens reales para la batería local.

### Esquema documentado de Comunidades

En la tabla 1407196, Nombre es el texto principal. Código y Slug son textos, Activa es booleano y Provincias enlaza con 1407197. El inventario comprueba los cinco campos y verifica la reciprocidad de los enlaces con las filas de Provincias. Código no se interpreta automáticamente como Código INE. Las respuestas de ejemplo de la documentación no acreditan el número de filas ni sus valores reales.

## Contraste con Baserow tras iniciar sesión

Las cuadrículas de Fiestas muestran 19 comunidades, 49 provincias, 138 registros en Municipios, 178 fiestas y ninguna solicitud. Son 384 de 3.000 filas del plan gratuito. Los 138 registros incluyen ubicaciones regionales y compuestas. No se pueden descontar como si todos fueran municipios INE. La carga completa excedería el cupo. Se mantiene el catálogo oficial como JSON local, con vínculos a los registros compatibles. No se ha ejecutado una importación real.

El adaptador del esquema actual conserva Municipio al editar sin cambio territorial. Para ubicaciones nuevas utiliza un vínculo si existe coincidencia válida y almacena el lugar de presentación en Consejo junto con Organizador y Qué no perderse. Es una línea JSON con prefijo [FIE.004] visible al editar directamente en Baserow. La API la separa del consejo para el lector. No borrar esa línea. Al no haber fila compatible, el enlace queda vacío y la web resuelve la ubicación con el texto guardado. El panel no crea municipios ni altera las tablas territoriales.

Las solicitudes utilizan Municipio propuesto, Provincia propuesta, Fecha propuesta y estado Nueva. El plan, organizador, modalidad, fechas de presentación, comunidad, tipo, web y pago se conservan en Notas internas con el mismo prefijo. Al aprobar se vincula Fiesta creada y se marca Publicada. Los campos privados quedan fuera de la API pública. Sitio web se reconoce como enlace oficial. Las copias no heredan relaciones a solicitudes.

La automatización de Baserow «Aviso nueva solicitud de publicación» figura como Draft. No se activó ni se probó. Mantener una sola vía de aviso de entrada para evitar duplicados. Antes de producción comprobar en una copia el formato de fecha, la conservación de las líneas JSON tras editar texto enriquecido, los enlaces, la subida de archivos y el flujo de revisión. Faltan SMTP y la prueba de entrega autorizada.


## Ensayo de archivos

En la documentación de la base, Fiestas utiliza Cartel, Programa PDF y Galería (13452805 a 13452807). Solicitudes tiene Cartel y Programa PDF (13452808 y 13452809). Se simuló la carga multipart y la recuperación de referencias, el paso de solicitud a fiesta, la edición sin tocar archivos, la copia, sustitución y retirada. Chromium probó la selección de PDF desde el panel. Los bytes de ensayo comprueban el transporte y la cabecera, sin validar la representación de páginas.

La descarga consulta el catálogo publicado en cada petición. Rechaza referencias de borradores o retiradas, comprueba el origen de cada salto, la firma inicial del PDF y un máximo de 4.200.000 bytes. El nombre admite caracteres Unicode. Comprobar con archivos de ensayo en Vercel el dominio final de descarga y la estabilidad de las URL de Baserow antes de producción.

## Recuperación y límites de la prueba

En una simulación desde cero se necesitan 8.203 filas para los tres niveles. Con 2.616 disponibles se verificó que el importador no escribiera nada. En la prueba con capacidad suficiente se interrumpió la carga tras 215 municipios. Al reanudar se conservaron los primeros 215 con sus IDs y relaciones, se añadieron los 7.917 restantes y la repetición con saldo cero no cambió el resultado. Se usaron páginas de 200 filas. No se ha medido el saldo actual mediante API.

El ensayo SMTP genera un certificado temporal para localhost y conecta Nodemailer a la interfaz de bucle local. Comprueba TLS, autenticación aceptada y rechazada y ausencia de órdenes de envío. La conexión a smtp.gmail.com por el puerto 465 volvió a ser rechazada antes de autenticarse.

## Diagnóstico privado de Preview

1. En Baserow, usar una copia independiente de la estructura de las cinco tablas. Comprobar que todos los enlaces apuntan a la copia. Mantener los permisos de la sección 3 y tres secretos diferentes. El token de auditoría de la base original no sirve para Preview.
2. En Vercel, limitar las cinco variables de la sección 3 a Preview y a la rama fie-004-validacion. Volver a desplegar la vista previa.
3. En el mismo navegador, abrir [el panel de ensayo](https://cuando-es-la-fiesta-git-fie-004-validacion-cuando-es-la-fiesta.vercel.app/#panel), entrar con la contraseña de ensayo y abrir el [diagnóstico privado](https://cuando-es-la-fiesta-git-fie-004-validacion-cuando-es-la-fiesta.vercel.app/api/panel?action=diagnostico).
4. Esperar `"ok":true` y una lista de incidencias vacía. Con 401, iniciar sesión en el panel. Con 503, revisar variables y volver a desplegar. Con `"ok":false`, comprobar la etapa indicada antes de enviar solicitudes ficticias.

El diagnóstico hace solo consultas GET de campos. Comprueba el acceso a metadatos de Fiestas con las dos claves, los de Solicitudes y Municipios con la del panel, el esquema y los enlaces directos de esas tablas. No consulta registros, no demuestra permisos de lectura de filas o escritura, no descarta permisos excesivos ni comprueba Gmail. La apertura normal del panel sí carga las filas de ensayo. No se ofrece esta acción en producción.
