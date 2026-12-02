// Rediseño de Hispashare: reconstruye la página con un diseño limpio
// reutilizando los elementos originales (para que sigan funcionando
// votar, comentarios, popup de enlaces, búsqueda avanzada…).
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
  // Otra copia (sin esta protección) ya ha montado el rediseño
  if (document.getElementById("hcm-root")) return;
  const html = document.documentElement;

  // Botón para volver al diseño moderno cuando está desactivado
  if (!html.classList.contains("hcm")) {
    const b = document.createElement("button");
    b.id = "hcm-enable";
    b.textContent = "✨ Vista moderna";
    b.title = "Activar el diseño de UIspa";
    b.addEventListener("click", () => {
      try { localStorage.removeItem("hcm-off"); } catch (_) {}
      location.reload();
    });
    document.body.appendChild(b);
    return;
  }

  // ------------------------------------------------------------ utilidades
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  function h(tag, attrs = {}, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === "class") el.className = v;
      else if (k === "text") el.textContent = v;
      else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v);
    }
    for (const k of kids.flat(Infinity)) if (k != null && k !== false) el.append(k);
    return el;
  }
  const txt = (el) => (el ? el.textContent.replace(/\s+/g, " ").trim() : "");
  const ratingOf = (el) => { const m = txt(el).match(/(\d+(?:[.,]\d+)?)\s*$/); return m ? m[1].replace(",", ".") : null; };
  const ratingClass = (r) => (r == null ? "" : r >= 7.5 ? "hcm-good" : r >= 6 ? "hcm-mid" : "hcm-low");

  // Párrafos INFO → { "Género": <p>, … } y el contenido sin la etiqueta
  function infoMap(root) {
    const map = {};
    $$("p.INFO", root).forEach((p) => {
      const s = $("strong", p);
      if (!s) return;
      map[txt(s).replace(/:$/, "")] = p;
    });
    return map;
  }
  function infoContent(p) {
    if (!p) return null;
    const c = p.cloneNode(true);
    c.querySelector("strong")?.remove();
    return c;
  }
  // "Series > Acción / Drama" → { type, links[] }
  function parseGenre(p) {
    if (!p) return { type: "", links: [] };
    const type = (p.textContent.match(/:\s*([^>]+?)\s*>/) || [])[1] || "";
    return { type, links: $$("a", p).map((a) => ({ href: a.getAttribute("href"), text: txt(a) })) };
  }
  const typeLabel = (t) => ({ "Películas": "Película", "Series": "Serie", "Documentales": "Documental", "Música": "Música" }[t] || t);

  // ------------------------------------------------------------ apariencia
  // Tema (oscuro / claro / automático), tamaño de carátulas y scroll infinito.
  // Se guardan en la extensión y una copia en localStorage para aplicarlos
  // antes de pintar (theme-early.js).
  const ext = typeof browser !== "undefined" ? browser : (typeof chrome !== "undefined" ? chrome : null);
  const LOOK_DEFAULT = { theme: "dark", layout: "grid", size: "m", titleSize: "m", infinite: true, xmas: true, birthdays: true };
  let look = { ...LOOK_DEFAULT };
  try { look = { ...look, ...JSON.parse(localStorage.getItem("uispa-look") || "{}") }; } catch (_) {}
  const lightQuery = window.matchMedia ? matchMedia("(prefers-color-scheme: light)") : null;
  const lookListeners = [];
  function applyLook(next) {
    const prev = look;
    look = { ...LOOK_DEFAULT, ...next };
    const light = look.theme === "light" || (look.theme === "auto" && !!lightQuery?.matches);
    html.classList.toggle("hcm-light", light);
    html.dataset.hcmLayout = look.layout || "grid";
    html.dataset.hcmSize = look.size || "m";
    html.dataset.hcmTitleSize = look.titleSize || "m";
    // motivo navideño (solo si la web lo tiene puesto) y cumpleaños: se ocultan por CSS
    html.dataset.hcmXmas = look.xmas === false ? "off" : "on";
    html.dataset.hcmBday = look.birthdays === false ? "off" : "on";
    try { localStorage.setItem("uispa-look", JSON.stringify(look)); } catch (_) {}
    lookListeners.forEach((fn) => fn(look, prev));
  }
  function saveLook(patch) {
    const next = { ...look, ...patch };
    applyLook(next);
    try { ext?.storage?.local.set({ look: next }); } catch (_) {}
  }
  applyLook(look);
  lightQuery?.addEventListener?.("change", () => look.theme === "auto" && applyLook(look));
  try {
    ext?.storage?.local.get("look").then?.((r) => { if (r?.look) applyLook(r.look); }, () => {});
    ext?.storage?.onChanged?.addListener((changes, area) => {
      if (area === "local" && changes.look?.newValue) applyLook(changes.look.newValue);
    });
  } catch (_) {}

  // ------------------------------------------------------------ estructura base
  const container = $(".CONTAINER");
  const center = $(".CENTER");
  if (!container || !center) { html.classList.remove("hcm", "hcm-loading"); return; }

  const root = h("div", { id: "hcm-root" });
  const main = h("main", { class: "hcm-main" });

  // ---------- barra superior
  function buildTopbar() {
    const menuLinks = $$(".LEFT .BLOCK_CONTAINER:first-child .CONTENT a").map((a) =>
      h("a", { href: a.getAttribute("href"), target: a.getAttribute("target") }, txt(a).replace(/^[^\wÁÉÍÓÚáéíóúÑñ]+/u, "")));

    // Desplegables de géneros
    const genreMenus = $$(".EXPAND > div[id^='EXP_']").map((d) => {
      const label = txt($("span", d));
      const list = $("ul", d)?.cloneNode(true);
      return h("div", { class: "hcm-dd" },
        h("button", { type: "button", class: "hcm-dd-btn" }, label, h("span", { class: "hcm-caret" }, "▾")),
        h("div", { class: "hcm-dd-menu hcm-cols" }, list));
    });

    // Lo + popular
    const popBlock = $$(".BLOCK_CONTAINER").find((b) => /popular/i.test(txt($(".TITLE", b))));
    let popular = null;
    if (popBlock) {
      const ul = h("ul", {}, $$(".CONTENT a", popBlock).map((a) => h("li", {}, h("a", { href: a.getAttribute("href"), title: a.title || txt(a) }, txt(a)))));
      popular = h("div", { class: "hcm-dd" },
        h("button", { type: "button", class: "hcm-dd-btn" }, "🔥 Popular", h("span", { class: "hcm-caret" }, "▾")),
        h("div", { class: "hcm-dd-menu hcm-cols" }, ul));
    }

    // Buscador
    const q = new URLSearchParams(location.search).get("q") || "";
    const search = h("form", {
      class: "hcm-search",
      onsubmit: (e) => {
        e.preventDefault();
        const v = e.target.q.value.trim();
        if (v) location.href = "/?view=advsearch&q=" + encodeURIComponent(v);
      }
    }, h("input", { type: "search", name: "q", placeholder: "Buscar películas, series…", value: q, autocomplete: "off" }));

    // Búsqueda avanzada (se mueve el bloque original para que siga funcionando)
    const adv = $("#BLOCK_SEARCH3");
    let advBtn = null, advPanel = null;
    if (adv) {
      advPanel = h("div", { class: "hcm-adv", hidden: true });
      adv.style.display = "block";
      advPanel.append(adv);
      advBtn = h("button", { type: "button", class: "hcm-icon-btn", title: "Búsqueda avanzada",
        onclick: () => (advPanel.hidden = !advPanel.hidden) }, "⚙");
    }

    // Cuenta
    const login = document.forms.form_login;
    const avatar = $(".LEFT .BLOCK_CONTAINER:nth-child(2) img")?.src;
    const user = login ? txt($(".SEPC", login)) : "";
    let account = null;
    if (user) {
      account = h("div", { class: "hcm-dd hcm-dd-right" },
        h("button", { type: "button", class: "hcm-dd-btn hcm-user" },
          avatar ? h("img", { src: avatar, alt: "" }) : null, h("span", { class: "hcm-user-name" }, user), h("span", { class: "hcm-caret" }, "▾")),
        h("div", { class: "hcm-dd-menu" },
          h("a", { href: "?view=profile" }, "Cambiar datos"),
          h("a", { href: "#", onclick: (e) => { e.preventDefault(); login.submit(); } }, "Cerrar sesión")));
    } else {
      // sin sesión: muestra el bloque original de acceso dentro de un desplegable
      const accBlock = $$(".LEFT .BLOCK_CONTAINER")[1];
      if (accBlock) {
        account = h("div", { class: "hcm-dd hcm-dd-right" },
          h("button", { type: "button", class: "hcm-dd-btn" }, "Entrar", h("span", { class: "hcm-caret" }, "▾")),
          h("div", { class: "hcm-dd-menu hcm-login" }, $(".CONTENT", accBlock)));
      }
    }

    const classic = lookMenu();

    const bar = h("header", { class: "hcm-top" },
      h("div", { class: "hcm-top-inner" },
        h("a", { class: "hcm-logo", href: "/" }, h("b", { class: "hcm-logo-txt" }, h("span", {}, "Hispa"), "Share"), xmasLogo()),
        h("nav", { class: "hcm-nav" }, genreMenus, popular,
          h("a", { class: "hcm-dd-btn hcm-discover-btn", href: "#que-veo", title: "Películas que te pueden gustar, según tu Plex, Jellyfin, Emby o Kodi" }, "🎲 ¿Qué veo esta noche?"),
          h("div", { class: "hcm-dd" },
          h("button", { type: "button", class: "hcm-dd-btn" }, "Más", h("span", { class: "hcm-caret" }, "▾")),
          h("div", { class: "hcm-dd-menu" }, menuLinks, openSettings()))),
        h("div", { class: "hcm-top-right" }, search, advBtn, account, classic)));
    return { bar, advPanel };
  }

  // ------------------------------------------------------------ Navidad
  // Cuando Hispashare pone su motivo navideño (la nieve de inc/snow.js), UIspa
  // también: su mismo canvas de nieve encima de todo y su logo (la mula con
  // gorro). Cuando lo quitan, desaparece solo. Se puede apagar en Apariencia.
  const fxCanvas = document.getElementById("fxCanvas");
  const xmasSite = !!fxCanvas || !!document.querySelector("script[src*='snow.js']");
  if (xmasSite) html.classList.add("hcm-xmas-site");
  // el canvas está dentro del contenido original, que el rediseño oculta: se saca
  // fuera (el script de la web lo sigue animando igual)
  if (fxCanvas) html.append(fxCanvas);

  // Logo de la web tal cual: es un trozo de su imagen de sprites (272×157)
  function xmasLogo() {
    if (!xmasSite) return null;
    const img = document.querySelector("img[alt='logo']");
    if (!img) return null;
    const cs = getComputedStyle(img);
    if (!cs.backgroundImage || cs.backgroundImage === "none") return null;
    const st = img.getAttribute("style") || "";
    const w = Number((st.match(/width:\s*(\d+)px/) || [])[1]) || 272;
    const hgt = Number((st.match(/height:\s*(\d+)px/) || [])[1]) || 157;
    const inner = h("i", { class: "hcm-logo-xmas-img" });
    inner.style.cssText = `width:${w}px;height:${hgt}px;background-image:${cs.backgroundImage};background-position:${cs.backgroundPosition};background-repeat:no-repeat`;
    const box = h("i", { class: "hcm-logo-xmas", title: "HispaShare", "aria-label": "HispaShare" }, inner);
    box.style.setProperty("--lw", w + "px");
    box.style.setProperty("--lh", hgt + "px");
    return box;
  }

  // ------------------------------------------------------------ cumpleaños
  // «Hoy, 2 de diciembre, es el cumpleaños de:» de la columna derecha de la
  // portada, como una fila más encima del listado (en Inmersivo, tras Novedades)
  let bdaySec = null;
  function birthdaysRow() {
    const head = $$(".SEPC small").find((x) => /cumplea[ñn]os de/i.test(txt(x)));
    const box = head?.closest(".CONTENT");
    if (!box) return null;
    const people = $$(".SEPC", box).map((sep) => {
      const img = $("img", sep);
      const a = $("a[href*='actor=']", sep);
      if (!img || !a) return null;
      const name = img.alt || txt($$("a", sep).pop());
      const info = txt($("small", sep));
      return { name, info, img: img.src, href: new URL(a.getAttribute("href"), location.href).href };
    }).filter(Boolean);
    if (!people.length) return null;
    const row = stripRow("🎂 Cumplen años hoy");
    row.count.textContent = (txt(head).match(/^Hoy,\s*([^,]+)/i) || [])[1] || "";
    row.sec.classList.add("hcm-bday");
    people.forEach((p) => {
      // «1968 (58 años)» → «58 años · 1968»; «1902 - 1958 (56 años)» → «1902–1958»
      const m = p.info.match(/^(\d{4})(?:\s*-\s*(\d{4}))?\s*(?:\((\d+)\s*años\))?/);
      const info = !m ? p.info : m[2] ? `${m[1]}–${m[2]}` : m[3] ? `${m[3]} años · ${m[1]}` : m[1];
      row.strip.append(h("a", { class: "hcm-bday-card", href: p.href, title: `${p.name} · ${p.info}\nVer sus películas y series` },
        h("span", { class: "hcm-bday-photo" }, h("img", { src: p.img, alt: p.name, loading: "lazy" })),
        h("b", {}, p.name), h("small", {}, info)));
    });
    row.sec.__arrows = row.arrows;
    return row.sec;
  }

  // Icono ◐ dibujado (el carácter no existe en todas las fuentes)
  function halfCircle() {
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 16 16"); svg.setAttribute("width", "16"); svg.setAttribute("height", "16");
    const c = document.createElementNS(NS, "circle");
    c.setAttribute("cx", "8"); c.setAttribute("cy", "8"); c.setAttribute("r", "6.5");
    c.setAttribute("fill", "none"); c.setAttribute("stroke", "currentColor"); c.setAttribute("stroke-width", "1.5");
    const half = document.createElementNS(NS, "path");
    half.setAttribute("d", "M8 1.5a6.5 6.5 0 0 1 0 13z"); half.setAttribute("fill", "currentColor");
    svg.append(c, half);
    return svg;
  }

  // Menú ◐ de la barra: tema, tamaño de carátulas, scroll infinito y diseño original
  function lookMenu() {
    const opt = (key, value, label) => h("button", { type: "button", class: "hcm-seg-btn", "data-key": key, "data-value": value,
      onclick: (e) => { e.stopPropagation(); saveLook({ [key]: value }); } }, label);
    const scroll = h("input", { type: "checkbox", onchange: (e) => saveLook({ infinite: e.target.checked }) });
    const bday = h("input", { type: "checkbox", onchange: (e) => saveLook({ birthdays: e.target.checked }) });
    const xmas = h("input", { type: "checkbox", onchange: (e) => saveLook({ xmas: e.target.checked }) });
    const menu = h("div", { class: "hcm-dd-menu hcm-look" },
      h("div", { class: "hcm-look-label" }, "Tema"),
      h("div", { class: "hcm-seg" }, opt("theme", "dark", "Oscuro"), opt("theme", "light", "Claro"), opt("theme", "auto", "Automático")),
      h("div", { class: "hcm-look-label" }, "Diseño"),
      h("div", { class: "hcm-seg hcm-seg-wrap" }, opt("layout", "grid", "Rejilla"), opt("layout", "streaming", "Streaming"), opt("layout", "list", "Lista"), opt("layout", "magazine", "Revista"), opt("layout", "immersive", "Inmersivo")),
      h("div", { class: "hcm-look-label" }, "Carátulas"),
      h("div", { class: "hcm-seg" }, opt("size", "s", "Pequeñas"), opt("size", "m", "Medianas"), opt("size", "l", "Grandes")),
      h("div", { class: "hcm-look-label" }, "Título y datos"),
      h("div", { class: "hcm-seg" }, opt("titleSize", "s", "Pequeño"), opt("titleSize", "m", "Mediano"), opt("titleSize", "l", "Grande")),
      h("label", { class: "hcm-look-check", onclick: (e) => e.stopPropagation() }, scroll, " Cargar más títulos al bajar"),
      h("label", { class: "hcm-look-check", onclick: (e) => e.stopPropagation() }, bday, " Cumpleaños de famosos en la portada"),
      xmasSite ? h("label", { class: "hcm-look-check", onclick: (e) => e.stopPropagation() }, xmas, " Motivo navideño (nieve y logo)") : null,
      h("a", { href: "#", class: "hcm-look-classic", onclick: (e) => {
        e.preventDefault();
        try { localStorage.setItem("hcm-off", "1"); } catch (_) {}
        location.reload();
      } }, "Volver al diseño original"));
    const sync = () => {
      $$(".hcm-seg-btn", menu).forEach((b) => b.classList.toggle("hcm-on", look[b.dataset.key] === b.dataset.value));
      scroll.checked = !!look.infinite;
      bday.checked = look.birthdays !== false;
      xmas.checked = look.xmas !== false;
    };
    lookListeners.push(sync);
    sync();
    return h("div", { class: "hcm-dd hcm-dd-right" },
      h("button", { type: "button", class: "hcm-dd-btn hcm-look-btn", title: "Apariencia", "aria-label": "Apariencia" }, halfCircle()), menu);
  }

  // Enlace a los ajustes de la extensión (conexión con Plex)
  function openSettings() {
    const ext = typeof browser !== "undefined" ? browser : (typeof chrome !== "undefined" ? chrome : null);
    if (!ext?.runtime?.sendMessage) return null;
    return h("a", { href: "#", class: "hcm-settings-link", onclick: (e) => {
      e.preventDefault();
      ext.runtime.sendMessage({ action: "open-options" });
    } }, "⚙ Ajustes de la extensión");
  }

  // Desplegables: abrir con clic, cerrar al hacer clic fuera
  document.addEventListener("click", (e) => {
    const btn = e.target.closest(".hcm-dd-btn");
    $$(".hcm-dd.hcm-open").forEach((d) => { if (!btn || d !== btn.parentElement) d.classList.remove("hcm-open"); });
    if (btn) btn.parentElement.classList.toggle("hcm-open");
  });

  // ------------------------------------------------------------ listado (portada, búsquedas)
  function buildList() {
    const rows = listRows(center);
    if (!rows.length) return false;
    const table = rows[0].closest("table");

    // Barra de ordenación (se mueve el formulario original)
    const sortForm = $("form[name='query_options']", table);
    const headTxt = sortForm ? "" : txt($("th", table));
    const toolbar = h("div", { class: "hcm-toolbar" },
      h("h1", { class: "hcm-page-title" }, pageTitle() || headTxt || "Novedades"),
      sortForm);

    const grid = h("div", { class: "hcm-grid" });
    bdaySec = birthdaysRow();
    const view = makeView(grid, toolbar);
    rows.forEach((tr) => view.add(rowData(tr)));
    // filtro rápido entre el título y la ordenación
    toolbar.firstChild.after(view.chips);

    // Paginación
    const pag = $(".PAGINATION", table);
    // los cumpleaños, encima del listado (en Inmersivo ya van dentro, tras Novedades)
    if (bdaySec && !bdaySec.isConnected) main.append(bdaySec);
    main.append(toolbar, grid, view.empty);
    if (bdaySec) requestAnimationFrame(bdaySec.__arrows);
    const pager = pag ? compactPagination(pag) : null;
    if (pager) main.append(pager);
    if (pag) infiniteScroll(view, pag, pager);
    return true;
  }

  // ------------------------------------------------------------ diseños del listado
  // Rejilla (tarjetas), Streaming (destacado y filas por tipo), Lista compacta y
  // Revista. Todos los elementos son a.hcm-card con .poster-wrapper, data-type y
  // data-last, para que los favoritos (estrella, fechas) funcionen igual.
  const LAYOUTS = ["grid", "streaming", "list", "magazine", "immersive"];
  const layoutOf = () => (LAYOUTS.includes(look.layout) ? look.layout : "grid");
  const TYPE_ORDER = [["series", "Series"], ["movie", "Películas"], ["doc", "Documentales"], ["music", "Música"]];

  function itemShell(d, cls, posterKids, bodyKids) {
    const type = TYPE_TEXT[d.type] ? d.type : "movie";
    const a = h("a", { class: "hcm-card " + cls, href: d.href, "data-type": type, "data-last": d.last || "",
      title: `${d.title}${d.year ? " (" + d.year + ")" : ""}` },
      h("div", { class: "poster-wrapper" }, d.poster ? h("img", { class: "poster-img", src: d.poster, alt: "", loading: "lazy" }) : null, posterKids),
      bodyKids);
    a.__uispa = { title: d.title, year: d.year, type, tag: d.tag, genres: d.genres || [], rating: d.rating, poster: d.poster, quality: d.quality || "" };
    return a;
  }
  const ratingBadge = (d, cls) => d.rating ? h("span", { class: cls + (ratingClass(+d.rating) ? " " + ratingClass(+d.rating) : "") }, "★ " + d.rating) : null;
  const typePill = (d) => h("span", { class: "type-pill" }, typeSvg(TYPE_TEXT[d.type] ? d.type : "movie"), " " + TYPE_TEXT[TYPE_TEXT[d.type] ? d.type : "movie"]);
  const lastText = (d) => d.last ? d.last.replace(/^hace\s+/i, "") : "";

  // Lista compacta: una fila por título
  function buildRow(d) {
    return itemShell(d, "hcm-li", null, [
      h("div", { class: "hcm-li-main" },
        h("div", { class: "hcm-li-title" }, h("span", { class: "hcm-li-name" }, d.title), d.tag ? h("span", { class: "tag-status" }, d.tag) : null),
        d.allGenres?.length ? h("div", { class: "hcm-li-sub" }, d.allGenres.slice(0, 3).join(" · ")) : null),
      h("div", { class: "hcm-li-type" }, typePill(d), d.year ? h("span", { class: "hcm-li-year" }, d.year) : null),
      h("div", { class: "hcm-li-quality" }, d.quality || ""),
      h("div", { class: "hcm-li-rating" }, ratingBadge(d, "hcm-li-score")),
      h("div", { class: "hcm-li-when" + (d.badge ? " hcm-li-new" : "") }, lastText(d))
    ]);
  }

  // Revista: tarjeta horizontal con sinopsis
  function buildMag(d) {
    return itemShell(d, "hcm-mag", d.badge ? h("div", { class: "badge badge-status" }, d.badge) : null, [
      h("div", { class: "hcm-mag-body" },
        h("h3", { class: "hcm-mag-title" }, d.title),
        h("div", { class: "hcm-mag-meta" }, typePill(d), d.year ? h("span", {}, d.year) : null,
          d.tag ? h("span", { class: "tag-status" }, d.tag) : null, ratingBadge(d, "hcm-mag-score")),
        d.allGenres?.length ? h("div", { class: "genres-list" }, d.allGenres.slice(0, 4).map((t) => h("span", { class: "genre-chip" }, t))) : null,
        d.synopsis ? h("p", { class: "hcm-mag-plot" }, d.synopsis) : null,
        h("div", { class: "hcm-mag-foot" }, [d.quality, d.director && d.type === "movie" ? "Dir. " + d.director : null,
          d.last ? "Publicado: " + d.last : null].filter(Boolean).join(" · ")))
    ]);
  }

  // Streaming: un destacado grande y una fila horizontal por tipo
  function buildHero(d) {
    const hero = h("a", { class: "hcm-stream-hero", href: d.href, "data-type": TYPE_TEXT[d.type] ? d.type : "movie" },
      d.poster ? h("img", { class: "hcm-stream-bg", src: d.poster, alt: "" }) : null,
      h("div", { class: "hcm-stream-inner" },
        d.poster ? h("img", { class: "hcm-stream-poster", src: d.poster, alt: "" }) : null,
        h("div", { class: "hcm-stream-info" },
          h("div", { class: "hcm-stream-kicker" }, d.badge ? "Nuevo " + d.badge : "Destacado"),
          h("h2", { class: "hcm-stream-title" }, d.title),
          h("div", { class: "hcm-mag-meta" }, typePill(d), d.year ? h("span", {}, d.year) : null,
            d.tag ? h("span", { class: "tag-status" }, d.tag) : null, ratingBadge(d, "hcm-mag-score")),
          d.synopsis ? h("p", { class: "hcm-stream-plot" }, d.synopsis) : null,
          h("span", { class: "hcm-stream-cta" }, "Ver ficha →"))));
    return hero;
  }
  function stripRow(label) {
    const strip = h("div", { class: "hcm-strip" });
    const prev = h("button", { type: "button", class: "hcm-favs-arrow", title: "Anteriores", onclick: () => strip.scrollBy({ left: -strip.clientWidth * .8, behavior: "smooth" }) }, "‹");
    const next = h("button", { type: "button", class: "hcm-favs-arrow", title: "Siguientes", onclick: () => strip.scrollBy({ left: strip.clientWidth * .8, behavior: "smooth" }) }, "›");
    const count = h("span", { class: "hcm-strip-count" });
    const nav = h("div", { class: "hcm-favs-nav" }, prev, next);
    const sec = h("section", { class: "hcm-strip-sec" },
      h("div", { class: "hcm-strip-head" }, h("h2", { class: "hcm-strip-title" }, label), count, nav),
      strip);
    // flechas solo si la fila no cabe entera
    const arrows = () => {
      const over = strip.scrollWidth > strip.clientWidth + 4;
      nav.hidden = !over;
      prev.disabled = strip.scrollLeft < 4;
      next.disabled = strip.scrollLeft + strip.clientWidth >= strip.scrollWidth - 4;
    };
    strip.addEventListener("scroll", arrows, { passive: true });
    if (window.ResizeObserver) new ResizeObserver(arrows).observe(strip);
    return { sec, strip, count, arrows };
  }

  // Filtro rápido por tipo (Todo, Películas, Series…): se aplica a lo ya
  // cargado y a lo que llega con el scroll infinito. Se recuerda durante la
  // sesión del navegador (sessionStorage), no para siempre.
  const FILTERS = [["all", "Todo"], ["movie", "Películas"], ["series", "Series"], ["doc", "Documentales"], ["music", "Música"]];
  const typeKey = (d) => (TYPE_TEXT[d.type] ? d.type : "movie");

  // ------------------------------------------------------------ diseño Inmersivo
  // Arriba, los destacados en un carrusel 3D que tiñe la cabecera con los colores
  // de su carátula; en la portada, filas («Novedades», «★ En tu calidad», «Se
  // parece a lo que ves»); y debajo, todo en rejilla con el filtro y el orden.
  // Colores de una carátula: [principal, secundario] en CSS, o null
  const ambCache = new Map();
  function ambient(src) {
    if (!src) return Promise.resolve(null);
    if (ambCache.has(src)) return ambCache.get(src);
    const p = new Promise((ok) => {
      const img = new Image();
      img.onload = () => {
        try {
          const W = 24, H = 36, c = document.createElement("canvas");
          c.width = W; c.height = H;
          const x = c.getContext("2d", { willReadFrequently: true });
          x.drawImage(img, 0, 0, W, H);
          const d = x.getImageData(0, 0, W, H).data;
          const part = (y0, y1) => {
            let hx = 0, hy = 0, sw = 0, ss = 0;
            for (let y = y0; y < y1; y++) for (let i = 0; i < W; i++) {
              const k = (y * W + i) * 4, r = d[k] / 255, g = d[k + 1] / 255, b = d[k + 2] / 255;
              const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, dl = mx - mn;
              if (!dl) continue;
              const sat = dl / (1 - Math.abs(2 * l - 1) || 1);
              const hue = mx === r ? ((g - b) / dl + 6) % 6 : mx === g ? (b - r) / dl + 2 : (r - g) / dl + 4;
              const w = Math.max(0.02, sat * (1 - Math.abs(l - 0.5) * 1.6));
              hx += Math.cos(hue / 6 * 2 * Math.PI) * w; hy += Math.sin(hue / 6 * 2 * Math.PI) * w; sw += w; ss += sat * w;
            }
            if (!sw) return null;
            return { h: Math.round(((Math.atan2(hy, hx) / (2 * Math.PI)) * 360 + 360) % 360), s: ss / sw };
          };
          const a = part(0, H / 2) || { h: 25, s: .5 }, b = part(H / 2, H) || a;
          const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
          ok([`hsl(${a.h} ${Math.round(clamp(a.s * 1.2, .35, .75) * 100)}% 44%)`, `hsl(${b.h} ${Math.round(clamp(b.s, .3, .6) * 100)}% 24%)`]);
        } catch (_) { ok(null); }  // imagen de otro dominio: sin color
      };
      img.onerror = () => ok(null);
      img.src = src;
    });
    ambCache.set(src, p);
    return p;
  }
  const setAmbient = (el, src) => ambient(src).then((c) => {
    if (!c) return;
    el.style.setProperty("--amb", c[0]);
    el.style.setProperty("--amb2", c[1]);
  });

  // Carrusel 3D de destacados (◀ ▶, clic en los de los lados o pasa solo cada 9 s)
  function coverflow(items) {
    let i = 0, timer = 0, hover = false;
    const info = h("div", { class: "hcm-cf-info" });
    const flow = h("div", { class: "hcm-cf-flow" });
    const dots = h("div", { class: "hcm-cf-dots" });
    const sec = h("section", { class: "hcm-imm-hero" }, h("div", { class: "hcm-imm-amb" }),
      h("div", { class: "hcm-imm-in" }, info, flow, dots,
        h("button", { type: "button", class: "hcm-cf-arrow hcm-cf-prev", title: "Anterior", "aria-label": "Anterior", onclick: () => go(i - 1) }, "‹"),
        h("button", { type: "button", class: "hcm-cf-arrow hcm-cf-next", title: "Siguiente", "aria-label": "Siguiente", onclick: () => go(i + 1) }, "›")));
    const cards = items.map((d, k) => {
      const c = h("a", { class: "hcm-cf-card", href: d.href, title: d.title, onclick: (e) => { if (k !== i) { e.preventDefault(); go(k); } } },
        h("img", { src: d.poster, alt: "", draggable: "false" }));
      flow.append(c);
      dots.append(h("button", { type: "button", "aria-label": `Destacado ${k + 1}: ${d.title}`, onclick: () => go(k) }));
      return c;
    });
    function paint() {
      cards.forEach((c, k) => {
        let o = k - i;
        if (o > items.length / 2) o -= items.length;
        if (o < -items.length / 2) o += items.length;
        const a = Math.abs(o);
        c.style.transform = o ? `translateX(${o * 112 + Math.sign(o) * 70}px) translateZ(${-150 - a * 40}px) rotateY(${-Math.sign(o) * 50}deg)` : "translateZ(40px)";
        c.style.zIndex = String(20 - a);
        c.style.opacity = a > 3 ? "0" : "1";
        c.style.filter = o ? `brightness(${1 - a * 0.18})` : "";
        c.classList.toggle("hcm-on", !o);
        c.tabIndex = o ? -1 : 0;
      });
      [...dots.children].forEach((b, k) => b.classList.toggle("hcm-on", k === i));
      const d = items[i];
      info.replaceChildren(
        h("div", { class: "hcm-cf-eyebrow" }, [d.badge ? "Novedad de " + d.badge : "Destacado", TYPE_TEXT[typeKey(d)]].filter(Boolean).join(" · ")),
        h("a", { class: "hcm-cf-title", href: d.href }, d.title),
        h("div", { class: "hcm-cf-meta" }, ratingBadge(d, "hcm-cf-score"), d.year ? h("span", {}, d.year) : null,
          d.allGenres?.length ? h("span", {}, d.allGenres.slice(0, 3).join(", ")) : null, d.tag ? h("span", { class: "tag-status" }, d.tag) : null),
        d.synopsis ? h("p", { class: "hcm-cf-plot" }, d.synopsis) : null,
        h("div", { class: "hcm-cf-acts" },
          h("a", { class: "hcm-cf-btn hcm-cf-main", href: d.href + "#trailer" }, "▶ Ver tráiler"),
          h("a", { class: "hcm-cf-btn", href: d.href }, "Ver ficha")));
      setAmbient(sec, d.poster);
    }
    function go(k) { i = (k + items.length) % items.length; paint(); restart(); }
    function restart() { clearInterval(timer); timer = setInterval(() => { if (!hover && !document.hidden && sec.isConnected) go(i + 1); else if (!sec.isConnected) clearInterval(timer); }, 9000); }
    sec.addEventListener("pointerenter", () => (hover = true));
    sec.addEventListener("pointerleave", () => (hover = false));
    sec.addEventListener("keydown", (e) => {
      if (e.key === "ArrowLeft") { e.preventDefault(); go(i - 1); }
      else if (e.key === "ArrowRight") { e.preventDefault(); go(i + 1); }
    });
    paint();
    restart();
    return sec;
  }

  // Calidad preferida (para la fila «★ En tu calidad»)
  let immPref = null, immPrefReady = false;
  const immPrefWait = [];
  try {
    ext?.storage?.local.get("qualityPref").then((r) => {
      immPref = r?.qualityPref || null;
      immPrefReady = true;
      immPrefWait.splice(0).forEach((fn) => fn());
    }, () => {});
  } catch (_) {}
  const inMyQuality = (d) => !!(d.quality && immPref && matchesPref(qualityOf(d.quality), immPref));

  function buildImmersive(grid, list, toolbar) {
    const home = location.pathname === "/" && !/[?&](view|q|genre|page)=/.test(location.search);
    const featured = list.filter((d) => d.poster && d.synopsis).slice(0, 7);
    const parts = [];
    if (featured.length >= 3) parts.push(coverflow(featured));
    let qRow = null, simRow = null;
    if (home) {
      const nRow = stripRow("Novedades");
      list.slice(0, 20).forEach((d) => nRow.strip.append(buildCard(d)));
      nRow.count.textContent = "lo último publicado";
      parts.push(nRow.sec);
      if (bdaySec) { parts.push(bdaySec); requestAnimationFrame(bdaySec.__arrows); }
      qRow = stripRow("★ En tu calidad");
      qRow.count.textContent = "las que encajan con tu calidad preferida";
      const row = qRow;
      const fillQ = () => {
        list.filter(inMyQuality).forEach((d) => row.strip.append(buildCard(d)));
        row.sec.hidden = !row.strip.children.length;
        requestAnimationFrame(row.arrows);
      };
      row.sec.hidden = true;
      if (immPrefReady) fillQ(); else immPrefWait.push(fillQ);
      parts.push(qRow.sec);
      // «Se parece a lo que ves»: lo calcula ¿Qué veo esta noche? con tu biblioteca
      simRow = stripRow("Se parece a lo que ves");
      simRow.sec.hidden = true;
      parts.push(simRow.sec);
      let tries = 0;
      const fillSim = async () => {
        const fn = globalThis.__uispaLikeYours;
        if (!fn) { if (tries++ < 20) setTimeout(fillSim, 300); return; }
        const res = await fn(list).catch(() => null);
        if (!res?.items?.length || !simRow.sec.isConnected) return;
        res.items.forEach((d) => simRow.strip.append(buildCard(d)));
        simRow.count.textContent = res.because ? "porque has visto " + res.because : "";
        simRow.sec.hidden = false;
        requestAnimationFrame(simRow.arrows);
      };
      setTimeout(fillSim, 0);
    }
    const all = h("div", { class: "hcm-grid hcm-layout-grid hcm-imm-grid" });
    list.forEach((d) => all.append(buildCard(d)));
    const sec = h("section", { class: "hcm-imm-all" }, toolbar, all);
    parts.push(sec);
    grid.append(...parts);
    [qRow, simRow].forEach((r) => r && requestAnimationFrame(r.arrows));
    return {
      add(d) {
        all.append(buildCard(d));
        if (qRow && inMyQuality(d) && qRow.strip.children.length < 30) { qRow.strip.append(buildCard(d)); qRow.sec.hidden = false; requestAnimationFrame(qRow.arrows); }
      }
    };
  }

  function makeView(grid, toolbar = null) {
    const items = [];
    let mode = null, rowsByType = null, imm = null;
    // Inmersivo: se pinta otra vez cuando ha llegado la primera página entera
    // (los destacados y las filas salen de ella); lo que llega después se añade
    let immFirst = true, immQueued = false;
    let filter = "all";
    try { filter = sessionStorage.getItem("uispa-filter") || "all"; } catch (_) {}
    if (!FILTERS.some(([k]) => k === filter)) filter = "all";
    const match = (d) => filter === "all" || typeKey(d) === filter;
    const itemFor = (d) => mode === "list" ? buildRow(d) : mode === "magazine" ? buildMag(d) : buildCard(d);
    const empty = h("div", { class: "hcm-filter-empty", hidden: "" });

    // botones del filtro, con cuántos hay de cada tipo en lo cargado
    const chips = h("div", { class: "hcm-filter", role: "toolbar", "aria-label": "Filtrar por tipo" });
    const chipBtns = FILTERS.map(([key, label]) => {
      const n = h("span", { class: "hcm-filter-n" });
      const b = h("button", { type: "button", class: "hcm-filter-btn", "data-filter": key, "aria-pressed": "false",
        onclick: () => setFilter(key) }, label, n);
      b.__n = n;
      chips.append(b);
      return b;
    });
    function syncChips() {
      const counts = { all: items.length };
      for (const d of items) counts[typeKey(d)] = (counts[typeKey(d)] || 0) + 1;
      for (const b of chipBtns) {
        const k = b.dataset.filter, n = counts[k] || 0;
        b.__n.textContent = String(n);
        b.classList.toggle("hcm-on", k === filter);
        b.setAttribute("aria-pressed", String(k === filter));
        // tipos sin títulos cargados: se ocultan (salvo el activo y «Todo»)
        b.hidden = k !== "all" && k !== filter && !n;
      }
      const shown = items.filter(match).length;
      empty.hidden = !!shown || !items.length;
      empty.textContent = shown ? "" : `No hay ${(FILTERS.find(([k]) => k === filter) || [, ""])[1].toLowerCase()} en lo cargado. Baja para cargar más títulos o elige «Todo».`;
    }
    function setFilter(key) {
      filter = key;
      try { sessionStorage.setItem("uispa-filter", key); } catch (_) {}
      render();
      // si con el filtro la página se queda corta, el scroll infinito carga más
      view.onFilter?.();
    }

    function streamAdd(d) {
      const key = typeKey(d);
      let row = rowsByType[key];
      if (!row) {
        row = rowsByType[key] = stripRow((TYPE_ORDER.find(([k]) => k === key) || [, "Otros"])[1]);
        // en el orden fijo: Series, Películas, Documentales, Música
        const order = TYPE_ORDER.map(([k]) => k);
        const prevRow = order.slice(0, order.indexOf(key)).reverse().map((k) => rowsByType[k]).find(Boolean);
        const hero = grid.querySelector(".hcm-stream-hero");
        if (prevRow) prevRow.sec.after(row.sec);
        else if (hero) hero.after(row.sec);
        else grid.prepend(row.sec);
      }
      row.strip.append(buildCard(d));
      requestAnimationFrame(row.arrows);
      const n = row.strip.children.length;
      row.count.textContent = n === 1 ? "1 título" : `${n} títulos`;
    }
    function render() {
      mode = layoutOf();
      grid.className = "hcm-grid hcm-layout-" + mode;
      // en Inmersivo la barra va dentro de «Todo»; en los demás, encima del listado
      if (toolbar && mode !== "immersive" && toolbar.nextElementSibling !== grid) grid.before(toolbar);
      // cumpleaños: encima de la barra (en Inmersivo los coloca buildImmersive)
      if (bdaySec && mode !== "immersive" && grid.parentNode) { (toolbar?.parentNode ? toolbar : grid).before(bdaySec); requestAnimationFrame(bdaySec.__arrows); }
      grid.textContent = "";
      rowsByType = {};
      imm = null;
      const list = items.filter(match);
      if (mode === "immersive") {
        imm = buildImmersive(grid, list, toolbar);
      } else if (mode === "streaming") {
        const top = list.find((d) => d.synopsis && d.poster) || list[0];
        if (top) grid.append(buildHero(top));
        list.forEach(streamAdd);
      } else list.forEach((d) => grid.append(itemFor(d)));
      syncChips();
    }
    const view = {
      grid, items, chips, empty,
      has: (href) => items.some((d) => d.href === href),
      add(d) {
        items.push(d);
        if (mode === null) render();
        else if (match(d)) {
          if (mode === "immersive") {
            if (immFirst) { if (!immQueued) { immQueued = true; queueMicrotask(() => { immFirst = false; render(); }); } }
            else imm?.add(d);
          }
          else if (mode === "streaming") { if (!grid.querySelector(".hcm-stream-hero")) render(); else streamAdd(d); }
          else grid.append(itemFor(d));
        }
        syncChips();
      }
    };
    lookListeners.push(() => { if (layoutOf() !== mode) render(); });
    return view;
  }

  // Filas de un listado (portada, búsqueda…) dentro de un documento
  const listRows = (doc) => $$("tr", doc).filter((tr) => $("td.L1 a[href*='view=title'] img", tr) && $("td.R1 h1", tr));

  // Iconos SVG para diferenciar el tipo de contenido en cada tarjeta
  const TYPE_ICONS = {
    movie: "M18 4l2 4h-3l-2-4h-2l2 4h-3l-2-4H8l2 4H7L5 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V4h-4z",
    series: "M21 3H3c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h5v2h8v-2h5c1.1 0 1.99-.9 1.99-2L23 5c0-1.1-.9-2-2-2zm0 14H3V5h18v12z",
    doc: "M17 10.5V7c0-.55-.45-1-1-1H4c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1h12c.55 0 1-.45 1-1v-3.5l4 4v-11l-4 4z",
    music: "M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z"
  };

  function typeSvg(type) {
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    const path = document.createElementNS(NS, "path");
    path.setAttribute("d", TYPE_ICONS[type] || TYPE_ICONS.movie);
    svg.appendChild(path);
    return svg;
  }

  // «Becker (Temporadas 1 a 4)» → { title: "Becker", tag: "Temp. 1 a 4" }
  function splitTitle(raw) {
    let title = String(raw || "").trim(), tag = null;
    const seasonRegex = /\s*\((?:((?:\d+[ªº]?\s*)?Temp(?:oradas?)?[^)]*|Miniserie|Serie Completa|Completa|Parte\s*\d+[^)]*))\)\s*$/i;
    const seasonMatch = title.match(seasonRegex);
    if (seasonMatch) {
      tag = seasonMatch[1].trim();
      title = title.replace(seasonRegex, "").trim();
    } else {
      const inTitleMatch = title.match(/\(([^)]*(?:Temp|Miniserie|Completa)[^)]*)\)/i);
      if (inTitleMatch) {
        tag = inTitleMatch[1].trim();
        title = title.replace(inTitleMatch[0], "").trim();
      }
    }
    if (tag) tag = tag.replace(/Temporadas?\s*/i, "Temp. ").replace(/(\d+[ªº]?)\s*Temporada/i, "$1 Temp.");
    return { title, tag };
  }

  const card = (tr) => buildCard(rowData(tr));
  // Datos de una fila del listado original (los usan todos los diseños)
  function rowData(tr) {
    const a = $("td.R1 h1 a", tr);
    const href = a.getAttribute("href");
    const smallTxt = txt($("small", a));
    let rawTitle = txt(a).replace(smallTxt, "").trim();
    const meta = smallTxt.replace(/^\(|\)$/g, "");
    const yearM = meta.match(/(\d{4})\s*$/);
    let finalYear = yearM ? yearM[1] : "";
    const director = meta.replace(/,?\s*\d{4}\s*$/, "").trim();
    const rating = ratingOf($(".STARS_CONTAINER", tr));
    const info = infoMap(tr);
    const g = parseGenre(info["Género"]);
    const last = txt(infoContent(info["Última publicación"]));
    const isNew = /^hoy|^ayer/i.test(last);
    const img = $("td.L1 img", tr);

    // Si el año no está en el paréntesis del título, buscarlo en info o en el texto
    if (!finalYear) {
      const yearFromInfo = info["Año"] ? txt(infoContent(info["Año"])) : "";
      const yearFromTitle = (rawTitle.match(/\b(19\d\d|20\d\d)\b/) || [])[0] || "";
      finalYear = yearFromInfo || yearFromTitle;
      if (yearFromTitle) rawTitle = rawTitle.replace(/\s*\((19\d\d|20\d\d)\)\s*$/, "").trim();
    }

    // Detección de etiqueta de temporada / miniserie / etc.
    const split = splitTitle(rawTitle);
    rawTitle = split.title;
    const tagStatus = split.tag;

    // Tipo: el que indica la propia web; solo si falta se deduce del título
    const TYPES = { "Películas": "movie", "Series": "series", "Documentales": "doc", "Música": "music" };
    let type = TYPES[g.type];
    if (!type) {
      const t = (g.type + " " + rawTitle).toLowerCase();
      type = /serie/.test(t) || tagStatus ? "series" : /docu/.test(t) ? "doc" : /m[uú]sica/.test(t) ? "music" : "movie";
    }
    return {
      href, title: rawTitle, year: finalYear, type, tag: tagStatus, director,
      genres: (g.links.length ? g.links : (director ? [{ text: director }] : [])).slice(0, 2).map((l) => l.text),
      allGenres: g.links.map((l) => l.text),
      rating, poster: img?.getAttribute("src") || "", badge: isNew ? last.split(" ")[0].toLowerCase() : null, last,
      synopsis: txt($("td.R1 p.TEXT", tr)),
      quality: info["Calidad"] ? txt(infoContent(info["Calidad"])) : ""
    };
  }

  // Tarjeta de un título a partir de sus datos: la usan la rejilla y la fila
  // de favoritos (favorites.js, a través de globalThis.__uispa.buildCard), para
  // que las dos sigan el mismo tamaño de carátula y de texto.
  const TYPE_TEXT = { movie: "Película", series: "Serie", doc: "Docu", music: "Música" };
  function buildCard(d) {
    const type = TYPE_TEXT[d.type] ? d.type : "movie";
    const metaKids = [h("span", { class: "type-pill" }, typeSvg(type), " " + TYPE_TEXT[type])];
    if (d.year) metaKids.push(h("span", { class: "dot" }, "•"), h("span", {}, d.year));
    if (d.tag) metaKids.push(h("span", { class: "tag-status" }, d.tag));
    const overlayKids = [
      h("h3", { class: "card-title" }, d.title),
      h("div", { class: "card-meta" }, metaKids)
    ];
    if (d.genres?.length) overlayKids.push(h("div", { class: "genres-list" }, d.genres.map((t) => h("span", { class: "genre-chip" }, t))));
    if (d.extra) overlayKids.push(d.extra);
    const posterKids = [];
    if (d.poster) posterKids.push(h("img", { class: "poster-img", src: d.poster, alt: d.title, loading: "lazy" }));
    if (d.rating) posterKids.push(h("div", { class: "badge badge-rating" + (ratingClass(+d.rating) ? " " + ratingClass(+d.rating) : "") }, "★ " + d.rating));
    if (d.badge) posterKids.push(h("div", { class: "badge badge-status" }, d.badge));
    posterKids.push(h("div", { class: "card-overlay" }, overlayKids));
    const a = h("a", {
      class: "hcm-card media-card",
      href: d.href,
      "data-type": type,
      "data-last": d.last || "",     // «Última publicación» (hoy, ayer, 3 días…): la usan los favoritos
      title: `${d.title}${d.year ? " (" + d.year + ")" : ""}`
    }, h("div", { class: "poster-wrapper" }, posterKids));
    // datos para quien guarde la tarjeta (favoritos)
    a.__uispa = { title: d.title, year: d.year, type, tag: d.tag, genres: d.genres || [], rating: d.rating, poster: d.poster, quality: d.quality || "" };
    return a;
  }
  // Descubrir (discover.js) lee los listados y las fichas con estas mismas funciones
  globalThis.__uispa = { ...(globalThis.__uispa || {}), buildCard, splitTitle, rowData, listRows,
    nextPageUrl: (pag, base) => nextPageUrl(pag, base), qualityOf, matchesPref, versionFacts };

  // Scroll infinito: al llegar al final se pide la página siguiente y se
  // añaden sus títulos. La paginación se queda debajo por si se desactiva.
  function nextPageUrl(pag, base = location.href) {
    const cur = Number(txt($("span", pag))) || 1;
    const a = $$("a", pag).find((x) => Number((x.getAttribute("href").match(/page=(\d+)/) || [])[1]) === cur + 1);
    return a ? new URL(a.getAttribute("href"), new URL(base, location.href)).href : null;
  }
  function infiniteScroll(view, pag, pager) {
    const grid = view.grid;
    let next = nextPageUrl(pag);
    let busy = false, page = Number(txt($("span", pag))) || 1;
    const status = h("div", { class: "hcm-more", role: "status" });
    const sentinel = h("div", { class: "hcm-sentinel" });
    grid.after(status, sentinel);
    const update = () => {
      const on = !!look.infinite && !!next;
      if (pager) pager.hidden = !!look.infinite && !!next;
      status.hidden = !look.infinite;
      if (!look.infinite) return;
      if (!next) status.textContent = page > 1 ? "No hay más títulos" : "";
      if (on) io.observe(sentinel); else io.unobserve(sentinel);
    };
    async function load() {
      if (busy || !next || !look.infinite) return;
      busy = true;
      status.textContent = "Cargando más títulos…";
      try {
        const res = await fetch(next, { credentials: "include" });
        if (!res.ok) throw new Error("HTTP " + res.status);
        const doc = new DOMParser().parseFromString(await res.text(), "text/html");
        const rows = listRows(doc);
        for (const tr of rows) {
          const d = rowData(tr);
          if (view.has(d.href)) continue;
          view.add(d);
        }
        const p2 = $(".PAGINATION", doc);
        page++;
        next = rows.length && p2 ? nextPageUrl(p2) : null;
        status.textContent = next ? "" : "No hay más títulos";
      } catch (e) {
        status.textContent = "";
        status.append("No se pudieron cargar más títulos. ", h("a", { href: "#", onclick: (ev) => { ev.preventDefault(); load(); } }, "Reintentar"));
        busy = false;
        return;
      }
      busy = false;
      update();
      // si la página aún no llena la pantalla, se sigue cargando
      // (mismo margen que el observador: si sigue «a la vista» no volvería a avisar)
      if (next && sentinel.getBoundingClientRect().top < innerHeight + 800) load();
    }
    const io = new IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting)) load(); }, { rootMargin: "800px 0px" });
    view.onFilter = () => requestAnimationFrame(() => { if (next && look.infinite && sentinel.getBoundingClientRect().top < innerHeight + 800) load(); });
    lookListeners.push(update);
    update();
  }

  // Paginación compacta: ‹ 1 … 4 5 [6] 7 8 … 1460 › + "Ir a"
  function compactPagination(pag) {
    const links = $$("a", pag);
    const cur = Number(txt($("span", pag))) || 1;
    const tpl = links.map((a) => a.getAttribute("href")).find((u) => /page=\d+/.test(u));
    if (!tpl) { pag.classList.add("hcm-pagination"); return pag; }
    const nums = links.map((a) => Number((a.getAttribute("href").match(/page=(\d+)/) || [])[1])).filter(Boolean);
    const last = Math.max(cur, ...nums);
    const url = (n) => tpl.replace(/page=\d+/, "page=" + n);
    const out = h("nav", { class: "hcm-pagination" });
    if (cur > 1) out.append(h("a", { href: url(cur - 1), class: "hcm-pg-nav" }, "‹ Anterior"));
    const set = new Set([1, last]);
    for (let i = cur - 2; i <= cur + 2; i++) if (i >= 1 && i <= last) set.add(i);
    let prev = 0;
    [...set].sort((a, b) => a - b).forEach((n) => {
      if (n - prev > 1) out.append(h("em", {}, "…"));
      out.append(n === cur ? h("span", {}, String(n)) : h("a", { href: url(n) }, String(n)));
      prev = n;
    });
    if (cur < last) out.append(h("a", { href: url(cur + 1), class: "hcm-pg-nav" }, "Siguiente ›"));
    out.append(h("form", { class: "hcm-pg-go", onsubmit: (e) => {
      e.preventDefault();
      const n = Math.min(last, Math.max(1, parseInt(e.target.p.value, 10) || 0));
      if (n) location.href = url(n);
    } }, h("input", { name: "p", type: "number", min: 1, max: last, placeholder: "Ir a…", title: `Página (1-${last})` })));
    return out;
  }

  function pageTitle() {
    const p = new URLSearchParams(location.search);
    if (p.get("q")) return `Resultados para «${p.get("q")}»`;
    if (p.get("genre")) {
      const a = $(`.EXPAND a[href*="genre=${p.get("genre")}&"], .EXPAND a[href$="genre=${p.get("genre")}"]`);
      if (a) return txt(a.closest("div[id^='EXP_']")?.querySelector("span")) + " · " + txt(a);
    }
    if (p.get("director")) return "Director: " + p.get("director");
    if (p.get("actor")) return "Reparto: " + p.get("actor");
    if (!p.get("view")) return "Novedades";
    return "";
  }

  // ------------------------------------------------------------ ficha de título
  function buildTitle() {
    const cover = $("td.L2 > img", center);
    const r2 = $("td.R2", center);
    if (!cover || !r2) return false;
    const detailWin = cover.closest(".WIN1_CONTAINER");

    const h1 = $("h1", r2);
    const year = txt($("small", h1)).replace(/[()]/g, "");
    const title = txt(h1).replace(txt($("small", h1)), "").trim();
    const info = infoMap(r2);
    const g = parseGenre(info["Género"]);

    // Secciones "Etiqueta:" seguidas de un p.TEXT (Resumen, Reparto, Clasificación)
    const blocks = {};
    $$("p.INFO", r2).forEach((p) => {
      const label = txt($("strong", p)).replace(/:$/, "");
      if (txt(p).replace(/:$/, "") === label) {
        let n = p.nextElementSibling;
        if (n && n.matches("p.TEXT")) blocks[label] = n;
      }
    });

    // Puntuaciones
    const stars = $("#STARS_CONTAINER", r2);
    const scores = stars ? $$(".SEP", stars).map((s) => ({ label: txt($("small", s)).replace(/^Puntuación\s*/i, ""), value: ratingOf(s) })) : [];
    const votes = stars ? txt($$(":scope > small", stars).pop()) : "";
    const voteBtn = stars ? $("a.BUTTON", stars) : null;

    const extLinks = $$("td.L2 a", center).map((a) =>
      h("a", { class: "hcm-chip hcm-ext", href: a.href, target: "_blank", rel: "noopener" },
        /imdb/i.test(a.href) ? "IMDb ↗" : /filmaffinity/i.test(a.href) ? "FilmAffinity ↗" : txt(a)));

    const facts = [
      ["Título original", txt(infoContent(info["Título original"]))],
      ["Director", infoContent(info["Director"])],
      ["Duración", txt(infoContent(info["Duración"])).replace(/\.$/, "")]
    ].filter(([, v]) => v && (typeof v === "string" ? v : txt(v)));

    // Resumen: a veces trae más apartados dentro («<br><br><b>Premios:</b><br>…»).
    // Se separa en el texto de la sinopsis y un bloque por apartado, con sus líneas.
    const plotParts = (el) => {
      const parts = [{ title: "", lines: [""] }];
      const add = (t) => { const cur = parts[parts.length - 1]; cur.lines[cur.lines.length - 1] += t; };
      el.childNodes.forEach((n) => {
        if (n.nodeName === "BR") parts[parts.length - 1].lines.push("");
        else if (n.nodeName === "B" || n.nodeName === "STRONG") parts.push({ title: txt(n).replace(/:$/, ""), lines: [""] });
        else add(n.textContent);
      });
      for (const pt of parts) pt.lines = pt.lines.map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);
      return parts;
    };
    const plot = blocks["Resumen"] ? plotParts(blocks["Resumen"]) : [];
    const plotEls = plot.flatMap((pt, i) => i === 0
      ? pt.lines.map((l) => h("p", { class: "hcm-plot" }, l))
      : pt.lines.length ? [h("div", { class: "hcm-block" }, h("h4", {}, pt.title),
          h("ul", { class: "hcm-plot-list" }, pt.lines.map((l) => h("li", {}, l))))] : []);

    // Reparto: muestra los primeros y permite desplegar el resto
    let cast = null;
    if (blocks["Reparto"]) {
      const people = $$("a", blocks["Reparto"]).map((a) => h("a", { href: a.getAttribute("href") }, txt(a)));
      const MAX = 8;
      const list = h("div", { class: "hcm-cast" }, people.slice(0, MAX));
      if (people.length > MAX) {
        const more = h("button", { type: "button", class: "hcm-link-btn",
          onclick: () => { list.append(...people.slice(MAX)); more.remove(); } }, `+${people.length - MAX} más`);
        list.append(more);
      }
      cast = h("div", { class: "hcm-block" }, h("h4", {}, "Reparto"), list);
    }

    const ageImg = $("img[src*='mpa_']", r2);
    const age = ageImg ? h("img", { class: "hcm-age", src: ageImg.src, title: txt(blocks["Clasificación por edad"]) }) : null;

    const hero = h("section", { class: "hcm-hero" },
      h("div", { class: "hcm-hero-bg" }),
      h("div", { class: "hcm-hero-inner" },
        h("div", { class: "hcm-hero-cover" }, h("img", { src: cover.getAttribute("src"), alt: title })),
        h("div", { class: "hcm-hero-info" },
          h("div", { class: "hcm-eyebrow" }, [typeLabel(g.type), year].filter(Boolean).join(" · "), age),
          h("h1", { class: "hcm-title" }, title),
          h("div", { class: "hcm-scores" },
            scores.map((s) => h("div", { class: "hcm-score " + ratingClass(+s.value) },
              h("b", {}, s.value ?? "–"), h("span", {}, s.label))),
            votes ? h("span", { class: "hcm-votes" }, votes) : null,
            voteBtn),
          g.links.length ? h("div", { class: "hcm-chips" }, g.links.map((l) => h("a", { class: "hcm-chip", href: l.href }, l.text))) : null,
          facts.length ? h("dl", { class: "hcm-facts" }, facts.map(([k, v]) => [h("dt", {}, k), h("dd", {}, typeof v === "string" ? v : v.childNodes.length ? [...v.childNodes] : txt(v))])) : null,
          plotEls,
          cast,
          extLinks.length ? h("div", { class: "hcm-chips" }, extLinks) : null)));
    hero.querySelector(".hcm-hero-bg").style.backgroundImage = `url("${cover.src}")`;
    setAmbient(hero, cover.src);

    main.append(hero);

    // Comentarios justo debajo de la ficha, como en la web original
    const comments = $("#COMMENTS_CONTAINER");
    if (comments) main.append(h("section", { class: "hcm-section hcm-comments" }, comments));

    // Descargas (elinks) y demás bloques: se mueven los originales
    const wins = $$(".WIN1_CONTAINER", center).filter((w) => w !== detailWin && !w.closest("#COMMENTS_CONTAINER"));
    wins.forEach((w) => {
      const th = txt($("th", w));
      const isLinks = /elinks/i.test(th);
      const sec = h("section", { class: "hcm-section" + (isLinks ? " hcm-elinks" : "") },
        h("h2", { class: "hcm-h2" }, isLinks ? "Descargas" : th));
      sec.append(w);
      main.append(sec);
      if (isLinks) {
        try { organiseVersions(sec, w); } catch (e) { console.error("[UIspa] versiones:", e); }
        try { markPreferred(w); } catch (e) { console.error("[UIspa] calidad preferida:", e); }
      }
    });

    // la ficha original se queda oculta (algunos scripts actualizan #STARS_CONTAINER)
    detailWin.classList.add("hcm-hidden");
    main.append(detailWin);
    document.title = `${title}${year ? " (" + year + ")" : ""} · HispaShare`;
    return true;
  }

  // ------------------------------------------------------------ versiones (ficha)
  // Cada versión (WEBRip 1080p, WEB-DL…) se muestra plegada con un resumen
  // (archivos, tamaño total, calidad, ripeador, fecha) y se abre al hacer
  // clic. En series con varias temporadas, pestañas para filtrar por temporada.
  const GiB = 1024 ** 3;
  function sizeBytes(t) {
    const m = (t || "").replace(/\s+/g, " ").match(/([\d.,]+)\s*([KMGT])B/i);
    if (!m) return 0;
    return parseFloat(m[1].replace(/\./g, "").replace(",", ".")) * 1024 ** { K: 1, M: 2, G: 3, T: 4 }[m[2].toUpperCase()];
  }
  const fmtSize = (b) => b >= 1024 * GiB ? (b / 1024 / GiB).toFixed(2).replace(".", ",") + " TB"
    : b >= GiB ? (b / GiB).toFixed(1).replace(".", ",") + " GB" : Math.round(b / 1024 ** 2) + " MB";
  const seasonOf = (name) => {
    const m = name.match(/\b(\d{1,2})x\d{1,3}\b/i) || name.match(/\bS(\d{1,2})\s*E\d{1,3}\b/i);
    return m ? Number(m[1]) : null;
  };
  // "Ripper: thad91" … dentro de la tabla T3 de la versión
  function versionFacts(td) {
    const facts = {};
    $$("table.T3 td", td).forEach((c) => {
      const label = txt($("strong", c)).replace(/:$/, "");
      if (label) facts[label] = txt(c).replace(/^[^:]*:\s*/, "");
    });
    return facts;
  }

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
  function markPreferred(win) {
    if (!ext?.storage) return;
    const apply = (pref) => {
      for (const td of $$("table.T1 > tbody > tr > td, table.T1 > tr > td", win)) {
        const h2 = $(":scope > h2", td);
        if (!h2) continue;
        const f = versionFacts(td);
        const q = qualityOf([txt(h2), f["Calidad"], f["Formato"]].join(" "));
        const ok = matchesPref(q, pref);
        td.classList.toggle("hcm-pref", ok);
        td.querySelectorAll(".hcm-pref-badge").forEach((b) => b.remove());
        if (!ok) continue;
        const badge = h("span", { class: "hcm-pref-badge", title: "Encaja con tu calidad preferida (Ajustes → Apariencia)" }, "★ Tu calidad");
        const where = $(":scope > .hcm-ver-head .hcm-ver-title", td) || h2;
        where.append(badge);
      }
    };
    ext.storage.local.get("qualityPref").then((r) => apply(r.qualityPref), () => {});
    ext.storage.onChanged.addListener((ch, area) => { if (area === "local" && ch.qualityPref) apply(ch.qualityPref.newValue); });
  }

  function organiseVersions(sec, win) {
    const versions = $$("table.T1 > tbody > tr, table.T1 > tr", win)
      .map((tr) => ({ tr, td: $(":scope > td", tr) }))
      .filter((v) => v.td && $(":scope > h2", v.td) && !$(":scope > .hcm-ver-head", v.td));
    if (!versions.length) return;

    for (const v of versions) {
      const files = $$("table.T2 tr", v.td).filter((r) => $("a[href*='Download(']", r));
      v.files = files.length;
      v.bytes = files.reduce((n, r) => n + sizeBytes(txt($("td.SIZE", r))), 0);
      // en algunas filas el primer enlace es el icono (sin texto): se usa el del nombre
      const nameOf = (r) => $$("a[href*='Download(']", r).map(txt).find(Boolean) || "";
      const seasons = new Set(files.map((r) => seasonOf(nameOf(r))).filter((x) => x != null));
      if (!seasons.size) {
        const m = txt($(".INFOMSG", v.td)).match(/Temporada\s+(\d+)/i);
        if (m) seasons.add(Number(m[1]));
      }
      v.seasons = [...seasons];
      v.title = txt($(":scope > h2", v.td));
      v.facts = versionFacts(v.td);
    }

    // Solo se pliegan las versiones de las series (varios archivos o capítulos
    // con temporada, aunque una versión lleve solo uno, p. ej. una temporada
    // en emisión con el primer capítulo); las películas se dejan como están.
    const isSeries = versions.some((v) => v.files > 1 || v.seasons.length);
    if (!isSeries) return;
    const foldable = versions.filter((v) => v.files > 0);

    for (const v of foldable) {
      const h2 = $(":scope > h2", v.td);
      const body = h("div", { class: "hcm-ver-body" });
      while (h2.nextSibling) body.append(h2.nextSibling);
      const f = v.facts;
      const date = (f["eLink puesto"] || "").replace(/\s*\(.*\)\s*$/, "");
      const bits = [
        v.files === 1 ? "1 archivo" : `${v.files} archivos`,
        v.bytes ? fmtSize(v.bytes) : null,
        f["Calidad"] || null,
        f["Ripper"] ? "por " + f["Ripper"] : null,
        date || null
      ].filter(Boolean);
      const head = h("button", { type: "button", class: "hcm-ver-head", "aria-expanded": "false" },
        h("span", { class: "hcm-ver-caret" }, "▸"),
        h("span", { class: "hcm-ver-main" },
          h("span", { class: "hcm-ver-title" }, v.title),
          h("span", { class: "hcm-ver-meta" }, bits.join(" · "))),
        h("span", { class: "hcm-ver-have" }));
      // el h2 original se queda (oculto): media.js lee de él la calidad de la versión
      h2.classList.add("hcm-hidden");
      h2.after(head);
      v.td.append(body);
      v.head = head;
      v.body = body;
      v.td.classList.add("hcm-ver");
      head.addEventListener("click", () => setOpen(v, !v.open, true));
    }
    function setOpen(v, open, byUser) {
      if (!v.head) return;
      v.open = open;
      if (byUser) v.touched = true;
      v.td.classList.toggle("hcm-ver-open", open);
      v.head.setAttribute("aria-expanded", String(open));
      v.head.querySelector(".hcm-ver-caret").textContent = open ? "▾" : "▸";
    }

    // Pestañas por temporada (si hay versiones de dos o más temporadas)
    const all = [...new Set(foldable.flatMap((v) => v.seasons))].sort((a, b) => a - b);
    let tabs = null, current = "all";
    const visible = (v) => current === "all" || !v.seasons.length || v.seasons.includes(current);
    function show(which) {
      current = which;
      for (const v of versions) v.tr.hidden = !visible(v);
      tabs?.querySelectorAll("button").forEach((b) => b.classList.toggle("hcm-on", String(current) === b.dataset.s));
      const shown = foldable.filter(visible);
      // las versiones visibles se muestran desplegadas (salvo las que hayas plegado tú)
      for (const v of shown) if (!v.touched) setOpen(v, true);
    }
    if (all.length >= 2) {
      tabs = h("div", { class: "hcm-seasons", role: "tablist" },
        all.map((n) => h("button", { type: "button", "data-s": String(n), onclick: () => show(n) }, `Temporada ${n}`)),
        h("button", { type: "button", "data-s": "all", onclick: () => show("all") }, "Todas"));
      $(".hcm-h2", sec).after(tabs);
      show(all[all.length - 1]);   // se abre en la última temporada
    } else {
      show("all");
    }

    // Resumen de lo que tienes en Plex / Jellyfin (lo marca media.js)
    function haveSummary() {
      for (const v of foldable) {
        const rows = $$("table.T2 tr", v.body).filter((r) => $("a[href*='Download(']", r));
        const missing = rows.filter((r) => r.dataset.uispaMissing === "1").length;
        // yes = este mismo archivo, same = misma calidad (otro archivo), other = otra calidad
        const exact = rows.filter((r) => r.dataset.uispaHave === "yes").length;
        const sameQ = rows.filter((r) => r.dataset.uispaHave === "same").length;
        const box = v.head.querySelector(".hcm-ver-have");
        box.textContent = "";
        box.className = "hcm-ver-have";
        box.title = "";
        const set = (text, cls, title = "") => { box.textContent = text; box.classList.add(cls); box.title = title; };
        if (missing === rows.length) set("No la tienes", "hcm-have-none");
        else if (missing) set(`Te faltan ${missing}`, "hcm-have-some", "Capítulos que no tienes en ninguna calidad");
        else if (exact === rows.length) set("✓ Tienes esta versión", "hcm-have-all", "Tienes estos mismos archivos");
        else if (exact + sameQ === rows.length) set("✓ Misma calidad", "hcm-have-all", "Tienes todos los capítulos en esta calidad, aunque no exactamente estos archivos");
        else if (exact + sameQ) set(`En otra calidad: ${rows.length - exact - sameQ}`, "hcm-have-other", "Tienes todos los capítulos, pero algunos en otra calidad");
        else set("Tienes otra calidad", "hcm-have-other", "Tienes todos los capítulos, pero en otra versión");
      }
      // en las pestañas, un punto si en esa temporada falta algo
      tabs?.querySelectorAll("button[data-s]").forEach((b) => {
        if (b.dataset.s === "all") return;
        const n = Number(b.dataset.s);
        const eps = foldable.filter((v) => v.seasons.includes(n));
        const anyMissing = eps.some((v) => $$("tr[data-uispa-missing='1']", v.body).length);
        b.classList.toggle("hcm-missing", !!anyMissing);
        b.title = anyMissing ? "Te faltan capítulos de esta temporada" : "";
      });
    }
    document.addEventListener("uispa-media", haveSummary);
    if (html.dataset.uispaMedia) haveSummary();
  }

  // ------------------------------------------------------------ montaje
  try {
    const { bar, advPanel } = buildTopbar();
    root.append(bar);
    if (advPanel) root.append(advPanel);

    const ok = buildTitle() || buildList();
    if (!ok) {
      // Otras páginas (noticias, perfil, búsqueda avanzada…): contenido original con estilo
      main.classList.add("hcm-generic");
      [...center.childNodes].forEach((n) => main.append(n));
    }
    root.append(main, h("footer", { class: "hcm-footer" }, "HispaShare · con UIspa"));
    document.body.append(root);
    html.classList.remove("hcm-loading");
  } catch (e) {
    console.error("[UIspa] Error en el rediseño:", e);
    html.classList.remove("hcm", "hcm-loading");
  }
})();
