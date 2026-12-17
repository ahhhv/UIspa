// UIspa · «⭐ Novedades»: capítulos nuevos en Hispashare de las series de tus
// favoritos, en tu calidad y sin lo que ya tienes en el servidor ni lo que ya
// has enviado. Lo busca el segundo plano (busqueda-bg.js, con core.js) y lo
// guarda en novFound; aquí se enseña y se manda de un clic, como Peticiones.
// Se abre con «⭐ Novedades» (dirección #novedades).
(() => {
  "use strict";
  const html = document.documentElement;
  if (!html.classList.contains("hcm") || !document.getElementById("hcm-root")) return;
  const api = typeof browser !== "undefined" ? browser : (typeof chrome !== "undefined" ? chrome : null);
  const me = api?.runtime?.id || "uispa";
  if (html.dataset.uispaOwner && html.dataset.uispaOwner !== me) return;
  if (window.__uispaNovedades || !api?.storage || !globalThis.__uispaCore) return;
  window.__uispaNovedades = true;
  const C = globalThis.__uispaCore;

  const $ = (s, r = document) => r.querySelector(s);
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
  const toast = (m, err) => (globalThis.__uispaToast || (() => {}))(m, err);
  const GiB = 1024 ** 3;
  const fmtSize = (b) => !b ? "" : b >= GiB ? (b / GiB).toFixed(1).replace(".", ",") + " GB" : Math.max(1, Math.round(b / 1024 ** 2)) + " MB";
  const fmtDate = (t) => new Date(t).toLocaleDateString("es-ES", { day: "numeric", month: "numeric" });
  function ago(t) {
    if (!t) return "";
    const day = (x) => { const d = new Date(x); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
    const n = Math.round((day(Date.now()) - day(t)) / 864e5);
    return n <= 0 ? "hoy" : n === 1 ? "ayer" : n < 7 ? `hace ${n} días` : `el ${fmtDate(t)}`;
  }
  const ep = (k) => { const [s, e] = k.split("x"); return `${s}x${e.padStart(2, "0")}`; };
  // «4x08, 4x09 y 4x10» o, si son muchos, «4x01–4x10»
  const epList = (eps) => eps.length > 4 ? `${ep(eps[0])}–${ep(eps[eps.length - 1])}` : eps.length > 1 ? `${eps.slice(0, -1).map(ep).join(", ")} y ${ep(eps[eps.length - 1])}` : ep(eps[0] || "0x0");

  let found = {}, dismissed = {}, sent = {}, hasToken = false;
  async function loadStore() {
    const [r, c] = await Promise.all([api.storage.local.get(["novFound", "novDismiss", "novSent"]), api.runtime.sendMessage({ action: "uispa-configured" }).catch(() => ({}))]);
    found = r.novFound || {}; dismissed = r.novDismiss || {}; sent = r.novSent || {}; hasToken = !!c?.hsToken;
  }
  const ready = () => C.novKeys(found, dismissed);

  // ------------------------------------------------------------ barra de arriba
  let topBtn = null;
  function paintBadge() {
    if (!topBtn) return;
    const n = ready().length;
    topBtn.setCount(n, n ? `Novedades: ${n === 1 ? "1 serie favorita tiene" : `${n} series favoritas tienen`} capítulos nuevos en tu calidad` : "Novedades: capítulos nuevos de las series de tus favoritos");
  }
  function addTopButton() {
    if (topBtn || !hasToken || !globalThis.__uispaTopbar) return;
    topBtn = globalThis.__uispaTopbar.button("hcm-nov-btn", "#novedades", 3, "⭐", "Novedades");
    paintBadge();
  }

  // ------------------------------------------------------------ página
  let view = null, list = null, status = null, pill = null, open = false, busy = false;
  function build() {
    status = h("p", { class: "hcm-req-status" });
    list = h("div", { class: "hcm-req-list" });
    pill = h("span", { class: "hcm-req-ready", hidden: true });
    view = h("section", { class: "hcm-req hcm-nov", "aria-label": "Novedades de tus favoritos" },
      h("div", { class: "hcm-req-head" },
        h("h1", {}, "⭐ Novedades de tus favoritos"), pill, h("div", { class: "hcm-req-spacer" }),
        h("button", { type: "button", class: "hcm-req-ghost", onclick: () => refresh() }, "↻ Volver a mirar"),
        h("button", { type: "button", class: "hcm-req-close", title: "Cerrar (Esc)", onclick: () => close() }, "✕")),
      status, list);
    document.getElementById("hcm-root").append(view);
  }

  function row(id, m, off) {
    const s = sent[id];
    const pic = m.poster ? h("img", { class: "hcm-req-pic", src: m.poster, alt: "", loading: "lazy" }) : h("div", { class: "hcm-req-pic" });
    const head = h("div", { class: "hcm-req-info" },
      h("div", { class: "hcm-req-title" }, m.title || "Serie", m.tag ? h("span", {}, ` (${m.tag})`) : null),
      h("div", { class: "hcm-req-who" }, [m.updated ? `Publicado ${ago(m.updated)}` : "", m.have && m.server ? `tienes ${m.have} capítulos en ${m.server}` : ""].filter(Boolean).join(" · ")));
    const acts = h("div", { class: "hcm-req-acts" });
    if (!m.found || off) {
      const line = h("div", { class: "hcm-req-line" }, h("span", { class: "hcm-req-ok" }, off ? "Descartada hasta que salga algo más" : "✓ Al día"),
        h("small", { class: "hcm-req-none" }, off ? "" : ` · ${m.why || "nada pendiente"}`));
      head.append(line);
      if (s) head.append(h("div", { class: "hcm-req-sent" }, `${s.to === "remote" ? "🐳 Enviados a la descarga remota" : "📥 Enviados al NAS"} el ${fmtDate(s.at)}${s.version ? " · " + s.version : ""}`));
      if (off) acts.append(h("button", { type: "button", class: "hcm-req-ghost", onclick: () => undismiss(id) }, "Volver a avisar"));
      acts.append(h("a", { class: "hcm-req-ghost", href: m.href, target: "_blank", rel: "noopener" }, "Ficha ↗"));
      return h("div", { class: "hcm-req-row hcm-req-done" }, pic, head, acts);
    }
    const sel = h("select", { class: "hcm-req-ver", "aria-label": "Versión" },
      m.versions.map((v, i) => h("option", { value: String(i) }, `${v.mine ? "✓ La tuya · " : v.pref ? "★ " : ""}${v.name} · ${v.files} cap.${v.bytes ? " · " + fmtSize(v.bytes) : ""}`)));
    const part = h("small", { class: "hcm-req-part" });
    const ficha = h("a", { class: "hcm-req-ghost", target: "_blank", rel: "noopener" }, "Ficha ↗");
    const upd = () => { const v = m.versions[Number(sel.value) || 0]; part.textContent = ` · ${epList(v.eps)}`; ficha.href = v.href || m.href; };
    sel.addEventListener("change", upd); upd();
    const n = m.eps.length;
    head.append(h("div", { class: "hcm-req-line" }, h("span", { class: "hcm-req-ok" }, `✨ ${n === 1 ? "1 capítulo nuevo" : `${n} capítulos nuevos`}`), " ", sel, part));
    // lo nuevo aún no está en la versión que sigues: se avisa igual, pero se dice
    if (m.yours && !m.versions[0]?.mine) head.append(h("div", { class: "hcm-req-warn" }, `⚠ Aún no ha salido en la tuya (${m.yours}); estas son otras versiones`));
    // destinos: el NAS (o el primero configurado) grande y los demás en el menú ▾
    const st = globalThis.__uispaSend?.status?.() || {};
    const S = globalThis.__uispaSend;
    const info = { title: m.title, originalTitle: "", year: m.year, imdb: m.imdb, type: "show" };
    const meta = { from: "novedades", poster: m.poster };
    const send = async (b, fn, to) => {
      if (b.disabled) return;
      b.disabled = true;
      try {
        const v = m.versions[Number(sel.value) || 0];
        const ok = await fn(v.links, b);
        if (ok && to) { sent[id] = { at: Date.now(), to, version: v.name }; await api.storage.local.set({ novSent: sent }).catch(() => {}); }
      } finally { b.disabled = false; }
    };
    const dests = [
      st.nas && { label: "📥 Mandar al NAS", fn: (l, b) => S.nas(l, info, b, meta), to: "nas" },
      st.remote && { label: "🐳 Descarga remota", fn: (l) => S.remote(l, { ...meta, info }), to: "remote" },
      st.emule && { label: "▶ eMule / aMule", fn: (l) => { S.emule(l); return true; } }
    ].filter(Boolean);
    if (dests.length) {
      const [first, ...rest] = dests;
      const main = h("button", { type: "button", class: "hcm-req-main", onclick: (e) => send(e.currentTarget, first.fn, first.to) }, first.label);
      if (!rest.length) acts.append(main);
      else {
        const menu = h("div", { class: "hcm-req-menu", role: "menu", hidden: true });
        const more = h("button", { type: "button", class: "hcm-req-main hcm-req-more", title: "Otros destinos", "aria-haspopup": "menu", "aria-expanded": "false",
          onclick: (e) => { e.stopPropagation(); menu.hidden = !menu.hidden; more.setAttribute("aria-expanded", String(!menu.hidden)); if (!menu.hidden) menu.querySelector("button")?.focus(); } }, "▾");
        for (const d of rest) menu.append(h("button", { type: "button", role: "menuitem", class: "hcm-req-item",
          onclick: (e) => { menu.hidden = true; more.setAttribute("aria-expanded", "false"); send(e.currentTarget, d.fn, d.to); } }, d.label));
        acts.append(h("div", { class: "hcm-req-split" }, main, more, menu));
      }
    }
    acts.append(h("button", { type: "button", class: "hcm-req-ghost", onclick: (e) => send(e.currentTarget, (l) => S.copy(l, "")) }, "📋 Copiar"), ficha,
      h("button", { type: "button", class: "hcm-req-ghost hcm-nov-later", title: "No avisar de esta serie hasta que salga algo más", onclick: () => dismiss(id, m) }, "Ahora no"));
    return h("div", { class: "hcm-req-row hcm-req-found" }, pic, head, acts);
  }

  async function dismiss(id, m) { dismissed[id] = C.novSig(m); await api.storage.local.set({ novDismiss: dismissed }); paint(); paintBadge(); }
  async function undismiss(id) { delete dismissed[id]; await api.storage.local.set({ novDismiss: dismissed }); paint(); paintBadge(); }

  function paint() {
    if (!view) return;
    const keys = ready();
    pill.hidden = !keys.length;
    pill.textContent = `${keys.length} para bajar`;
    const all = Object.entries(found);
    const recent = (id) => sent[id] && Date.now() - sent[id].at < 14 * 864e5;
    const shown = [
      ...keys.map((id) => [id, found[id], false]).sort((a, b) => (b[1].updated || 0) - (a[1].updated || 0)),
      ...all.filter(([id, m]) => m.found && !keys.includes(id)).map(([id, m]) => [id, m, true]),
      ...all.filter(([id, m]) => !m.found && recent(id)).map(([id, m]) => [id, m, false])
    ];
    status.className = "hcm-req-status";
    if (!hasToken) { status.textContent = "⚠ Para buscar novedades hace falta tu token de Hispashare: pégalo en Ajustes → 🙋 Seerr."; status.className = "hcm-req-status err"; }
    else if (busy) status.textContent = "Mirando tus favoritos en Hispashare…";
    else if (!all.length) status.textContent = "Todavía no hay series en tus favoritos (o aún no se han mirado). Marca una serie con ☆ en su ficha.";
    else status.textContent = `${all.length} ${all.length === 1 ? "serie favorita" : "series favoritas"}: capítulos nuevos en tu calidad, sin lo que ya tienes${Object.values(found).some((m) => m.server) ? " en tu servidor" : ""} ni lo que ya has enviado.` + (keys.length ? "" : " Nada nuevo por ahora.");
    list.hidden = !shown.length;
    list.replaceChildren(...shown.map(([id, m, off]) => row(id, m, off)));
  }

  async function refresh() {
    busy = true; paint();
    await api.runtime.sendMessage({ action: "nov-refresh" }).catch(() => {});
    busy = false;
    await loadStore(); paint(); paintBadge();
  }
  async function show() {
    if (open) return;
    open = true;
    if (!view) build();
    html.classList.add("hcm-req-open");
    view.hidden = false;
    scrollTo(0, 0);
    document.title = "Novedades · HispaShare";
    await loadStore();
    paint();
    // si no se ha mirado nunca (o la búsqueda en segundo plano está apagada), se mira ahora
    if (!Object.keys(found).length) refresh();
  }
  function close() {
    if (!open) return;
    open = false;
    if (!document.querySelector(".hcm-req:not([hidden]):not(.hcm-nov)")) html.classList.remove("hcm-req-open");
    if (view) view.hidden = true;
    if (location.hash === "#novedades") window.history.replaceState(null, "", location.pathname + location.search);
    document.title = document.title.replace(/^Novedades · /, "");
  }
  addEventListener("keydown", (e) => {
    if (!open || e.key !== "Escape") return;
    const m = view?.querySelector(".hcm-req-menu:not([hidden])");
    if (m) { m.hidden = true; return; }
    if (!document.querySelector(".hc-nas-modal, .hcm-disc-modal, .hc-nas-pop")) close();
  });
  addEventListener("click", (e) => { const m = view?.querySelector(".hcm-req-menu:not([hidden])"); if (m && !m.parentElement.contains(e.target)) m.hidden = true; });
  const sync = () => (location.hash === "#novedades" ? show() : close());
  addEventListener("hashchange", sync);

  loadStore().then(() => { addTopButton(); sync(); });
  api.storage.onChanged.addListener((ch, area) => {
    if (area !== "local") return;
    if (ch.novFound || ch.novDismiss || ch.novSent) {
      if (ch.novFound) found = ch.novFound.newValue || {};
      if (ch.novDismiss) dismissed = ch.novDismiss.newValue || {};
      if (ch.novSent) sent = ch.novSent.newValue || {};
      if (open && !busy) paint();
      paintBadge();
    }
    if (ch.hsToken) loadStore().then(() => { if (hasToken) addTopButton(); else { topBtn?.remove(); topBtn = null; } });
  });
})();
