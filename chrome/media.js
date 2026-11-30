// UIspa · marca en la ficha qué episodios (o qué película) ya están en tu
// servidor multimedia (Plex, Jellyfin, Emby o Kodi)
// y, si puede, qué versión exacta tienes. Con Kodi, además, deja ponerlo a reproducir.
(() => {
  "use strict";
  // Si hay otra copia de UIspa instalada (p. ej. una versión antigua), solo
  // trabaja la primera que llegó a la página; las demás se apartan.
  {
    const ext = typeof browser !== "undefined" ? browser : (typeof chrome !== "undefined" ? chrome : null);
    const me = ext?.runtime?.id || "uispa";
    const owner = document.documentElement.dataset.uispaOwner;
    if (owner && owner !== me) return;
    document.documentElement.dataset.uispaOwner = me;
  }
  if (window.__uispaPlex) return;
  window.__uispaPlex = true;
  if (!/[?&]view=title\b/.test(location.search)) return;

  const api = typeof browser !== "undefined" ? browser : chrome;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const txt = (el) => (el ? el.textContent.replace(/\s+/g, " ").trim() : "");

  // "Brothers 1x01 …", "S01E02", "1x01-02" → { s, e }
  function parseEpisode(name) {
    const m = name.match(/\b(\d{1,2})x(\d{1,3})\b/i) || name.match(/\bS(\d{1,2})\s*E(\d{1,3})\b/i);
    return m ? { s: Number(m[1]), e: Number(m[2]) } : null;
  }

  // "1,44 GB" / "700 MB" → bytes aproximados. Hispashare usa GB de 1024³.
  function parseSize(s) {
    const m = (s || "").replace(/\s+/g, " ").match(/([\d.,]+)\s*([KMGT])B/i);
    if (!m) return null;
    const n = parseFloat(m[1].replace(/\./g, "").replace(",", "."));
    const pow = { K: 1, M: 2, G: 3, T: 4 }[m[2].toUpperCase()];
    const decimals = (m[1].split(",")[1] || "").length;
    // margen = media unidad del último decimal mostrado (redondeo de la web)
    return { bytes: n * 1024 ** pow, tol: (0.5 * 10 ** -decimals + 0.001) * 1024 ** pow };
  }

  // Resolución de una versión a partir de su título ("WEB-DL 2160p HDR DV: mkv…")
  function groupRes(name) {
    const m = (name || "").match(/\b(2160|1080|720|576|480)p\b|\b(4k|uhd)\b/i);
    if (!m) return null;
    return m[2] || m[1] === "2160" ? "4k" : m[1] === "576" || m[1] === "480" ? "sd" : m[1];
  }
  // Códec de vídeo de una versión ("… mkv (x265-FLAC AC3)") o de un archivo del servidor
  const normCodec = (c) => {
    c = String(c || "").toLowerCase();
    return /265|hevc/.test(c) ? "hevc" : /264|avc/.test(c) ? "h264" : /av1/.test(c) ? "av1" : /vp9/.test(c) ? "vp9" : /xvid|divx|mpeg4/.test(c) ? "mpeg4" : "";
  };
  const groupCodec = (name) => normCodec(((name || "").match(/\b(x\.?26[45]|h\.?26[45]|hevc|avc|av1|vp9|xvid|divx)\b/i) || [])[0]);
  const codecLabel = (c) => ({ hevc: "x265", h264: "x264", av1: "AV1", vp9: "VP9", mpeg4: "XviD" }[c] || "");
  const normRes = (r) => {
    r = String(r || "").toLowerCase();
    return r === "2160" || r === "uhd" ? "4k" : r === "480" || r === "576" ? "sd" : r;
  };
  const resLabel = (r) => {
    r = normRes(r);
    return r === "4k" ? "4K" : r === "sd" ? "SD" : /^\d+$/.test(r) ? r + "p" : r.toUpperCase();
  };

  // Código de IMDb corregido a mano («¿No es esta?», bajo las notas de la ficha).
  // Se guarda por serie (vale para todas sus temporadas) o por película y año, y lo
  // usa todo: notas, tráiler, fondo, «ya lo tienes» y la carpeta del NAS.
  let fixes = {};
  const fixReady = api.storage.local.get("imdbFix").then((s) => { fixes = s.imdbFix || {}; }, () => {});
  const normT = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const fixKey = (type, t, year) => (type === "show" ? `show:${normT(t)}` : `movie:${normT(t)}:${year || ""}`);
  async function saveFix(info, imdb) {
    const { imdbFix: all = {} } = await api.storage.local.get("imdbFix");
    if (!imdb || imdb === info.hispaImdb) delete all[info.fixKey];
    else all[info.fixKey] = { imdb, title: info.title, year: info.year, at: Date.now() };
    await api.storage.local.set({ imdbFix: all });
    fixes = all;
  }
  globalThis.__uispaImdbFix = { set: saveFix, clear: (info) => saveFix(info, null) };

  // Datos del título a partir de la ficha original (también existe con el rediseño)
  // Lo usa también el recuadro del NAS (content.js) para proponer la carpeta.
  // __uispaTitleInfoReady espera a tener las correcciones de IMDb cargadas.
  globalThis.__uispaTitleInfo = () => titleInfo();
  globalThis.__uispaTitleInfoReady = () => fixReady.then(() => titleInfo());
  function titleInfo() {
    const r2 = $("td.R2");
    if (!r2) return null;
    const h1 = $("h1", r2);
    const small = txt($("small", h1));
    let title = txt(h1).replace(small, "").trim();
    title = title.replace(/\s*\((?:\d+[ªº]?\s*)?(?:Temporadas?|Miniserie|Serie|Completa|Parte)[^)]*\)\s*$/i, "").trim();
    const year = Number((small.match(/\d{4}/) || [])[0]) || null;
    const origP = $$("p.INFO", r2).find((p) => /T[íi]tulo original/i.test(txt($("strong", p))));
    const originalTitle = origP ? txt(origP).replace(/^.*?:\s*/, "").replace(/\s*\([^)]*\)\s*$/, "") : "";
    const hispaImdb = (($("a[href*='imdb.com/title/']")?.href || "").match(/tt\d+/) || [])[0] || null;
    const genreP = $$("p.INFO", r2).find((p) => /G[ée]nero/i.test(txt($("strong", p))));
    const isShow = /Series\s*>/i.test(txt(genreP)) || rows().some((r) => r.ep);
    const type = isShow ? "show" : "movie";
    const key = fixKey(type, originalTitle || title, year);
    const fixed = fixes[key]?.imdb || null;
    return { title, originalTitle, year, imdb: fixed || hispaImdb, hispaImdb, imdbFixed: !!fixed, fixKey: key, type };
  }

  // Filas de descarga con su episodio, tamaño y versión. Se localizan por el
  // enlace javascript:Download(ID,'0010…'), que existe tanto en series como en
  // películas (estas últimas no tienen casillas).
  function rows() {
    const seen = new Map();
    $$("a[href*='Download(']").forEach((a) => {
      const m = (a.getAttribute("href") || "").match(/Download\(\s*(\d+)\s*,\s*'([01]+)'/);
      if (!m) return;
      const i = m[2].indexOf("1");
      if (i < 0 || m[2].lastIndexOf("1") !== i) return;
      const k = m[1] + ":" + i;
      const prev = seen.get(k);
      if (prev) { if (!txt(prev.link) && txt(a)) prev.link = a; return; }
      seen.set(k, { link: a });
    });
    return [...seen.values()].map(({ link }) => {
      const row = link.closest("tr");
      const box = row?.closest("td[colspan]") || row?.closest("table")?.parentElement;
      const head = txt(box?.querySelector("h2"));
      return {
        row, link,
        group: head.replace(/:.*$/, ""),
        ep: parseEpisode(txt(link)),
        size: parseSize(txt(row?.querySelector("td.SIZE"))),
        res: groupRes(head),
        codec: groupCodec(head)
      };
    });
  }

  function badge(cls, text, title, srvId) {
    const b = document.createElement("span");
    b.className = "hc-plex " + cls + (srvId ? " hc-srv-" + srvId : "");
    b.textContent = text;
    if (title) b.title = title;
    return b;
  }
  function heroSlot() {
    const slot = $(".hcm-eyebrow") || $("td.R2 h1");
    if (slot && slot.matches("h1")) {
      // sin rediseño: contenedor propio debajo del título
      let box = $(".hc-plex-herobox");
      if (!box) { box = document.createElement("div"); box.className = "hc-plex-herobox"; slot.after(box); }
      return box;
    }
    return slot;
  }
  function putHero(el) {
    el.classList.add("hc-plex-hero");
    heroSlot()?.append(el);
  }

  // «▶ Ver en Kodi»: lo pone a reproducir en el aparato donde está Kodi
  function playButton(res, kind, id, label, title) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "hc-play hc-srv-" + res.id;
    b.textContent = label;
    b.title = title;
    b.addEventListener("click", async (ev) => {
      ev.preventDefault(); ev.stopPropagation();
      if (b.disabled) return;
      b.disabled = true;
      let r;
      try { r = await api.runtime.sendMessage({ action: "media-play", server: res.id, kind, id }); }
      catch (e) { r = { ok: false, error: e.message }; }
      b.disabled = false;
      const toast = globalThis.__uispaToast || (() => {});
      if (r?.ok) toast(`▶ Reproduciendo en ${r.server}`);
      else toast(`${res.server}: ${r?.error || "no se pudo reproducir"}`, true);
    });
    return b;
  }

  const sameFile = (row, files) => row.size && files.some((f) => f.size && Math.abs(f.size - row.size.bytes) <= row.size.tol);
  const what = (info) => (info.type === "movie" ? "esta película" : "este episodio");

  // Marca de una fila frente a los archivos que tienes en un servidor.
  // kind: yes (archivo idéntico) | same (misma calidad) | other (otra calidad) | missing
  function verdict(row, files, S, info) {
    if (!files) return { kind: "missing" };
    if (sameFile(row, files)) return { kind: "yes", cls: "hc-plex-yes", text: `✓ En ${S}`, title: `Tienes exactamente este archivo en ${S}` };
    // misma calidad = misma resolución y, si se conoce, mismo códec (x264 ≠ x265)
    const sameQuality = (f) => normRes(f.res) === row.res && (!row.codec || !normCodec(f.codec) || normCodec(f.codec) === row.codec);
    const codecDiffers = row.codec && files.some((f) => normRes(f.res) === row.res && normCodec(f.codec) && normCodec(f.codec) !== row.codec);
    const label = [...new Set(files.map((f) => [resLabel(f.res), codecDiffers ? codecLabel(normCodec(f.codec)) : ""].filter(Boolean).join(" ")).filter(Boolean))].join(", ");
    if (row.res && files.some(sameQuality)) {
      return { kind: "same", cls: "hc-plex-same", text: `≈ En ${S} (${label})`, title: `Tienes ${what(info)} en ${S} en la misma calidad, pero en otro archivo` };
    }
    return { kind: "other", cls: "hc-plex-other", text: label ? `En ${S} en ${label}` : `En ${S} (otra versión)`, title: `Tienes ${what(info)} en ${S}, pero en otra versión` };
  }

  const key = (s, e) => `${s}x${e}`;
  const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

  // Calcula las marcas de un servidor: veredicto por fila + resumen para la cabecera
  function analyse(res, info, all) {
    const S = res.server;
    if (res.error) return { hero: badge("hc-plex-err", `${S}: sin conexión`, res.error, res.id), rows: null };
    if (!res.found) return { hero: badge("hc-plex-no", `No está en tu ${S}`, "", res.id), rows: all.map((r) => (r.ep ? { kind: "missing" } : null)) };

    const exactByGroup = new Map();
    const count = (r) => exactByGroup.set(r.group, (exactByGroup.get(r.group) || 0) + 1);

    if (info.type === "movie") {
      const files = res.files || [];
      const anyExact = all.some((r) => sameFile(r, files));
      // Si alguna versión coincide exactamente, solo se marca esa
      const rows = all.map((r) => {
        if (anyExact) return sameFile(r, files) ? (count(r), verdict(r, files, S, info)) : null;
        return verdict(r, files, S, info);
      });
      const q = [...new Set((res.resolutions || []).map(resLabel))].join(", ");
      const which = [...exactByGroup.keys()][0];
      const hero = badge("hc-plex-yes", `✓ En tu ${S}` + (which ? ` · ${which}` : q ? ` (${q})` : ""),
        which ? `Tienes la versión «${which}» en ${S}` : `En tu ${S}${q ? " en " + q : ""}, pero no ninguna de estas versiones exactas`, res.id);
      const play = res.canPlay && res.play ? playButton(res, "movie", res.play, `▶ Ver en ${S}`, `Reproducir «${res.title}» en ${S}`) : null;
      return { hero, rows, play };
    }

    const have = new Map((res.episodes || []).map((x) => [key(x.s, x.e), x.files || []]));
    const playOf = new Map((res.episodes || []).filter((x) => x.play).map((x) => [key(x.s, x.e), x.play]));
    const pageEps = new Set();
    const rows = all.map((r) => {
      if (!r.ep) return null;
      const k = key(r.ep.s, r.ep.e);
      pageEps.add(k);
      const v = verdict(r, have.get(k), S, info);
      if (res.canPlay && playOf.has(k)) v.play = playOf.get(k);
      if (v.kind === "yes") count(r);
      return v;
    });
    const got = [...pageEps].filter((k) => have.has(k)).length;
    const cls = got === pageEps.size && got > 0 ? "hc-plex-yes" : got ? "hc-plex-part" : "hc-plex-no";
    const groups = [...exactByGroup.entries()].sort((a, b) => b[1] - a[1]);
    const suffix = groups.length === 1 ? ` · ${groups[0][0]}` : groups.length > 1 ? " · varias versiones" : "";
    const detail = groups.length ? ". Versiones que tienes: " + groups.map(([g, c]) => `«${g}» (${plural(c, "archivo")} idéntico${c === 1 ? "" : "s"})`).join(", ") : "";
    const hero = badge(cls, pageEps.size ? `En tu ${S}: ${got} de ${pageEps.size}${suffix}` : `✓ En tu ${S}`,
      `«${res.title}» en tu ${S}: ${plural(have.size, "episodio")} en total${detail}`, res.id);
    return { hero, rows };
  }

  async function run() {
    await fixReady;
    const info = titleInfo();
    if (!info) return;
    let res;
    try { res = await api.runtime.sendMessage({ action: "media-lookup", query: info }); } catch (_) { return; }
    if (!res || !res.configured || !res.results?.length) return; // sin servidores configurados: no se muestra nada

    const all = rows();
    const per = res.results.map((r) => ({ res: r, ...analyse(r, info, all) }));
    per.forEach((p) => { putHero(p.hero); if (p.play) heroSlot()?.append(p.play); });

    // Fila a fila: una marca por cada servidor que lo tiene; "Falta" si no está en ninguno
    const answered = per.filter((p) => p.rows);
    all.forEach((r, i) => {
      const vs = answered.map((p) => ({ v: p.rows[i], p }));
      const have = vs.filter(({ v }) => v && v.kind !== "missing");
      if (have.length) {
        have.forEach(({ v, p }) => {
          r.link.parentElement.append(badge(v.cls, v.text, v.title, p.res.id));
          if (v.play && r.ep) {
            const ep = `${r.ep.s}x${String(r.ep.e).padStart(2, "0")}`;
            r.link.parentElement.append(playButton(p.res, "episode", v.play, "▶", `Reproducir el ${ep} en ${p.res.server}`));
          }
        });
        // lo mejor que tienes de esa fila: yes (este archivo) > same (misma calidad) > other
        const rank = { yes: 3, same: 2, other: 1 };
        const best = have.map(({ v }) => v.kind).sort((a, b) => (rank[b] || 0) - (rank[a] || 0))[0];
        if (r.row) r.row.dataset.uispaHave = best;
      } else if (vs.some(({ v }) => v && v.kind === "missing")) {
        const names = answered.map((p) => p.res.server).join(" ni en ");
        r.link.parentElement.append(badge("hc-plex-no", "Falta", `No está en ${names}`));
        // capítulo que no tienes en ningún servidor: lo usan «Copiar / Al NAS los que faltan»
        if (r.ep && r.row) r.row.dataset.uispaMissing = "1";
      }
    });
    // Avisa al resto de UIspa (botones «los que faltan», resumen de versiones)
    document.documentElement.dataset.uispaMedia = "1";
    document.dispatchEvent(new CustomEvent("uispa-media"));
  }

  run();
})();
