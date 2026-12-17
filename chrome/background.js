// UIspa · segundo plano común a Chrome, Firefox y Safari: menús contextuales,
// atajos, botón de la barra y copia al portapapeles. El resto del segundo plano
// (*-bg.js, core.js) se carga antes: en Chrome y Safari desde sw.js, en Firefox
// desde el manifiesto (scripts/build.js genera los dos).
(() => {
  const api = globalThis.browser || globalThis.chrome;
  const PATTERNS = [
    "*://hispashare.org/*", "*://*.hispashare.org/*",
    "*://hispashare.com/*", "*://*.hispashare.com/*"
  ];

  // Menús del botón derecho (se crean al instalar o actualizar; el navegador los guarda)
  function menus() {
    // chrome.* con llamada de vuelta funciona igual en los tres navegadores
    chrome.contextMenus.removeAll(() => {
      chrome.contextMenus.create({ id: "hc-copy-all", title: "Copiar todos los enlaces ed2k de la página", contexts: ["page", "link", "selection"], documentUrlPatterns: PATTERNS });
      chrome.contextMenus.create({ id: "hc-copy-selected", title: "Copiar los capítulos marcados", contexts: ["page", "link", "selection"], documentUrlPatterns: PATTERNS });
    });
  }
  api.runtime.onInstalled.addListener(menus);

  // Toque navideño: icono de la barra con gorro del 1 de diciembre al 6 de enero
  // (se quita en Ajustes › Apariencia). El de la lista de extensiones no cambia.
  const action = api.action || api.browserAction;
  async function xmasIcon() {
    const { look } = await api.storage.local.get("look").catch(() => ({}));
    const on = look?.xmas !== false && !!globalThis.__uispaCore?.xmas?.();
    const name = on ? "xmas" : "icon";
    await Promise.resolve(action?.setIcon?.({ path: { 16: `icons/${name}16.png`, 32: `icons/${name}32.png` } })).catch(() => {});
  }
  api.runtime.onStartup.addListener(xmasIcon);
  api.runtime.onInstalled.addListener(xmasIcon);
  api.storage.onChanged.addListener((ch, area) => { if (area === "local" && ch.look) xmasIcon(); });
  api.alarms.onAlarm.addListener((a) => { if (a.name === "uispa-xmas") xmasIcon(); });
  api.alarms.get("uispa-xmas").then((a) => a || api.alarms.create("uispa-xmas", { periodInMinutes: 360 }), () => {});
  xmasIcon();

  const send = (tabId, msg) => Promise.resolve(api.tabs.sendMessage(tabId, msg)).catch(() => {});
  api.contextMenus.onClicked.addListener((info, tab) => {
    if (!tab?.id) return;
    if (info.menuItemId === "hc-copy-all") send(tab.id, { action: "copy-all" });
    if (info.menuItemId === "hc-copy-selected") send(tab.id, { action: "copy-selected" });
  });
  api.commands.onCommand.addListener(async (command) => {
    const [tab] = await api.tabs.query({ active: true, currentWindow: true });
    if (tab?.id) send(tab.id, { action: command });
  });

  // El botón de la barra: con el número verde lleva a lo que hay para bajar
  // (Novedades de tus favoritos o Peticiones de Seerr); si no, a los ajustes
  (api.action || api.browserAction).onClicked.addListener(async () => {
    const st = await globalThis.__uispaBadge?.state?.().catch(() => ({})) || {};
    const page = !st.ds && (st.nov ? "novedades" : st.req ? "peticiones" : null);
    if (page) api.tabs.create({ url: `https://www.hispashare.org/#${page}` });
    else api.runtime.openOptionsPage();
  });

  // ------------------------------------------------------------ portapapeles
  // Chrome no deja copiar desde el service worker: lo hace offscreen-bg.js (solo
  // va en Chrome). Firefox y Safari copian directamente (si Safari no lo permite,
  // los botones de la página siguen copiando dentro del clic; solo fallarían los atajos).
  async function copy(text) {
    if (globalThis.__uispaOffscreenCopy) return globalThis.__uispaOffscreenCopy(text);
    try { await navigator.clipboard.writeText(text); return true; } catch (_) { return false; }
  }

  api.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg?.action === "open-options") {
      // con «hash», directamente en un apartado (p. ej. «descargas/nas»)
      if (msg.hash) api.tabs.create({ url: api.runtime.getURL("options.html#" + msg.hash) });
      else api.runtime.openOptionsPage();
      return;
    }
    if (msg?.action !== "bg-copy") return;
    copy(msg.text).then((ok) => sendResponse({ ok }), () => sendResponse({ ok: false }));
    return true;   // respuesta asíncrona
  });
})();
