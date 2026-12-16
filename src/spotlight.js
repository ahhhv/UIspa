// UIspa · buscador del diseño Inmersivo, tipo Spotlight: se abre con «/» (o al
// pulsar en la caja de búsqueda), da resultados mientras escribes, agrupados en
// películas, series…, con si ya está en tu Plex / Jellyfin y en qué calidad.
// ↑↓ para moverse, ↵ abre la ficha, ⌘/Ctrl+↵ en otra pestaña, Esc cierra.
(() => {
  "use strict";
  const html = document.documentElement;
  if (!html.classList.contains("hcm")) return;
  const api = typeof browser !== "undefined" ? browser : (typeof chrome !== "undefined" ? chrome : null);
  const me = api?.runtime?.id || "uispa";
  if (html.dataset.uispaOwner && html.dataset.uispaOwner !== me) return;
  if (window.__uispaSpotlight) return;
  window.__uispaSpotlight = true;
  const U = globalThis.__uispa || {};
  if (!U.listRows || !U.rowData) return;

  const on = () => html.dataset.hcmLayout === "immersive";
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  function h(tag, attrs = {}, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === "class") el.className = v;
      else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? "" : v);
    }
    for (const k of kids.flat(Infinity)) if (k != null && k !== false) el.append(k);
    return el;
  }
  const norm = (s) => (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const GROUPS = [["movie", "Películas"], ["series", "Series"], ["doc", "Documentales"], ["music", "Música"]];
  const searchUrl = (q) => "/?view=advsearch&q=" + encodeURIComponent(q);

  let box = null, input, list, more, sel = 0, results = [], ctrl = null, timer = 0, lastQ = "";

  // «faro» resaltado dentro del título
  function mark(title, q) {
    const n = norm(title), k = norm(q).trim();
    const i = k ? n.indexOf(k) : -1;
    if (i < 0) return title;
    return [title.slice(0, i), h("mark", {}, title.slice(i, i + k.length)), title.slice(i + k.length)];
  }

  function open(q = "") {
    if (!on()) return false;
    if (!box) build();
    box.hidden = false;
    html.classList.add("hcm-spot-open");
    input.value = q;
    input.focus();
    input.select();
    if (q.trim().length >= 2) search(q); else paint();
    return true;
  }
  function close() {
    if (!box || box.hidden) return;
    box.hidden = true;
    html.classList.remove("hcm-spot-open");
    ctrl?.abort();
  }
  function build() {
    input = h("input", { type: "search", class: "hcm-spot-input", placeholder: "Buscar películas, series…", autocomplete: "off", spellcheck: "false", "aria-label": "Buscar" });
    list = h("div", { class: "hcm-spot-list", role: "listbox" });
    more = h("a", { class: "hcm-spot-more", href: "#" });
    const kbd = (k) => h("kbd", {}, k);
    box = h("div", { class: "hcm-spot-dim", hidden: true, onclick: (e) => { if (e.target === box) close(); } },
      h("div", { class: "hcm-spot", role: "dialog", "aria-label": "Buscar" },
        h("div", { class: "hcm-spot-head" }, h("span", { class: "hcm-spot-ico" }, "🔍"), input, kbd("esc")),
        list, more,
        h("div", { class: "hcm-spot-foot" },
          h("span", {}, kbd("↑"), kbd("↓"), " moverse"), h("span", {}, kbd("↵"), " abrir ficha"),
          h("span", {}, kbd(/Mac/.test(navigator.platform) ? "⌘" : "Ctrl"), kbd("↵"), " en pestaña nueva"),
          h("span", { class: "hcm-spot-right" }, "Se abre con ", kbd("/"), " en cualquier página"))));
    html.append(box);
    input.addEventListener("input", () => {
      clearTimeout(timer);
      const q = input.value;
      if (q.trim().length < 2) { results = []; lastQ = ""; paint(); return; }
      timer = setTimeout(() => search(q), 320);   // al dejar de teclear, no con cada letra
    });
    input.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        if (!results.length) return;
        sel = (sel + (e.key === "ArrowDown" ? 1 : -1) + results.length) % results.length;
        paintSel();
      } else if (e.key === "Enter") {
        e.preventDefault();
        const d = results[sel];
        const q = input.value.trim();
        if (d) go(d.href, e.metaKey || e.ctrlKey);
        else if (q) go(searchUrl(q), e.metaKey || e.ctrlKey);
      } else if (e.key === "Escape") { e.preventDefault(); close(); }
      else if (e.key === "Tab" && !e.shiftKey && input.value.trim()) { e.preventDefault(); go(searchUrl(input.value.trim())); }
    });
  }
  const go = (href, tab = false) => { if (tab) window.open(href, "_blank", "noopener"); else location.href = href; };

  async function search(q) {
    q = q.trim();
    if (q === lastQ) return;
    lastQ = q;
    ctrl?.abort();
    ctrl = new AbortController();
    list.classList.add("hcm-busy");
    try {
      const res = await fetch(searchUrl(q), { credentials: "include", signal: ctrl.signal });
      const doc = new DOMParser().parseFromString(await res.text(), "text/html");
      const rows = U.listRows(doc).map((tr) => { try { return U.rowData(tr); } catch (_) { return null; } }).filter(Boolean);
      if (q !== lastQ) return;
      // agrupados por tipo, como mucho 8 en total
      results = [];
      for (const [k] of GROUPS) results.push(...rows.filter((d) => (GROUPS.some(([g]) => g === d.type) ? d.type : "movie") === k));
      const total = rows.length;
      results = results.slice(0, 8);
      sel = 0;
      paint(total);
    } catch (e) {
      if (e.name !== "AbortError") { results = []; paint(0, true); }
    } finally { list.classList.remove("hcm-busy"); }
  }

  function paint(total = 0, failed = false) {
    list.textContent = "";
    const q = input.value.trim();
    more.hidden = true;
    if (q.length < 2) { list.append(h("div", { class: "hcm-spot-empty" }, "Escribe al menos dos letras.")); return; }
    if (failed) { list.append(h("div", { class: "hcm-spot-empty" }, "No se ha podido buscar. Pulsa ↵ para ir a la búsqueda.")); return; }
    if (!results.length) { list.append(h("div", { class: "hcm-spot-empty" }, lastQ === q ? `Nada para «${q}».` : "Buscando…")); return; }
    let group = null;
    results.forEach((d, i) => {
      const t = GROUPS.find(([g]) => g === d.type) ? d.type : "movie";
      if (t !== group) { group = t; list.append(h("div", { class: "hcm-spot-group" }, GROUPS.find(([g]) => g === t)[1])); }
      const tags = h("span", { class: "hcm-spot-tags" },
        d.badge === "hoy" ? h("span", { class: "hcm-spot-new" }, "HOY") : null);
      const row = h("a", { class: "hcm-spot-row", href: d.href, role: "option", "data-i": String(i),
        onmousemove: () => { if (sel !== i) { sel = i; paintSel(); } } },
        d.poster ? h("img", { src: d.poster, alt: "", loading: "lazy" }) : h("span", { class: "hcm-spot-noimg" }),
        h("span", { class: "hcm-spot-t" }, h("b", {}, mark(d.title, q)),
          h("small", {}, [d.year, d.tag, (d.allGenres || d.genres || []).slice(0, 2).join(", "), d.rating ? "★ " + d.rating : null].filter(Boolean).join(" · "))),
        tags, h("span", { class: "hcm-spot-enter" }, "↵ abrir"));
      list.append(row);
      // ¿ya está en tu Plex / Jellyfin y en qué calidad?
      globalThis.__uispaPlexOf?.(d).then((r) => {
        if (!r || !row.isConnected) return;
        tags.append(h("span", { class: "hcm-spot-plex" + (r.upgrade ? " hcm-up" : r.none ? " hcm-none" : "") }, r.text));
      }, () => {});
    });
    if (total > results.length) {
      more.hidden = false;
      more.textContent = `Ver los ${total} resultados en la página de búsqueda ›`;
      more.href = searchUrl(q);
    }
    paintSel();
  }
  function paintSel() {
    $$(".hcm-spot-row", list).forEach((r) => {
      const on = Number(r.dataset.i) === sel;
      r.classList.toggle("hcm-sel", on);
      r.setAttribute("aria-selected", String(on));
      if (on) r.scrollIntoView({ block: "nearest" });
    });
  }

  // «/» en cualquier página, o al entrar en la caja de búsqueda de la barra
  addEventListener("keydown", (e) => {
    if (!on() || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    if (e.key === "/") { if (open()) e.preventDefault(); }
  });
  document.addEventListener("focusin", (e) => {
    const inp = e.target.closest?.(".hcm-search input");
    if (!inp || !on()) return;
    const q = inp.value;
    inp.blur();
    open(q);
  });
})();
