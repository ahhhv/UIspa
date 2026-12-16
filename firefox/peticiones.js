// UIspa · «Peticiones»: lo que tú o tu familia habéis pedido en Seerr y aún no
// está en tu servidor, buscado en Hispashare para mandarlo al NAS de un clic.
//   · Seerr → (seerr-bg.js) peticiones pendientes o aprobadas sin disponer.
//   · Hispashare → cada una se busca con la API oficial por su código de IMDb
//     (hispashare-bg.js, con tu token); en las series, solo los capítulos de la
//     temporada pedida que aún no tienes en Plex, Jellyfin, Emby o Kodi.
//   · Lo que ya está en tu servidor (aunque Seerr no lo sepa) no sale.
//   · Download Station → «Mandar al NAS» con la versión de tu calidad (o la que
//     elijas), con la comprobación y los reintentos de siempre.
// En Seerr no se toca nada: cuando Plex lo detecta, Seerr la da por disponible
// y desaparece sola de la lista. Se abre con «🙋 Peticiones» (dirección #peticiones).
(() => {
  "use strict";
  const html = document.documentElement;
  if (!html.classList.contains("hcm") || !document.getElementById("hcm-root")) return;
  const api = typeof browser !== "undefined" ? browser : (typeof chrome !== "undefined" ? chrome : null);
  const me = api?.runtime?.id || "uispa";
  if (html.dataset.uispaOwner && html.dataset.uispaOwner !== me) return;
  if (window.__uispaRequests) return;
  window.__uispaRequests = true;
  const U = globalThis.__uispa || {};
  if (!U.rowData || !U.listRows || !api?.storage) return;

  // ------------------------------------------------------------ utilidades
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const txt = (el) => (el ? el.textContent.replace(/\s+/g, " ").trim() : "");
  function h(tag, attrs = {}, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else if (k === "class") el.className = v;
      else if (k === "hidden") el.hidden = !!v;
      else el.setAttribute(k, v === true ? "" : v);
    }
    for (const k of kids.flat(Infinity)) if (k != null && k !== false) el.append(k);
    return el;
  }
  const abs = (href) => new URL(href, location.origin).href;
  const norm = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/&/g, " y ").replace(/[^a-z0-9]+/g, " ").trim();
  const toast = (m, err) => (globalThis.__uispaToast || (() => {}))(m, err);
  const fmtDate = (iso) => { const d = new Date(iso); return isNaN(d) ? "" : d.toLocaleDateString("es-ES", { day: "numeric", month: "numeric" }); };
  const GiB = 1024 ** 3;

  const fmtSize = (b) => !b ? "" : b >= GiB ? (b / GiB).toFixed(1).replace(".", ",") + " GB" : b >= 1024 ** 2 ? Math.round(b / 1024 ** 2) + " MB" : Math.max(1, Math.round(b / 1024)) + " KB";

  // ------------------------------------------------------------ almacenamiento
  // seerrFound: { clave: { at, found, href, title, tag, versions, why } } (lo encontrado en Hispashare)
  // seerrSent:  { clave: { at, version } }   (lo que ya mandaste desde aquí)
  const FOUND_TTL = 6 * 3600 * 1000, NONE_TTL = 30 * 60 * 1000, LIST_TTL = 30 * 60 * 1000;
  let configured = false, hasToken = false, qpref = null, match = {}, sent = {}, items = [], lastList = 0, listError = "";
  async function loadStore() {
    const r = await api.storage.local.get(["seerrUrl", "seerrKey", "hsToken", "qualityPref", "seerrFound", "seerrSent", "seerrList"]);
    configured = !!(r.seerrUrl && r.seerrKey);
    hasToken = !!r.hsToken;
    qpref = r.qualityPref || null;
    match = r.seerrFound || {};
    sent = r.seerrSent || {};
    if (r.seerrList?.items) { items = r.seerrList.items; lastList = r.seerrList.at || 0; }
  }
  const saveMatch = () => api.storage.local.set({ seerrFound: match }).catch(() => {});
  const saveSent = () => api.storage.local.set({ seerrSent: sent }).catch(() => {});

  // ------------------------------------------------------------ Hispashare (API)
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
  async function inServer(it) {
    const r = await api.runtime.sendMessage({ action: "media-lookup", query: {
      title: it.title, originalTitle: it.originalTitle, year: it.year, imdb: it.imdb, type: it.type === "tv" ? "show" : "movie" } }).catch(() => null);
    const hits = (r?.results || []).filter((x) => x.found);
    if (!hits.length) return { all: false, eps: new Set(), server: "" };
    if (it.type === "movie") return { all: true, eps: new Set(), server: hits[0].server };
    const eps = new Set();
    hits.forEach((x) => (x.episodes || []).forEach((e) => { if (e.s === it.season) eps.add(e.e); }));
    return { all: it.episodes > 0 && eps.size >= it.episodes, eps, server: hits[0].server };
  }

  // Busca una petición en Hispashare por su código de IMDb. Resultado:
  // { found, href, versions: [{ name, links, files, bytes, pref }], have } o { found: false, why }
  async function find(it) {
    if (!it.imdb) return { found: false, why: "Seerr no da el código de IMDb de este título, así que no se puede buscar" };
    const have = await inServer(it);
    if (have.all) return { found: false, inServer: true, why: `Ya está en ${have.server}` };
    const r = await api.runtime.sendMessage({ action: "hs-imdb", imdb: it.imdb }).catch((e) => ({ ok: false, error: e.message }));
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
        const href = `${location.origin}/?view=title&id=${t.id}`;
        const q = U.qualityOf ? U.qualityOf([rel.info, rel.format, rel.video].join(" ")) : null;
        versions.push({
          name: [rel.info, rel.format ? rel.format.toUpperCase() : "", rel.video, rel.audio].filter(Boolean).join(" · ") || "Versión sin nombre",
          links: files.map((f) => f.link), files: eps && eps.size ? eps.size : videos.length,
          bytes: files.reduce((n, f) => n + f.size, 0), pref: !!(q && qpref && U.matchesPref?.(q, qpref)), date: rel.date || "", href
        });
      }
    }
    versions.sort((x, y) => y.pref - x.pref || y.files - x.files || String(y.date).localeCompare(String(x.date)));
    const href = `${location.origin}/?view=title&id=${titles[0].id}`;
    if (!versions.length) {
      return { found: false, href, why: it.type === "tv"
        ? (have.eps.size ? `Ya tienes en ${have.server} todo lo que hay en Hispashare de la temporada ${it.season}` : `En Hispashare no hay capítulos de la temporada ${it.season}`)
        : "La ficha de Hispashare no tiene descargas" };
    }
    return { found: true, href, title: titles[0].title, versions, have: have.eps.size, server: have.server };
  }

  // ------------------------------------------------------------ comprobar
  let running = null;
  async function refresh({ force = false, onItem } = {}) {
    if (running) return running;
    running = (async () => {
      if (force || Date.now() - lastList > LIST_TTL || !items.length) {
        const r = await api.runtime.sendMessage({ action: "seerr-requests" }).catch((e) => ({ ok: false, error: e.message }));
        if (!r?.ok) { listError = r?.error || "No se pudo leer Seerr"; return; }
        listError = "";
        items = r.items || [];
        lastList = Date.now();
        await api.storage.local.set({ seerrList: { at: lastList, items } });
        // lo que ya no está pedido (o ya está en tu servidor) se olvida
        const keys = new Set(items.map((i) => i.key));
        for (const k of Object.keys(match)) if (!keys.has(k)) delete match[k];
        for (const k of Object.keys(sent)) if (!keys.has(k)) delete sent[k];
        saveMatch(); saveSent();
      }
      const todo = items.filter((it) => {
        const m = match[it.key];
        return force || !m || Date.now() - m.at > (m.found ? FOUND_TTL : m.retry ? 5 * 60 * 1000 : NONE_TTL);
      });
      let i = 0;
      const worker = async () => {
        while (i < todo.length) {
          const it = todo[i++];
          let m;
          try { m = await find(it); } catch (e) { m = { found: false, why: e.message }; }
          match[it.key] = { at: Date.now(), ...m };
          saveMatch();
          onItem?.(it);
          paintBadge();
        }
      };
      await Promise.all([worker(), worker()]);
    })().finally(() => { running = null; });
    return running;
  }

  // ------------------------------------------------------------ barra de arriba
  let topBtn = null;
  const visible = () => items.filter((it) => !match[it.key]?.inServer);
  const readyCount = () => visible().filter((it) => match[it.key]?.found && !sent[it.key]).length;
  function paintBadge() {
    if (!topBtn) return;
    const n = readyCount();
    topBtn.textContent = "🙋 Peticiones";
    if (n) topBtn.append(h("span", { class: "hcm-req-count", title: `${n} ${n === 1 ? "lista" : "listas"} para bajar` }, String(n)));
    topBtn.title = n ? `${n} ${n === 1 ? "petición de Seerr está" : "peticiones de Seerr están"} en Hispashare` : "Lo que se ha pedido en Seerr y aún no está en tu servidor";
  }
  function addTopButton() {
    if (topBtn || !configured) return;
    const disc = $(".hcm-discover-btn");
    topBtn = h("a", { class: "hcm-dd-btn hcm-req-btn", href: "#peticiones" });
    if (disc) disc.after(topBtn); else ($(".hcm-top-actions") || $(".hcm-top-inner"))?.append(topBtn);
    paintBadge();
  }

  // ------------------------------------------------------------ página
  let view = null, list = null, status = null, open = false;
  function build() {
    status = h("p", { class: "hcm-req-status" });
    list = h("div", { class: "hcm-req-list" });
    view = h("section", { class: "hcm-req", "aria-label": "Peticiones de Seerr" },
      h("div", { class: "hcm-req-head" },
        h("h1", {}, "🙋 Peticiones de Seerr"),
        h("span", { class: "hcm-req-ready" }),
        h("div", { class: "hcm-req-spacer" }),
        h("button", { type: "button", class: "hcm-req-ghost", onclick: () => run(true) }, "↻ Volver a mirar"),
        h("button", { type: "button", class: "hcm-req-close", title: "Cerrar (Esc)", onclick: () => close() }, "✕")),
      status, list);
    document.getElementById("hcm-root").append(view);
  }

  function row(it) {
    const m = match[it.key];
    const s = sent[it.key];
    const what = it.type === "tv" ? `Temporada ${it.season}${it.episodes ? ` · ${it.episodes} capítulos` : ""}` : `Película${it.year ? " · " + it.year : ""}`;
    const who = [it.by ? `Pedida por ${it.by}` : "Pedida", it.at ? `el ${fmtDate(it.at)}` : null, it.approved ? "· aprobada" : "· pendiente de aprobar"].filter(Boolean).join(" ");
    const pic = it.poster ? h("img", { class: "hcm-req-pic", src: it.poster, alt: "", loading: "lazy" }) : h("span", { class: "hcm-req-pic" });
    const head = h("div", { class: "hcm-req-info" },
      h("div", { class: "hcm-req-title" }, h("b", {}, it.title), it.type === "tv" && it.year ? h("span", {}, ` (${it.year})`) : null),
      h("div", { class: "hcm-req-what" }, what),
      h("div", { class: "hcm-req-who" }, who));
    const acts = h("div", { class: "hcm-req-acts" });
    const line = h("div", { class: "hcm-req-line" });
    head.append(line);
    if (!m) line.append(h("span", { class: "hcm-req-wait" }, h("i", { class: "hcm-req-spin" }), "Buscando en Hispashare…"));
    else if (!m.found) {
      line.append(h("span", { class: "hcm-req-none" }, "🕓 " + (m.why || "Todavía no está en Hispashare"), h("small", {}, ` · mirado ${ago(m.at)}`)));
      if (m.href) acts.append(h("a", { class: "hcm-req-ghost", href: abs(m.href), target: "_blank", rel: "noopener" }, "Abrir ficha ↗"));
    } else {
      const sel = h("select", { class: "hcm-req-ver", "aria-label": "Versión" },
        m.versions.map((v, i) => h("option", { value: String(i) },
          `${v.pref ? "★ " : ""}${v.name}${it.type === "tv" ? ` · ${v.files} cap.` : ""}${v.bytes ? " · " + fmtSize(v.bytes) : ""}`)));
      const okLine = h("span", { class: "hcm-req-ok" }, "✓ En Hispashare");
      line.append(okLine, " ", sel);
      if (it.type === "tv" && it.episodes) {
        const missing = Math.max(0, it.episodes - (m.have || 0));
        const most = Math.max(...m.versions.map((v) => v.files));
        if (m.have) line.append(h("small", { class: "hcm-req-part" }, ` · te faltan ${missing} de ${it.episodes} (tienes ${m.have} en ${m.server})`));
        if (most < missing) line.append(h("small", { class: "hcm-req-part" }, ` · en Hispashare hay ${most} de ${missing}`));
      }
      if (s) line.append(h("div", { class: "hcm-req-sent" }, `${s.to === "remote" ? "🐳 Enviada a la descarga remota" : "📥 Enviada al NAS"} el ${fmtDate(s.at)}${s.version ? " · " + s.version : ""}`));
      const st = globalThis.__uispaSend?.status?.() || {};
      // Envía la versión elegida; solo el NAS y la descarga remota confirman que
      // la han recibido, así que solo esos la marcan como «Enviada».
      const send = async (b, fn, to) => {
        if (b.disabled) return;
        b.disabled = true;
        try {
          const v = m.versions[Number(sel.value) || 0];
          const links = v.links || [];
          if (!links.length) { toast("No se han encontrado los enlaces de esa versión", true); return; }
          const ok = await fn(links, b, v);
          if (ok && to) { sent[it.key] = { at: new Date().toISOString(), version: v.name, to }; saveSent(); paint(); paintBadge(); }
        } finally { b.disabled = false; }
      };
      const sendBtn = (label, cls, fn, to) => h("button", { type: "button", class: cls, onclick: (e) => send(e.currentTarget, fn, to) }, label);
      const info = { title: it.title, originalTitle: it.originalTitle, year: it.type === "tv" ? (it.seasonYear || it.year) : it.year, imdb: it.imdb, type: it.type === "tv" ? "show" : "movie" };
      const S = globalThis.__uispaSend;
      // Destinos configurados, en este orden: el primero es el botón grande y
      // los demás van en el menú ▾
      const dests = [
        st.nas && { id: "nas", label: "📥 Mandar al NAS", again: "📥 Mandar otra vez", fn: (l, b) => S.nas(l, info, b), to: "nas" },
        st.remote && { id: "remote", label: "🐳 Descarga remota", again: "🐳 Mandar otra vez", fn: (l) => S.remote(l), to: "remote" },
        st.emule && { id: "emule", label: "▶ eMule / aMule", fn: (l) => { S.emule(l); return true; } }
      ].filter(Boolean);
      if (dests.length) {
        const [first, ...rest] = dests;
        const mainCls = s ? "hcm-req-ghost" : "hcm-req-main";
        const mainBtn = sendBtn(s && (s.to || "nas") === first.to ? first.again : first.label, mainCls, first.fn, first.to);
        if (!rest.length) acts.append(mainBtn);
        else {
          const menu = h("div", { class: "hcm-req-menu", role: "menu", hidden: true });
          const toggle = h("button", { type: "button", class: mainCls + " hcm-req-more", title: "Otros destinos", "aria-haspopup": "menu", "aria-expanded": "false",
            onclick: (e) => { e.stopPropagation(); setMenu(menu.hidden); } }, "▾");
          const setMenu = (on) => {
            for (const o of document.querySelectorAll(".hcm-req-menu:not([hidden])")) if (o !== menu) { o.hidden = true; o.parentElement.querySelector(".hcm-req-more")?.setAttribute("aria-expanded", "false"); }
            menu.hidden = !on; toggle.setAttribute("aria-expanded", String(on));
            if (on) menu.querySelector("button")?.focus();
          };
          for (const d of rest) menu.append(h("button", { type: "button", role: "menuitem", class: "hcm-req-item",
            onclick: (e) => { const b = e.currentTarget; setMenu(false); send(b, d.fn, d.to); } }, d.label));
          acts.append(h("div", { class: "hcm-req-split" }, mainBtn, toggle, menu));
        }
      }
      acts.append(sendBtn("📋 Copiar", "hcm-req-ghost", (l) => S.copy(l, "")));
      const ficha = h("a", { class: "hcm-req-ghost", href: abs(m.versions[Number(sel.value) || 0]?.href || m.href), target: "_blank", rel: "noopener" }, "Ficha ↗");
      sel.addEventListener("change", () => { ficha.href = abs(m.versions[Number(sel.value) || 0]?.href || m.href); });
      acts.append(ficha);
    }
    return h("div", { class: "hcm-req-row" + (m?.found ? (s ? " hcm-req-done" : " hcm-req-found") : ""), "data-key": it.key }, pic, head, acts);
  }
  function ago(t) {
    const m = Math.round((Date.now() - t) / 60000);
    return m < 1 ? "ahora" : m < 60 ? `hace ${m} min` : `hace ${Math.round(m / 60)} h`;
  }
  // Orden: primero las que ya están en Hispashare y no has mandado, luego las
  // que buscando, luego las que no están, y al final las ya mandadas
  const rank = (it) => { const m = match[it.key]; return !m ? 1 : m.found ? (sent[it.key] ? 3 : 0) : 2; };
  function paint() {
    if (!view) return;
    const ready = readyCount();
    $(".hcm-req-ready", view).textContent = ready ? `${ready} ${ready === 1 ? "lista" : "listas"} para bajar` : "";
    $(".hcm-req-ready", view).hidden = !ready;
    if (listError) { status.textContent = "⚠ " + listError; status.className = "hcm-req-status err"; }
    else if (!hasToken) { status.textContent = "⚠ Para buscar las peticiones en Hispashare hace falta tu token: pégalo en Ajustes → 🙋 Seerr."; status.className = "hcm-req-status err"; }
    else if (!visible().length) { status.textContent = running ? "Leyendo Seerr…" : "No hay peticiones pendientes: todo lo pedido está ya en tu servidor."; status.className = "hcm-req-status"; }
    else { const n = visible().length; status.textContent = running ? "Buscando en Hispashare…" : `${n} ${n === 1 ? "petición" : "peticiones"} sin disponer en tu servidor.`; status.className = "hcm-req-status"; }
    const sorted = visible().map((it, i) => [it, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map((x) => x[0]);
    list.replaceChildren(...sorted.map(row));
  }

  async function run(force) {
    paint();
    await refresh({ force, onItem: () => open && paint() });
    if (open) paint();
  }

  async function show() {
    if (open) return;
    open = true;
    if (!view) build();
    html.classList.add("hcm-req-open");
    view.hidden = false;
    scrollTo(0, 0);
    document.title = "Peticiones · HispaShare";
    await loadStore();
    if (!configured) { status.textContent = "Conecta Seerr en los ajustes de UIspa (pestaña «🙋 Seerr»)."; status.className = "hcm-req-status err"; list.textContent = ""; return; }
    run(false);
  }
  function close() {
    if (!open) return;
    open = false;
    html.classList.remove("hcm-req-open");
    if (view) view.hidden = true;
    if (location.hash === "#peticiones") window.history.replaceState(null, "", location.pathname + location.search);
    document.title = document.title.replace(/^Peticiones · /, "");
  }
  const openMenu = () => document.querySelector(".hcm-req-menu:not([hidden])");
  const shutMenu = (m) => { m.hidden = true; const t = m.parentElement.querySelector(".hcm-req-more"); t?.setAttribute("aria-expanded", "false"); return t; };
  addEventListener("keydown", (e) => {
    if (!open || e.key !== "Escape") return;
    const m = openMenu();
    if (m) { shutMenu(m)?.focus(); return; }
    if (!document.querySelector(".hc-nas-modal, .hcm-disc-modal")) close();
  });
  addEventListener("click", (e) => { const m = openMenu(); if (m && !m.parentElement.contains(e.target)) shutMenu(m); });
  const sync = () => (location.hash === "#peticiones" ? show() : close());
  addEventListener("hashchange", sync);

  // Al cargar cualquier página: el botón de la barra y, si hace rato que no se
  // mira, una comprobación en segundo plano para el contador
  loadStore().then(() => {
    if (!configured) return;
    addTopButton();
    sync();
    if (!open && (Date.now() - lastList > LIST_TTL || !items.length)) refresh().then(paintBadge, () => {});
  });
  api.storage.onChanged.addListener((ch, area) => {
    if (area !== "local") return;
    if (ch.hsToken) { hasToken = !!ch.hsToken.newValue; match = {}; saveMatch(); }
    if (ch.seerrUrl || ch.seerrKey) loadStore().then(() => { if (configured) { addTopButton(); paintBadge(); } else { topBtn?.remove(); topBtn = null; } });
    if (ch.qualityPref) qpref = ch.qualityPref.newValue || null;
    // Otra pestaña de Hispashare ha mandado o buscado algo: se adopta, para que
    // al guardar aquí no se pierda lo suyo
    if (ch.seerrSent) { sent = ch.seerrSent.newValue || {}; if (open) paint(); paintBadge(); }
    if (ch.seerrFound && ch.seerrFound.newValue) {
      let changed = false;
      for (const [k, v] of Object.entries(ch.seerrFound.newValue)) if (!match[k] || (v?.at || 0) > (match[k].at || 0)) { match[k] = v; changed = true; }
      if (changed) { if (open && !running) paint(); paintBadge(); }
    }
  });
})();
