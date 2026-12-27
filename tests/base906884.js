// Esquema observado en la documentación Baserow, sin filas ni credenciales.
const field = (name, type = "text") => ({ name, type });
const link = (name, id) => ({
  ...field(name, "link_row"),
  link_row_table_id: id,
});
const select = (name, values) => ({
  ...field(name, "single_select"),
  select_options: values.split("|").map((value, id) => ({ value, id: id + 1 })),
});
const shared = [
  field("Descripción", "long_text"),
  field("Cartel", "file"),
  field("Programa PDF", "file"),
  link("Municipio", 1407198),
];
module.exports = {
  1: [
    ...shared,
    field("Nombre"),
    field("Slug"),
    select(
      "Tipo",
      "Patronal|Popular|Feria|Romería|Carnaval|Semana Santa|Navidad|Gastronómica|Cultural|Otra|Tradición|Histórica|Fuego|Religiosa|Música|Deportiva",
    ),
    field("Fecha de inicio", "date"),
    field("Fecha de fin", "date"),
    field("Imagen", "file"),
    field("Sitio web", "url"),
    select("Estado", "Borrador|En revisión|Publicada|Archivada"),
    field("Destacada", "boolean"),
    link("Solicitudes de publicación", 1407200),
    select("Ámbito", "Nacional|Regional|Municipal"),
    field("Mes", "number"),
    field("Día", "number"),
    field("Fecha texto"),
    select("Estado de la fecha", "Confirmada|Prevista|Pendiente"),
    field("Consejo", "long_text"),
    field("Galería", "file"),
  ],
  2: [
    ...shared,
    field("Nombre de la fiesta"),
    field("Municipio propuesto"),
    field("Provincia propuesta"),
    field("Fecha propuesta", "date"),
    field("Nombre de contacto"),
    field("Correo electrónico", "email"),
    field("Teléfono", "phone_number"),
    select("Estado", "Nueva|En revisión|Aprobada|Rechazada|Publicada"),
    field("Notas internas", "long_text"),
    link("Fiesta creada", 1407199),
  ],
};
