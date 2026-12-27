# FIE.006 · Cola circular anual

Implementa el ciclo acordado con Heaclef el 27 de diciembre de 2026.

## Ciclo

1. **Publicada**: visible solo si la edición fue aprobada y publicada.
2. **En curso**: sigue visible hasta el final de su fecha de fin, hora de España.
3. **Realizada y oculta**: al día siguiente desaparece de la API pública, buscador,
   filtros, calendario, ficha y descarga de programa. La aprobación anterior caduca.
4. **Final de la cola**: si es recurrente, entra en la cola interna ordenada por la
   fecha estimada de la próxima edición. La información anterior queda solo como
   referencia interna.
5. **6 meses antes — En observación**.
6. **4 meses antes — Preparación activa**.
7. **3 meses antes — Actualización de la ficha**.
8. **45 días antes — Pendiente de aprobación**.
9. **15 días antes — Urgente** si aún no está aprobada.
10. **Aprobada y publicada**: solo vuelve a la web tras actualizar/revisar y aprobar
    expresamente la nueva edición. Al celebrarse, vuelve al final de la cola.

Las fiestas no recurrentes pasan a archivadas al realizarse. Desde el panel también
se puede archivar, reactivar o eliminar definitivamente con confirmación.

## Fechas y persistencia

- El panel guarda fecha de inicio, fecha de fin y si se repite cada año.
- Si Baserow tiene `Fecha de inicio` y `Fecha de fin`, se escriben esos campos.
- El ciclo se guarda además en el registro interno `[FIE.005]` de Baserow, junto con
  aprobación e historial, por lo que no exige crear campos nuevos para funcionar.
- Para fichas antiguas sin fecha de fin se interpreta el rango de la fecha visible;
  si no hay rango, el fin es el día de inicio.
- La próxima edición se estima un año después conservando la duración. Si esa fecha
  también pasa sin aprobación, la ficha permanece urgente: no salta sola a otro año.

## Control de publicación

- No se puede aprobar ni publicar una edición cuya fecha de fin ya pasó.
- Una ficha archivada no se puede aprobar ni publicar hasta reactivarla.
- Reactivar no publica: vuelve a la cola o como borrador pendiente de aprobación.
- La última versión publicada de FIE.005 también se oculta cuando termina su edición,
  aunque exista un borrador de la siguiente sin aprobar.

## Panel

El panel muestra contadores de publicadas, cola circular y urgentes; filtros por cola,
observación, preparación, actualización, urgentes y archivadas; posición en la cola,
próxima edición estimada y días restantes en cada tarjeta.
