// UIspa · OMDb (segundo plano), opcional: con tu clave gratuita de OMDb la ficha
// suma la nota de Rotten Tomatoes (crítica) y Metacritic, los votos de IMDb, los
// premios y, en las series, la nota de IMDb de cada capítulo (mapa de calor).
// La clave gratuita da 1000 consultas al día: todo se guarda unos días.
(() => {
  const api = typeof browser !== "undefined" ? browser : chrome;
  const BASE = "https://www.omdbapi.com/";
  const TTL = 7 * 24 * 3600e3, TTL_SEASON = 2 * 24 * 3600e3, MAX = 400;

  async function call(key, params) {
    const u = new URL(BASE);
    u.searchParams.set("apikey", key);
    for (const [k, v] of Object.entries(params)) if (v != null && v !== "") u.searchParams.set(k, v);
    let res;
    try { res = await fetch(u); }
    catch (_) { throw new Error(await (globalThis.__uispaNoReach?.(BASE, "No se puede conectar con OMDb") ?? "No se puede conectar con OMDb")); }
    if (res.status === 401) throw new Error("OMDb no acepta esa clave (¿la has activado desde el correo?)");
    const r = await res.json().catch(() => null);
    if (!r) throw new Error("OMDb respondió " + res.status);
    if (r.Response === "False") {
      if (/api key/i.test(r.Error || "")) throw new Error("OMDb no acepta esa clave (¿la has activado desde el correo?)");
      if (/limit/i.test(r.Error || "")) throw new Error("Se han acabado las consultas de hoy a OMDb");
      return null;   // no encontrado
    }
    return r;
  }

  // Caché en storage.local (sobrevive a cerrar el navegador)
  async function cached(id, ttl, fn) {
    const { omdbCache: c = {} } = await api.storage.local.get("omdbCache");
    const hit = c[id];
    if (hit && Date.now() - hit.at < ttl) return hit.data;
    const data = await fn();
    const { omdbCache: c2 = {} } = await api.storage.local.get("omdbCache");
    c2[id] = { at: Date.now(), data };
    const keys = Object.keys(c2);
    if (keys.length > MAX) keys.sort((a, b) => c2[a].at - c2[b].at).slice(0, keys.length - MAX).forEach((k) => delete c2[k]);
    await api.storage.local.set({ omdbCache: c2 });
    return data;
  }

  const num = (v) => (v && v !== "N/A" ? v : null);
  async function info(q) {
    const { omdbKey } = await api.storage.local.get("omdbKey");
    const key = String(omdbKey || "").trim();
    if (!key) return { configured: false };
    const type = q.type === "show" ? "series" : "movie";
    const id = q.imdb || `${type}:${q.title}:${q.year}`;
    const main = await cached("t:" + id, TTL, async () => {
      const r = await call(key, q.imdb ? { i: q.imdb } : { t: q.title, y: q.year, type });
      if (!r) return { found: false };
      const rt = (r.Ratings || []).find((x) => /rotten/i.test(x.Source))?.Value || null;
      const mc = (r.Ratings || []).find((x) => /metacritic/i.test(x.Source))?.Value || null;
      return {
        found: true, imdbID: r.imdbID, type: r.Type,
        imdbRating: num(r.imdbRating), imdbVotes: num(r.imdbVotes),
        rt, mc: mc ? mc.replace(/\/100$/, "") : num(r.Metascore),
        awards: num(r.Awards), totalSeasons: Number(r.totalSeasons) || 0
      };
    });
    const out = { configured: true, ...main };
    // notas de cada capítulo, temporada a temporada
    if (q.seasons && main.found && main.type === "series" && main.totalSeasons) {
      const n = Math.min(main.totalSeasons, 25);
      out.seasons = [];
      for (let s = 1; s <= n; s++) {
        const eps = await cached(`s:${main.imdbID}:${s}`, TTL_SEASON, async () => {
          const r = await call(key, { i: main.imdbID, Season: s });
          return (r?.Episodes || []).map((e) => ({ e: Number(e.Episode) || 0, t: e.Title, r: num(e.imdbRating) ? Number(e.imdbRating) : null })).filter((e) => e.e);
        }).catch(() => []);
        out.seasons.push({ s, eps });
      }
    }
    return out;
  }

  api.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg?.action === "omdb-info") {
      info(msg.query || {}).then(sendResponse, (e) => sendResponse({ configured: true, error: e.message }));
      return true;
    }
    if (msg?.action === "omdb-test") {
      call(String(msg.key || "").trim(), { i: "tt0111161" }).then((r) => sendResponse({ ok: !!r }), (e) => sendResponse({ ok: false, error: e.message }));
      return true;
    }
    if (msg?.action === "omdb-reset") { api.storage.local.remove("omdbCache").then(() => sendResponse({ ok: true })); return true; }
  });
})();
