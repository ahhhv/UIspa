// UIspa · «Compartir»: en la ficha, crea una tarjeta (imagen 1080×1350) con la
// carátula, las notas y la sinopsis, y la copia para pegarla en Telegram.
// Usa la carátula de TMDB si hay clave (más grande y, en series, la de la
// temporada); si no, la de Hispashare.
(() => {
  const api = globalThis.browser || globalThis.chrome;
  const hero = document.querySelector(".hcm-hero");
  const infoBox = hero?.querySelector(".hcm-hero-info");
  const info = globalThis.__uispaTitleInfo?.();
  if (!hero || !infoBox || !info?.title) return;

  const W = 1080, H = 1350, PAD = 70;
  const FONT = '"Segoe UI", "SF Pro Display", -apple-system, system-ui, Roboto, "Helvetica Neue", Arial, sans-serif';
  const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids.filter((k) => k != null)); return e; };
  const txt = (n) => (n?.textContent || "").replace(/\s+/g, " ").trim();

  const btn = el("button", "hcm-trailer-btn hcm-share-btn", "📤 Compartir");
  btn.type = "button";
  btn.title = "Crear una imagen con la ficha para pegarla en Telegram";
  const after = infoBox.querySelector(".hcm-trailer-btn") || infoBox.querySelector(".hcm-scores") || infoBox.querySelector(".hcm-title");
  if (after) after.after(btn); else infoBox.append(btn);

  // ---------------------------------------------------------------- datos
  function gather() {
    const h1 = document.querySelector("td.R2 h1");
    const season = (txt(h1).match(/Temporada\s+(\d+)/i) || [])[1] || null;
    const eyebrow = txt(hero.querySelector(".hcm-eyebrow"));
    const kind = info.type === "show" ? "Serie" : /docu/i.test(eyebrow) ? "Documental" : "Película";
    const facts = {};
    hero.querySelectorAll(".hcm-facts dt").forEach((dt) => { facts[txt(dt)] = txt(dt.nextElementSibling); });
    const genres = [...(hero.querySelector(".hcm-chips")?.querySelectorAll("a.hcm-chip:not(.hcm-ext)") || [])].map(txt).filter(Boolean);
    const min = Number((facts["Duración"] || "").match(/(\d+)\s*min/i)?.[1]);
    const duration = min ? (min >= 60 ? `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ""}` : `${min} min`) : "";
    const orig = info.originalTitle && info.originalTitle.toLowerCase() !== info.title.toLowerCase() ? info.originalTitle : "";
    const notes = [...hero.querySelectorAll(".hcm-scores .hcm-score")].map((t) => {
      // todas con coma decimal («7.8» de Hispashare y «8,2» de TMDB)
      const value = txt(t.querySelector("b")).replace(/^[^\d]+/, "").replace(/^(\d+)\.(\d+)$/, "$1,$2");
      let label = txt(t.querySelector("span"));
      if (!label || /^media$/i.test(label)) label = "HispaShare";
      return { value, label };
    }).filter((n) => n.value && n.value !== "–" && /\d/.test(n.value));
    const plot = [...hero.querySelectorAll(".hcm-plot")].map(txt).join(" ");
    const awards = txt(document.querySelector(".hcm-awards")).replace(/^🏆\s*/, "");
    return {
      kicker: [kind, season ? `Temporada ${season}` : null, info.year].filter(Boolean).join(" · "),
      title: info.title, season,
      meta: [orig, genres.slice(0, 3).join(", "), duration].filter(Boolean).join(" · "),
      notes: notes.slice(0, 5), plot, awards,
      cover: hero.querySelector(".hcm-hero-cover img")?.src || null
    };
  }

  const loadImg = (src) => new Promise((ok, ko) => {
    const i = new Image();
    i.crossOrigin = "anonymous";   // TMDB permite dibujarla en un canvas
    i.onload = () => ok(i); i.onerror = ko;
    i.src = src;
  });

  async function posterImg(d) {
    try {
      const r = await api.runtime.sendMessage({ action: "tmdb-poster", season: d.season,
        query: { imdb: info.imdb, title: info.originalTitle || info.title, year: info.year, type: info.type } });
      if (r?.url) return await loadImg(r.url);
    } catch (_) {}
    return d.cover ? loadImg(d.cover).catch(() => null) : null;
  }

  // Colores de la carátula: un fondo muy oscuro y un acento claro del mismo tono
  function palette(img) {
    const fallback = { bg: [8, 10, 14], accent: "#8fd3ff" };
    if (!img) return fallback;
    try {
      const c = document.createElement("canvas"); c.width = 24; c.height = 36;
      const x = c.getContext("2d"); x.drawImage(img, 0, 0, 24, 36);
      const d = x.getImageData(0, 0, 24, 36).data;
      let r = 0, g = 0, b = 0, n = 0;
      for (let i = 0; i < d.length; i += 4) {
        const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]);
        const w = 1 + (mx - mn) / 32;   // más peso a los píxeles con color
        r += d[i] * w; g += d[i + 1] * w; b += d[i + 2] * w; n += w;
      }
      const [hh, ss] = hsl(r / n, g / n, b / n);
      return { bg: rgb(hh, Math.min(ss, .35), .05), accent: `hsl(${Math.round(hh * 360)} ${Math.round(Math.max(ss, .45) * 100)}% 72%)` };
    } catch (_) { return fallback; }
  }
  function hsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
    if (mx === mn) return [0, 0, l];
    const d = mx - mn, s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn);
    const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [h / 6, s, l];
  }
  function rgb(h, s, l) {
    const f = (n) => { const k = (n + h * 12) % 12, a = s * Math.min(l, 1 - l); return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
    return [f(0), f(8), f(4)];
  }

  // ---------------------------------------------------------------- dibujo
  // Reparte el texto en líneas de como mucho «max» píxeles; si no cabe en
  // «maxLines», la última termina en «…»
  function lines(x, text, max, maxLines) {
    const out = [];
    let cur = "";
    for (const w of String(text || "").split(/\s+/).filter(Boolean)) {
      const t = cur ? cur + " " + w : w;
      if (!cur || x.measureText(t).width <= max) cur = t;
      else { out.push(cur); cur = w; }
    }
    if (cur) out.push(cur);
    if (out.length <= maxLines) return out;
    const res = out.slice(0, maxLines);
    let last = res[maxLines - 1];
    while (last.includes(" ") && x.measureText(last + "…").width > max) last = last.replace(/\s*\S+$/, "");
    res[maxLines - 1] = last.replace(/[,.;:]$/, "") + "…";
    return res;
  }
  const font = (x, w, px) => { x.font = `${w} ${px}px ${FONT}`; };
  const spacing = (x, v) => { if ("letterSpacing" in x) x.letterSpacing = v; };
  const NOTE_COLORS = { imdb: "#f5c518", rotten: "#ff6b4a", metacritic: "#66cc33", tmdb: "#47d1b0", filmaffinity: "#4aa3ff", hispashare: "#ffb547" };
  const noteColor = (label) => NOTE_COLORS[Object.keys(NOTE_COLORS).find((k) => label.toLowerCase().replace(/\s/g, "").startsWith(k.slice(0, 5)))] || "#ffffff";
  function roundRect(x, X, Y, w, h, r) { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r); x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath(); }

  async function render() {
    const d = gather();
    const img = await posterImg(d);
    const pal = palette(img);
    const [br, bg, bb] = pal.bg;
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    const x = c.getContext("2d");
    const maxW = W - PAD * 2;

    // --- medir el bloque de texto (de abajo arriba se ancla al pie)
    font(x, 800, 96);
    let tSize = 96, tLines = lines(x, d.title, maxW, 2);
    if (tLines.length > 1 && /…$/.test(tLines[1])) { tSize = 76; font(x, 800, tSize); tLines = lines(x, d.title, maxW, 2); }
    if (/…$/.test(tLines[tLines.length - 1])) { tSize = 64; font(x, 800, tSize); tLines = lines(x, d.title, maxW, 3); }
    font(x, 400, 28); const mLines = d.meta ? lines(x, d.meta, maxW, 2) : [];
    // notas: filas de chips
    const chips = d.notes.map((n) => {
      font(x, 800, 34); const vw = x.measureText(n.value).width;
      font(x, 600, 17); const lw = x.measureText(n.label).width;
      return { ...n, vw, w: 16 + vw + 8 + lw + 16 };
    });
    const rows = [[]]; let rw = 0;
    chips.forEach((ch) => { if (rw && rw + 12 + ch.w > maxW) { rows.push([]); rw = 0; } rows[rows.length - 1].push(ch); rw += (rw ? 12 : 0) + ch.w; });
    const chipRows = chips.length ? rows.length : 0;
    font(x, 400, 28);
    let pLines = d.plot ? lines(x, d.plot, maxW, 6) : [];
    const blockH = () => 24 + 14 + tLines.length * tSize * 1.04 + (mLines.length ? 10 + mLines.length * 38 : 0)
      + (chipRows ? 30 + chipRows * 58 + (chipRows - 1) * 12 : 0) + (pLines.length ? 32 + pLines.length * 42 : 0) + 40 + 30;
    if (blockH() > H * .62 && pLines.length > 4) { font(x, 400, 28); pLines = lines(x, d.plot, maxW, 4); }
    const top = H - 64 - blockH();

    // --- fondo: carátula arriba a todo lo ancho y fundido al color de fondo
    x.fillStyle = `rgb(${br},${bg},${bb})`; x.fillRect(0, 0, W, H);
    if (img) {
      const s = Math.max(W / img.naturalWidth, H / img.naturalHeight);
      const iw = img.naturalWidth * s, ih = img.naturalHeight * s;
      x.drawImage(img, (W - iw) / 2, 0, iw, ih);
    }
    const fadeFrom = Math.max(0, top - 420), fadeTo = Math.min(H, top + 140);
    const gr = x.createLinearGradient(0, fadeFrom, 0, fadeTo);
    gr.addColorStop(0, `rgba(${br},${bg},${bb},0)`);
    gr.addColorStop(.55, `rgba(${br},${bg},${bb},.86)`);
    gr.addColorStop(1, `rgb(${br},${bg},${bb})`);
    x.fillStyle = gr; x.fillRect(0, fadeFrom, W, H - fadeFrom);
    x.fillStyle = `rgb(${br},${bg},${bb})`; x.fillRect(0, fadeTo, W, H - fadeTo);

    // --- texto
    x.textBaseline = "alphabetic";
    let y = top + 24;
    font(x, 700, 20); spacing(x, "3.6px"); x.fillStyle = pal.accent;
    x.fillText(d.kicker.toUpperCase(), PAD, y); spacing(x, "0px");
    y += 14;
    font(x, 800, tSize); x.fillStyle = "#fff"; spacing(x, `${-tSize * .02}px`);
    tLines.forEach((l) => { y += tSize * 1.04; x.fillText(l, PAD - 3, y - tSize * .2); });
    spacing(x, "0px");
    if (mLines.length) { y += 10; font(x, 400, 28); x.fillStyle = "rgba(255,255,255,.75)"; mLines.forEach((l) => { y += 38; x.fillText(l, PAD, y - 8); }); }
    if (chipRows) {
      y += 30;
      rows.forEach((row, i) => {
        let cx = PAD;
        if (i) y += 12;
        row.forEach((ch) => {
          roundRect(x, cx, y, ch.w, 58, 14);
          x.fillStyle = "rgba(255,255,255,.10)"; x.fill();
          x.strokeStyle = "rgba(255,255,255,.14)"; x.lineWidth = 1.5; x.stroke();
          font(x, 800, 34); x.fillStyle = noteColor(ch.label); x.fillText(ch.value, cx + 16, y + 41);
          font(x, 600, 17); x.fillStyle = "rgba(255,255,255,.72)"; x.fillText(ch.label, cx + 16 + ch.vw + 8, y + 40);
          cx += ch.w + 12;
        });
        y += 58;
      });
    }
    if (pLines.length) { y += 32; font(x, 400, 28); x.fillStyle = "rgba(255,255,255,.88)"; pLines.forEach((l) => { y += 42; x.fillText(l, PAD, y - 12); }); }
    // pie: premios a la izquierda, la web a la derecha
    const fy = H - 64;
    font(x, 600, 21); x.fillStyle = "rgba(255,255,255,.78)"; x.textAlign = "right";
    x.fillText("hispashare.org", W - PAD, fy); const domW = x.measureText("hispashare.org").width;
    x.textAlign = "left";
    if (d.awards) {
      font(x, 600, 21); x.fillStyle = "rgba(255,255,255,.5)";
      const aw = lines(x, "🏆 " + d.awards, maxW - domW - 40, 1)[0];
      x.fillText(aw, PAD, fy);
    }
    const blob = await new Promise((ok) => c.toBlob(ok, "image/png"));
    if (!blob) throw new Error("No se pudo crear la imagen");
    return { blob, name: `${d.title}${d.season ? ` T${d.season}` : ""}${info.year ? ` (${info.year})` : ""}.png`.replace(/[\\/:*?"<>|]+/g, "") };
  }

  // ---------------------------------------------------------------- ventana
  let modal = null;
  function close() { modal?.remove(); modal = null; document.removeEventListener("keydown", onKey, true); }
  function onKey(e) { if (e.key === "Escape") { e.stopPropagation(); close(); } }

  async function copy(blobPromise) {
    if (!navigator.clipboard?.write || typeof ClipboardItem === "undefined") throw new Error("sin portapapeles");
    await navigator.clipboard.write([new ClipboardItem({ "image/png": blobPromise })]);
  }

  btn.addEventListener("click", () => {
    close();
    const job = render();
    const blobP = job.then((r) => r.blob);
    // se copia ya, dentro del clic (el navegador solo deja copiar justo tras pulsar)
    const copied = copy(blobP);
    const status = el("p", "hcm-share-status", "Creando la imagen…");
    const pic = el("div", "hcm-share-pic", el("div", "hcm-share-wait"));
    const copyBtn = el("button", "hcm-share-act", "📋 Copiar imagen");
    const dlBtn = el("a", "hcm-share-act hcm-share-ghost", "⬇ Descargar");
    const closeBtn = el("button", "hcm-share-act hcm-share-ghost", "Cerrar");
    copyBtn.type = closeBtn.type = "button";
    modal = el("div", "hcm-share-modal", el("div", "hcm-share-box", pic, el("div", "hcm-share-side",
      el("h3", "", "Compartir"), status, el("div", "hcm-share-acts", copyBtn, dlBtn, closeBtn),
      el("p", "hcm-share-help", "En Telegram, abre el chat y pega con Ctrl+V (⌘+V en Mac)."))));
    modal.addEventListener("click", (e) => { if (e.target === modal) close(); });
    closeBtn.addEventListener("click", close);
    document.addEventListener("keydown", onKey, true);
    document.documentElement.append(modal);

    job.then(({ blob, name }) => {
      const url = URL.createObjectURL(blob);
      const im = el("img"); im.src = url; im.alt = "Tarjeta para compartir";
      pic.replaceChildren(im);
      dlBtn.href = url; dlBtn.download = name;
      copyBtn.addEventListener("click", () => copy(Promise.resolve(blob)).then(
        () => { status.textContent = "✓ Copiada. Pégala en Telegram."; status.className = "hcm-share-status ok"; },
        () => { status.textContent = "No se ha podido copiar: usa «Descargar» y adjúntala en Telegram."; status.className = "hcm-share-status err"; }));
      copied.then(
        () => { status.textContent = "✓ Copiada. Pégala en Telegram."; status.className = "hcm-share-status ok"; },
        () => { status.textContent = "Lista. Pulsa «Copiar imagen» o descárgala."; status.className = "hcm-share-status"; });
    }, (e) => {
      pic.replaceChildren();
      status.textContent = "No se pudo crear la imagen: " + e.message; status.className = "hcm-share-status err";
    });
  });
})();
