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

  // Número en el icono de UIspa. Lo usan dos cosas: las descargas que han fallado
  // en Download Station (rojo, manda) y las peticiones de Seerr que ya se pueden
  // bajar (verde). Se guarda para que no se pierda cuando el segundo plano se duerme.
  const action = api.action || api.browserAction;
  async function badgeState() { try { return (await api.storage.local.get("uispaBadge")).uispaBadge || {}; } catch (_) { return {}; } }
  async function badgeSet(kind, info) {
    const st = await badgeState();
    if (info?.n) st[kind] = info; else delete st[kind];
    await api.storage.local.set({ uispaBadge: st }).catch(() => {});
    // rojo (fallos del NAS) manda; si no, el verde suma Peticiones y Novedades
    const green = (st.req?.n || 0) + (st.nov?.n || 0);
    const top = st.ds || (green ? { n: green, color: "#2fb26a",
      title: "UIspa: " + [st.nov?.title, st.req?.title].filter(Boolean).join(" · ") + " (pulsa para verlo)" } : null);
    try {
      if (top) { action?.setBadgeBackgroundColor?.({ color: top.color }); action?.setBadgeText?.({ text: String(top.n) }); }
      else action?.setBadgeText?.({ text: "" });
      action?.setTitle?.({ title: top?.title || "Ajustes de UIspa" });
    } catch (_) {}
  }
  globalThis.__uispaBadge = { set: badgeSet, state: badgeState };

  // Qué está configurado, solo sí o no: los scripts de la página no necesitan
  // ver las claves (y así no llegan a la pestaña de Hispashare)
  api.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg?.action !== "uispa-configured") return;
    api.storage.local.get(["seerrUrl", "seerrKey", "hsToken", "tmdbKey", "omdbKey"]).then((s) => sendResponse({
      seerr: !!(s.seerrUrl && s.seerrKey), hsToken: !!s.hsToken, tmdb: !!s.tmdbKey, omdb: !!s.omdbKey
    }), () => sendResponse({}));
    return true;
  });
})();
