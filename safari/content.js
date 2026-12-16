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
  if (window.__hispashareCopy) return;
  window.__hispashareCopy = true;

  const api = typeof browser !== "undefined" ? browser : (typeof chrome !== "undefined" ? chrome : null);
  const ED2K_RE = /(ed2k:\/\/\|file\|[^\n\r]+?\|\/)|(magnet:\?[^\s"'<>]+)/g;

  // ---------------------------------------------------------------- utilidades
  let toastTimer;
  function toast(msg, error = false) {
    let t = document.getElementById("hc-toast");
    if (!t) {
      t = document.createElement("div");
      t.id = "hc-toast";
      document.documentElement.appendChild(t);
    }
    t.textContent = msg;
    t.className = error ? "hc-show hc-error" : "hc-show";
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (t.className = ""), 2400);
  }
  globalThis.__uispaToast = toast; // también lo usan media.js y el resto

  // Chrome, al actualizar UIspa, deja en las pestañas abiertas la copia anterior
  // desconectada: sus botones ya no llegan al segundo plano y no hacían nada
  // (sin aviso). Al volver a la pestaña o al tocar algo de UIspa, se recarga.
  const alive = () => { try { return !!api?.runtime?.id; } catch (_) { return false; } };
  let reloading = false;
  function reloadStale() {
    if (reloading) return;
    reloading = true;
    toast("UIspa se ha actualizado: recargando la página…");
    setTimeout(() => location.reload(), 900);
  }
  const OURS = ".hc-site-btn, .hc-copy-btn, .hc-nas-pop, .hc-nw, .hc-play, [class*='hcm-req'], [class*='hcm-disc'], .hcm-fav-btn, .hcm-fav-toggle, .hcm-trailer-btn, .hcm-settings-link";
  document.addEventListener("click", (e) => {
    if (alive() || !e.target.closest?.(OURS)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    reloadStale();
  }, true);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && !alive()) reloadStale(); });

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (_) { /* sigue */ }
    try {
      // el segundo plano intenta copiar sin depender del clic
      const r = await api?.runtime?.sendMessage({ action: "bg-copy", text });
      if (r?.ok) return true;
    } catch (_) { /* sigue */ }
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.cssText = "position:fixed;left:-9999px;top:0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  }

  async function copyLinks(links, what = "", retryHint = false) {
    if (!links.length) { toast("No se han encontrado enlaces", true); return false; }
    const ok = await copyText(links.join("\n"));
    if (ok) {
      toast(`📋 Copiado${links.length === 1 ? "" : "s"} ${links.length} enlace${links.length === 1 ? "" : "s"}${what ? " · " + what : ""}`);
    } else if (retryHint) {
      toast("Enlaces preparados: vuelve a pulsar para copiarlos");
    } else {
      toast("No se pudo copiar al portapapeles", true);
    }
    return ok;
  }

  function extractLinks(text) {
    return (text.match(ED2K_RE) || []).map((s) => s.trim());
  }

  // Pide a Hispashare los enlaces de un grupo con la máscara dada ("101100…")
  async function fetchLinks(groupId, mask) {
    const url = `${location.origin}/ajax/download.php?id=${groupId}&code=${mask}&nocache=${Math.random()}`;
    const res = await fetch(url, { credentials: "include" });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const html = await res.text();
    const doc = new DOMParser().parseFromString(html, "text/html");
    const ta = doc.querySelector("#ELINKSLIST, textarea");
    // textarea.value ya decodifica entidades como &oacute;
    return extractLinks(ta ? ta.value : doc.body.textContent || "");
  }

  function setBusy(btn, on) {
    btn.classList.toggle("hc-busy", on);
    if (on) btn.dataset.busy = "1"; else delete btn.dataset.busy;
  }

  // ---------------------------------------------------------------- grupos
  // Cada versión (WEBRip, WEB-DL…) es un grupo. Sus enlaces son
  // javascript:Download(ID, '0100…'): la máscara dice cuántos archivos tiene
  // la versión y cuál es este. Así funciona igual en series (con casillas y
  // "Mostrar seleccionados") que en películas (sin ellos).
  function parseDownload(a) {
    const m = (a.getAttribute("href") || "").match(/Download\(\s*(\d+)\s*,\s*'([01]+)'\s*\)/);
    return m ? { id: m[1], mask: m[2] } : null;
  }
  function findGroups(root = document) {
    const map = new Map();
    root.querySelectorAll('a[href*="Download("]').forEach((a) => {
      const d = parseDownload(a);
      if (!d) return;
      let g = map.get(d.id);
      if (!g) map.set(d.id, (g = { id: d.id, count: d.mask.length, rows: [], btn: null }));
      g.count = Math.max(g.count, d.mask.length);
      const i = d.mask.indexOf("1");
      if (i < 0 || d.mask.lastIndexOf("1") !== i) return; // enlace a varios archivos
      const tr = a.closest("tr");
      const prev = g.rows.find((r) => r.i === i);
      // si la fila tiene icono y nombre enlazados, nos quedamos con el del nombre
      if (prev) { if (!prev.link.textContent.trim() && a.textContent.trim()) prev.link = a; return; }
      g.rows.push({ i, link: a, tr });
    });
    root.querySelectorAll('a[onclick*="DownloadSelected"]').forEach((btn) => {
      const m = btn.getAttribute("onclick").match(/DownloadSelected\((\d+)\s*,\s*(\d+)\)/);
      const g = m && map.get(m[1]);
      if (g) { g.btn = btn; g.count = Math.max(g.count, Number(m[2])); }
    });
    return [...map.values()];
  }
  const maskAll = (n) => "1".repeat(n);
  const isChecked = (g, i) => !!document.getElementById(`elink_${g.id}_${i}`)?.checked;
  // Capítulos que no están en ningún servidor (los marca media.js)
  const isMissing = (g, i) => g.rows.some((r) => r.i === i && r.tr?.dataset.uispaMissing === "1");
  function maskMissing(g) {
    let m = "";
    for (let i = 0; i < g.count; i++) m += isMissing(g, i) ? "1" : "0";
    return m;
  }
  const countMissing = (g) => g.rows.filter((r) => r.tr?.dataset.uispaMissing === "1").length;
  function maskSelected(g) {
    let m = "";
    for (let i = 0; i < g.count; i++) m += isChecked(g, i) ? "1" : "0";
    return m;
  }

  // Firefox solo deja escribir en el portapapeles durante el clic. Si se espera
  // a la respuesta del servidor, el permiso caduca. Por eso los enlaces de cada
  // versión se piden antes (al pasar el ratón por los botones) y se guardan, y
  // al hacer clic se copian al instante.
  const cache = new Map(); // id → { links, promise }
  function getAll(g) {
    let c = cache.get(g.id);
    if (!c) {
      c = { links: null };
      c.promise = fetchLinks(g.id, maskAll(g.count)).then(
        (links) => (c.links = links),
        (e) => { cache.delete(g.id); throw e; });
      cache.set(g.id, c);
    }
    return c;
  }
  const prefetch = (g) => getAll(g).promise.catch(() => {});

  const maskFor = (g, kind) => kind === "sel" ? maskSelected(g) : kind === "missing" ? maskMissing(g)
    : kind === "all" ? maskAll(g.count) : "0".repeat(kind) + "1" + "0".repeat(g.count - kind - 1);

  // kind: "all" | "sel" | "missing" | número de fila
  function pick(g, links, kind) {
    if (kind === "all") return links;
    if (links.length !== g.count) return null; // no se puede mapear por posición
    if (kind === "sel") return links.filter((_, i) => isChecked(g, i));
    if (kind === "missing") return links.filter((_, i) => isMissing(g, i));
    return links[kind] ? [links[kind]] : [];
  }

  function copyGroup(g, btn, kind, label, onOk) {
    if (btn.dataset.busy) return;
    if (kind === "sel" && !maskSelected(g).includes("1")) { toast("Marca algún capítulo primero", true); return; }
    if (kind === "missing" && !countMissing(g)) { toast("No te falta ningún capítulo de esta versión"); return; }
    const c = getAll(g);
    const sel = c.links && pick(g, c.links, kind);
    if (sel) {
      // Enlaces ya disponibles: copia síncrona dentro del clic
      copyLinks(sel, label).then((ok) => ok && onOk?.());
      return;
    }
    // Aún no están: se esperan y se intenta copiar; si Firefox lo bloquea,
    // el siguiente clic ya copia al instante.
    setBusy(btn, true);
    (async () => {
      try {
        await c.promise;
        let links = pick(g, c.links, kind);
        if (!links) {
          links = await fetchLinks(g.id, maskFor(g, kind));
        }
        if (await copyLinks(links, label, true)) onOk?.();
      } catch (e) {
        toast("Error al obtener los enlaces: " + e.message, true);
      } finally {
        setBusy(btn, false);
      }
    })();
  }

  function makeSiteButton(label, title, onClick) {
    const a = document.createElement("a");
    a.className = "BUTTON hc-site-btn";
    a.title = title;
    for (const cls of ["L", "C", "R"]) {
      const s = document.createElement("span");
      s.className = cls;
      s.textContent = cls === "C" ? label : "\u00a0";
      a.append(s);
    }
    a.addEventListener("click", (e) => { e.preventDefault(); onClick(a); });
    return a;
  }

  const done = new Set();
  const uiByGroup = new Map(); // id → { last: último botón del grupo, rows: Map(i → botón 📋) }
  function enhanceGroup(g) {
    if (done.has(g.id) || !g.rows.length) return;
    done.add(g.id);
    const warm = () => prefetch(g);
    const hasChecks = g.rows.some((r) => document.getElementById(`elink_${g.id}_${r.i}`));

    // Botones del grupo
    const buttons = [];
    if (hasChecks) {
      buttons.push(makeSiteButton("Seleccionados", "Copiar los enlaces marcados de esta versión",
        (b) => copyGroup(g, b, "sel", "seleccionados")));
    }
    buttons.push(g.count === 1
      ? makeSiteButton("📋 Copiar enlace", "Copiar el enlace ed2k de esta versión", (b) => copyGroup(g, b, "all", ""))
      : makeSiteButton("Todos", "Copiar todos los enlaces ed2k de esta versión", (b) => copyGroup(g, b, "all", "toda la versión")));
    for (const b of buttons) {
      b.addEventListener("pointerenter", warm);
      b.addEventListener("focus", warm);
    }
    const ui = { last: buttons[buttons.length - 1] };
    uiByGroup.set(g.id, ui);
    if (g.btn) {
      // series: junto a "Mostrar seleccionados"
      g.btn.after(...buttons.flatMap((b) => [document.createTextNode(" "), b]));
    } else {
      // películas: barra propia debajo de la tabla de la versión
      const table = g.rows[0].tr?.closest("table");
      const bar = document.createElement("div");
      bar.className = "hc-btnbar";
      bar.append(...buttons);
      if (table) table.after(bar); else g.rows[0].link.after(bar);
    }

    // Alt+clic en el nombre de un capítulo = copiar su enlace en vez de abrir el popup
    for (const { i, link, tr } of g.rows) {
      if (link.dataset.hcDone) continue;
      link.dataset.hcDone = "1";
      (tr || link).addEventListener("pointerenter", warm);
      link.addEventListener("click", (e) => {
        if (!e.altKey) return;
        e.preventDefault(); e.stopImmediatePropagation();
        copyGroup(g, link, i, "");
      }, true);
    }
  }

  // ---------------------------------------------------------------- Synology
  // Botones 📥 para mandar los enlaces a Download Station (solo si está configurado)
  let nasOn = false;
  const nasDone = new Set();
  // Recuadro para elegir la carpeta de destino, con explorador de carpetas
  // del NAS. Devuelve la carpeta ("" = la predeterminada de Download Station)
  // o null si se cancela.
  let openPop = null;

  // Carpeta del NAS recordada por serie: se guarda por nombre (sin la parte
  // de «(Temporada …)»), así sirve también para las fichas de otras temporadas.
  const SERIES_KEY = "nasSeries";
  const normName = (t) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  function seriesOfPage() {
    if (new URLSearchParams(location.search).get("view") !== "title") return null;
    const h1 = document.querySelector("td.R2 h1") || document.querySelector("main h1, .hcm-title h1, h1");
    if (!h1) return null;
    let raw = (h1.textContent || "").replace(h1.querySelector("small")?.textContent || "", "").replace(/\s*\(\d{4}\)\s*$/, "").trim();
    const name = globalThis.__uispa?.splitTitle?.(raw)?.title || raw.replace(/\s*\([^)]*\)\s*$/, "").trim();
    const key = normName(name);
    return key ? { name, key } : null;
  }
  async function seriesFolder(series) {
    if (!series) return null;
    try { const { [SERIES_KEY]: m } = await api.storage.local.get(SERIES_KEY); return m?.[series.key] || null; } catch (_) { return null; }
  }
  async function rememberFolder(series, path) {
    if (!series) return;
    try {
      const { [SERIES_KEY]: m = {} } = await api.storage.local.get(SERIES_KEY);
      if (path === null) delete m[series.key];
      else m[series.key] = { name: series.name, path, t: Date.now() };
      await api.storage.local.set({ [SERIES_KEY]: m });
    } catch (_) {}
  }

  // Nombre válido para una carpeta del NAS
  const safeName = (t) => String(t || "").replace(/[\\/:*?"<>|,]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 120);

  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  // opts.info: datos del título cuando no es el de la página (Descubrir)
  async function pickFolder(anchor, opts = {}) {
    if (proxyAnchor?.isConnected) anchor = proxyAnchor;
    openPop?.cancel();
    let st = {};
    try { st = (await api.runtime.sendMessage({ action: "ds-status" })) || {}; } catch (_) {}
    const series = opts.info ? null : seriesOfPage();
    const saved = await seriesFolder(series);
    // Carpeta según Plex / Jellyfin: se pide ya y llega mientras el recuadro está abierto
    const info = opts.info || globalThis.__uispaTitleInfo?.() || null;
    const sugP = info ? api.runtime.sendMessage({ action: "ds-suggest", query: info }).catch(() => null) : Promise.resolve(null);
    let maxRecent = 6;
    try { const { dsRecentMax } = await api.storage.local.get("dsRecentMax"); if (Number.isInteger(dsRecentMax)) maxRecent = dsRecentMax; } catch (_) {}
    return new Promise((resolve) => {
      const pop = el("div", "hc-nas-pop");
      pop.setAttribute("role", "dialog");
      const label = el("label", null, "Carpeta");
      const input = el("input");
      input.type = "text";
      input.placeholder = "Carpeta predeterminada de Download Station";
      input.spellcheck = false;
      label.append(input);

      // Explorador: ruta (migas) + subcarpetas
      const crumbs = el("div", "hc-nas-crumbs");
      const list = el("div", "hc-nas-list");
      const note = el("div", "hc-nas-note");

      const chips = el("div", "hc-nas-chips");
      const recents = (st.recent || []).filter((d) => d && d !== st.dest && d !== saved?.path).slice(0, maxRecent);
      const options = [...new Set([st.dest, ...recents].filter(Boolean))].filter((d) => d !== saved?.path);
      if (saved?.path) {
        const c = el("button", "hc-nas-chip-series", `📌 ${saved.path}`);
        c.type = "button";
        c.dataset.path = saved.path;
        c.title = `Carpeta guardada para «${series.name}»`;
        c.addEventListener("click", () => browse(saved.path));
        chips.append(c);
      }
      for (const d of options) {
        const c = el("button", null, d === st.dest ? `${d} (por defecto)` : d);
        c.type = "button";
        c.dataset.path = d;
        c.addEventListener("click", () => browse(d));
        chips.append(c);
      }
      const row = el("div", "hc-nas-actions");
      const cancel = el("button", null, "Cancelar");
      const ok = el("button", "hc-nas-ok", "Enviar aquí");
      cancel.type = ok.type = "button";
      row.append(cancel, ok);
      // «Recordar para esta serie»: desmarcado por defecto
      let remember = null;
      if (series) {
        remember = el("input");
        remember.type = "checkbox";
        remember.checked = !!saved; // desmarcada salvo que la serie ya tenga carpeta
        const rl = el("label", "hc-nas-remember");
        const all = el("a", "hc-nas-all", "Ver guardadas");
        all.href = "#";
        all.title = "Todas las carpetas guardadas, en los ajustes de UIspa";
        all.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); api.runtime.sendMessage({ action: "open-options", hash: "descargas/nas" }); });
        rl.append(remember, ` Recordar esta carpeta para «${series.name}»`, all);
      }
      pop.append(el("div", "hc-nas-title", "📥 Enviar a Download Station"), label, crumbs, list, note, ...(chips.childElementCount ? [chips] : []), ...(remember ? [remember.parentElement] : []), row);

      let seq = 0;
      async function browse(path) {
        const my = ++seq;
        input.value = path;
        crumbs.textContent = "";
        const parts = path ? path.split("/") : [];
        const home = el("button", "hc-nas-crumb", "NAS");
        home.type = "button";
        home.addEventListener("click", () => browse(""));
        crumbs.append(home);
        parts.forEach((part, i) => {
          crumbs.append(el("span", "hc-nas-sep", "›"));
          const b = el("button", "hc-nas-crumb", part);
          b.type = "button";
          b.addEventListener("click", () => browse(parts.slice(0, i + 1).join("/")));
          crumbs.append(b);
        });
        list.textContent = "";
        list.append(el("div", "hc-nas-empty", "Cargando…"));
        note.textContent = "";
        note.classList.remove("hc-nas-hint");
        let r;
        try { r = await api.runtime.sendMessage({ action: "ds-list", path }); } catch (e) { r = { ok: false, error: e.message }; }
        if (my !== seq) return; // se pidió otra carpeta mientras tanto
        list.textContent = "";
        if (!r?.ok) {
          list.hidden = true; crumbs.hidden = true;
          note.textContent = r?.error || "No se pudieron leer las carpetas del NAS";
          return;
        }
        list.hidden = false; crumbs.hidden = false;
        if (path) {
          const up = el("button", "hc-nas-item hc-nas-up", "↑ Subir");
          up.type = "button";
          up.addEventListener("click", () => browse(parts.slice(0, -1).join("/")));
          list.append(up);
        }
        for (const f of r.folders) {
          const b = el("button", "hc-nas-item", "📁 " + f.name);
          b.type = "button";
          b.title = f.path;
          b.addEventListener("click", () => browse(f.path));
          list.append(b);
        }
        if (!r.folders.length) list.append(el("div", "hc-nas-empty", path ? "Sin subcarpetas" : "No hay carpetas compartidas accesibles"));
        if (path) list.append(newFolderRow(path));
      }

      // «Nueva carpeta»: se despliega un campo dentro de la lista
      function newFolderRow(path) {
        const btn = el("button", "hc-nas-item hc-nas-new", "＋ Nueva carpeta");
        btn.type = "button";
        btn.addEventListener("click", () => {
          const box = el("div", "hc-nas-newbox");
          const name = el("input");
          name.type = "text";
          name.placeholder = "Nombre de la carpeta";
          name.spellcheck = false;
          const create = el("button", "hc-nas-ok", "Crear");
          create.type = "button";
          box.append(name, create);
          btn.replaceWith(box);
          name.focus();
          const undo = () => { box.replaceWith(newFolderRow(path)); };
          const submit = async () => {
            const n = name.value.trim();
            if (!n) { name.focus(); return; }
            create.disabled = name.disabled = true;
            note.textContent = "";
            let r;
            try { r = await api.runtime.sendMessage({ action: "ds-mkdir", path, name: n }); } catch (e) { r = { ok: false, error: e.message }; }
            if (r?.ok) { browse(r.path); return; }
            create.disabled = name.disabled = false;
            note.textContent = r?.error || "No se pudo crear la carpeta";
            name.focus(); name.select();
          };
          create.addEventListener("click", submit);
          name.addEventListener("keydown", (e) => {
            if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); submit(); }
            if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); note.textContent = ""; undo(); }
          });
        });
        return btn;
      }

      const close = (value) => {
        document.removeEventListener("pointerdown", outside, true);
        pop.remove();
        if (openPop?.pop === pop) openPop = null;
        resolve(value);
      };
      const outside = (e) => { if (!pop.contains(e.target)) close(null); };
      cancel.addEventListener("click", () => close(null));
      const finish = (dest) => {
        if (remember?.checked && dest) rememberFolder(series, dest);
        else if (remember && !remember.checked && saved) rememberFolder(series, null);
        close(dest);
      };
      // Antes de enviar se comprueba que la carpeta existe; si no, se pregunta si crearla
      ok.addEventListener("click", async () => {
        const dest = input.value.trim().replace(/^\/+|\/+$/g, "");
        if (!dest) return finish(dest);
        ok.disabled = true;
        let r;
        try { r = await api.runtime.sendMessage({ action: "ds-exists", path: dest }); } catch (_) { r = null; }
        ok.disabled = false;
        if (!r?.ok || r.exists) return finish(dest);
        const parent = dest.split("/").slice(0, -1).join("/");
        const name = dest.split("/").pop();
        let pr;
        try { pr = parent ? await api.runtime.sendMessage({ action: "ds-exists", path: parent }) : { ok: true, exists: false }; } catch (_) { pr = null; }
        if (!pr?.exists) { note.classList.remove("hc-nas-hint"); note.textContent = `La carpeta ${dest} no existe. Elige otra o créala con «Nueva carpeta».`; return; }
        askCreate(parent, name);
      });
      function askCreate(parent, name) {
        const box = el("div", "hc-nas-confirm");
        box.append(el("div", "hc-nas-confirm-text", `La carpeta «${name}» no existe en ${parent}. ¿La creo?`));
        const btns = el("div", "hc-nas-actions");
        const back = el("button", null, "Volver");
        const plain = el("button", null, `Enviar a ${parent.split("/").pop()}`);
        const yes = el("button", "hc-nas-ok", "Crear y enviar");
        back.type = plain.type = yes.type = "button";
        plain.title = `Enviar a ${parent} sin crear la carpeta`;
        btns.append(back, plain, yes);
        box.append(btns);
        row.replaceWith(box);
        yes.focus();
        back.addEventListener("click", () => { box.replaceWith(row); ok.focus(); });
        plain.addEventListener("click", () => finish(parent));
        yes.addEventListener("click", async () => {
          yes.disabled = plain.disabled = back.disabled = true;
          let r;
          try { r = await api.runtime.sendMessage({ action: "ds-mkdir", path: parent, name }); } catch (e) { r = { ok: false, error: e.message }; }
          if (r?.ok) return finish(r.path || `${parent}/${name}`);
          yes.disabled = plain.disabled = back.disabled = false;
          box.replaceWith(row);
          note.classList.remove("hc-nas-hint");
          note.textContent = r?.error || "No se pudo crear la carpeta";
        });
      }
      pop.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && e.target.type !== "checkbox" && e.target.tagName !== "BUTTON" && ok.isConnected) { e.preventDefault(); ok.click(); }
        if (e.key === "Escape") { e.preventDefault(); close(null); }
        e.stopPropagation();
      });
      // Si se escribe una ruta a mano y se pulsa Tab o se sale del campo, se explora
      input.addEventListener("change", () => browse(input.value.trim().replace(/^\/+|\/+$/g, "")));

      document.documentElement.append(pop);
      const place = () => {
        const r = anchor.getBoundingClientRect();
        const w = pop.offsetWidth, h = pop.offsetHeight;
        const left = Math.min(Math.max(8, r.left), window.innerWidth - w - 8);
        let top = r.bottom + 6;
        if (top + h > window.innerHeight - 8) top = Math.max(8, r.top - h - 6);
        pop.style.left = left + "px";
        pop.style.top = top + "px";
      };
      place();
      setTimeout(() => document.addEventListener("pointerdown", outside, true), 0);
      openPop = { pop, cancel: () => close(null) };
      // Empieza en la carpeta de esta serie, si hay, o en la última usada
      browse(saved?.path || (st.recent || [])[0] || st.dest || "").then(place);
      const firstSeq = seq;
      input.focus();

      // Cuando responde Plex / Jellyfin: atajos 📺 con la carpeta del título y todas las
      // bibliotecas de su tipo. Si no hay carpeta guardada y aún no has navegado, se
      // abre la del título (si ya lo tienes) o la biblioteca elegida para su tipo.
      sugP.then(async (sug) => {
        if (!sug?.ok || !pop.isConnected) return;
        const isMovie = sug.type === "movie";
        const where = sug.server || "tu servidor";
        const targets = [];
        if (sug.own) targets.push({ label: `📺 ${info.title}`, path: sug.own, title: `Carpeta de «${info.title}» en ${where}: ${sug.own}` });
        // la biblioteca elegida para este tipo, la primera
        const libs = [...sug.libraries].sort((a, b) => (b.path === sug.def) - (a.path === sug.def));
        for (const l of libs) targets.push({ label: `📺 ${l.name}`, path: l.path, title: `Biblioteca «${l.name}» de ${where}: ${l.path}` });
        // Si una carpeta reciente coincide con una de estas, se queda solo la 📺
        for (const c of [...chips.children]) if (!c.classList.contains("hc-nas-chip-series") && targets.some((t) => t.path === c.dataset.path)) c.remove();
        const shown = new Set([saved?.path, ...[...chips.children].map((c) => c.dataset.path)]);
        const fresh = targets.filter((t) => t.path && !shown.has(t.path));
        if (fresh.length) {
          const first = chips.querySelector(".hc-nas-chip-series");
          fresh.reverse().forEach((t) => {
            const c = el("button", "hc-nas-chip-media", t.label);
            c.type = "button";
            c.title = t.title;
            c.dataset.path = t.path;
            c.addEventListener("click", () => browse(t.path));
            if (first) first.after(c); else chips.prepend(c);
          });
          if (!chips.isConnected) (remember?.parentElement || row).before(chips);
        }
        if (saved?.path || seq !== firstSeq) { place(); return; } // tu carpeta guardada o ya has navegado
        if (sug.own) { await browse(sug.own); place(); return; }
        if (!sug.def) { place(); return; }
        // Título que aún no está en tu servidor: su biblioteca y, si es una serie,
        // una carpeta con su nombre (se pregunta si crearla al enviar)
        const name = isMovie ? "" : safeName(series?.name || info.title);
        let there = false;
        if (name) { try { there = (await api.runtime.sendMessage({ action: "ds-exists", path: `${sug.def}/${name}` }))?.exists; } catch (_) {} }
        if (seq !== firstSeq || !pop.isConnected) return;
        if (there) { await browse(`${sug.def}/${name}`); place(); return; } // ya tiene carpeta en el NAS
        await browse(sug.def);
        if (name && seq === firstSeq + 1 && pop.isConnected) {
          input.value = `${sug.def}/${name}`;
          note.textContent = `Carpeta nueva «${name}» dentro de ${sug.def}: te pregunto antes de crearla.`;
          note.classList.add("hc-nas-hint");
        }
        place();
      });
    });
  }

  // Para «🕘 Envíos»: de qué ficha sale lo que se manda
  function pageMeta() {
    const info = globalThis.__uispaTitleInfo?.() || null;
    const img = document.querySelector(".hcm-hero-cover img, td.L2 img");
    return { from: "ficha", info, title: info?.title || "", poster: img ? new URL(img.getAttribute("src") || "", location.href).href : null };
  }
  async function sendToNas(g, btn, kind) {
    if (btn.dataset.busy) return;
    if (kind === "sel" && !maskSelected(g).includes("1")) { toast("Marca algún capítulo primero", true); return; }
    if (kind === "missing" && !countMissing(g)) { toast("No te falta ningún capítulo de esta versión"); return; }
    prefetch(g); // los enlaces se van pidiendo mientras eliges carpeta
    const dest = await pickFolder(btn);
    if (dest === null) return;
    setBusy(btn, true);
    try {
      const c = getAll(g);
      await c.promise;
      let links = pick(g, c.links, kind);
      if (!links) {
        links = await fetchLinks(g.id, maskFor(g, kind));
      }
      if (!links.length) { toast("No se han encontrado enlaces", true); return; }
      const r = await api.runtime.sendMessage({ action: "ds-add", links, dest, meta: pageMeta() });
      if (r?.ok) {
        toast(nasSentText(r));
        startWatch(r.watch);
        if (btn.classList.contains("hc-copy-btn")) { btn.textContent = "✔"; setTimeout(() => (btn.textContent = "📥"), 1500); }
      } else {
        toast("Download Station: " + (r?.error || "no se pudo enviar"), true);
      }
    } catch (e) {
      toast("Error al enviar a Download Station: " + e.message, true);
    } finally {
      setBusy(btn, false);
    }
  }

  function enhanceNas(g) {
    const ui = uiByGroup.get(g.id);
    if (!nasOn || !ui || nasDone.has(g.id)) return;
    nasDone.add(g.id);
    const hasChecks = g.rows.some((r) => document.getElementById(`elink_${g.id}_${r.i}`));
    const buttons = [];
    if (hasChecks) buttons.push(makeSiteButton("Seleccionados", "Enviar los capítulos marcados a Download Station", (b) => sendToNas(g, b, "sel")));
    buttons.push(g.count === 1
      ? makeSiteButton("📥 Enviar al NAS", "Enviar a Download Station", (b) => sendToNas(g, b, "all"))
      : makeSiteButton("Todos", "Enviar todos los enlaces de esta versión a Download Station", (b) => sendToNas(g, b, "all")));
    buttons.forEach((b) => b.classList.add("hc-nas"));
    (ui.lastEmule || ui.missingCopy || ui.last).after(...buttons.flatMap((b) => [document.createTextNode(" "), b]));
    ui.lastNas = buttons[buttons.length - 1];
  }

  // ---------------------------------------------------------------- descarga remota
  // aMule en Docker, en un NAS o en otro ordenador por su API web (aMule 3.1+),
  // aMuTorrent, Rucio o Mularr: se manda desde el segundo plano, todos de golpe.
  let amOn = false;
  const amDone = new Set();
  async function sendToAmule(g, btn, kind) {
    if (btn.dataset.busy) return;
    if (kind === "sel" && !maskSelected(g).includes("1")) { toast("Marca algún capítulo primero", true); return; }
    setBusy(btn, true);
    try {
      const c = getAll(g);
      await c.promise;
      const links = pick(g, c.links, kind) || await fetchLinks(g.id, maskFor(g, kind));
      if (!links.length) { toast("No se han encontrado enlaces", true); return; }
      const r = await api.runtime.sendMessage({ action: "am-add", links, meta: pageMeta() });
      if (!remoteToast(r)) return;
      if (btn.classList.contains("hc-copy-btn")) { btn.textContent = "✔"; setTimeout(() => (btn.textContent = "🐳"), 1500); }
    } catch (e) {
      toast("Error al enviar a la descarga remota: " + e.message, true);
    } finally {
      setBusy(btn, false);
    }
  }
  // Aviso tras mandar a la descarga remota (fichas y Peticiones); true si entró algo
  function remoteToast(r) {
    const who = r?.target || "la descarga remota";
    if (!r?.ok) { toast(`${who}: ` + (r?.error || "no se pudo enviar"), true); return false; }
    if (!r.count) { toast(`${who} no ha añadido nada: ` + (r.error || "los enlaces ya estaban en la lista"), true); return false; }
    // Mularr distingue los que ya estaban de los que aMule ha rechazado
    const extra = r.dup !== undefined
      ? [r.dup ? `${r.dup} ya estaba${r.dup > 1 ? "n" : ""} en la lista` : "", r.failed ? `${r.failed} rechazado${r.failed > 1 ? "s" : ""} por aMule` : ""].filter(Boolean).join(", ")
      : r.failed ? `${r.failed} ya estaban en la lista o no son válidos` : "";
    toast(`🐳 ${r.count === 1 ? "Enviado 1 enlace" : `Enviados ${r.count} enlaces`} a ${who}` + (extra ? ` (${extra})` : ""), !!r.failed);
    return true;
  }
  function enhanceAmule(g) {
    const ui = uiByGroup.get(g.id);
    if (!amOn || !ui || amDone.has(g.id)) return;
    amDone.add(g.id);
    const warm = () => prefetch(g);
    const hasChecks = g.rows.some((r) => document.getElementById(`elink_${g.id}_${r.i}`));
    const buttons = [];
    if (hasChecks) buttons.push(makeSiteButton("Seleccionados", "Enviar los capítulos marcados a la descarga remota", (b) => sendToAmule(g, b, "sel")));
    buttons.push(g.count === 1
      ? makeSiteButton("🐳 Enviar", "Enviar a la descarga remota (aMule, aMuTorrent, Rucio o Mularr)", (b) => sendToAmule(g, b, "all"))
      : makeSiteButton("Todos", "Enviar todos los enlaces de esta versión a la descarga remota", (b) => sendToAmule(g, b, "all")));
    buttons.forEach((b) => { b.classList.add("hc-amule"); b.addEventListener("pointerenter", warm); });
    ui.last.after(...buttons.flatMap((b) => [document.createTextNode(" "), b]));
  }

  // ---------------------------------------------------------------- lo que me falta
  // Con Plex o Jellyfin configurados, cada versión de una serie tiene botones
  // para copiar o mandar al NAS solo los capítulos que no tienes.
  function enhanceMissing(g) {
    const ui = uiByGroup.get(g.id);
    if (!ui || g.count < 2) return;
    const n = countMissing(g);
    // si faltan todos, «todos» ya hace lo mismo
    const useful = n > 0 && n < g.rows.length;
    const warm = () => prefetch(g);
    if (useful && !ui.missingCopy) {
      ui.missingCopy = makeSiteButton("Los que faltan", "Copiar solo los capítulos que no tienes en tu servidor",
        (b) => copyGroup(g, b, "missing", "los que faltan"));
      ui.missingCopy.classList.add("hc-missing");
      ui.missingCopy.addEventListener("pointerenter", warm);
      ui.last.after(document.createTextNode(" "), ui.missingCopy);
    }
    if (useful && nasOn && ui.lastNas && !ui.missingNas) {
      ui.missingNas = makeSiteButton("Los que faltan", "Enviar a Download Station solo los capítulos que no tienes",
        (b) => sendToNas(g, b, "missing"));
      ui.missingNas.classList.add("hc-nas", "hc-missing");
      ui.missingNas.addEventListener("pointerenter", warm);
      ui.lastNas.after(document.createTextNode(" "), ui.missingNas);
    }
    const labels = [[ui.missingCopy, `Los que faltan (${n})`], [ui.missingNas, `Los que faltan (${n})`]];
    for (const [b, label] of labels) {
      if (!b) continue;
      b.hidden = !useful;
      const c = b.querySelector(".C");
      if (c && useful) c.textContent = label;
    }
  }

  // ---------------------------------------------------------------- eMule
  // Los enlaces se abren con location.href = "ed2k://…", como hace la web.
  // Chrome (y Brave, Edge…) no acepta las «|» en una dirección: con las barras
  // codificadas (%7C) sí los pasa, y eMule los entiende. Firefox, tal cual.
  const ed2kRawOk = (() => {
    try { new URL("ed2k://|file|a|1|00000000000000000000000000000000|/"); return true; } catch (_) { return false; }
  })();
  const isFirefox = /Firefox\//.test(navigator.userAgent);
  const encodeEd2k = !ed2kRawOk && !isFirefox;
  const forEmule = (l) => (encodeEd2k ? l.replace(/\|/g, "%7C") : l);
  let emuleJob = null;   // { links, i, label, original, onDone }

  // Chrome tiene una protección contra avalanchas: tras abrir un programa
  // externo no deja abrir otro hasta el siguiente clic... o hasta la siguiente
  // llamada a la API de extensiones, que también lo vuelve a permitir
  // (ExternalProtocolHandler::PermitLaunchUrl). Por eso, antes de cada enlace se
  // hace una lectura cualquiera del almacenamiento de la extensión.
  async function emuleRun() {
    const job = emuleJob;
    if (!job) return;
    const label = (t) => { if (job.label) job.label.textContent = t; };
    const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
    for (; job.i < job.links.length; job.i++) {
      label(`Enviando a eMule… ${job.i + 1} de ${job.links.length}`);
      if (encodeEd2k) { try { await api.storage.local.get("emuleOff"); } catch (_) {} }
      try { location.href = job.links[job.i]; } catch (err) { console.warn("[UIspa] eMule:", err.message); }
      await wait(encodeEd2k ? 300 : job.i === 0 ? 2000 : 120);
    }
    emuleJob = null;
    label(job.original);
    toast(job.links.length === 1 ? "Enlace enviado a eMule" : `${job.links.length} enlaces enviados a eMule`);
    job.onDone?.();
  }
  function emuleStart(links, label, onDone) {
    if (emuleJob) { toast("Ya se están enviando enlaces a eMule"); return; }
    links = links.filter((l) => /^ed2k:\/\//i.test(l)).map(forEmule);
    if (!links.length) { toast("No se han encontrado enlaces", true); return; }
    emuleJob = { links, i: 0, label, original: label?.textContent, onDone };
    emuleRun();
  }

  // Botones ▶ eMule de UIspa
  async function sendToEmule(g, btn, kind) {
    if (kind === "sel" && !maskSelected(g).includes("1")) { toast("Marca algún capítulo primero", true); return; }
    const c = getAll(g);
    let links = c.links ? pick(g, c.links, kind) : null;
    if (!links) {
      // aún no estaban los enlaces: se piden ya (el margen de Chrome es corto)
      try { await c.promise; links = pick(g, c.links, kind) || await fetchLinks(g.id, maskFor(g, kind)); }
      catch (e) { toast("No se pudieron obtener los enlaces: " + e.message, true); return; }
    }
    const label = btn.classList.contains("hc-copy-btn") ? null : btn.querySelector(".C");
    if (btn.classList.contains("hc-copy-btn")) btn.textContent = "…";
    emuleStart(links, label, () => {
      if (btn.classList.contains("hc-copy-btn")) { btn.textContent = "✔"; setTimeout(() => (btn.textContent = "▶"), 1500); }
    });
  }

  // Botón «Ejecutar enlaces» de la ventana de la web: en Chrome no funciona,
  // así que lo hace UIspa (en Firefox se deja el de la web)
  if (encodeEd2k) {
    document.addEventListener("click", (e) => {
      const btn = e.target.closest?.('a[onclick*="eMule("]');
      if (!btn) return;
      const id = (btn.getAttribute("onclick").match(/eMule\(\s*['"]([^'"]+)['"]/) || [])[1] || "ELINKSLIST";
      const box = document.getElementById(id);
      if (!box) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      emuleStart(box.value.split("\n").map((l) => l.trim()), btn.querySelector("#DOWNLOADBUTTON") || btn.querySelector(".C"), () => {
        const pop = document.getElementById("POP_WIN");
        if (pop) pop.style.visibility = "hidden";
      });
    }, true);
  }

  // ▶ eMule en cada versión y en cada fila (se pueden ocultar en los ajustes)
  let emuleOn = false;
  try {
    api?.storage?.local?.get("emuleOff")?.then?.((s) => { if (!s?.emuleOff) { emuleOn = true; scan(); } }, () => {});
  } catch (_) { /* sin almacenamiento: sin botones */ }
  const emuleDone = new Set();
  function enhanceEmule(g) {
    const ui = uiByGroup.get(g.id);
    if (!emuleOn || !ui || emuleDone.has(g.id)) return;
    emuleDone.add(g.id);
    const warm = () => prefetch(g);
    const hasChecks = g.rows.some((r) => document.getElementById(`elink_${g.id}_${r.i}`));
    const buttons = [];
    if (hasChecks) buttons.push(makeSiteButton("Seleccionados", "Abrir en eMule los capítulos marcados", (b) => sendToEmule(g, b, "sel")));
    buttons.push(g.count === 1
      ? makeSiteButton("▶ Abrir en eMule", "Abrir el enlace en eMule", (b) => sendToEmule(g, b, "all"))
      : makeSiteButton("Todos", "Abrir en eMule todos los enlaces de esta versión", (b) => sendToEmule(g, b, "all")));
    buttons.forEach((b) => { b.classList.add("hc-emule"); b.addEventListener("pointerenter", warm); b.addEventListener("focus", warm); });
    ui.last.after(...buttons.flatMap((b) => [document.createTextNode(" "), b]));
    ui.lastEmule = buttons[buttons.length - 1];
  }

  async function copyAllPage() {
    const groups = findGroups();
    if (!groups.length) {
      // página sin grupos: busca enlaces sueltos (popup abierto, textos…)
      const loose = [
        ...[...document.querySelectorAll('a[href^="ed2k:" i], a[href^="magnet:" i]')].map((a) => a.href),
        ...[...document.querySelectorAll("textarea")].flatMap((t) => extractLinks(t.value))
      ];
      return copyLinks([...new Set(loose)], "página");
    }
    toast(`Obteniendo enlaces de ${groups.length} versión${groups.length === 1 ? "" : "es"}…`);
    try {
      const all = [];
      for (const g of groups) all.push(...(await getAll(g).promise));
      copyLinks([...new Set(all)], "toda la página", true);
    } catch (e) { toast("Error al obtener los enlaces: " + e.message, true); }
  }

  async function copySelectedPage() {
    const groups = findGroups().map((g) => ({ g, m: maskSelected(g) })).filter((x) => x.m.includes("1"));
    if (!groups.length) { toast("No hay capítulos marcados", true); return; }
    try {
      const all = [];
      for (const { g, m } of groups) {
        await getAll(g).promise;
        all.push(...(pick(g, cache.get(g.id).links, "sel") || (await fetchLinks(g.id, m))));
      }
      copyLinks(all, "seleccionados", true);
    } catch (e) { toast("Error al obtener los enlaces: " + e.message, true); }
  }

  // ---------------------------------------------------------------- popup nativo
  // Cuando la web muestra "Enlaces seleccionados", añade un botón Copiar.
  function enhancePopup() {
    const ta = document.getElementById("ELINKSLIST");
    if (!ta || ta.dataset.hcDone) return;
    ta.dataset.hcDone = "1";
    const exec = ta.parentElement.querySelector('a[onclick*="eMule"]');
    const b = makeSiteButton("📋 Copiar", "Copiar estos enlaces al portapapeles", () => copyLinks(extractLinks(ta.value)));
    if (exec) exec.after(document.createTextNode("\u00a0\u00a0\u00a0\u00a0"), b);
    else ta.after(b);
    ta.addEventListener("focus", () => ta.select());
  }

  // ---------------------------------------------------------------- arranque
  // Ordena los botones de cada versión en bloques: los de la web (seleccionar),
  // copiar, eMule y NAS. Se vuelve a llamar en cada pasada porque los botones
  // del NAS y «los que faltan» llegan más tarde.
  const GROUPS = ["site", "copy", "emule", "amule", "nas"];
  const kindOf = (a) => !a.classList.contains("hc-site-btn") ? "site"
    : a.classList.contains("hc-nas") ? "nas" : a.classList.contains("hc-amule") ? "amule"
    : a.classList.contains("hc-emule") ? "emule" : "copy";
  function arrangeBar(g) {
    const ui = uiByGroup.get(g.id);
    if (!ui?.last?.isConnected) return;
    let bar = ui.last.closest(".hc-bar");
    if (!bar) {
      const host = ui.last.parentElement;
      bar = document.createElement("div");
      bar.className = "hc-bar";
      // los enlaces se piden en cuanto el ratón se acerca, para que al hacer clic
      // estén ya listos (eMule en Chrome solo tiene unos segundos tras el clic)
      bar.addEventListener("pointerenter", () => prefetch(g));
      for (const k of GROUPS) {
        const d = document.createElement("div");
        d.className = "hc-grp hc-grp-" + k;
        bar.append(d);
      }
      (host.querySelector(":scope > a.BUTTON") || ui.last).before(bar);
    }
    const loose = [...bar.parentElement.querySelectorAll(":scope > a.BUTTON")];
    for (const a of [...loose, ...bar.querySelectorAll("a.BUTTON")]) {
      const grp = bar.querySelector(".hc-grp-" + kindOf(a));
      if (a.parentElement !== grp) grp.append(a);
    }
    // título del bloque cuando tiene varios botones («Copiar: Seleccionados · Todos»)
    for (const k of GROUPS.slice(1)) {
      const grp = bar.querySelector(".hc-grp-" + k);
      const many = grp.querySelectorAll("a.BUTTON").length > 1;
      let t = grp.querySelector(".hc-grp-t");
      if (many && !t) {
        t = document.createElement("span");
        t.className = "hc-grp-t";
        t.textContent = { copy: "📋 Copiar", emule: "▶ eMule / aMule", amule: "🐳 Descarga remota", nas: "📥 NAS" }[k];
        grp.prepend(t);
      }
      if (t) t.hidden = !many;
      grp.classList.toggle("hc-grp-box", many);
    }
    // espacios sueltos que quedaban entre botones
    for (const n of [...bar.parentElement.childNodes]) if (n.nodeType === 3 && !n.textContent.trim()) n.remove();
  }

  // Con muchos capítulos, la misma barra también encima de la lista: es una
  // copia que se mantiene al día y cuyos botones pulsan los de abajo.
  const TOP_MIN = 8;
  let proxyAnchor = null;
  function mirrorBar(g) {
    const ui = uiByGroup.get(g.id);
    const bar = ui?.last?.closest(".hc-bar");
    if (!bar || g.rows.length < TOP_MIN || ui.top?.isConnected) return;
    const table = g.rows[0].tr?.closest("table");
    if (!table || table.contains(bar)) return;
    const top = document.createElement("div");
    top.className = "hc-bar hc-bar-top";
    const sync = () => {
      const kids = [...bar.children].map((c) => c.cloneNode(true));
      for (const k of kids) for (const n of [k, ...k.querySelectorAll("*")]) {
        n.removeAttribute("id"); n.removeAttribute("onclick");
        if (n.tagName === "A") n.setAttribute("href", "#");
      }
      top.replaceChildren(...kids);
    };
    top.addEventListener("click", (e) => {
      const a = e.target.closest("a");
      if (!a) return;
      e.preventDefault();
      const orig = [...bar.querySelectorAll("a")][[...top.querySelectorAll("a")].indexOf(a)];
      if (!orig) return;
      proxyAnchor = a;
      try { orig.click(); } finally { proxyAnchor = null; }
    });
    top.addEventListener("pointerenter", () => prefetch(g));
    new MutationObserver(sync).observe(bar, { subtree: true, childList: true, characterData: true, attributes: true });
    sync();
    table.before(top);
    ui.top = top;
  }

  function scan() {
    findGroups().forEach((g) => { enhanceGroup(g); enhanceEmule(g); enhanceAmule(g); enhanceNas(g); enhanceMissing(g); arrangeBar(g); mirrorBar(g); });
    enhancePopup();
  }
  scan();
  // ¿Está configurado Download Station? Si lo está, se añaden los botones 📥
  try {
    api?.runtime?.sendMessage({ action: "ds-status" })?.then?.((r) => {
      if (r?.configured) { nasOn = true; scan(); }
    }, () => {});
    api?.runtime?.sendMessage({ action: "am-status" })?.then?.((r) => {
      if (r?.configured) { amOn = true; scan(); }
    }, () => {});
  } catch (_) { /* sin segundo plano: nada que hacer */ }
  document.addEventListener("uispa-media", () => scan());
  let pending;
  new MutationObserver(() => {
    clearTimeout(pending);
    pending = setTimeout(scan, 250);
  }).observe(document.body, { childList: true, subtree: true });

  api?.runtime?.onMessage?.addListener((msg) => {
    switch (msg?.action) {
      case "copy-all": copyAllPage(); break;
      case "copy-selected": copySelectedPage(); break;
      case "copy-text": copyLinks([msg.text]); break;
    }
  });

  window.__hcDebug = { findGroups, fetchLinks, copyAllPage, copySelectedPage, cache };

  // ---------------------------------------------- comprobación en el NAS
  // Tras enviar a Download Station, el segundo plano mira cómo han quedado las
  // descargas y reintenta las que se queden en «Error» (synology-bg.js). Aquí
  // se enseña cómo va, abajo a la derecha, y se ofrece reintentar las que fallen.
  // «📥 Enviados 6 enlaces…»; si alguno ya estaba bajándose o terminado, no se reenvía y se dice
  function nasSentText(r, again) {
    const n = r.count || 0, a = r.already || 0;
    const sent = n ? `📥 ${n === 1 ? (again ? "Reenviado 1 enlace" : "Enviado 1 enlace") : `${again ? "Reenviados" : "Enviados"} ${n} enlaces`} a Download Station${r.destination ? " · " + r.destination : ""}` : "";
    const had = a ? `${a === 1 ? "1 ya estaba" : `${a} ya estaban`} en Download Station` : "";
    return n && a ? `${sent} (${had})` : n ? sent : `📥 ${a === 1 ? "Ya estaba" : "Ya estaban todos"} en Download Station`;
  }
  const watches = new Map();
  function startWatch(id) {
    if (!id) return;
    let port = null;
    try { port = api.runtime.connect({ name: "uispa-ds-watch" }); } catch (_) {}
    watches.set(id, { port, timer: setTimeout(() => endWatch(id), 120000) });
  }
  function endWatch(id) {
    const w = watches.get(id);
    if (!w) return;
    clearTimeout(w.timer);
    try { w.port?.disconnect(); } catch (_) {}
    watches.delete(id);
  }
  function watchBox(id) {
    let stack = document.getElementById("hc-nas-watch");
    if (!stack) {
      stack = document.createElement("div");
      stack.id = "hc-nas-watch";
      document.documentElement.append(stack);
    }
    let box = stack.querySelector(`[data-watch="${id}"]`);
    if (!box) {
      box = document.createElement("div");
      box.className = "hc-nw";
      box.dataset.watch = id;
      stack.append(box);
    }
    return box;
  }
  function showWatch(m) {
    const box = watchBox(m.id);
    const close = () => { box.remove(); };
    const x = document.createElement("button");
    x.type = "button"; x.className = "hc-nw-x"; x.textContent = "✕"; x.title = "Cerrar";
    x.addEventListener("click", close);
    const extra = m.retried ? ` · ${m.retried === 1 ? "1 reintentada" : `${m.retried} reintentadas`}` : "";
    if (!m.done) {
      box.className = "hc-nw";
      box.replaceChildren(x, Object.assign(document.createElement("span"), { textContent: `🔎 Comprobando en el NAS… ${m.ok} de ${m.total} en marcha${extra}` }));
      return;
    }
    endWatch(m.id);
    if (!m.failed.length) {
      box.className = "hc-nw ok";
      box.replaceChildren(x, Object.assign(document.createElement("span"), { textContent: `✓ ${m.ok} de ${m.total} en marcha en el NAS${extra}` }));
      setTimeout(close, 6000);
      return;
    }
    box.className = "hc-nw err";
    const head = Object.assign(document.createElement("div"), { textContent: `⚠ ${m.ok} de ${m.total} en el NAS. ${m.failed.length === 1 ? "Ha fallado" : `Han fallado ${m.failed.length}`} tras 3 reintentos:` });
    const list = document.createElement("ul");
    m.failed.slice(0, 4).forEach((f) => { const li = document.createElement("li"); li.textContent = f.name; li.title = f.name + (f.why ? `\n${f.why}` : ""); list.append(li); });
    if (m.failed.length > 4) list.append(Object.assign(document.createElement("li"), { textContent: `y ${m.failed.length - 4} más` }));
    const retry = document.createElement("button");
    retry.type = "button"; retry.className = "hc-nw-retry"; retry.textContent = "↻ Reintentar";
    retry.addEventListener("click", async () => {
      retry.disabled = true;
      let r;
      try { r = await api.runtime.sendMessage({ action: "ds-add", links: m.failed.map((f) => f.link), dest: m.dest, meta: { from: "reintento" } }); }
      catch (e) { r = { ok: false, error: e.message }; }
      if (!r?.ok) { retry.disabled = false; toast("Download Station: " + (r?.error || "no se pudo enviar"), true); return; }
      close();
      toast(nasSentText(r, true));
      startWatch(r.watch);
    });
    box.replaceChildren(x, head, list, retry);
  }
  api.runtime.onMessage.addListener((msg) => { if (msg?.action === "ds-watch") showWatch(msg); });

  // Para Descubrir (discover.js): mandar enlaces sueltos con los mismos avisos
  // y el mismo recuadro de carpetas del NAS que los botones de las fichas.
  globalThis.__uispaSend = {
    status: () => ({ nas: nasOn, remote: amOn, emule: emuleOn }),
    copy: (links, what = "") => copyLinks(links, what, true),
    emule: (links) => emuleStart(links, null),
    // meta: { from, poster, by } para «🕘 Envíos»
    async nas(links, info, anchor, meta = {}) {
      const dest = await pickFolder(anchor || document.body, { info });
      if (dest === null) return false;
      try {
        const r = await api.runtime.sendMessage({ action: "ds-add", links, dest, meta: { info, title: info?.title || "", ...meta } });
        if (r?.ok) { toast(nasSentText(r)); startWatch(r.watch); return true; }
        toast("Download Station: " + (r?.error || "no se pudo enviar"), true);
      } catch (e) { toast("Error al enviar a Download Station: " + e.message, true); }
      return false;
    },
    async remote(links, meta = {}) {
      try {
        return remoteToast(await api.runtime.sendMessage({ action: "am-add", links, meta: { title: meta.info?.title || "", ...meta } }));
      } catch (e) { toast("Error al enviar a la descarga remota: " + e.message, true); return false; }
    }
  };
})();
