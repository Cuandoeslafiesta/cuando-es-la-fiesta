// La fecha de aniversario nunca activa cobros. El cambio exige un despliegue expreso.
const transferencias = false;
function registroManualValido(solicitud) {
  return solicitud.status === "aprobada" &&
    ["destacada","premium","premium ayuntamiento"].includes(String(solicitud.plan).trim().toLowerCase());
}
function permiteCobro(solicitud) {
  return transferencias && registroManualValido(solicitud);
}
module.exports={suscripciones:false,transferencias,permiteCobro,registroManualValido};
