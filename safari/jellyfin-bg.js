// UIspa · conectores de Jellyfin y Emby (segundo plano).
// Jellyfin nació de Emby y sus API son casi iguales: el mismo código sirve para
// los dos, cambiando la ruta base (Emby va en /emby), la forma de mandar la clave
// y las claves de los ajustes. Devuelven los datos en el formato común de media-bg.js.
(() => {
  const servers = (globalThis.__uispaServers = globalThis.__uispaServers || {});
  const TTL = 10 * 60 * 1000;

  function makeServer({ name, urlKey, keyKey, base = "", header }) {
  const mem = { lists: new Map() };

  async function get(cfg, path, params = {}) {
    const u = new URL(cfg.url + base + path);
    for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
    let res;
    try {
      res = await fetch(u, { headers: { Accept: "application/json", ...header(cfg.key) } });
    } catch (e) {
      throw new Error(await globalThis.__uispaNoReach(cfg.url, `No se puede conectar con el servidor ${name}`));
    }
    if (res.status === 401 || res.status === 403) throw new Error(`La clave de API de ${name} no es válida`);
    if (!res.ok) throw new Error(`${name} respondió con el error ${res.status}`);
    return res.json();
  }
  // Emby da las bibliotecas como lista o como { Items: [...] } según la versión
  const list = (r) => (Array.isArray(r) ? r : r?.Items || []);

  // Resolución a partir de la pista de vídeo (Jellyfin da ancho y alto)
  function resOf(source) {
    const v = (source.MediaStreams || []).find((s) => s.Type === "Video");
    if (!v) return "";
    const w = v.Width || 0, h = v.Height || 0;
    if (w >= 3200 || h >= 1800) return "4k";
    if (w >= 1700 || h >= 1000) return "1080";
    if (w >= 1200 || h >= 700) return "720";
    return w || h ? "sd" : "";
  }
  const codecOf = (source) => (source.MediaStreams || []).find((s) => s.Type === "Video")?.Codec || "";
  const filesOf = (item) => (item.MediaSources || []).map((s) => ({ size: Number(s.Size) || 0, res: resOf(s), codec: codecOf(s) }));

  const kinds = { show: "Series", movie: "Movie" };

  return {
    name,
    configured: (s) => !!(s[urlKey] && s[keyKey]),
    // sin barra final ni «/emby» o «/web…» si se pegó la dirección de la web
    config: (s) => ({ url: String(s[urlKey]).replace(/\/+$/, "").replace(/\/(emby|web)(\/.*)?$/i, ""), key: String(s[keyKey]).trim() }),

    async catalog(cfg, type) {
      const hit = mem.lists.get(type);
      if (hit && Date.now() - hit.at < TTL) return hit.data;
      const r = await get(cfg, "/Items", {
        Recursive: "true",
        IncludeItemTypes: kinds[type],
        Fields: "ProviderIds,ProductionYear,OriginalTitle,Path,Genres" + (type === "movie" ? ",People" : "")
      });
      const data = (r.Items || []).map((m) => ({
        id: m.Id,
        title: m.Name,
        originalTitle: m.OriginalTitle,
        year: m.ProductionYear,
        imdb: (m.ProviderIds && (m.ProviderIds.Imdb || m.ProviderIds.IMDB)) || null,
        path: m.Path || null,
        // para los gustos de ¿Qué veo esta noche? (lo visto no llega con una clave de API)
        genres: m.Genres || [],
        directors: (m.People || []).filter((x) => x.Type === "Director").map((x) => x.Name),
        watched: !!(m.UserData && (m.UserData.Played || m.UserData.PlayCount > 0)),
        rating: null
      }));
      mem.lists.set(type, { at: Date.now(), data });
      return data;
    },

    async episodes(cfg, item) {
      const r = await get(cfg, `/Shows/${item.id}/Episodes`, { Fields: "MediaSources" });
      return (r.Items || [])
        .filter((e) => e.LocationType !== "Virtual") // episodios que faltan pero el servidor conoce
        .map((e) => {
          const files = filesOf(e);
          return { s: e.ParentIndexNumber, e: e.IndexNumber, res: files.map((f) => f.res).filter(Boolean), files };
        });
    },

    async movieFiles(cfg, item) {
      const r = await get(cfg, "/Items", { Ids: item.id, Fields: "MediaSources" });
      const files = filesOf((r.Items || [])[0] || {});
      return { resolutions: files.map((f) => f.res).filter(Boolean), files };
    },

    // Carpetas en el disco del servidor: la de la serie y las de las bibliotecas
    async folders(cfg, item, type) {
      const want = type === "show" ? "tvshows" : "movies";
      const vf = list(await get(cfg, "/Library/VirtualFolders"));
      const libraries = vf.filter((f) => f.CollectionType === want)
        .flatMap((f) => (f.Locations || []).map((path) => ({ name: f.Name, path })));
      const own = type === "show" ? item?.path || null : null;
      // la biblioteca que contiene el título, primero
      if (item?.path) libraries.sort((a, b) => item.path.startsWith(b.path) - item.path.startsWith(a.path));
      return { own, libraries };
    },

    async test(cfg) {
      const info = await get(cfg, "/System/Info");
      const folders = list(await get(cfg, "/Library/VirtualFolders"));
      const map = { tvshows: "show", movies: "movie" };
      return {
        name: info.ServerName || name,
        sections: folders.filter((f) => map[f.CollectionType]).map((f) => ({ title: f.Name, type: map[f.CollectionType] }))
      };
    },

    reset() { mem.lists.clear(); },
    mem
  };
  }

  servers.jellyfin = makeServer({
    name: "Jellyfin", urlKey: "jfUrl", keyKey: "jfKey",
    header: (key) => ({ Authorization: `MediaBrowser Client="UIspa", Device="Navegador", DeviceId="uispa-extension", Version="1.0", Token="${key}"` })
  });
  servers.emby = makeServer({
    name: "Emby", urlKey: "embyUrl", keyKey: "embyKey", base: "/emby",
    header: (key) => ({ "X-Emby-Token": key })
  });
})();
