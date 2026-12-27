# Premium en pruebas

En Base44 abre Premium → Administrar con rol admin. Guarda la matriz una vez. Para ensayar, usa Simular y luego Mi agenda. Los planes adicionales tienen precio informativo. Gratis es el plan base y no se puede borrar. Quitar una herramienta conserva sus datos locales. Los enlaces y textos son públicos. No guardes información privada en esta configuración.

La web usa GET /api/planes para leer CatalogoPlanes de Base44. La edición requiere el rol admin en Base44. Antes de publicar hay que desplegar Base44 y verificar en una ventana anónima que el endpoint devuelve el catálogo y que solo los administradores lo pueden modificar. Mientras la aplicación está sin desplegar la web muestra la propuesta predeterminada. Actualiza la página o vuelve a abrir Premium después de cada cambio.

Las casillas controlan la interfaz de la agenda. No bloquean el catálogo público ni los PDF públicos. El código de prueba usa un resumen público y se verifica en el cliente. No protege contenido de pago. Hace falta validación de suscripciones y permisos en el servidor antes de vender. Los avisos del calendario dependen de la aplicación que importa el ICS. Los cambios se comparan con la referencia local. Sin sincronización entre dispositivos ni notificaciones push.

Ejecutar npm test, npm run club, npm run browser y npm run volumen. La prueba club utiliza datos y persistencia simulados. Las fuentes compartidas assets/club.js y assets/club.css se copian a src/lib/club.js y src/club.css de Base44.

Coordenadas aproximadas derivadas de [GeoNames España](https://download.geonames.org/export/dump/ES.zip), ADM3 por código municipal, redondeadas en web. Licencia [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
