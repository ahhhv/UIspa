// UIspa · al instalar la extensión por primera vez se abre el asistente de
// configuración (los ajustes, paso a paso). En las actualizaciones, no.
(() => {
  const api = typeof browser !== "undefined" ? browser : chrome;
  api.runtime.onInstalled.addListener((details) => {
    // Restos de versiones anteriores: el calendario de capítulos (3.6.0) y los
    // resultados de Peticiones de la 4.9.0, que ahora se guardan con otro nombre.
    // (La clave de TMDB ya no se toca: volvió para los tráileres y las notas.)
    if (details.reason === "update") api.storage.local.remove(["calOff", "seerrMatch"]);
    if (details.reason !== "install") return;
    api.tabs.create({ url: api.runtime.getURL("options.html#asistente") });
  });
})();
