// UIspa · «🙋 Peticiones» en segundo plano: cada hora mira las peticiones de
// Seerr, las busca en Hispashare (con core.js, igual que la página) y pone en el
// icono de UIspa cuántas se pueden bajar ya, sin tener Hispashare abierto.
// Guarda lo mismo que la página (seerrList, seerrFound), así que al abrir
// Peticiones ya está todo buscado. Se puede apagar en Ajustes → 🙋 Seerr.
(() => {
  const api = globalThis.browser || globalThis.chrome;
  const ALARM = "uispa-req";
  const ORIGIN = "https://www.hispashare.org";
  const C = globalThis.__uispaCore;

  async function enabled() {
    const s = await api.storage.local.get(["seerrUrl", "seerrKey", "hsToken", "reqBadgeOff"]);
    return !!(s.seerrUrl && s.seerrKey && s.hsToken) && !s.reqBadgeOff;
  }

  // Cuántas hay listas para bajar → número verde en el icono
  async function paint() {
    const on = await enabled().catch(() => false);
    const st = await api.storage.local.get(["seerrList", "seerrFound", "seerrSent"]);
    const n = on ? C.readyKeys(st.seerrList?.items, st.seerrFound, st.seerrSent).length : 0;
    await globalThis.__uispaBadge?.set("req", n ? { n, color: "#2fb26a",
      title: `UIspa: ${n === 1 ? "1 petición de Seerr ya está" : `${n} peticiones de Seerr ya están`} en Hispashare (pulsa para verlas)` } : null);
  }

  let running = null;
  function run() {
    if (running) return running;
    running = (async () => {
      try { await search(); } catch (_) {}
      await paint().catch(() => {});   // termina con el icono ya al día
    })().finally(() => { running = null; });
    return running;
  }
  async function search() {
    if (!(await enabled())) return;
    const st = await api.storage.local.get(["seerrList", "qualityPref", "seerrFound"]);
    let items = st.seerrList?.items || [];
    if (!st.seerrList || Date.now() - (st.seerrList.at || 0) > C.TTL.list || !items.length) {
      items = (await globalThis.__uispaSeerr.requests()).items || [];
      await api.storage.local.set({ seerrList: { at: Date.now(), items } });
      // lo enviado de lo que ya no está pedido se olvida (como en la página)
      const keys = new Set(items.map((i) => i.key));
      const { seerrSent = {} } = await api.storage.local.get("seerrSent");
      let gone = false;
      for (const k of Object.keys(seerrSent)) if (!keys.has(k)) { delete seerrSent[k]; gone = true; }
      if (gone) await api.storage.local.set({ seerrSent });
    }
    const deps = {
      origin: ORIGIN, qpref: st.qualityPref || null,
      lookup: (query) => globalThis.__uispaMedia.lookup(query),
      hsImdb: (imdb) => globalThis.__uispaHs.byImdb(imdb).then((r) => ({ ok: true, ...r }), (e) => ({ ok: false, error: e.message }))
    };
    const old = st.seerrFound || {}, fresh = {};
    for (const it of items) {
      if (!C.due(old[it.key])) continue;
      let m;
      try { m = await C.find(it, deps); } catch (e) { m = { found: false, why: e.message, retry: true }; }
      fresh[it.key] = { at: Date.now(), ...m };
    }
    // se mezcla con lo guardado ahora (una pestaña ha podido guardar mientras tanto)
    const keys = new Set(items.map((i) => i.key));
    const cur = (await api.storage.local.get("seerrFound")).seerrFound || {};
    for (const [k, v] of Object.entries(fresh)) if (!cur[k] || (cur[k].at || 0) < v.at) cur[k] = v;
    for (const k of Object.keys(cur)) if (!keys.has(k)) delete cur[k];
    await api.storage.local.set({ seerrFound: cur });
  }

  // La alarma se crea una vez (si se volviera a crear cada vez que despierta el
  // segundo plano, nunca llegaría a sonar)
  async function schedule() {
    try {
      if (await enabled()) { if (!(await api.alarms.get(ALARM))) api.alarms.create(ALARM, { delayInMinutes: 1, periodInMinutes: 60 }); }
      else await api.alarms.clear(ALARM);
    } catch (_) {}
    paint().catch(() => {});
  }

  api.alarms?.onAlarm.addListener((a) => { if (a.name === ALARM) run(); });
  api.runtime.onStartup?.addListener(schedule);
  api.runtime.onInstalled?.addListener(schedule);
  api.storage.onChanged.addListener((ch, area) => {
    if (area !== "local") return;
    if (ch.seerrUrl || ch.seerrKey || ch.hsToken || ch.reqBadgeOff) schedule();
    else if (ch.seerrFound || ch.seerrSent || ch.seerrList) paint().catch(() => {});
  });
  globalThis.__uispaRequests = { run, paint };
})();
