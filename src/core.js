// UIspa · funciones comunes sin nada de la página: las usan la web (theme.js,
// discover.js, peticiones.js) y el segundo plano (peticiones-bg.js), para que
// la lista de «🙋 Peticiones» y el contador del icono den siempre lo mismo.
//   · Calidad de una versión y si encaja con la preferida.
//   · Búsqueda de una petición de Seerr en Hispashare (API por IMDb), sin lo
//     que ya está en el servidor multimedia.
(() => {
  if (globalThis.__uispaCore) return;

  // ------------------------------------------------------------ calidad preferida
  // Se lee de «WEB-DL 1080p: mkv (x264-AAC)» y de los datos de la versión.
  function qualityOf(text) {
    const t = String(text || "").toLowerCase();
    const res = /2160p|\b4k\b|\buhd\b/.test(t) ? "2160" : /1080[pi]/.test(t) ? "1080" : /720p/.test(t) ? "720" : "sd";
    const src = /reescal|upscal/.test(t) ? "upscale"
      : /remux/.test(t) ? "remux"
      : /web[ ._-]?dl/.test(t) ? "webdl"
      : /web[ ._-]?rip/.test(t) ? "webrip"
      : /b[dr][ ._-]?rip|blu[ ._-]?ray|\bbd\b/.test(t) ? "bdrip"
      : /hdtv/.test(t) ? "hdtv"
      : /dvd/.test(t) ? "dvdrip" : null;
    const codec = /\bav1\b/.test(t) ? "av1"
      : /x265|h\.?265|hevc/.test(t) ? "x265"
      : /x264|h\.?264|\bavc\b/.test(t) ? "x264"
      : /xvid|divx/.test(t) ? "xvid" : null;
    return { res, src, codec };
  }
  // Encaja si cumple todas las categorías marcadas (una categoría sin marcar vale
  // todo; si la versión no dice su origen o su códec, eso no la descarta)
  function matchesPref(q, pref) {
    const cats = ["res", "src", "codec"].filter((k) => pref?.[k]?.length);
    return cats.length > 0 && cats.every((k) => q[k] == null || pref[k].includes(q[k]));
  }

  // ------------------------------------------------------------ peticiones
  // Temporada y capítulos de un nombre de archivo, igual que hispashare-torznab:
  // «S02E05», «S02E05E06», «2x05», «2x05-06», o solo temporada («Temporada 2»)
  function parseEpisode(filename) {
    const name = String(filename || "").replace(/\.[a-z0-9]{2,4}$/i, "");
    const res = (s, e1, e2) => {
      const first = Number(e1), last = e2 !== undefined ? Number(e2) : first, eps = [];
      if (last > first && last - first < 50) for (let e = first; e <= last; e++) eps.push(e); else eps.push(first);
      return { season: Number(s), episodes: eps };
    };
    let m = /\bS(\d{1,2})[ ._-]?E(\d{1,3})(?:(?:[ ._-]?E|-)(\d{1,3}))?(?!\d)/i.exec(name);
    if (m) return res(m[1], m[2], m[3]);
    m = /(?:^|[^0-9a-z])(\d{1,2})x(\d{2,3})(?:(?:-|\s+al\s+|\s*&\s*)(?:\d{1,2}x)?(\d{2,3}))?(?!\d)/i.exec(name);
    if (m) return res(m[1], m[2], m[3]);
    m = /\b(?:temporada|temp\.?|season)\s*(\d{1,2})\b/i.exec(name) || /(?:^|[\s._-])T(\d{1,2})(?=$|[\s._-])/.exec(name) || /(?:^|[\s._-])S(\d{1,2})(?=$|[\s._-])/i.exec(name);
    if (m) return { season: Number(m[1]), pack: true };
    return null;
  }
  function fileOf(link) {
    const m = /^ed2k:\/\/\|file\|([^|]+)\|(\d+)\|/i.exec(String(link || ""));
    if (!m) return null;
    let name = m[1];
    try { name = decodeURIComponent(name); } catch (_) {}
    return { name, size: Number(m[2]) || 0 };
  }
  // Temporadas de una ficha por su nombre: «(2ª Temporada)», «(Temporada 2)»,
  // «(Temp. 2)», «(Temporadas 1-2-3)», «(Temporadas 1 a 3)», «(1ª y 2ª Temporadas)».
  // Dos números unidos por «a» o «-» son un rango; si no, una lista. Sin
  // números (o «Completa», «Miniserie»), null = todas.
  function seasonsOfTitle(name) {
    const t = String(name || "");
    const NUMS = "((?:\\d{1,2}[ªº]?\\s*(?:,|y|al|a|-|–)?\\s*)+)";
    const m = new RegExp("Temp(?:oradas?|\\.)?\\s*" + NUMS, "i").exec(t) || new RegExp(NUMS + "Temporadas?", "i").exec(t);
    if (!m) return null;
    const nums = (m[1].match(/\d{1,2}/g) || []).map(Number);
    if (!nums.length) return null;
    const range = nums.length === 2 && /\d\s*[ªº]?\s*(?:al?|-|–)\s*\d/i.test(m[1]) && nums[1] > nums[0] && nums[1] - nums[0] < 40;
    return new Set(range ? Array.from({ length: nums[1] - nums[0] + 1 }, (_, i) => nums[0] + i) : nums);
  }
  const isVideo = (n) => /\.(mkv|avi|mp4|m4v|ts|m2ts|mpe?g|wmv|mov|iso|divx|vob)$/i.test(n);

  // Lo que ya tienes en Plex, Jellyfin, Emby o Kodi (Seerr no siempre se entera)
  async function inServer(it, deps) {
    const r = await deps.lookup({ title: it.title, originalTitle: it.originalTitle, year: it.year, imdb: it.imdb, type: it.type === "tv" ? "show" : "movie" }).catch(() => null);
    const hits = (r?.results || []).filter((x) => x.found);
    if (!hits.length) return { all: false, eps: new Set(), server: "" };
    if (it.type === "movie") return { all: true, eps: new Set(), server: hits[0].server };
    const eps = new Set();
    hits.forEach((x) => (x.episodes || []).forEach((e) => { if (e.s === it.season) eps.add(e.e); }));
    return { all: it.episodes > 0 && eps.size >= it.episodes, eps, server: hits[0].server };
  }

  // Busca una petición en Hispashare por su código de IMDb. Resultado:
  // { found, href, versions: [{ name, links, files, bytes, pref, href }], have } o { found: false, why }
  // deps: lookup(query) (servidor multimedia), hsImdb(imdb) (API de Hispashare),
  //       origin (de Hispashare, para los enlaces a las fichas), qpref (calidad preferida)
  async function find(it, deps) {
    if (!it.imdb) return { found: false, why: "Seerr no da el código de IMDb de este título, así que no se puede buscar" };
    const have = await inServer(it, deps);
    if (have.all) return { found: false, inServer: true, why: `Ya está en ${have.server}` };
    const r = await deps.hsImdb(it.imdb).catch((e) => ({ ok: false, error: e.message }));
    if (!r?.ok) return { found: false, why: r?.error || "No se pudo consultar Hispashare", retry: true };
    if (!r.configured) return { found: false, why: "Falta tu token de Hispashare (Ajustes → 🙋 Seerr)", retry: true };
    let titles = r.titles.filter((t) => (it.type === "tv" ? t.type === "series" : t.type !== "series"));
    // Hispashare suele tener una ficha por temporada con el mismo IMDb: se descartan
    // las que dicen ser de otra temporada (si ninguna lo dice, valen todas)
    if (it.type === "tv") {
      const fit = titles.filter((t) => { const ss = seasonsOfTitle(t.title) || seasonsOfTitle(t.originalTitle); return !ss || ss.has(it.season); });
      const exact = fit.filter((t) => seasonsOfTitle(t.title)?.has(it.season));
      titles = exact.length ? exact : fit;
    }
    if (!titles.length) return { found: false, why: "Todavía no está en Hispashare" };
    const versions = [];
    for (const t of titles) {
      for (const rel of t.releases) {
        let files = rel.elinks.map((l) => ({ link: l, ...fileOf(l) })).filter((f) => f.name);
        let eps = null;
        if (it.type === "tv") {
          files = files.map((f) => ({ ...f, ep: parseEpisode(f.name) }));
          // si los nombres dicen la temporada, solo los de la pedida; si no, todos
          if (files.some((f) => f.ep)) files = files.filter((f) => f.ep && f.ep.season === it.season);
          // fuera los capítulos que ya tienes
          if (have.eps.size) files = files.filter((f) => !(f.ep?.episodes?.length && f.ep.episodes.every((e) => have.eps.has(e))));
          eps = new Set(files.flatMap((f) => f.ep?.episodes || []));
        }
        const videos = files.filter((f) => isVideo(f.name));
        if (!videos.length) continue;
        const href = `${deps.origin}/?view=title&id=${t.id}`;
        const q = qualityOf([rel.info, rel.format, rel.video].join(" "));
        versions.push({
          name: [rel.info, rel.format ? rel.format.toUpperCase() : "", rel.video, rel.audio].filter(Boolean).join(" · ") || "Versión sin nombre",
          links: files.map((f) => f.link), files: eps && eps.size ? eps.size : videos.length,
          bytes: files.reduce((n, f) => n + f.size, 0), pref: !!(deps.qpref && matchesPref(q, deps.qpref)), date: rel.date || "", href
        });
      }
    }
    versions.sort((x, y) => y.pref - x.pref || y.files - x.files || String(y.date).localeCompare(String(x.date)));
    const href = `${deps.origin}/?view=title&id=${titles[0].id}`;
    if (!versions.length) {
      return { found: false, href, why: it.type === "tv"
        ? (have.eps.size ? `Ya tienes en ${have.server} todo lo que hay en Hispashare de la temporada ${it.season}` : `En Hispashare no hay capítulos de la temporada ${it.season}`)
        : "La ficha de Hispashare no tiene descargas" };
    }
    return { found: true, href, title: titles[0].title, versions, have: have.eps.size, server: have.server };
  }


  // ------------------------------------------------------------ novedades de los favoritos
  // Capítulos de una serie favorita que hay en Hispashare y aún no tienes: ni en
  // el servidor multimedia ni enviados (deps.sent: hashes ed2k ya mandados).
  // Solo cuentan la temporada actual y las siguientes, nunca las antiguas:
  //   · la actual es la última de la que tienes algo en el servidor;
  //   · si no tienes nada, la última que hay publicada en Hispashare;
  //   · si el favorito es de una sola temporada («Temporada 4»), nunca antes de esa.
  // Solo archivos con su capítulo en el nombre y, si tienes calidad preferida,
  // solo las versiones que encajan.
  // f: { id, title, tag, originalTitle, year, imdb }; deps como en find() + sent
  async function novelties(f, deps) {
    if (!f.imdb) return { found: false, why: "Aún no se sabe su código de IMDb", retry: true };
    const r = await deps.hsImdb(f.imdb).catch((e) => ({ ok: false, error: e.message }));
    if (!r?.ok) return { found: false, why: r?.error || "No se pudo consultar Hispashare", retry: true };
    if (!r.configured) return { found: false, why: "Falta tu token de Hispashare (Ajustes → 🙋 Seerr)", retry: true };
    const titles = r.titles.filter((t) => t.type === "series");
    if (!titles.length) return { found: false, why: "No está en Hispashare como serie" };
    // lo que ya tienes en el servidor (todas las temporadas)
    const lr = await deps.lookup({ title: f.title, originalTitle: f.originalTitle || "", year: f.year || null, imdb: f.imdb, type: "show" }).catch(() => null);
    const hits = (lr?.results || []).filter((x) => x.found);
    const have = new Set(hits.flatMap((x) => (x.episodes || []).map((ep) => `${ep.s}x${ep.e}`)));
    // todos los archivos con su capítulo, para saber hasta qué temporada hay
    const rels = titles.flatMap((t) => t.releases.map((rel) => ({ t, rel,
      files: rel.elinks.map((l) => ({ link: l, ...fileOf(l) })).filter((x) => x.name && isVideo(x.name))
        .map((x) => ({ ...x, ep: parseEpisode(x.name), hash: (/\|([0-9a-f]{32})\|/i.exec(x.link) || [])[1]?.toUpperCase() }))
        .filter((x) => x.ep?.episodes) })));
    const own = seasonsOfTitle([f.title, f.tag].filter(Boolean).join(" "));
    const single = own && own.size === 1 ? [...own][0] : 0;
    const lastHave = Math.max(0, ...[...have].map((k) => Number(k.split("x")[0])));
    const lastOut = Math.max(0, ...rels.flatMap((x) => x.files.map((y) => y.ep.season)));
    const from = Math.max(single, lastHave || (single ? 0 : lastOut));
    const sent = deps.sent || new Set();
    // capítulos ya mandados en cualquier versión: no se vuelven a ofrecer en otra
    const sentEps = new Set(rels.flatMap((r) => r.files.filter((x) => sent.has(x.hash)).flatMap((x) => x.ep.episodes.map((e) => `${x.ep.season}x${e}`))));
    // La versión que sigues: la de los archivos que ya tienes (mismo tamaño exacto
    // que en el servidor, como «✓ Tienes esta versión» de la ficha); si no, la de tu
    // misma resolución y códec en la última temporada que tienes; si no, la última
    // que mandaste de esta serie desde Novedades.
    const mine = yours({ hits, lastHave, rels, lastSent: deps.lastSent || "" });
    const pref = deps.qpref && ["res", "src", "codec"].some((k) => deps.qpref[k]?.length) ? deps.qpref : null;
    const versions = [], allEps = new Set();
    let other = 0;
    for (const { t, rel, files: all } of rels) {
      const files = all.filter((x) => x.ep.season >= from)
        .filter((x) => !x.ep.episodes.every((e) => have.has(`${x.ep.season}x${e}`) || sentEps.has(`${x.ep.season}x${e}`)));
      if (!files.length) continue;
      const q = qualityOf([rel.info, rel.format, rel.video].join(" "));
      const isMine = mine.rel === rel ? mine.why : null;
      if (pref && !isMine && !matchesPref(q, pref)) { other++; continue; }
      const eps = new Set(files.flatMap((x) => x.ep.episodes.map((e) => `${x.ep.season}x${e}`)));
      eps.forEach((e) => allEps.add(e));
      versions.push({
        name: verName(rel), mine: isMine,
        links: files.map((x) => x.link), files: eps.size, bytes: files.reduce((n, x) => n + x.size, 0),
        pref: !!pref, date: rel.date || "", href: `${deps.origin}/?view=title&id=${t.id}`, eps: [...eps]
      });
    }
    versions.sort((x, y) => !!y.mine - !!x.mine || y.files - x.files || String(y.date).localeCompare(String(x.date)));
    const order = (a, b) => { const [s1, e1] = a.split("x").map(Number), [s2, e2] = b.split("x").map(Number); return s1 - s2 || e1 - e2; };
    const updated = Math.max(0, ...titles.map((t) => t.updated || 0));
    const base = { href: `${deps.origin}/?view=title&id=${f.id}`, have: have.size, server: hits[0]?.server || "", updated, from,
      yours: mine.rel ? verName(mine.rel) : null };
    if (!versions.length) return { ...base, found: false, why: other ? "Hay capítulos nuevos, pero no en tu calidad" : `Al día desde la temporada ${from || "actual"}` };
    return { ...base, found: true, versions, eps: [...allEps].sort(order) };
  }

  const verName = (rel) => [rel.info, rel.format ? rel.format.toUpperCase() : "", rel.video, rel.audio].filter(Boolean).join(" · ") || "Versión sin nombre";
  const normRes = (r) => { const t = String(r || "").toLowerCase(); return /2160|4k|uhd/.test(t) ? "2160" : /1080/.test(t) ? "1080" : /720/.test(t) ? "720" : t ? "sd" : ""; };
  const normCodec = (c) => { const t = String(c || "").toLowerCase(); return /hevc|265/.test(t) ? "x265" : /avc|264/.test(t) ? "x264" : /av1/.test(t) ? "av1" : ""; };
  // { rel, why: "exact" | "quality" | "sent" } o { rel: null }
  function yours({ hits, lastHave, rels, lastSent }) {
    const eps = hits.flatMap((x) => x.episodes || []);
    // primero en la última temporada que tienes (las antiguas pueden venir de otro pack)
    for (const pool of [eps.filter((ep) => ep.s === lastHave), eps]) {
      const sizes = new Set(pool.flatMap((ep) => (ep.files || []).map((x) => x.size)).filter(Boolean));
      let best = null, n = 0;
      for (const r of rels) {
        const k = r.files.filter((x) => x.size && sizes.has(x.size)).length;
        if (k > n || (k && k === n && String(r.rel.date) > String(best.rel.date))) { best = r; n = k; }
      }
      if (best) return { rel: best.rel, why: "exact" };
    }
    const recent = eps.filter((ep) => ep.s === lastHave).flatMap((ep) => ep.files || []);
    const res = new Set(recent.map((x) => normRes(x.res)).filter(Boolean)), codec = new Set(recent.map((x) => normCodec(x.codec)).filter(Boolean));
    if (res.size === 1 && codec.size === 1) {
      const same = rels.filter((r) => { const q = qualityOf([r.rel.info, r.rel.format, r.rel.video].join(" ")); return res.has(q.res) && codec.has(q.codec); });
      if (same.length === 1) return { rel: same[0].rel, why: "quality" };
    }
    const prev = lastSent && rels.find((r) => verName(r.rel) === lastSent);
    return prev ? { rel: prev.rel, why: "sent" } : { rel: null };
  }

  // ¿Toca volver a buscarla? Lo encontrado se guarda 6 h; lo que no está, 30 min;
  // si falló la consulta (sin conexión, límite de la API), 5 min.
  const TTL = { found: 6 * 3600e3, none: 30 * 60e3, retry: 5 * 60e3, list: 30 * 60e3 };
  const due = (m, now = Date.now()) => !m || now - (m.at || 0) > (m.found ? TTL.found : m.retry ? TTL.retry : TTL.none);
  // Las listas para bajar: encontradas, no enviadas y que no están ya en el servidor
  const readyKeys = (items, found, sent) => (items || []).filter((it) => found?.[it.key]?.found && !found[it.key].inServer && !sent?.[it.key]).map((it) => it.key);

    // Novedades sin descartar: la firma es la lista de capítulos; si sale alguno más, vuelve a avisar
  const novSig = (m) => (m?.eps || []).join(",");
  const novKeys = (found, dismissed) => Object.entries(found || {}).filter(([k, m]) => m?.found && dismissed?.[k] !== novSig(m)).map(([k]) => k);

  // ------------------------------------------------------------ toque navideño
  // Gorro en el logo e icono de la barra con gorro: del 1 de diciembre al 6 de enero.
  function xmas(d = new Date()) {
    const m = d.getMonth();
    return m === 11 || (m === 0 && d.getDate() <= 6);
  }

  globalThis.__uispaCore = { xmas, qualityOf, matchesPref, parseEpisode, fileOf, isVideo, seasonsOfTitle, find, novelties, novSig, novKeys, due, readyKeys, TTL };
})();
