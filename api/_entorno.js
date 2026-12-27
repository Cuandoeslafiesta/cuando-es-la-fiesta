// Nunca heredar claves generales de Vercel en una vista previa.
function config(env) {
  const preview =
    env.VERCEL_ENV !== "production" &&
    !(env.FIE_LOCAL_TEST === "1" && !env.VERCEL && !env.VERCEL_ENV);
  const read = (key) => env[(preview ? "PREVIEW_" : "") + key];
  const fiestas = read("BASEROW_FIESTAS_TABLE_ID") || (!preview && "1407199");
  const solicitudes =
    read("BASEROW_SOLICITUDES_TABLE_ID") || (!preview && "1407200");
  const protectedIds = [
    ...Object.values(require("./_tablas")),
    env.BASEROW_FIESTAS_TABLE_ID,
    env.BASEROW_SOLICITUDES_TABLE_ID,
  ];
  const valid =
    [fiestas, solicitudes].every(
      (id) => /^[1-9]\d*$/.test(id) && (!preview || !protectedIds.includes(id)),
    ) && fiestas !== solicitudes;
  function secret(key) {
    const value = read(key);
    if (preview && value && ["BASEROW_API_TOKEN","BASEROW_PANEL_TOKEN","PANEL_PASSWORD"]
        .some(other => other !== key && read(other) === value)) return undefined;
    if (
      !valid ||
      (preview &&
        [
          env.BASEROW_API_TOKEN,
          env.BASEROW_PANEL_TOKEN,
          env.PANEL_PASSWORD,
        ].includes(value))
    )
      return undefined;
    return value;
  }
  return {
    preview,
    fiestas,
    solicitudes,
    panel: secret("BASEROW_PANEL_TOKEN"),
    password: secret("PANEL_PASSWORD"),
    api: secret("BASEROW_API_TOKEN"),
  };
}
module.exports = config;
