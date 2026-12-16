// UIspa · conexión con Seerr (segundo plano).
// Lee las peticiones que aún no están disponibles en tu servidor (pendientes o
// aprobadas) para que UIspa las busque en Hispashare y las mandes al NAS.
// Solo lee: no aprueba ni cambia nada en Seerr.
(() => {
  const api = globalThis.browser || globalThis.chrome;
  const KEYS = ["seerrUrl", "seerrKey"];
  const META_TTL = 24 * 3600 * 1000;
  const mem = { meta: new Map(), list: null };

  async function config(over) {
    const s = over || await api.storage.local.get(KEYS);
    if (!s.seerrUrl || !s.seerrKey) return null;
    return { url: String(s.seerrUrl).trim().replace(/\/+$/, "").replace(/\/api\/v1$/i, ""), key: String(s.seerrKey).trim() };
  }

  async function call(cfg, path, params = {}) {
    const q = new URLSearchParams(params).toString();
    let res;
    try {
      res = await fetch(`${cfg.url}/api/v1${path}${q ? "?" + q : ""}`, { headers: { "X-Api-Key": cfg.key, Accept: "application/json" }, credentials: "omit" });
    } catch (_) {
      throw new Error(await globalThis.__uispaNoReach(cfg.url, "No se puede conectar con Seerr"));
    }
    if (res.status === 401 || res.status === 403) throw new Error("La clave de API de Seerr no es válida");
    if (res.status === 404) throw new Error("Esa dirección no parece un Seerr (no responde su API)");
    if (!res.ok) throw new Error("Seerr respondió con el error " + res.status);
    try { return await res.json(); } catch (_) { throw new Error("Esa dirección no parece un Seerr"); }
  }

  const yearOf = (d) => Number(String(d || "").slice(0, 4)) || null;
  const poster = (p) => (p ? "https://image.tmdb.org/t/p/w185" + p : null);

  // Datos de la película o serie (título en español, año, IMDb, temporadas), en caché un día
  async function meta(cfg, type, tmdbId) {
    const k = `${type}:${tmdbId}`;
    const hit = mem.meta.get(k);
    if (hit && Date.now() - hit.at < META_TTL) return hit.data;
    const d = await call(cfg, `/${type}/${tmdbId}`, { language: "es" });
    const data = type === "movie"
      ? { title: d.title, originalTitle: d.originalTitle, year: yearOf(d.releaseDate), imdb: d.imdbId || d.externalIds?.imdbId || null, poster: poster(d.posterPath) }
      : { title: d.name, originalTitle: d.originalName, year: yearOf(d.firstAirDate), imdb: d.externalIds?.imdbId || null, poster: poster(d.posterPath),
          seasons: (d.seasons || []).map((s) => ({ n: s.seasonNumber, episodes: s.episodeCount || 0, year: yearOf(s.airDate), poster: poster(s.posterPath) })) };
    mem.meta.set(k, { at: Date.now(), data });
    return data;
  }

  // Peticiones sin disponer: una fila por película y por temporada pedida
  // (las temporadas que ya están en tu servidor no salen)
  async function requests() {
    const cfg = await config();
    if (!cfg) return { configured: false, items: [] };
    const all = [];
    for (let skip = 0; skip < 500; skip += 100) {
      const r = await call(cfg, "/request", { take: 100, skip, filter: "unavailable", sort: "added" });
      all.push(...(r.results || []));
      if ((r.results || []).length < 100) break;
    }
    const items = [];
    for (const req of all) {
      const m = req.media || {};
      if (!m.tmdbId || req.is4k) continue;
      const type = req.type === "tv" ? "tv" : "movie";
      let d;
      try { d = await meta(cfg, type, m.tmdbId); } catch (_) { continue; }
      const base = {
        reqId: req.id, type, tmdbId: m.tmdbId, title: d.title || d.originalTitle || "", originalTitle: d.originalTitle || "",
        year: d.year, imdb: m.imdbId || d.imdb || null, poster: d.poster,
        by: req.requestedBy?.displayName || req.requestedBy?.plexUsername || req.requestedBy?.username || "",
        at: req.createdAt || null, approved: req.status === 2
      };
      if (type === "movie") { items.push({ ...base, key: `m${m.tmdbId}` }); continue; }
      const have = new Map((m.seasons || []).map((s) => [s.seasonNumber, s.status]));
      for (const s of req.seasons || []) {
        if (have.get(s.seasonNumber) === 5) continue;   // esa temporada ya está disponible
        const info = (d.seasons || []).find((x) => x.n === s.seasonNumber) || {};
        items.push({ ...base, key: `t${m.tmdbId}s${s.seasonNumber}`, season: s.seasonNumber, episodes: info.episodes || 0,
          seasonYear: info.year || null, poster: info.poster || base.poster });
      }
    }
    // una misma temporada pedida por dos personas sale una vez
    const seen = new Map();
    for (const it of items) {
      const prev = seen.get(it.key);
      if (!prev) seen.set(it.key, it);
      else if (it.by && !prev.by.split(", ").includes(it.by)) prev.by += ", " + it.by;
    }
    return { configured: true, items: [...seen.values()] };
  }

  async function test(over) {
    const cfg = await config(over);
    if (!cfg) throw new Error("Falta la dirección o la clave de API");
    const me = await call(cfg, "/auth/me");
    const st = await call(cfg, "/status").catch(() => ({}));
    const r = await call(cfg, "/request", { take: 1, filter: "unavailable" }).catch(() => null);
    return { user: me.displayName || me.username || me.email || "", version: st.version || "", pending: r?.pageInfo?.results ?? null };
  }

  globalThis.__uispaSeerr = { requests };

  api.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (globalThis.__uispaRefuse(msg, sender)) return;
    if (msg?.action === "seerr-requests") {
      requests().then((r) => sendResponse({ ok: true, ...r }), (e) => sendResponse({ ok: false, error: e.message }));
      return true;
    }
    if (msg?.action === "seerr-test") {
      test({ seerrUrl: msg.url, seerrKey: msg.key }).then((r) => sendResponse({ ok: true, ...r }), (e) => sendResponse({ ok: false, error: e.message }));
      return true;
    }
    if (msg?.action === "seerr-reset") { mem.meta.clear(); sendResponse({ ok: true }); return false; }
  });
})();
