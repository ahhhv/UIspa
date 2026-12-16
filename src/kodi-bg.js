// UIspa · conector de Kodi (segundo plano).
// Kodi no es un servidor como Plex: cada aparato tiene su propia biblioteca (salvo
// que compartan una base de datos MySQL) y se consulta por su API JSON-RPC, que se
// activa en Ajustes → Servicios → Control → «Permitir control remoto por HTTP».
// Devuelve los datos en el formato común de media-bg.js y, además, puede poner a
// reproducir en Kodi una película o un episodio que ya tengas.
(() => {
  const servers = (globalThis.__uispaServers = globalThis.__uispaServers || {});
  const TTL = 10 * 60 * 1000;
  const mem = { lists: new Map(), sources: null };
  let seq = 0;

  const b64 = (s) => btoa(String.fromCharCode(...new TextEncoder().encode(s)));

  // Una llamada ([método, parámetros]) o varias a la vez ([[…], […]]): Kodi admite lotes
  async function rpc(cfg, calls) {
    const batch = Array.isArray(calls[0]);
    const body = (batch ? calls : [calls]).map(([method, params]) => ({ jsonrpc: "2.0", id: ++seq, method, params: params || {} }));
    const headers = { "Content-Type": "application/json", Accept: "application/json" };
    if (cfg.user || cfg.pass) headers.Authorization = "Basic " + b64(`${cfg.user}:${cfg.pass}`);
    let res;
    try {
      res = await fetch(cfg.url + "/jsonrpc", { method: "POST", headers, body: JSON.stringify(batch ? body : body[0]) });
    } catch (e) {
      throw new Error(await globalThis.__uispaNoReach(cfg.url, "No se puede conectar con Kodi. ¿Está encendido y con «Permitir control remoto por HTTP» activado?"));
    }
    if (res.status === 401) throw new Error("El usuario o la contraseña de Kodi no son correctos");
    if (!res.ok) throw new Error("Kodi respondió con el error " + res.status);
    const data = await res.json();
    const one = (r) => {
      if (r?.error) throw new Error("Kodi: " + (r.error.message || "error " + r.error.code));
      return r?.result;
    };
    if (!batch) return one(data);
    // en un lote, una petición fallida (un archivo que ya no existe) no tumba las demás
    const byId = new Map((Array.isArray(data) ? data : [data]).map((r) => [r.id, r]));
    return body.map((b) => { try { return one(byId.get(b.id)); } catch (_) { return null; } });
  }

  // Rutas como las ve Kodi → ruta normal, sin servidor ni credenciales:
  //   smb://usuario:clave@NAS/video/Series/ → /video/Series
  //   nfs://192.168.1.10/volume1/video/     → /volume1/video
  //   \\NAS\video\Series\                   → /video/Series
  //   stack://a.cd1.avi , a.cd2.avi         → la primera parte
  function localPath(p) {
    let s = String(p || "");
    if (/^stack:\/\//i.test(s)) s = s.slice(8).split(" , ")[0];
    s = s.replace(/\\/g, "/");
    const url = /^[a-z][a-z0-9+.-]*:\/\/[^/]*(\/.*)?$/i.exec(s);
    if (url) {
      try { s = decodeURIComponent(url[1] || "/"); } catch (_) { s = url[1] || "/"; }
    } else if (/^\/\/[^/]+/.test(s)) s = s.replace(/^\/\/[^/]+/, "");
    else s = s.replace(/^[a-z]:/i, "");
    s = s.replace(/\/+/g, "/").replace(/\/$/, "");
    return s || "/";
  }
  // ¿está «file» dentro de la carpeta «dir»? (rutas tal cual las da Kodi)
  const inside = (file, dir) => {
    const f = localPath(file), d = localPath(dir);
    return d === "/" || f === d || f.startsWith(d + "/");
  };

  function resOf(v) {
    if (!v) return "";
    const w = v.width || 0, h = v.height || 0;
    if (w >= 3200 || h >= 1800) return "4k";
    if (w >= 1700 || h >= 1000) return "1080";
    if (w >= 1200 || h >= 700) return "720";
    return w || h ? "sd" : "";
  }
  const videoOf = (x) => (x.streamdetails?.video || [])[0];
  const imdbOf = (x) => [x.uniqueid?.imdb, x.imdbnumber].find((v) => /^tt\d+$/.test(v || "")) || null;
  // tamaño exacto de cada archivo (Kodi no lo da con la biblioteca; se pide aparte, en lote)
  async function sizes(cfg, files) {
    const out = [];
    for (let i = 0; i < files.length; i += 100) {
      const part = files.slice(i, i + 100);
      const r = await rpc(cfg, part.map((file) => ["Files.GetFileDetails", { file: String(file).startsWith("stack://") ? String(file).slice(8).split(" , ")[0] : file, media: "video", properties: ["size"] }]));
      out.push(...r.map((x) => Number(x?.filedetails?.size) || 0));
    }
    return out;
  }

  async function sources(cfg) {
    if (mem.sources && Date.now() - mem.sources.at < TTL) return mem.sources.data;
    const r = await rpc(cfg, ["Files.GetSources", { media: "video" }]);
    const data = (r?.sources || []).filter((s) => s.file && !/^(addons|plugin|upnp|special|videodb|library|multipath):/i.test(s.file))
      .map((s) => ({ name: s.label, file: s.file }));
    mem.sources = { at: Date.now(), data };
    return data;
  }

  // Fuentes de vídeo que contienen títulos de ese tipo (Kodi no tiene «bibliotecas»)
  async function librariesOf(cfg, type, item) {
    const items = await servers.kodi.catalog(cfg, type);
    const libs = (await sources(cfg)).filter((s) => items.some((m) => m.path && inside(m.path, s.file)));
    if (item?.path) libs.sort((a, b) => inside(item.path, b.file) - inside(item.path, a.file));
    return libs;
  }

  servers.kodi = {
    name: "Kodi",
    configured: (s) => !!s.kodiUrl,
    config: (s) => ({
      url: String(s.kodiUrl).replace(/\/+$/, "").replace(/\/jsonrpc$/i, ""),
      user: String(s.kodiUser || "").trim(),
      pass: String(s.kodiPass || "")
    }),

    async catalog(cfg, type) {
      const hit = mem.lists.get(type);
      if (hit && Date.now() - hit.at < TTL) return hit.data;
      let data;
      if (type === "movie") {
        const r = await rpc(cfg, ["VideoLibrary.GetMovies", { properties: ["title", "originaltitle", "year", "imdbnumber", "uniqueid", "genre", "director", "playcount", "userrating", "file", "streamdetails"] }]);
        data = (r?.movies || []).map((m) => ({
          id: m.movieid, title: m.title || m.label, originalTitle: m.originaltitle, year: m.year || null,
          imdb: imdbOf(m), path: m.file || null,
          video: { res: resOf(videoOf(m)), codec: videoOf(m)?.codec || "" },
          genres: m.genre || [], directors: m.director || [],
          watched: Number(m.playcount) > 0, rating: Number(m.userrating) || null
        }));
      } else {
        const r = await rpc(cfg, ["VideoLibrary.GetTVShows", { properties: ["title", "originaltitle", "year", "imdbnumber", "uniqueid", "genre", "file"] }]);
        data = (r?.tvshows || []).map((m) => ({
          id: m.tvshowid, title: m.title || m.label, originalTitle: m.originaltitle, year: m.year || null,
          imdb: imdbOf(m), path: m.file || null, genres: m.genre || [], directors: [], watched: false, rating: null
        }));
      }
      mem.lists.set(type, { at: Date.now(), data });
      return data;
    },

    async episodes(cfg, item) {
      const r = await rpc(cfg, ["VideoLibrary.GetEpisodes", { tvshowid: item.id, properties: ["season", "episode", "file", "streamdetails"] }]);
      const eps = r?.episodes || [];
      const sz = await sizes(cfg, eps.map((e) => e.file)).catch(() => eps.map(() => 0));
      return eps.map((e, i) => {
        const v = videoOf(e);
        const res = resOf(v);
        return { s: e.season, e: e.episode, res: res ? [res] : [], files: [{ size: sz[i], res, codec: v?.codec || "" }], play: e.episodeid };
      });
    },

    async movieFiles(cfg, item) {
      const [size] = await sizes(cfg, item.path ? [item.path] : []).catch(() => [0]);
      const res = item.video?.res || "";
      return { resolutions: res ? [res] : [], files: [{ size: size || 0, res, codec: item.video?.codec || "" }], play: item.id };
    },

    // Carpetas: la de la serie (si la tienes) y las fuentes de vídeo con títulos de ese tipo
    async folders(cfg, item, type) {
      const libs = await librariesOf(cfg, type, item);
      const own = type === "show" && item?.path ? localPath(item.path) : null;
      return { own, libraries: libs.map((s) => ({ name: s.name, path: localPath(s.file) })) };
    },

    async test(cfg) {
      const [labels] = await rpc(cfg, [["XBMC.GetInfoLabels", { labels: ["System.FriendlyName"] }]]);
      const srcs = await sources(cfg);
      const [movies, shows] = [await this.catalog(cfg, "movie"), await this.catalog(cfg, "show")];
      const sections = [];
      for (const s of srcs) {
        if (movies.some((m) => m.path && inside(m.path, s.file))) sections.push({ title: s.name, type: "movie" });
        if (shows.some((m) => m.path && inside(m.path, s.file))) sections.push({ title: s.name, type: "show" });
      }
      return { name: labels?.["System.FriendlyName"] || "Kodi", sections, counts: { movie: movies.length, show: shows.length } };
    },

    // Pone a reproducir en Kodi una película o un episodio de su biblioteca
    async play(cfg, kind, id) {
      const n = Number(id);
      if (!Number.isInteger(n) || n <= 0) throw new Error("Elemento no válido");
      try { await rpc(cfg, ["Player.Open", { item: kind === "episode" ? { episodeid: n } : { movieid: n } }]); }
      catch (e) {
        // Kodi responde «Invalid params» si ya no tiene ese elemento en la biblioteca
        if (/invalid params/i.test(e.message)) { this.reset(); throw new Error("Kodi ya no tiene eso en su biblioteca. Recarga la ficha"); }
        throw e;
      }
      return true;
    },

    reset() { mem.lists.clear(); mem.sources = null; },
    mem,
    localPath
  };
})();
