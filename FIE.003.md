# FIE.003 · Informe de entrega

Rama `fie-003-finalizacion`. Versión validada en local con servicios simulados. Falta validar la integración con las cuentas reales antes de autorizar producción. No se contrató ningún servicio ni se modificaron las tablas reales.

## Funciones

- En `/#panel` se puede crear y editar una fiesta, previsualizarla, guardar un borrador, publicar o retirar la publicación con «Visible en la web», duplicar como borrador y eliminar con confirmación. «Ver más» permite superar las 60 primeras fichas. Se conservan los adjuntos salvo retirada o sustitución expresa.
- Los ámbitos nacional, regional y municipal piden respectivamente cero, uno y tres niveles territoriales. El navegador y el servidor usan el mismo catálogo. Una ficha antigua con otra grafía puede requerir volver a seleccionar el lugar al editarla.
- En `/#publicar` el envío registra la solicitud pendiente y devuelve su referencia. Admite cartel y programa PDF. El panel permite revisar, marcar manualmente el pago, aprobar y publicar, rechazar, reenviar el aviso o eliminar. No se procesan cobros.
- Las solicitudes preparadas anteriormente en el almacenamiento local de otros dispositivos se conservan allí. No se transmiten de forma retroactiva.
- El aviso de entrada va a cuandoeslafiestade@gmail.com. Las decisiones se envían al contacto indicado. Un fallo de correo conserva el registro. El panel permite el reenvío. El correo de entrada omite los datos personales del solicitante.
- La aprobación bloquea la sobrescritura de otra fiesta del mismo nombre, municipio y provincia. Los cambios de fiesta y estado en Baserow son dos operaciones separadas. Si falla la segunda, revisar el estado de la solicitud en Baserow antes de repetir. No se garantiza exclusión entre dos revisores simultáneos.

## Configuración pendiente

Usar Node.js 22 o 24 y `npm ci`. Guardar los secretos únicamente en las variables privadas del servidor y aislar las de previsualización de las de producción. No incluirlos en el cliente, en Git ni en el informe.

| Variable | Uso |
| --- | --- |
| BASEROW_API_TOKEN | Solo lectura de Fiestas |
| BASEROW_PANEL_TOKEN | Lectura, creación, edición y eliminación en Fiestas y Solicitudes, lectura territorial y subida de archivos |
| PANEL_PASSWORD | Contraseña privada larga y única, mínimo técnico de 8 caracteres |
| BASEROW_FIESTAS_TABLE_ID y BASEROW_SOLICITUDES_TABLE_ID | Tablas de destino. Se mantienen los identificadores anteriores si se omiten. Configurar expresamente los de pruebas antes de usar una previsualización |
| GMAIL_APP_PASSWORD | Contraseña de aplicación de cuandoeslafiestade@gmail.com con verificación en dos pasos. SMTP seguro por smtp.gmail.com en el puerto 465 |

Comprobar el esquema real y los permisos con tablas de ensayo. La función reconoce los alias de `api/panel.js`. Esquema recomendado para evitar pérdidas de información:

- Fiestas con Nombre, Ámbito, Comunidad, Provincia, Municipio, Mes, Día, Año, Fecha (texto), Estado fecha, Tipo, Descripción, Qué no perderse, Consejo, Enlace, Organizador, Destacada, Cartel, Programa, Galería, Slug y Estado (Borrador o Publicada). Para comunidades calculadas mediante búsquedas, añadir Comunidad de ámbito editable para las regionales.
- Solicitudes con Nombre de la fiesta, Organizador, Tipo de organizador, Contacto, Correo, Teléfono, Plan, Comunidad, Provincia, Municipio, Mes, Día, Año, Fecha (texto), Tipo, Descripción, Web, Cartel, Programa, Pagada y Estado (Pendiente, Aprobada o Rechazada). Sin columna Día, la fecha conserva el día como prefijo. Si falta en una solicitud antigua se pide al revisar.
- Usar archivos para Cartel, Programa y Galería, números para Día y Año, casillas para Pagada y Destacada. Verificar los valores de los selectores y la disponibilidad de los campos opcionales. Límite del cuerpo JSON de 4,2 MB, incluida la codificación base64. El límite de solicitudes por IP se aplica por instancia del servidor.

## Catálogo

Fuente [INE, relación de municipios y sus códigos a 1 de enero de 2026](https://www.ine.es/daco/daco42/codmun/diccionario26.xlsx). Elaboración propia con los nombres municipales del fichero y etiquetas de comunidad y provincia en `scripts/ine.py`. Los valores de `assets/ine.json` contienen código de comunidad, código provincial y municipal concatenados y dígito de control. Hay 17 comunidades, dos ciudades autónomas, 52 códigos provinciales y 8.132 municipios.

Para regenerar el catálogo con Python y openpyxl, ejecutar `python scripts/ine.py diccionario26.xlsx`. SHA-256 del fichero utilizado: `07f8e8d64eba73fe9d425196fe82f4e09a9886a287abd650e88ca8d98dd49052`.

Los campos de texto funcionan con el catálogo incluido. Para tablas enlazadas, configurar también `BASEROW_COMUNIDADES_TABLE_ID`, `BASEROW_PROVINCIAS_TABLE_ID` y `BASEROW_MUNICIPIOS_TABLE_ID`. El importador espera nombre principal de texto, enlace Comunidad en provincias, enlace Provincia en municipios y, opcionalmente, Código INE de texto y Activo booleano.

1. Ejecutar `node scripts/territorios.js` para leer el inventario sin escribir. Revisar grafías alternativas, relaciones y capacidad disponible. Sin código INE una grafía distinta puede parecer un alta. No ampliar planes de pago.
2. En una copia de ensayo con permisos de creación, ejecutar `node scripts/territorios.js --aplicar`. Solo crea filas faltantes. Se detiene ante conflictos detectados o errores del servicio. No ejecutarlo en paralelo.
3. Repetir el inventario y verificar que faltan cero registros. Para producción queda pendiente autorización previa y copia de seguridad.

## Verificación

- `npm test` pasó siete pruebas con servicios simulados. Cubren códigos y recuentos, sesión y operaciones de fiestas, revisión, control de conflictos, reenvío sin Gmail inicial, relaciones territoriales e importación repetida. La segunda carga simulada añadió cero filas.
- `npm run browser` pasó en Chromium con Playwright, tráfico interceptado y datos ficticios. Se puede definir `CHROMIUM` para cambiar la ruta del ejecutable. En móvil se envió y aprobó una solicitud, se duplicó, editó y eliminó una ficha. En escritorio se publicó una fiesta nacional y se comprobó su presencia en la vista pública.
- La rama de partida solo contiene el JavaScript compilado de la interfaz. Se adaptaron directamente sus componentes. Una futura regeneración desde otro proyecto deberá incorporar esos cambios.
- Pendiente por falta de credenciales en el entorno de trabajo: cotejar e importar en Baserow si hay enlaces, comprobar adjuntos y límites reales, y verificar la recepción de los avisos con buzones de prueba autorizados. No se enviaron correos reales. No se ha fusionado con main ni publicado en producción.
