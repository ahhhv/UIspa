// UIspa · conector de Plex (segundo plano).
// Devuelve los datos en el formato común que usa media-bg.js.
// Si una petición a un servidor propio falla, comprueba si es porque falta el
// permiso del navegador para esa dirección y devuelve un mensaje que lo diga.
globalThis.__uispaNoReach = async (url, fallback) => {
  const api = typeof browser !== "undefined" ? browser : chrome;
  try {
    const u = new URL(url);
    if (!(await api.permissions.contains({ origins: [`${u.protocol}//${u.hostname}/*`] })))
      return `El navegador no tiene permiso para acceder a ${u.host}. Ve a los ajustes de UIspa y pulsa «Guardar» en ese apartado para concederlo.`;
  } catch (_) {}
  return fallback;
};

// Órdenes que solo puede dar la página de ajustes de UIspa: probar una conexión
// con la dirección y la clave que se le pasen, o reiniciar sesiones. Los scripts
// que UIspa mete en Hispashare no las necesitan, así que no se les aceptan.
globalThis.__uispaSettingsOnly = new Set(["am-test", "am-reset", "ds-test", "ds-reset", "ds-libraries", "hs-test", "hs-reset",
  "media-test", "media-reset", "omdb-test", "omdb-reset", "seerr-test", "seerr-reset", "tmdb-test", "tmdb-reset"]);
globalThis.__uispaRefuse = (msg, sender) => {
  if (!globalThis.__uispaSettingsOnly.has(msg?.action)) return false;
  const api = typeof browser !== "undefined" ? browser : chrome;
  try { return !String(sender?.url || "").startsWith(api.runtime.getURL("")); } catch (_) { return true; }
};

(() => {
  const servers = (globalThis.__uispaServers = globalThis.__uispaServers || {});
  const TTL = 10 * 60 * 1000; // la biblioteca se vuelve a leer cada 10 min
  const mem = { sections: null, lists: new Map() };

  async function get(cfg, path, params = {}) {
    const u = new URL(cfg.url + path);
    for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
    let res;
    try {
      res = await fetch(u, {
        headers: {
          Accept: "application/json",
          "X-Plex-Token": cfg.token,
          "X-Plex-Product": "UIspa",
          "X-Plex-Client-Identifier": "uispa-extension"
        }
      });
    } catch (e) {
      throw new Error(await globalThis.__uispaNoReach(cfg.url, "No se puede conectar con el servidor Plex"));
    }
    if (res.status === 401) throw new Error("El token de Plex no es válido");
    if (!res.ok) throw new Error("Plex respondió con el error " + res.status);
    return (await res.json()).MediaContainer || {};
  }

  const fresh = (entry) => entry && Date.now() - entry.at < TTL;

  // Archivos de un elemento: solo tamaño exacto, resolución y códec (no se
  // envían rutas de tu servidor a la página)
  const filesOf = (m) => (m.Media || []).flatMap((x) =>
    (x.Part || []).map((p) => ({ size: Number(p.size) || 0, res: x.videoResolution || "", codec: x.videoCodec || "" })));

  async function sections(cfg) {
    if (fresh(mem.sections)) return mem.sections.data;
    const mc = await get(cfg, "/library/sections");
    const data = (mc.Directory || []).map((d) => ({ key: d.key, type: d.type, title: d.title, locations: (d.Location || []).map((l) => l.path).filter(Boolean) }));
    mem.sections = { at: Date.now(), data };
    return data;
  }

  async function list(cfg, section) {
    const hit = mem.lists.get(section.key);
    if (fresh(hit)) return hit.data;
    const mc = await get(cfg, `/library/sections/${section.key}/all`, {
      type: section.type === "show" ? 2 : 1,
      includeGuids: 1
    });
    const data = (mc.Metadata || []).map((m) => ({
      id: m.ratingKey,
      title: m.title,
      originalTitle: m.originalTitle,
      year: m.year,
      imdb: ((m.Guid || []).map((g) => g.id).find((g) => g.startsWith("imdb://")) || "").slice(7) || null,
      resolutions: (m.Media || []).map((x) => x.videoResolution).filter(Boolean),
      files: filesOf(m),
      section: section.key,
      // para los gustos de Descubrir
      genres: (m.Genre || []).map((g) => g.tag).filter(Boolean),
      directors: (m.Director || []).map((g) => g.tag).filter(Boolean),
      watched: Number(m.viewCount) > 0,
      rating: Number(m.userRating) || null
    }));
    mem.lists.set(section.key, { at: Date.now(), data });
    return data;
  }

  servers.plex = {
    name: "Plex",
    configured: (s) => !!(s.plexUrl && s.plexToken),
    config: (s) => ({ url: String(s.plexUrl).replace(/\/+$/, ""), token: String(s.plexToken).trim() }),

    // Todos los títulos del tipo pedido ("show" | "movie")
    async catalog(cfg, type) {
      const out = [];
      for (const s of await sections(cfg)) if (s.type === type) out.push(...(await list(cfg, s)));
      return out;
    },

    async episodes(cfg, item) {
      const mc = await get(cfg, `/library/metadata/${item.id}/allLeaves`);
      return (mc.Metadata || []).map((e) => ({
        s: e.parentIndex, e: e.index,
        res: (e.Media || []).map((x) => x.videoResolution).filter(Boolean),
        files: filesOf(e)
      }));
    },

    async movieFiles(_cfg, item) {
      return { resolutions: item.resolutions, files: item.files };
    },

    // Carpetas en el disco del servidor: la de la serie (si la hay) y las de las
    // bibliotecas de ese tipo, empezando por la del propio título.
    async folders(cfg, item, type) {
      const libs = (await sections(cfg)).filter((s) => s.type === type);
      libs.sort((a, b) => (b.key === item?.section) - (a.key === item?.section));
      let own = null;
      if (item && type === "show") {
        const mc = await get(cfg, `/library/metadata/${item.id}`);
        own = ((mc.Metadata || [])[0]?.Location || []).map((l) => l.path).find(Boolean) || null;
      }
      return { own, libraries: libs.flatMap((s) => s.locations.map((path) => ({ name: s.title, path }))) };
    },

    async test(cfg) {
      const root = await get(cfg, "/");
      const secs = (await get(cfg, "/library/sections")).Directory || [];
      return {
        name: root.friendlyName || "Plex",
        sections: secs.filter((s) => s.type === "show" || s.type === "movie").map((s) => ({ title: s.title, type: s.type }))
      };
    },

    reset() { mem.sections = null; mem.lists.clear(); },
    mem
  };
})();
