// UIspa · «Peticiones»: lo que tú o tu familia habéis pedido en Seerr y aún no
// está en tu servidor, buscado en Hispashare para mandarlo al NAS de un clic.
//   · Seerr → (seerr-bg.js) peticiones pendientes o aprobadas sin disponer.
//   · Hispashare → cada una se busca por título y se confirma por su código de
//     IMDb; en las series, la ficha que tiene esa temporada y solo sus capítulos.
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
  const sizeBytes = (t) => {
    const m = (t || "").replace(/\s+/g, " ").match(/([\d.,]+)\s*([KMGT])B/i);
    return m ? parseFloat(m[1].replace(/\./g, "").replace(",", ".")) * 1024 ** { K: 1, M: 2, G: 3, T: 4 }[m[2].toUpperCase()] : 0;
  };
  const fmtSize = (b) => !b ? "" : b >= GiB ? (b / GiB).toFixed(1).replace(".", ",") + " GB" : b >= 1024 ** 2 ? Math.round(b / 1024 ** 2) + " MB" : Math.max(1, Math.round(b / 1024)) + " KB";

  // ------------------------------------------------------------ almacenamiento
  // seerrMatch: { clave: { at, found, href, title, tag, versions, why } } (lo encontrado en Hispashare)
  // seerrSent:  { clave: { at, version } }   (lo que ya mandaste desde aquí)
  const FOUND_TTL = 6 * 3600 * 1000, NONE_TTL = 30 * 60 * 1000, LIST_TTL = 30 * 60 * 1000;
  let configured = false, qpref = null, match = {}, sent = {}, items = [], lastList = 0, listError = "";
  async function loadStore() {
    const r = await api.storage.local.get(["seerrUrl", "seerrKey", "qualityPref", "seerrMatch", "seerrSent", "seerrList"]);
    configured = !!(r.seerrUrl && r.seerrKey);
    qpref = r.qualityPref || null;
    match = r.seerrMatch || {};
    sent = r.seerrSent || {};
    if (r.seerrList?.items) { items = r.seerrList.items; lastList = r.seerrList.at || 0; }
  }
  const saveMatch = () => api.storage.local.set({ seerrMatch: match }).catch(() => {});
  const saveSent = () => api.storage.local.set({ seerrSent: sent }).catch(() => {});

  // ------------------------------------------------------------ Hispashare
  // Temporadas que trae una ficha según su etiqueta: «Temp. 2» → [2],
  // «Temp. 1-2-3-4» → [1, 2, 3, 4], «Miniserie» → [1], «Completa» → todas
  function seasonsOfTag(tag) {
    if (!tag) return null;
    if (/complet/i.test(tag)) return "all";
    if (/miniserie/i.test(tag)) return [1];
    const range = tag.match(/(\d+)\s*(?:a|al|-|–)\s*(\d+)/i);
    const nums = (tag.match(/\d+/g) || []).map(Number);
    if (range && nums.length === 2 && /\s(a|al)\s/i.test(tag)) { const out = []; for (let i = +range[1]; i <= +range[2]; i++) out.push(i); return out; }
    return nums.length ? nums : null;
  }

  async function search(q) {
    const res = await fetch(`${location.origin}/?view=advsearch&q=${encodeURIComponent(q)}`, { credentials: "include" });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const doc = new DOMParser().parseFromString(await res.text(), "text/html");
    return U.listRows(doc).map((tr) => { try { return U.rowData(tr); } catch (_) { return null; } }).filter(Boolean);
  }

  // Ficha: su código de IMDb y sus versiones. En una serie, solo los capítulos
  // de la temporada pedida (si los nombres lo dicen: «2x05», «S02E05»)
  async function readFicha(href, season) {
    const res = await fetch(abs(href), { credentials: "include" });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const doc = new DOMParser().parseFromString(await res.text(), "text/html");
    const imdb = (($("a[href*='imdb.com/title/']", doc)?.href || "").match(/tt\d+/) || [])[0] || null;
    const versions = [];
    for (const td of $$("table.T1 > tbody > tr > td, table.T1 > tr > td", doc)) {
      const h2 = $(":scope > h2", td);
      if (!h2) continue;
      // un enlace por archivo: Download(gid,'00100') con un solo 1, en su posición
      const files = $$("a[href*='Download(']", td).map((a) => {
        const m = (a.getAttribute("href") || "").match(/Download\(\s*(\d+)\s*,\s*'([01]+)'/);
        if (!m || (m[2].match(/1/g) || []).length !== 1) return null;
        const tr = a.closest("tr");
        const name = txt(a);
        const ep = name.match(/(?:^|[^\d])(\d{1,2})x(\d{2,3})(?!\d)/i) || name.match(/S(\d{1,2})E(\d{1,3})/i);
        return { gid: m[1], len: m[2].length, bit: m[2].indexOf("1"), name, season: ep ? Number(ep[1]) : null, bytes: sizeBytes(txt($("td.SIZE", tr))) };
      }).filter(Boolean);
      if (!files.length) continue;
      const anySeason = files.some((f) => f.season != null);
      const pick = season && anySeason ? files.filter((f) => f.season === season) : files;
      if (!pick.length) continue;
      const gid = pick[0].gid, len = pick[0].len;
      const mask = Array.from({ length: len }, (_, i) => (pick.some((f) => f.bit === i) ? "1" : "0")).join("");
      const facts = U.versionFacts ? U.versionFacts(td) : {};
      const name = txt(h2);
      const q = U.qualityOf ? U.qualityOf([name, facts["Calidad"], facts["Formato"]].join(" ")) : null;
      versions.push({ gid, mask, name, files: pick.length, bytes: pick.reduce((n, f) => n + f.bytes, 0), pref: !!(q && qpref && U.matchesPref?.(q, qpref)) });
    }
    versions.sort((x, y) => y.pref - x.pref || y.files - x.files);
    return { imdb, versions };
  }

  // Busca una petición en Hispashare. Resultado: { found, href, title, tag, versions } o { found: false, why }
  async function find(it) {
    const want = it.type === "tv" ? "series" : null;
    const names = [...new Set([it.originalTitle, it.title].filter(Boolean))];
    const seen = new Set(), cands = [];
    for (const q of names) {
      let rows;
      try { rows = await search(q); } catch (_) { continue; }
      const nq = norm(q);
      for (const r of rows) {
        if (seen.has(r.href)) continue;
        if (want ? r.type !== "series" : r.type === "series" || r.type === "music") continue;
        const nt = norm(r.title);
        if (!nt || !(nt === nq || nt.startsWith(nq + " ") || nq.startsWith(nt + " ") || nt.includes(" " + nq) || nt.includes(nq))) continue;
        if (it.type === "tv") {
          const ss = seasonsOfTag(r.tag);
          if (ss && ss !== "all" && !ss.includes(it.season)) continue;
        } else if (it.year && r.year && Math.abs(Number(r.year) - it.year) > 1) continue;
        seen.add(r.href);
        // primero las de título exacto
        cands.push({ ...r, exact: nt === nq ? 1 : 0 });
      }
    }
    cands.sort((a, b) => b.exact - a.exact);
    if (!cands.length) return { found: false, why: "Todavía no está en Hispashare" };
    for (const c of cands.slice(0, 4)) {
      let f;
      try { f = await readFicha(c.href, it.type === "tv" ? it.season : null); } catch (_) { continue; }
      // con código de IMDb a los dos lados, tiene que coincidir; si falta alguno, vale el título exacto
      if (it.imdb && f.imdb ? it.imdb !== f.imdb : !c.exact) continue;
      if (!f.versions.length) return { found: false, why: it.type === "tv" ? `La ficha no tiene capítulos de la temporada ${it.season}` : "La ficha no tiene descargas", href: c.href };
      return { found: true, href: c.href, title: c.title, tag: c.tag || "", versions: f.versions };
    }
    return { found: false, why: "Todavía no está en Hispashare" };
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
        return force || !m || Date.now() - m.at > (m.found ? FOUND_TTL : NONE_TTL);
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
  const readyCount = () => items.filter((it) => match[it.key]?.found && !sent[it.key]).length;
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
      const okLine = h("span", { class: "hcm-req-ok" }, "✓ En Hispashare", m.tag ? h("small", {}, ` · ${m.tag}`) : null);
      line.append(okLine, " ", sel);
      if (it.type === "tv" && it.episodes) {
        const most = Math.max(...m.versions.map((v) => v.files));
        if (most < it.episodes) line.append(h("small", { class: "hcm-req-part" }, ` · de momento ${most} de ${it.episodes} capítulos`));
      }
      if (s) line.append(h("div", { class: "hcm-req-sent" }, `📥 Enviada al NAS el ${fmtDate(s.at)}${s.version ? " · " + s.version : ""}`));
      const st = globalThis.__uispaSend?.status?.() || {};
      const sendBtn = (label, cls, fn) => h("button", { type: "button", class: cls, onclick: async (e) => {
        const b = e.currentTarget;
        if (b.disabled) return;
        b.disabled = true;
        try {
          const v = m.versions[Number(sel.value) || 0];
          const links = await fetchLinks(v.gid, v.mask).catch(() => []);
          if (!links.length) { toast("No se han encontrado los enlaces de esa versión", true); return; }
          const ok = await fn(links, b, v);
          if (ok) { sent[it.key] = { at: new Date().toISOString(), version: v.name }; saveSent(); paint(); paintBadge(); }
        } finally { b.disabled = false; }
      } }, label);
      const info = { title: it.title, originalTitle: it.originalTitle, year: it.type === "tv" ? (it.seasonYear || it.year) : it.year, imdb: it.imdb, type: it.type === "tv" ? "show" : "movie" };
      const S = globalThis.__uispaSend;
      if (st.nas) acts.append(sendBtn(s ? "📥 Mandar otra vez" : "📥 Mandar al NAS", s ? "hcm-req-ghost" : "hcm-req-main", (l, b) => S.nas(l, info, b)));
      else if (st.remote) acts.append(sendBtn("🐳 Descarga remota", "hcm-req-main", (l) => S.remote(l)));
      else if (st.emule) acts.append(sendBtn("▶ eMule", "hcm-req-main", (l) => { S.emule(l); return true; }));
      acts.append(sendBtn("📋 Copiar", "hcm-req-ghost", (l) => S.copy(l, "")));
      acts.append(h("a", { class: "hcm-req-ghost", href: abs(m.href), target: "_blank", rel: "noopener" }, "Ficha ↗"));
    }
    return h("div", { class: "hcm-req-row" + (m?.found ? (s ? " hcm-req-done" : " hcm-req-found") : ""), "data-key": it.key }, pic, head, acts);
  }
  function ago(t) {
    const m = Math.round((Date.now() - t) / 60000);
    return m < 1 ? "ahora" : m < 60 ? `hace ${m} min` : `hace ${Math.round(m / 60)} h`;
  }
  // por si «¿Qué veo esta noche?» no está: pedir los enlaces de una versión
  async function fetchLinks(id, mask) {
    const res = await fetch(`${location.origin}/ajax/download.php?id=${id}&code=${mask}&nocache=${Math.random()}`, { credentials: "include" });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const doc = new DOMParser().parseFromString(await res.text(), "text/html");
    const ta = doc.querySelector("#ELINKSLIST, textarea");
    return ((ta ? ta.value : doc.body.textContent || "").match(/(ed2k:\/\/\|file\|[^\n\r]+?\|\/)|(magnet:\?[^\s"'<>]+)/g) || []).map((x) => x.trim());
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
    else if (!items.length) { status.textContent = running ? "Leyendo Seerr…" : "No hay peticiones pendientes: todo lo pedido está ya en tu servidor."; status.className = "hcm-req-status"; }
    else { status.textContent = running ? "Buscando en Hispashare…" : `${items.length} ${items.length === 1 ? "petición" : "peticiones"} sin disponer en tu servidor.`; status.className = "hcm-req-status"; }
    const sorted = items.map((it, i) => [it, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map((x) => x[0]);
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
  addEventListener("keydown", (e) => { if (open && e.key === "Escape" && !document.querySelector(".hc-nas-modal, .hcm-disc-modal")) close(); });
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
    if (ch.seerrUrl || ch.seerrKey) loadStore().then(() => { if (configured) { addTopButton(); paintBadge(); } else { topBtn?.remove(); topBtn = null; } });
    if (ch.qualityPref) qpref = ch.qualityPref.newValue || null;
  });
})();
