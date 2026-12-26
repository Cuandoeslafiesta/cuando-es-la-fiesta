const ALIASES = {
  nombre: ["nombre", "nombre de la fiesta", "fiesta", "titulo", "name"],
  comunidad: ["comunidad", "comunidad autonoma", "region"],
  provincia: ["provincia"],
  municipio: ["municipio", "localidad", "pueblo", "ciudad"],
  ambito: ["ambito"],
  mes: ["mes", "mes principal"],
  dia: ["dia", "dia de inicio", "dia principal"],
  fecha: [
    "fecha",
    "fechas",
    "fecha texto",
    "fecha en texto",
    "fecha habitual",
    "cuando",
  ],
  estadoFecha: ["estado de la fecha", "estado fecha", "fecha estado"],
  tipo: ["tipo", "tipo de fiesta", "categoria"],
  descripcion: ["descripcion", "descripcion de la fiesta"],
  highlight: [
    "que no perderse",
    "no te pierdas",
    "acto principal",
    "destacado texto",
  ],
  consejo: ["consejo", "consejo practico", "recomendacion"],
  enlace: ["enlace oficial", "sitio web", "web oficial", "fuente", "enlace", "web", "url"],
  destacada: ["destacada", "destacado en portada", "premium"],
  organizador: ["organizador", "organiza", "entidad"],
  cartel: ["cartel", "cartel oficial"],
  programa: ["programa pdf", "programa", "programacion", "programacion pdf"],
  galeria: ["galeria", "galeria de imagenes", "fotos", "imagenes"],
  estado: [
    "estado",
    "estado de publicacion",
    "publicacion",
    "publicado",
    "publicada",
    "visible en la web",
    "visible",
  ],
  slug: ["slug"],
};

function norm(value) {
  return String(value ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}
module.exports = { ALIASES, norm };
