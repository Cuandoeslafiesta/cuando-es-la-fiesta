# Validación previa a la venta · 27 de diciembre de 2026

**Decisión recomendada: mantener cerrada la contratación.** La revisión cubre la rama fie-premium y la app Base44. La web que está en producción tiene otra versión. No se ha modificado la producción.

## Evidencia técnica

| Prueba | Resultado | Alcance |
|---|---|---|
| Verificación y recuperación de Base44 | Recibidas en bandeja de entrada las dos copias [Test] | Plantillas reales remitidas al titular de Base44. No se activaron enlaces ni se validó un registro de extremo a extremo. |
| Nueva solicitud, aprobación y rechazo | Cuatro mensajes aceptados por SMTP local sobre TLS con datos ficticios | Dos avisos al organizador del servicio y dos decisiones al solicitante. Se comprobaron destinatario y asunto. No verifica entrega Gmail. |
| Gmail del proyecto | Pendiente | El buzón conectado no es el del proyecto. El proceso de pruebas no dispone de GMAIL_APP_PASSWORD. Esto no demuestra que falte en producción. |
| Acceso entre usuarios | Pendiente en servicio real | Se leyó la configuración efectiva de permisos y se contrastaron 36 combinaciones de entidad, operación y rol con identidades simuladas. Solo se observó un administrador. La ruta pública de Base44 devolvió not_deployed. |
| Alertas móviles | Sin servicio push | La alarma del fichero ICS depende del calendario del usuario. La detección de cambios ocurre al abrir la agenda. No existe envío automático de cambios con la aplicación cerrada. |

## Cierre técnico

1. Base44 → Dashboard → Settings → Authentication. Habilitar correo, verificación y recuperación en un entorno de ensayo accesible. Usar dos cuentas de prueba de rol user con correos controlados y un administrador separado. No utilizar cuentas de clientes. Confirmar OTP, restablecimiento, caducidad y cierre de sesión en navegadores independientes.
2. Guardar listas diferentes en A y B. Recuperarlas tras volver a entrar. Validar que el servicio impide lectura, actualización y borrado cruzados, y que un visitante solo lee el catálogo público. Comprobar que solo administración puede asignar o revocar planes y que los cambios se reflejan en ambos clientes. Una interfaz que oculta botones no acredita autorización.
3. En Vercel → proyecto cuando-es-la-fiesta → Settings → Environment Variables, comprobar solo la existencia y el ámbito de GMAIL_APP_PASSWORD. Para una prueba independiente configurar en un entorno seguro de ensayo una contraseña de aplicación de la cuenta del proyecto con verificación en dos pasos. No reutilizar claves de producción en Preview. El código desactiva los envíos en Preview. npm run gmail solo comprueba autenticación. La prueba completa requiere un transporte de ensayo autorizado, remitente y destinatario controlados y comprobación de bandeja y spam.
4. Mantener desactivados los cobros. El modo de simulación y los códigos verificables en cliente no protegen recursos de pago. Exigir comprobación del derecho de acceso en servidor y gestionar caducidad, reembolsos, cancelaciones y restauración de compras.

## Revisión normativa preliminar para España

- **Responsable y transparencia.** Los avisos identifican a Heaclef Diaz, Olías del Rey y el buzón del proyecto. Para la actividad económica completar el aviso legal con domicilio o establecimiento, NIF y demás información aplicable. Usar un canal privado para introducirlos. Confirmar acceso permanente, directo y gratuito desde web y app.
- **Datos personales.** Documentar por finalidad la base jurídica, obligatoriedad y consecuencias, destinatarios, conservación y bloqueo, transferencias y garantías. El texto de publicación no basta como segunda capa. Revisar contratos y ubicaciones de Base44, Baserow, Vercel y Google. Verificar supresión en proveedores, plazos de atención de derechos y tratamiento de menores. Los documentos adjuntos pueden incluir datos de terceros.
- **Dispositivo.** Inventariar almacenamiento local, cookies, fuentes remotas, SDK y transferencias antes y después de iniciar sesión. Justificar cada excepción de necesidad y bloquear usos no esenciales hasta aceptación cuando proceda. Permitir retirar permisos. Separar recordatorios solicitados de promociones comerciales y ofrecer baja sencilla. Identificar patrocinios.
- **Suscripción anual.** Antes de cobrar, informar del precio final e impuestos, ciclo de facturación, duración, prueba si existiera, renovación, cancelación, desistimiento, reclamaciones y compatibilidad. Confirmar el pedido con obligación de pago y entregar confirmación duradera. Revisar el aviso de renovación del artículo 97.1.p cuando aplique, 15 días antes de vencer el plazo para comunicar la no renovación. No confundir cancelación, desistimiento y baja de cuenta.
- **Próximo cambio.** El texto consolidado consultado señala efectos del artículo 106 bis desde el 25/01/2027. Revisar su vigencia al lanzar. Preparar la función de desistimiento en línea con confirmación y acuse duradero cuando corresponda. No presumir que todo servicio digital excluye el desistimiento.
- **Google Play.** Preparar una página pública para solicitar la baja, acceso desde la aplicación, política de privacidad accesible, declaración de seguridad de datos y comprobación de las condiciones de facturación vigentes. Validar los procesos reales y obtener revisión profesional antes de vender. Este informe no certifica el cumplimiento.

## Textos oficiales consultados

- [RGPD, arts. 5, 6, 12 a 22, 25, 28, 32 y 44 a 49](https://www.boe.es/buscar/doc.php?id=DOUE-L-2016-80807)
- [LOPDGDD, arts. 7, 11 y 32](https://www.boe.es/buscar/act.php?id=BOE-A-2018-16673)
- [LSSI, arts. 10, 20 a 22, 27 y 28](https://www.boe.es/buscar/act.php?id=BOE-A-2002-13758)
- [Defensa de consumidores, arts. 97, 98, 102 a 108 y 106 bis según fecha de aplicación](https://www.boe.es/buscar/act.php?id=BOE-A-2007-20555)
