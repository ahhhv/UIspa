// UIspa · «🕘 Envíos» (segundo plano): apunta cada envío al NAS o a la descarga
// remota (desde la ficha, Peticiones, Novedades o Descubrir) y, al consultarlo,
// pregunta a Download Station y al cliente remoto cómo va cada archivo. Lo que
// ya no está en su lista se busca en el servidor multimedia («Ya en Plex»).
// Se guardan los de los últimos 30 días (como mucho 200).
(() => {
  const api = globalThis.browser || globalThis.chrome;
  const KEY = "uispaSends", MAX = 200, DAYS = 30;

  function ed2k(link) {
    const m = /^ed2k:\/\/\|file\|([^|]+)\|(\d+)\|([0-9a-f]{32})\|/i.exec(String(link || "").trim());
    if (!m) return null;
    let name = m[1];
    try { name = decodeURIComponent(name); } catch (_) {}
    return { name, size: Number(m[2]) || 0, hash: m[3].toUpperCase(), link };
  }
  const fresh = (list) => list.filter((e) => Date.now() - e.at < DAYS * 864e5).slice(0, MAX);

  // De uno en uno, sobre lo guardado (como la vigilancia del NAS)
  let lock = Promise.resolve();
  function edit(fn) {
    const run = lock.then(async () => {
      const list = fresh((await api.storage.local.get(KEY))[KEY] || []);
      const out = await fn(list);
      await api.storage.local.set({ [KEY]: fresh(list) });
      return out;
    });
    lock = run.catch(() => {});
    return run;
  }

  // target: "nas" | "remote"; meta: { from, title, info, poster }
  async function record({ target, client, dest, links, meta }) {
    const items = (links || []).map(ed2k).filter(Boolean);
    if (!items.length) return null;
    const e = {
      id: `s${Date.now()}${Math.random().toString(36).slice(2, 6)}`, at: Date.now(), target, client: client || "", dest: dest || "",
      from: meta?.from || "ficha", title: meta?.title || meta?.info?.title || "", info: meta?.info || null, poster: meta?.poster || null,
      by: meta?.by || "", items, others: (links || []).length - items.length
    };
    await edit((list) => { list.unshift(e); });
    return e.id;
  }

  // ¿Ya está en el servidor multimedia? (película: está; serie: todos sus capítulos)
  async function inServer(e, cache) {
    const info = e.info, media = globalThis.__uispaMedia;
    if (!info?.title || !media?.lookup) return "";
    const key = JSON.stringify([info.imdb, info.title, info.year, info.type]);
    if (!cache.has(key)) cache.set(key, media.lookup(info).catch(() => null));
    const r = await cache.get(key);
    const hits = (r?.results || []).filter((x) => x.found);
    if (!hits.length) return "";
    if (info.type !== "show") return hits[0].server;
    const have = new Set(hits.flatMap((x) => (x.episodes || []).map((ep) => `${ep.s}x${ep.e}`)));
    const C = globalThis.__uispaCore;
    const wanted = e.items.flatMap((it) => { const p = C?.parseEpisode(it.name); return p?.episodes ? p.episodes.map((n) => `${p.season}x${n}`) : []; });
    return wanted.length && wanted.every((k) => have.has(k)) ? hits[0].server : "";
  }

  async function list() {
    const sends = fresh((await api.storage.local.get(KEY))[KEY] || []);
    const st = {};
    if (sends.some((e) => e.target === "nas")) st.nas = await globalThis.__uispaSynology.status().catch((err) => ({ error: err.message }));
    if (sends.some((e) => e.target === "remote")) st.remote = await globalThis.__uispaAmule.status().catch((err) => ({ error: err.message }));
    const cache = new Map();
    for (const e of sends) {
      const s = st[e.target];
      const c = { done: 0, downloading: 0, queued: 0, paused: 0, error: 0, gone: 0 };
      let bytes = 0, got = 0;
      const failed = [];
      for (const it of e.items) {
        const x = s?.items?.get(it.hash);
        const state = x ? x.state : "gone";
        c[state] = (c[state] || 0) + 1;
        bytes += it.size; got += it.size * ((x ? x.pct : 0) / 100);
        if (state === "error") failed.push({ name: it.name, link: it.link, why: x.why || "" });
      }
      const total = e.items.length;
      const running = c.downloading + c.queued + c.paused;
      let state = c.error ? "error" : running ? "running" : c.done === total ? "done" : c.done ? "done" : "gone";
      // la lista del cliente no se ha podido leer
      if (s?.error) state = "unknown";
      let server = "";
      if (state === "done" || state === "gone") { server = await inServer(e, cache); if (server) state = "inServer"; }
      e.status = { state, counts: c, total, pct: bytes ? Math.round((100 * got) / bytes) : 0, failed, server, why: s?.error || "", client: s?.target || e.client };
    }
    return sends;
  }

  api.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg?.action === "sends-list") { list().then((sends) => sendResponse({ ok: true, sends }), (e) => sendResponse({ ok: false, error: e.message })); return true; }
    // «Vaciar terminados»: solo los que la página ve terminados (las descargas en
    // marcha y las que fallaron se quedan)
    if (msg?.action === "sends-clear") {
      const ids = new Set(Array.isArray(msg.ids) ? msg.ids : []);
      edit((l) => { for (let i = l.length - 1; i >= 0; i--) if (ids.has(l[i].id)) l.splice(i, 1); }).then(() => sendResponse({ ok: true }));
      return true;
    }
    if (msg?.action === "sends-remove") { edit((l) => { const i = l.findIndex((e) => e.id === msg.id); if (i >= 0) l.splice(i, 1); }).then(() => sendResponse({ ok: true })); return true; }
  });
  globalThis.__uispaSends = { record, list };
})();
