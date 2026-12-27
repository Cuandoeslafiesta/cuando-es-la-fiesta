# FIE.005 · Aprobación interna y control de publicación

Rama `fie-aprobacion-fichas`, solicitud de incorporación n.º 1. No fusionar con
`main` ni desplegar en producción sin autorización expresa de Heaclef.

## Procedimiento implantado

1. Una ficha nueva o modificada queda **pendiente de aprobación**.
2. **Guardar borrador** funciona sin aprobación.
3. **Aprobar ficha** guarda la revisión, registra en Baserow estado, fecha,
   hora, responsable (`Heaclef Díaz`) y huella SHA-256 del contenido exacto,
   incluidos cartel, programa PDF, galería y retiradas de archivos.
4. **Guardar y publicar** está bloqueado en la interfaz y en el servidor si la
   ficha no está aprobada o si cualquier información cambió después de aprobar.
5. **Retirar aprobación** guarda la revisión como retirada y deja constancia en
   el historial.
6. Modificar una ficha aprobada invalida la aprobación al guardar el borrador;
   la interfaz también marca la revisión como pendiente en cuanto se edita un
   campo o un archivo.
7. Si ya existía una versión publicada, esa versión se conserva como
   instantánea y sigue visible para el lector mientras se revisan los cambios.
   Solo se sustituye cuando la revisión aprobada se publica. Desmarcar
   «Visible en la web» y guardar borrador retira expresamente la publicación.
8. Las fiestas ya publicadas antes de FIE.005 se conservan. En su primera
   edición se crea la instantánea heredada antes de guardar cambios.
9. El panel muestra contador y filtro de **pendientes de aprobación**, filtro
   de aprobadas, distintivos en tarjetas, estado en el editor e historial.
10. Una solicitud externa aprobada ya no se publica directamente: crea una
    ficha en borrador pendiente de aprobación interna, vinculada a la solicitud.
    Al aprobar/publicar la ficha se actualiza la trazabilidad de la solicitud;
    al publicarla, la solicitud pasa a «Publicada».

## Persistencia en Baserow

Campos específicos preferentes en **Fiestas**:

- `Estado aprobación interna` — selección única: Pendiente, Aprobada, Retirada.
- `Fecha y hora aprobación interna` — fecha con hora.
- `Responsable aprobación interna` — texto.
- `Huella contenido aprobado` — texto.
- `Versión publicada FIE005` — texto largo JSON.
- `Historial cambios FIE005` — texto largo JSON.
- `Revisión pendiente FIE005` — casilla.

En **Solicitudes de publicación** se usan los mismos campos excepto
`Versión publicada FIE005`.

Mientras una tabla no tenga esos campos, el código conserva el mismo registro
permanente en una línea JSON `[FIE.005]` dentro de `Consejo` (Fiestas) o
`Notas internas` (Solicitudes), junto a los datos compatibles de FIE.004. Esa
línea se elimina de cualquier respuesta pública. Cuando existan los campos
específicos, se escriben también; la lectura da prioridad a esos campos y
conserva la línea como respaldo de trazabilidad.

## Preparar el esquema sin tocar producción

Ver el plan sin escribir nada:

```sh
node scripts/esquema-fie005.js
```

Aplicarlo únicamente a tablas de ensayo autorizadas. Crear campos requiere un
JWT de usuario con acceso al espacio; un token de base de datos solo manipula
filas. El script rechaza los IDs conocidos de producción `1407199` y `1407200`.

```sh
BASEROW_JWT=... \
FIE005_TEST_FIESTAS_TABLE_ID=... \
FIE005_TEST_SOLICITUDES_TABLE_ID=... \
node scripts/esquema-fie005.js --aplicar-ensayo
```

No guardar el JWT en Git, en el cliente ni en este informe. Revocarlo o dejar
que caduque al terminar la preparación del ensayo.

## Validación

- `npm test`: API, integraciones y regresión con Baserow simulado.
- `npm run browser`: recorrido móvil y escritorio con datos ficticios.
- `npm run browser -- --demo`: Preview sin tablas de ensayo; no escribe.
- La Preview de Vercel de la rama debe seguir protegida y sin secretos de
  producción. Sin tablas de ensayo configuradas, el panel permanece en modo
  demostración y no guarda datos.
