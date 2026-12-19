// UIspa · «🕘 Envíos»: lo que has mandado al NAS y a la descarga remota en los
// últimos 30 días y cómo va (Download Station, aMule, aMuTorrent, Rucio o
// Mularr), con reintentar lo que ha fallado. Los datos y el estado los da el
// segundo plano (envios-bg.js). Se abre con «🕘 Envíos» (dirección #envios).
(() => {
  "use strict";
  const html = document.documentElement;
  if (!html.classList.contains("hcm") || !document.getElementById("hcm-root")) return;
  const api = typeof browser !== "undefined" ? browser : (typeof chrome !== "undefined" ? chrome : null);
  const me = api?.runtime?.id || "uispa";
  if (html.dataset.uispaOwner && html.dataset.uispaOwner !== me) return;
  if (window.__uispaSends || !api?.storage) return;
  window.__uispaSends = true;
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
  const FROM = { ficha: "desde la ficha", peticiones: "desde Peticiones", novedades: "desde Novedades", descubrir: "desde ¿Qué veo esta noche?", reintento: "reintento" };

  function when(t) {
    const d = new Date(t), now = new Date();
    const hm = d.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
    const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const diff = Math.round((day(now) - day(d)) / 864e5);
    return diff === 0 ? `hoy ${hm}` : diff === 1 ? `ayer ${hm}` : d.toLocaleDateString("es-ES", { day: "numeric", month: "numeric" });
  }
  // «The Bear · 3 capítulos (4x08–4x10)», «Severance 2x10» o el nombre del archivo
  function label(e) {
    const eps = e.items.map((it) => C?.parseEpisode(it.name)).filter((p) => p?.episodes);
    const name = e.title || e.items[0]?.name || "Envío";
    if (e.items.length === 1) return eps[0] ? [name, ` ${eps[0].season}x${String(eps[0].episodes[0]).padStart(2, "0")}`] : [name, ""];
    const all = eps.flatMap((p) => p.episodes.map((n) => [p.season, n])).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const fmt = ([s, n]) => `${s}x${String(n).padStart(2, "0")}`;
    const range = all.length ? ` (${fmt(all[0])}${all.length > 1 ? "–" + fmt(all[all.length - 1]) : ""})` : "";
    return [name, ` · ${e.items.length} ${eps.length ? "capítulos" : "archivos"}`, range];
  }

  // ------------------------------------------------------------ página
  let view = null, list = null, status = null, pill = null, tabsEl = null, clear = null, open = false, sends = [], tab = "all", timer = null, busy = false;
  const GROUPS = { all: () => true, running: (e) => e.status.state === "running", error: (e) => e.status.state === "error",
    done: (e) => ["done", "inServer", "gone"].includes(e.status.state) };
  function build() {
    status = h("p", { class: "hcm-req-status" });
    list = h("div", { class: "hcm-req-list" });
    pill = h("span", { class: "hcm-req-ready hcm-snd-run", hidden: true });
    tabsEl = h("div", { class: "hcm-snd-tabs", role: "tablist" });
    let armed = false;
    // solo quita los terminados: lo que está bajando o ha fallado se queda
    clear = h("button", { type: "button", class: "hcm-req-ghost", title: "Quita de la lista los envíos terminados; los que siguen bajando o han fallado se quedan", onclick: async () => {
      const ids = sends.filter(GROUPS.done).map((e) => e.id);
      if (!ids.length) return;
      if (!armed) { armed = true; clear.textContent = `🗑 ¿Quitar ${ids.length === 1 ? "1 terminado" : `${ids.length} terminados`}? Pulsa otra vez`; setTimeout(() => { armed = false; paintClear(); }, 4000); return; }
      await api.runtime.sendMessage({ action: "sends-clear", ids }).catch(() => {});
      armed = false; load();
    } }, "🗑 Vaciar terminados");
    view = h("section", { class: "hcm-req hcm-snd", "aria-label": "Envíos" },
      h("div", { class: "hcm-req-head" },
        h("h1", {}, "🕘 Envíos"), pill, h("div", { class: "hcm-req-spacer" }),
        h("button", { type: "button", class: "hcm-req-ghost", onclick: () => load() }, "↻ Actualizar"), clear,
        h("button", { type: "button", class: "hcm-req-close", title: "Cerrar (Esc)", onclick: () => close() }, "✕")),
      status, tabsEl, list);
    document.getElementById("hcm-root").append(view);
  }

  function chip(e) {
    const s = e.status, c = s.counts, who = s.client || e.client || (e.target === "nas" ? "Download Station" : "la descarga remota");
    const bar = (pct) => h("div", { class: "hcm-snd-bar" }, h("i", { style: `width:${pct}%` }));
    if (s.state === "running") {
      const parts = [c.downloading && (e.items.length === 1 ? `Bajando · ${s.pct} %` : `${c.downloading} bajando`), c.queued && `${c.queued} en cola`, c.paused && `${c.paused} en pausa`].filter(Boolean);
      const text = c.paused && !c.downloading && !c.queued ? "⏸ En pausa" : "⬇ " + parts.join(" · ");
      return [h("span", { class: "hcm-snd-chip run" }, text), bar(s.pct)];
    }
    if (s.state === "error") {
      const ok = s.total - c.error;
      const retry = h("button", { type: "button", class: "hcm-req-ghost", onclick: (ev) => retryFailed(e, ev.currentTarget) },
        s.failed.length === 1 ? `↻ Reintentar ${C?.parseEpisode(s.failed[0].name)?.episodes ? "el " + epOf(s.failed[0].name) : "el que falta"}` : `↻ Reintentar los ${s.failed.length}`);
      return [h("span", { class: "hcm-snd-chip err", title: s.failed.map((f) => f.name + (f.why ? ` (${f.why})` : "")).join("\n") }, `⚠ ${ok} de ${s.total}`), retry];
    }
    if (s.state === "inServer") return [h("span", { class: "hcm-snd-chip srv" }, `📺 Ya en ${s.server}`)];
    if (s.state === "done") return [h("span", { class: "hcm-snd-chip ok" }, e.target === "nas" ? "✓ Terminado" : `✓ Terminado en ${who}`)];
    if (s.state === "gone") return [h("span", { class: "hcm-snd-chip dim", title: "Ya no aparece en su lista: se ha borrado, o ha terminado y se ha retirado" }, `Ya no está en ${who}`)];
    return [h("span", { class: "hcm-snd-chip dim", title: s.why || "" }, `? No se pudo consultar ${who}`)];
  }
  const epOf = (name) => { const p = C?.parseEpisode(name); return p?.episodes ? `${p.season}x${String(p.episodes[0]).padStart(2, "0")}` : name; };

  async function retryFailed(e, btn) {
    btn.disabled = true;
    const links = e.status.failed.map((f) => f.link);
    const meta = { from: "reintento", info: e.info, title: e.title, poster: e.poster };
    let r;
    try {
      r = await api.runtime.sendMessage(e.target === "nas" ? { action: "ds-add", links, dest: e.dest, meta } : { action: "am-add", links, meta });
    } catch (err) { r = { ok: false, error: err.message }; }
    btn.disabled = false;
    if (!r?.ok) { toast((e.target === "nas" ? "Download Station: " : "") + (r?.error || "no se pudo reenviar"), true); return; }
    toast(`↻ ${links.length === 1 ? "Reenviado 1 enlace" : `Reenviados ${links.length} enlaces`}`);
    load();
  }

  function row(e) {
    const dest = e.target === "nas" ? `📥 NAS${e.dest ? " · " + e.dest : ""}` : `🐳 ${e.status.client || e.client || "Descarga remota"}`;
    const by = e.by ? ` (pedida por ${e.by})` : "";
    const pic = e.poster ? h("img", { class: "hcm-req-pic", src: e.poster, alt: "", loading: "lazy" }) : h("div", { class: "hcm-req-pic" });
    const forget = h("button", { type: "button", class: "hcm-snd-x", title: "Quitar de la lista", onclick: async () => {
      await api.runtime.sendMessage({ action: "sends-remove", id: e.id }).catch(() => {});
      sends = sends.filter((x) => x.id !== e.id); paint();
    } }, "✕");
    return h("div", { class: "hcm-req-row hcm-snd-row" + (["done", "inServer", "gone"].includes(e.status.state) ? " hcm-snd-old" : "") },
      h("div", { class: "hcm-snd-when" }, when(e.at)), pic,
      h("div", { class: "hcm-req-info" },
        h("div", { class: "hcm-req-title" }, ...label(e).map((x, i) => (i ? h("span", {}, x) : x))),
        h("div", { class: "hcm-req-who" }, [dest, FROM[e.from] || "", ].filter(Boolean).join(" · ") + by)),
      h("div", { class: "hcm-snd-state" }, chip(e)), forget);
  }

  function paintClear() {
    if (!clear) return;
    const n = sends.filter(GROUPS.done).length;
    clear.textContent = n ? `🗑 Vaciar terminados (${n})` : "🗑 Vaciar terminados";
    clear.disabled = !n;
  }

  function paint() {
    paintClear();
    if (!view) return;
    const counts = Object.fromEntries(Object.entries(GROUPS).map(([k, f]) => [k, sends.filter(f).length]));
    const names = { all: "Todo", running: "En marcha", error: "Con fallos", done: "Terminado" };
    tabsEl.replaceChildren(...Object.keys(GROUPS).map((k) => h("button", { type: "button", role: "tab", "aria-selected": String(tab === k),
      class: "hcm-snd-tab" + (tab === k ? " on" : ""), onclick: () => { tab = k; paint(); } }, `${names[k]} · ${counts[k]}`)));
    pill.hidden = !counts.running;
    pill.textContent = `${counts.running} ${counts.running === 1 ? "bajando" : "bajando"}`;
    const shown = sends.filter(GROUPS[tab]);
    status.className = "hcm-req-status";
    status.textContent = busy && !sends.length ? "Mirando cómo va…" : sends.length
      ? "Lo que has mandado al NAS y a la descarga remota en los últimos 30 días, con cómo va."
      : "Todavía no has mandado nada al NAS ni a la descarga remota desde UIspa.";
    list.hidden = !shown.length;
    list.replaceChildren(...shown.map(row));
  }

  async function load() {
    busy = true; paint();
    const r = await api.runtime.sendMessage({ action: "sends-list" }).catch((e) => ({ ok: false, error: e.message }));
    busy = false;
    if (r?.ok) sends = r.sends || [];
    else { status.textContent = "⚠ " + (r?.error || "No se pudo leer el historial"); status.className = "hcm-req-status err"; return; }
    paint();
    // mientras haya algo bajando, se va actualizando solo
    clearTimeout(timer);
    if (open && sends.some((e) => e.status.state === "running")) timer = setTimeout(() => { if (open && document.visibilityState === "visible") load(); }, 10000);
  }

  function show() {
    if (open) return;
    open = true;
    if (!view) build();
    html.classList.add("hcm-req-open");
    view.hidden = false;
    scrollTo(0, 0);
    document.title = "Envíos · HispaShare";
    load();
  }
  function close() {
    if (!open) return;
    open = false;
    clearTimeout(timer);
    if (!document.querySelector(".hcm-req:not([hidden]):not(.hcm-snd)")) html.classList.remove("hcm-req-open");
    if (view) view.hidden = true;
    if (location.hash === "#envios") window.history.replaceState(null, "", location.pathname + location.search);
    document.title = document.title.replace(/^Envíos · /, "");
  }
  addEventListener("keydown", (e) => { if (open && e.key === "Escape" && !document.querySelector(".hc-nas-modal, .hcm-disc-modal, .hc-nas-pop")) close(); });
  const sync = () => (location.hash === "#envios" ? show() : close());
  addEventListener("hashchange", sync);
  sync();

  // Botón de arriba, si hay adónde mandar (NAS o descarga remota)
  Promise.all([api.runtime.sendMessage({ action: "ds-status" }).catch(() => null), api.runtime.sendMessage({ action: "am-status" }).catch(() => null)]).then(([d, a]) => {
    if (!d?.configured && !a?.configured) return;
    globalThis.__uispaTopbar?.button("hcm-snd-btn", "#envios", 4, "🕘", "Envíos", "Envíos: lo que has mandado al NAS y a la descarga remota, y cómo va");
  });
  document.addEventListener("visibilitychange", () => { if (open && document.visibilityState === "visible") load(); });
})();
