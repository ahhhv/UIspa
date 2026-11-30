// UIspa · más valoraciones en la ficha (opcional, con las claves de
// «🎬 Tráileres y notas» en los ajustes):
//   · TMDB: su nota y sus votos.
//   · OMDb: Rotten Tomatoes (crítica), Metacritic, los votos de IMDb y los premios.
//   · En las series, un mapa de calor con la nota de IMDb de cada capítulo.
(() => {
  "use strict";
  const html = document.documentElement;
  if (!html.classList.contains("hcm") || !/[?&]view=title\b/.test(location.search)) return;
  const api = typeof browser !== "undefined" ? browser : (typeof chrome !== "undefined" ? chrome : null);
  const me = api?.runtime?.id || "uispa";
  if (html.dataset.uispaOwner && html.dataset.uispaOwner !== me) return;
  if (window.__uispaRatings) return;
  window.__uispaRatings = true;

  const scores = document.querySelector(".hcm-hero .hcm-scores");
  const info = globalThis.__uispaTitleInfo?.();
  if (!scores || !info?.title) return;

  const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids.flat().filter((k) => k != null)); return e; };
  const fmt = (n, d = 1) => Number(n).toFixed(d).replace(".", ",");
  const votesTxt = (v) => {
    const n = Number(String(v || "").replace(/[^\d]/g, ""));
    if (!n) return "";
    return n >= 1e6 ? fmt(n / 1e6) + " M votos" : n >= 1000 ? Math.round(n / 1000) + " mil votos" : n + (n === 1 ? " voto" : " votos");
  };
  const cls10 = (x) => (x >= 7 ? "hcm-good" : x >= 5 ? "hcm-mid" : "hcm-low");
  // tarjeta de nota, igual que las de Hispashare
  function tile(value, label, cssExtra, title, small) {
    const t = el("div", "hcm-score " + cssExtra, el("b", "", value), el("span", "", label), small ? el("small", "hcm-score-votes", small) : null);
    if (title) t.title = title;
    return t;
  }
  // Para poner las nuevas tarjetas detrás de las que ya hay
  const lastTile = () => [...scores.querySelectorAll(".hcm-score")].pop();
  const addTile = (t) => { const last = lastTile(); if (last) last.after(t); else scores.prepend(t); };

  // Premios de OMDb («Won 2 Oscars. 18 wins & 25 nominations total») en español
  function awardsEs(a) {
    if (!a) return null;
    const name = (w, n) => /oscar/i.test(w) ? "Óscar" : /emmy/i.test(w) ? "Emmy" : /bafta/i.test(w) ? "BAFTA" : /golden globe/i.test(w) ? (n === 1 ? "Globo de Oro" : "Globos de Oro") : w;
    const parts = [];
    let m = a.match(/Won (\d+) (Oscars?|Primetime Emmys?|BAFTA(?: Film)? Awards?|Golden Globes?)/i);
    if (m) parts.push(`Ganó ${m[1]} ${name(m[2], +m[1])}`);
    else if ((m = a.match(/Nominated for (\d+) (Oscars?|Primetime Emmys?|BAFTA(?: Film)? Awards?|Golden Globes?)/i))) parts.push(`Nominada a ${m[1]} ${name(m[2], +m[1])}`);
    const w = a.match(/(\d+) wins?/i), n = a.match(/(\d+) nominations?/i);
    const tail = [w && `${w[1]} ${+w[1] === 1 ? "premio" : "premios"}`, n && `${n[1]} ${+n[1] === 1 ? "nominación" : "nominaciones"}`].filter(Boolean).join(" y ");
    if (tail) parts.push(tail);
    return parts.join(" · ") || null;
  }

  const q = { imdb: info.imdb, title: info.originalTitle || info.title, year: info.year, type: info.type };

  // TMDB
  api.runtime.sendMessage({ action: "tmdb-info", query: q }).then((r) => {
    if (!r?.vote?.n) return;
    addTile(tile(fmt(r.vote.avg), "TMDB", cls10(r.vote.avg), `${r.vote.n} votos en TMDB`, votesTxt(r.vote.n)));
  }, () => {});

  // OMDb
  // a OMDb van los dos títulos: si no hay código de IMDb, busca por cualquiera
  api.runtime.sendMessage({ action: "omdb-info", query: { ...q, title: info.title, originalTitle: info.originalTitle, seasons: info.type === "show" } }).then((r) => {
    if (!r?.configured) return;
    if (r.error) { console.warn("[UIspa] OMDb:", r.error); return; }
    if (!r.found) return;
    // qué título ha usado OMDb, para ver de un vistazo si es el bueno
    const which = r.title ? `${r.title}${r.years ? ` (${r.years})` : ""}` : "";
    const src = which ? ` · según ${r.by === "title" ? "la búsqueda por título" : "IMDb"}: ${which}` : "";
    // votos de IMDb en su tarjeta
    const imdbTile = [...scores.querySelectorAll(".hcm-score")].find((x) => /imdb/i.test(x.querySelector("span")?.textContent || ""));
    const vt = votesTxt(r.imdbVotes);
    if (imdbTile && vt && !imdbTile.querySelector(".hcm-score-votes")) { imdbTile.append(el("small", "hcm-score-votes", vt)); imdbTile.title = `${r.imdbVotes} votos en IMDb`; }
    else if (!imdbTile && r.imdbRating) scores.prepend(tile(fmt(Number(r.imdbRating)), "IMDb", cls10(Number(r.imdbRating)), r.imdbVotes ? `${r.imdbVotes} votos en IMDb` : "", vt));
    if (r.rt) {
      const p = parseInt(r.rt, 10);
      addTile(tile(r.rt, "Rotten T.", "hcm-rt " + (p >= 60 ? "hcm-good" : p >= 40 ? "hcm-mid" : "hcm-low"), "Nota de la crítica en Rotten Tomatoes" + src, p >= 60 ? "🍅 fresca" : "podrida"));
    }
    if (r.mc) {
      const m = Number(r.mc);
      addTile(tile(String(m), "Metacritic", "hcm-mc " + (m >= 61 ? "hcm-good" : m >= 40 ? "hcm-mid" : "hcm-low"), "Nota de la crítica en Metacritic (sobre 100)" + src));
    }
    const aw = awardsEs(r.awards);
    if (aw && !document.querySelector(".hcm-awards")) scores.after(el("div", "hcm-awards", "🏆 ", aw));
    if (r.seasons?.some((s) => s.eps.some((e) => e.r))) heatmap(r.seasons, r);
  }, () => {});

  // «Serie: Breaking Bad (2008–2013) · IMDb ↗», y un aviso si se encontró por el título
  function whichLine(r) {
    if (!r?.title) return null;
    const a = el("a", "", "IMDb ↗");
    a.href = `https://www.imdb.com/title/${r.imdbID}/`;
    a.target = "_blank"; a.rel = "noopener noreferrer";
    return el("p", "hcm-hm-which", "Serie: ", el("b", "", r.title), r.years ? ` (${r.years})` : "", " · ", a,
      r.by === "title" ? el("span", "hcm-hm-guess", " · la ficha no enlaza a IMDb y se ha buscado por el título: comprueba que es la buena") : null);
  }

  // Mapa de calor: una fila por temporada, una casilla por capítulo
  function heatmap(seasons, r) {
    const here = Number((document.querySelector("td.R2 h1")?.textContent.match(/Temporada\s+(\d+)/i) || [])[1]) || null;
    const color = (x) => x == null ? "hcm-hm-na" : x >= 9 ? "hcm-hm-9" : x >= 8 ? "hcm-hm-8" : x >= 7.5 ? "hcm-hm-75" : x >= 7 ? "hcm-hm-7" : x >= 6 ? "hcm-hm-6" : x >= 5 ? "hcm-hm-5" : "hcm-hm-4";
    const rows = seasons.filter((s) => s.eps.length).map((s) => {
      const vals = s.eps.map((e) => e.r).filter((x) => x != null);
      const avg = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
      const best = vals.length ? Math.max(...vals) : null;
      return el("div", "hcm-hm-row" + (s.s === here ? " hcm-hm-here" : ""),
        el("span", "hcm-hm-s", `T${s.s}`),
        el("div", "hcm-hm-cells", s.eps.map((e) => {
          const c = el("span", "hcm-hm-c " + color(e.r) + (e.r != null && e.r === best && vals.length > 2 ? " hcm-hm-best" : ""), e.r != null ? fmt(e.r) : "–");
          c.title = `${s.s}x${String(e.e).padStart(2, "0")} · ${e.t || ""}${e.r != null ? " · " + fmt(e.r) : ""}`;
          return c;
        })),
        el("span", "hcm-hm-avg", avg != null ? "media " + fmt(avg) : ""));
    });
    if (!rows.length) return;
    const sec = el("section", "hcm-section hcm-heatmap",
      el("h2", "hcm-h2", "Notas de los capítulos ", el("small", "", "IMDb · pasa el ratón por una casilla para ver el título")),
      whichLine(r),
      el("div", "hcm-hm", rows),
      el("div", "hcm-hm-legend", "Menos ", ["4", "5", "6", "7", "75", "8", "9"].map((k) => el("i", "hcm-hm-" + k)), " Más · ★ el mejor de cada temporada"));
    const before = document.querySelector("section.hcm-elinks") || document.querySelector(".hcm-comments");
    if (before) before.before(sec); else document.querySelector(".hcm-hero")?.after(sec);
  }
})();
