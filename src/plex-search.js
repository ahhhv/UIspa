// UIspa · en las búsquedas, si cada resultado ya está en tu Plex / Jellyfin y en
// qué calidad («● En tu Plex · 1080p x265»), y si en Hispashare hay una versión
// mejor que la tuya («● En tu Plex en 720p · hay 1080p»).
// Solo en las búsquedas (en los listados serían demasiadas consultas).
// También lo usa el buscador del diseño Inmersivo (globalThis.__uispaPlexOf).
(() => {
  "use strict";
  const html = document.documentElement;
  if (!html.classList.contains("hcm")) return;
  const api = typeof browser !== "undefined" ? browser : (typeof chrome !== "undefined" ? chrome : null);
  const me = api?.runtime?.id || "uispa";
  if (html.dataset.uispaOwner && html.dataset.uispaOwner !== me) return;
  if (window.__uispaPlexSearch) return;
  window.__uispaPlexSearch = true;

  const RANK = { sd: 1, 720: 2, 1080: 3, "4k": 4 };
  const normRes = (r) => {
    r = String(r || "").toLowerCase();
    return r === "2160" || r === "uhd" || r === "4k" ? "4k" : r === "480" || r === "576" || r === "sd" ? "sd" : r;
  };
  const resLabel = (r) => (r === "4k" ? "4K" : r === "sd" ? "SD" : r ? r + "p" : "");
  const normCodec = (c) => {
    c = String(c || "").toLowerCase();
    return /265|hevc/.test(c) ? "x265" : /264|avc/.test(c) ? "x264" : /av1/.test(c) ? "AV1" : /vp9/.test(c) ? "VP9" : /xvid|divx|mpeg4/.test(c) ? "XviD" : "";
  };
  // la mejor resolución que se menciona en un texto («BDrip 1080p, UHDRip 2160p…»)
  function bestResIn(text) {
    let best = "";
    for (const m of String(text || "").matchAll(/\b(2160|1080|720|576|480)p\b|\b(4k|uhd)\b/gi)) {
      const r = normRes(m[2] || m[1]);
      if ((RANK[r] || 0) > (RANK[best] || 0)) best = r;
    }
    return best;
  }
  // la resolución más repetida entre tus archivos y su códec
  function mine(files) {
    const count = new Map();
    for (const f of files || []) { const r = normRes(f.res); if (r) count.set(r, (count.get(r) || 0) + 1); }
    const res = [...count.entries()].sort((a, b) => b[1] - a[1] || (RANK[b[0]] || 0) - (RANK[a[0]] || 0))[0]?.[0] || "";
    const codec = normCodec((files || []).find((f) => normRes(f.res) === res)?.codec);
    return { res, codec };
  }

  let pref = null;
  const prefP = api.storage.local.get("qualityPref").then((r) => { pref = r?.qualityPref || null; }, () => {});
  // ¿qué resolución quieres? la mejor que marcaste en «Calidad preferida»
  const wantRes = () => (pref?.res || []).map((r) => normRes(r === "2160" ? "4k" : r)).sort((a, b) => (RANK[b] || 0) - (RANK[a] || 0))[0] || "";

  const cache = new Map();
  // d: { title, year, type: "movie" | "series" | …, quality } → { text, upgrade, server } | null
  async function plexOf(d) {
    const key = `${d.type}|${d.title}|${d.year}`;
    if (cache.has(key)) return cache.get(key);
    const p = (async () => {
      await prefP;
      let r;
      try { r = await api.runtime.sendMessage({ action: "media-lookup", query: { title: d.title, year: Number(d.year) || null, type: d.type === "series" ? "show" : "movie" } }); }
      catch (_) { return null; }
      if (!r?.configured) return null;
      const hit = (r.results || []).find((x) => x.found);
      if (!hit) return { text: `No está en ${(r.results || []).map((x) => x.server).join(" ni en ") || "tu biblioteca"}`, none: true };
      const files = hit.episodes ? hit.episodes.flatMap((e) => e.files || (e.res || []).map((res) => ({ res }))) : hit.files || (hit.resolutions || []).map((res) => ({ res }));
      const { res, codec } = mine(files);
      const where = `En tu ${hit.server}`;
      const extra = hit.episodes ? ` · ${hit.episodes.length === 1 ? "1 capítulo" : hit.episodes.length + " capítulos"}` : "";
      // ¿hay en Hispashare algo mejor que lo tuyo (y que no pase de lo que quieres)?
      const avail = bestResIn(d.quality);
      const target = wantRes();
      const better = avail && res && (RANK[avail] || 0) > (RANK[res] || 0) && (!target || (RANK[avail] || 0) <= (RANK[target] || 0)) ? avail : "";
      if (better) return { text: `${where} en ${resLabel(res)} · hay ${resLabel(better)}`, upgrade: true };
      return { text: where + (res ? ` · ${[resLabel(res), codec].filter(Boolean).join(" ")}` : "") + extra };
    })();
    cache.set(key, p);
    return p;
  }
  globalThis.__uispaPlexOf = plexOf;

  // Página de resultados de búsqueda
  const isSearch = () => /[?&]view=advsearch\b/.test(location.search);
  if (!isSearch()) return;
  const done = new WeakSet();
  const queue = [];
  let busy = 0;
  function pump() {
    while (busy < 3 && queue.length) {
      const card = queue.shift();
      busy++;
      plexOf(card.__uispa).then((r) => {
        if (!r || !card.isConnected) return;
        const tag = document.createElement("div");
        tag.className = "hcm-plex-tag" + (r.upgrade ? " hcm-up" : r.none ? " hcm-none" : "");
        tag.textContent = "● " + r.text;
        const meta = card.querySelector(".card-meta");
        if (meta) meta.after(tag); else (card.querySelector(".card-overlay") || card).append(tag);
      }).finally(() => { busy--; pump(); });
    }
  }
  function scan() {
    for (const card of document.querySelectorAll("#hcm-root a.hcm-card")) {
      if (done.has(card) || !card.__uispa?.title) continue;
      done.add(card);
      queue.push(card);
    }
    pump();
  }
  scan();
  // los que llegan con el scroll infinito
  new MutationObserver(() => scan()).observe(document.getElementById("hcm-root") || document.body, { childList: true, subtree: true });
})();
