// Menús contextuales, atajo, botón de la barra y copia desde el background.
const api = typeof browser !== "undefined" ? browser : chrome;
const PATTERNS = [
  "*://hispashare.org/*", "*://*.hispashare.org/*",
  "*://hispashare.com/*", "*://*.hispashare.com/*"
];

api.contextMenus.create({
  id: "hc-copy-all",
  title: "Copiar todos los enlaces ed2k de la página",
  contexts: ["page", "link", "selection"],
  documentUrlPatterns: PATTERNS
});
api.contextMenus.create({
  id: "hc-copy-selected",
  title: "Copiar los capítulos marcados",
  contexts: ["page", "link", "selection"],
  documentUrlPatterns: PATTERNS
});

const send = (tabId, msg) => api.tabs.sendMessage(tabId, msg).catch(() => {});

api.contextMenus.onClicked.addListener((info, tab) => {
  if (!tab) return;
  if (info.menuItemId === "hc-copy-all") send(tab.id, { action: "copy-all" });
  if (info.menuItemId === "hc-copy-selected") send(tab.id, { action: "copy-selected" });
});

api.commands.onCommand.addListener(async (command) => {
  const [tab] = await api.tabs.query({ active: true, currentWindow: true });
  if (tab) send(tab.id, { action: command });
});

// El botón de la barra abre los ajustes
// (con peticiones de Seerr listas para bajar, el número verde: lleva a Peticiones)
api.browserAction.onClicked.addListener(async () => {
  const st = await globalThis.__uispaBadge?.state?.().catch(() => ({})) || {};
  if (st.req && !st.ds) api.tabs.create({ url: "https://www.hispashare.org/#peticiones" });
  else api.runtime.openOptionsPage();
});

// Copia de respaldo: el content script puede perder el "gesto de usuario"
// tras esperar la petición AJAX; el background tiene clipboardWrite.
api.runtime.onMessage.addListener((msg) => {
  if (msg?.action === "open-options") {
    // con «hash», directamente en un apartado (p. ej. «descargas/nas»)
    if (msg.hash) api.tabs.create({ url: api.runtime.getURL("options.html#" + msg.hash) });
    else api.runtime.openOptionsPage();
    return;
  }
  if (msg?.action !== "bg-copy") return;
  return navigator.clipboard.writeText(msg.text).then(() => ({ ok: true }), () => ({ ok: false }));
});
