// UIspa · API oficial de Hispashare (segundo plano), para «🙋 Peticiones» y
// «⭐ Novedades». El token es personal: se guarda solo en este navegador
// (hsToken) y nunca se muestra ni se escribe en la consola.
//
// La API tiene un límite de consultas por hora, compartido con cualquier otro
// programa que use el mismo token (hispashare-torznab, por ejemplo), así que:
//   · cada título consultado se guarda (hsCache) y se reaprovecha: lo tuyo (qué
//     tienes en el servidor, qué has enviado) se recalcula sin volver a preguntar;
//   · la búsqueda en segundo plano solo pide el listado de lo último actualizado
//     (latest) y consulta en detalle lo que coincide con lo tuyo;
//   · se apunta cuántas consultas quedan (cabeceras RateLimit) y, si quedan
//     pocas, la búsqueda automática se salta la pasada (low);
//   · si responde 429, no se vuelve a pedir hasta que pase el tiempo que indica.
(() => {
  const api = globalThis.browser || globalThis.chrome;
  const API = "https://api.hispashare.org";
  const TTL = 30 * 60 * 1000;                 // al abrir las páginas: se reutiliza media hora
  const CACHE_MAX = 200, CACHE_DAYS = 14;
  let blockedUntil = 0;
  let quota = { limit: null, remaining: null, at: 0 };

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
    // cuántas consultas quedan en esta hora
    const rem = res.headers.get("ratelimit-remaining"), lim = res.headers.get("ratelimit-limit");
    if (rem !== null) {
      quota = { limit: lim !== null ? Number(lim) : null, remaining: Number(rem), at: Date.now() };
      api.storage.local.set({ hsQuota: quota }).catch(() => {});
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

  // ¿Quedan pocas consultas? (lo mismo que avisa hispashare-torznab: un 15 %, y al menos 10)
  async function low() {
    if (Date.now() < blockedUntil) return true;
    let q = quota;
    if (!q.at) { try { q = (await api.storage.local.get("hsQuota")).hsQuota || q; } catch (_) {} }
    if (q.remaining == null || Date.now() - q.at > 3600e3) return false;   // de hace más de una hora: ya se ha renovado
    return q.remaining <= Math.max(10, (q.limit || 0) * 0.15);
  }

  // ---- caché guardada de los títulos consultados
  async function cacheGet(imdb) {
    const { hsCache = {} } = await api.storage.local.get("hsCache");
    return hsCache[imdb] || null;
  }
  async function cachePut(imdb, data) {
    const { hsCache = {} } = await api.storage.local.get("hsCache");
    hsCache[imdb] = { at: Date.now(), data };
    const keys = Object.keys(hsCache).filter((k) => Date.now() - hsCache[k].at < CACHE_DAYS * 864e5)
      .sort((a, b) => hsCache[b].at - hsCache[a].at).slice(0, CACHE_MAX);
    await api.storage.local.set({ hsCache: Object.fromEntries(keys.map((k) => [k, hsCache[k]])) });
  }

  const mapTitle = (t) => ({
    id: t.id, title: t.title || "", originalTitle: t.original_title || "", year: t.production_year || null, type: t.type || "",
    imdb: t.imdb_id || null, updated: Date.parse(t.updated_at || "") || 0,
    releases: (t.releases || []).map((r) => ({
      info: r.release_info || "", format: r.format || "", video: r.codec_video || "", audio: r.codec_audio || "",
      languages: Array.isArray(r.language) ? r.language : [], size: Number(r.size) || 0, date: r.date || null,
      elinks: (r.elinks || []).filter((l) => typeof l === "string")
    }))
  });

  // Títulos con ese IMDb. opts.cached: vale lo guardado aunque sea antiguo (la
  // búsqueda en segundo plano ya sabe por el listado que no ha cambiado).
  async function byImdb(imdb, tokOver, opts = {}) {
    if (!/^tt\d+$/.test(imdb || "")) throw new Error("Código de IMDb no válido");
    const tok = await token(tokOver);
    if (!tok) return { configured: false, titles: [] };
    if (tokOver == null && !opts.force) {
      const hit = await cacheGet(imdb);
      if (hit && (opts.cached || Date.now() - hit.at < TTL)) return { configured: true, titles: hit.data, cached: true };
    }
    const body = await get(`/titles/imdb/${encodeURIComponent(imdb)}`, tok);
    const data = (Array.isArray(body?.data) ? body.data : []).map(mapTitle);
    if (tokOver == null) await cachePut(imdb, data);
    return { configured: true, titles: data };
  }

  // Lo actualizado desde «since» (ms): { titles: [{ id, imdb, type, title, updated }], complete }.
  // Una página casi siempre basta; si hay mucho movimiento, como mucho maxPages
  // (y complete: false, para que quien llama lo tenga en cuenta).
  async function latest(since, maxPages = 3) {
    const tok = await token();
    if (!tok) return { titles: [], complete: false, configured: false };
    const titles = [];
    let cursor = null;
    for (let page = 0; page < maxPages; page++) {
      const q = new URLSearchParams({ sort_by: "updated_at", sort_order: "desc" });
      if (cursor) q.set("cursor", cursor);
      const body = await get(`/titles?${q}`, tok);
      const list = Array.isArray(body?.data) ? body.data : [];
      for (const t of list) {
        const updated = Date.parse(t.updated_at || "") || 0;
        if (updated && updated < since) return { titles, complete: true, configured: true };
        titles.push({ id: t.id, imdb: t.imdb_id || null, type: t.type || "", title: t.title || "", updated });
      }
      if (!body?.has_more || !body?.next_cursor) return { titles, complete: true, configured: true };
      cursor = body.next_cursor;
    }
    return { titles, complete: false, configured: true };
  }

  // IMDb de una ficha (favoritos guardados antes de la 5.0, que no lo tenían):
  // una búsqueda por su título en el listado, que trae el número de ficha y el IMDb
  async function imdbOfFicha(id, title) {
    const tok = await token();
    if (!tok || !title) return null;
    const q = new URLSearchParams({ q: String(title).replace(/\s*\([^)]*\)\s*$/, "").trim(), sort_by: "updated_at", sort_order: "desc" });
    const body = await get(`/titles?${q}`, tok);
    const hit = (Array.isArray(body?.data) ? body.data : []).find((t) => String(t.id) === String(id));
    return hit?.imdb_id || null;
  }

  globalThis.__uispaHs = { byImdb, latest, low, imdbOfFicha, quota: () => quota };

  api.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (globalThis.__uispaRefuse(msg, sender)) return;
    if (msg?.action === "hs-imdb") {
      byImdb(msg.imdb).then((r) => sendResponse({ ok: true, ...r }), (e) => sendResponse({ ok: false, error: e.message }));
      return true;
    }
    if (msg?.action === "hs-test") {
      // con un título cualquiera: lo que importa es que el token valga
      byImdb("tt0133093", msg.token).then((r) => sendResponse({ ok: true, found: r.titles.length, quota }), (e) => sendResponse({ ok: false, error: e.message }));
      return true;
    }
    if (msg?.action === "hs-reset") {
      blockedUntil = 0; quota = { limit: null, remaining: null, at: 0 };
      api.storage.local.remove(["hsCache", "hsQuota", "hsScanAt"]).then(() => sendResponse({ ok: true }), () => sendResponse({ ok: true }));
      return true;
    }
  });
})();
