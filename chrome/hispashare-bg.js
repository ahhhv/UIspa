// UIspa · API oficial de Hispashare (segundo plano), para «🙋 Peticiones».
// Busca títulos por su código de IMDb y devuelve sus versiones con los enlaces.
// El token es personal: se guarda solo en este navegador (hsToken) y nunca se
// muestra ni se escribe en la consola. La API tiene un límite de peticiones por
// hora (compartido con cualquier otro programa que use el mismo token), así que
// las respuestas se guardan un rato y, si responde 429, no se vuelve a pedir
// hasta que pase el tiempo que indica.
(() => {
  const api = globalThis.browser || globalThis.chrome;
  const API = "https://api.hispashare.org";
  const TTL = 30 * 60 * 1000;
  const mem = new Map();
  let blockedUntil = 0;

  async function token(over) {
    if (over != null) return String(over).trim();
    const { hsToken } = await api.storage.local.get("hsToken");
    return String(hsToken || "").trim();
  }

  async function get(path, tok) {
    if (Date.now() < blockedUntil) {
      throw new Error(`Hispashare ha limitado las consultas: espera ${Math.ceil((blockedUntil - Date.now()) / 60000)} min`);
    }
    let res;
    try {
      res = await fetch(API + path, { headers: { Authorization: `Bearer ${tok}`, Accept: "application/json" }, credentials: "omit" });
    } catch (_) {
      throw new Error("No se puede conectar con la API de Hispashare");
    }
    if (res.status === 429) {
      const ra = Number.parseInt(res.headers.get("retry-after") || "", 10);
      blockedUntil = Date.now() + (Number.isFinite(ra) && ra > 0 ? ra : 600) * 1000;
      throw new Error("Hispashare ha limitado las consultas por ahora; se reintentará más tarde");
    }
    if (res.status === 401 || res.status === 403) throw new Error("El token de Hispashare no es válido");
    if (!res.ok) throw new Error("La API de Hispashare respondió con el error " + res.status);
    try { return await res.json(); } catch (_) { throw new Error("Respuesta no válida de la API de Hispashare"); }
  }

  async function byImdb(imdb, tokOver) {
    if (!/^tt\d+$/.test(imdb || "")) throw new Error("Código de IMDb no válido");
    const tok = await token(tokOver);
    if (!tok) return { configured: false, titles: [] };
    const hit = mem.get(imdb);
    if (!tokOver && hit && Date.now() - hit.at < TTL) return { configured: true, titles: hit.data };
    const body = await get(`/titles/imdb/${encodeURIComponent(imdb)}`, tok);
    const data = (Array.isArray(body?.data) ? body.data : []).map((t) => ({
      id: t.id, title: t.title || "", originalTitle: t.original_title || "", year: t.production_year || null, type: t.type || "",
      imdb: t.imdb_id || null,
      releases: (t.releases || []).map((r) => ({
        info: r.release_info || "", format: r.format || "", video: r.codec_video || "", audio: r.codec_audio || "",
        languages: Array.isArray(r.language) ? r.language : [], size: Number(r.size) || 0, date: r.date || null,
        elinks: (r.elinks || []).filter((l) => typeof l === "string")
      }))
    }));
    if (!tokOver) mem.set(imdb, { at: Date.now(), data });
    return { configured: true, titles: data };
  }

  globalThis.__uispaHs = { byImdb };

  api.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (globalThis.__uispaRefuse(msg, sender)) return;
    if (msg?.action === "hs-imdb") {
      byImdb(msg.imdb).then((r) => sendResponse({ ok: true, ...r }), (e) => sendResponse({ ok: false, error: e.message }));
      return true;
    }
    if (msg?.action === "hs-test") {
      // con un título cualquiera: lo que importa es que el token valga
      byImdb("tt0133093", msg.token).then((r) => sendResponse({ ok: true, found: r.titles.length }), (e) => sendResponse({ ok: false, error: e.message }));
      return true;
    }
    if (msg?.action === "hs-reset") { mem.clear(); blockedUntil = 0; sendResponse({ ok: true }); return false; }
  });
})();
