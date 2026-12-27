# Premium en pruebas

En Base44 abre Premium → Administrar con rol admin. Guarda la matriz una vez. Para ensayar, usa Simular y luego Mi agenda. Los planes adicionales tienen precio informativo. Gratis es el plan base y no se puede borrar. Quitar una herramienta conserva sus datos locales. Los enlaces y textos son públicos. No guardes información privada en esta configuración.

La web usa GET /api/planes para leer CatalogoPlanes de Base44. La edición requiere el rol admin en Base44. Antes de publicar hay que desplegar Base44 y verificar en una ventana anónima que el endpoint devuelve el catálogo y que solo los administradores lo pueden modificar. Mientras la aplicación está sin desplegar la web muestra la propuesta predeterminada. Actualiza la página o vuelve a abrir Premium después de cada cambio.

Las casillas controlan la interfaz de la agenda. No bloquean el catálogo público ni los PDF públicos. El código de prueba usa un resumen público y se verifica en el cliente. No protege contenido de pago. Hace falta validación de suscripciones y permisos en el servidor antes de vender. Los avisos del calendario dependen de la aplicación que importa el ICS. Los cambios se comparan con la referencia local. Sin sincronización entre dispositivos ni notificaciones push.

Ejecutar npm test, npm run club, npm run browser y npm run volumen. La prueba club utiliza datos y persistencia simulados. Las fuentes compartidas assets/club.js y assets/club.css se copian a src/lib/club.js y src/club.css de Base44.

Coordenadas aproximadas derivadas de [GeoNames España](https://download.geonames.org/export/dump/ES.zip), ADM3 por código municipal, redondeadas en web. Licencia [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

## Cuentas de clientes en pruebas

La aplicación usa el cliente de Base44. La web construye el mismo SDK a partir de src/customer.js. Las fuentes que comparten son assets/account.js y assets/club.js. El administrador del panel de fiestas no obtiene acceso a las cuentas de los clientes por esa contraseña.

- Configurar Base44 → Dashboard → Settings → Authentication. Habilitar correo y contraseña con verificación de correo y recuperación. Permitir consultar la agenda como invitado. Validar los dominios permitidos de la aplicación y la web, el remitente y las redirecciones de recuperación antes de habilitar registros reales.
- PerfilFiesta guarda únicamente el identificador de usuario y los identificadores de favoritas. El propietario se establece en Base44. Solo el creador puede leer, modificar o borrar la fila. Comprobar con dos cuentas de ensayo y un visitante en el servicio desplegado. Verificar que la respuesta del SDK aporta created_by_id. No relajar permisos si falta ese dato.
- AccesoFiesta identifica usuario, plan y fecha de vencimiento inclusiva en Madrid. El administrador asigna o retira un acceso de cortesía desde Mi cuenta. Guardar primero los planes en Premium → Administrar. Solo el administrador puede escribir. Revisar la lectura de la propia fila y la denegación de otras filas antes de publicar.
- No usar los controles del navegador, códigos de prueba ni planes manuales para cobrar. Retirar el modo de prueba y exigir autorización en servidor para los recursos de pago. Configurar y validar por separado los pagos y la cancelación en tienda.
- Las favoritas locales de invitado no se importan en las cuentas. En sesión se utilizan claves de almacenamiento por usuario y pestaña. La copia a la nube es manual y combina listas. Para reemplazar una lista antigua, borrar primero la copia en la nube.
- Ante una solicitud de baja, verificar al titular sin pedir documentación innecesaria. Revisar la cuenta, favoritas y accesos, atender la petición, tramitar la supresión de la identidad en Base44, confirmar el resultado y documentar las excepciones legales. No confundir la baja con cancelar una compra en tienda.

## Pendiente antes de captar datos reales

Responsable indicado por el titular: Heaclef Diaz, Olías del Rey, Toledo, España. Contacto de derechos: cuandoeslafiestade@gmail.com. Documentar los plazos de conservación, copias, base jurídica del trámite de publicación, destinatarios, contratos de encargo, transferencias y garantías según las condiciones efectivas de Base44, Vercel, Baserow, Google y los recursos externos. Revisar permisos y almacenamiento no esencial. Validar el procedimiento de derechos, el tratamiento de menores si procede y la política pública y enlace de baja para Google Play. Los avisos incluidos son provisionales.

Pruebas locales con datos ficticios en npm run account. Incluyen el SDK web con transporte interceptado, registro y OTP simulados, recuperación, lectura del perfil, separación de almacenamiento, exportación disponible en la interfaz, guardado, recuperación y borrado de favoritas y cierre simulado. No validan el envío de correos, reglas del proveedor ni pagos.
