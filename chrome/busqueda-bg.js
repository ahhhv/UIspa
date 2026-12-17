// UIspa · búsqueda en segundo plano: cada cierto tiempo (1, 3 o 6 horas, o
// nunca; Ajustes → 🙋 Seerr) mira si hay algo tuyo nuevo en Hispashare y lo
// cuenta en el icono de UIspa, sin tener la web abierta.
//
// Para no gastar el cupo de la API (compartido con hispashare-torznab):
//   1. Pide el listado de lo actualizado desde la última pasada (casi siempre 1 consulta).
//   2. Solo consulta en detalle lo que coincide con lo tuyo (por IMDb o por ficha);
//      lo demás se recalcula con lo ya guardado (qué tienes en el servidor, qué has enviado).
//   3. Si quedan pocas consultas en esta hora, se salta la pasada.
// Nunca lee las páginas de la web: solo la API oficial.
//
// Peticiones (de Seerr) se guardan como en la página (seerrList, seerrFound);
// Novedades de las series favoritas, en novFound (y las descartadas, en novDismiss).
(() => {
  const api = globalThis.browser || globalThis.chrome;
  const ALARM = "uispa-scan";
  const ORIGIN = "https://www.hispashare.org";
  const C = globalThis.__uispaCore;
  const Hs = () => globalThis.__uispaHs;

  async function settings() {
    const s = await api.storage.local.get(["seerrUrl", "seerrKey", "hsToken", "scanEvery", "reqBadgeOff"]);
    // scanEvery en minutos (0 = nunca); por defecto, cada hora
    const every = s.scanEvery != null ? Number(s.scanEvery) : s.reqBadgeOff ? 0 : 60;
    return { every, token: !!s.hsToken, seerr: !!(s.seerrUrl && s.seerrKey) };
  }

  // ------------------------------------------------------------ icono
  async function paint() {
    const s = await settings().catch(() => ({}));
    const st = await api.storage.local.get(["seerrList", "seerrFound", "seerrSent", "novFound", "novDismiss"]);
    const n = s.seerr && s.token ? C.readyKeys(st.seerrList?.items, st.seerrFound, st.seerrSent).length : 0;
    await globalThis.__uispaBadge?.set("req", n ? { n, color: "#2fb26a",
      title: `${n === 1 ? "1 petición de Seerr está" : `${n} peticiones de Seerr están`} en Hispashare` } : null);
    const v = s.token ? C.novKeys(st.novFound, st.novDismiss).length : 0;
    await globalThis.__uispaBadge?.set("nov", v ? { n: v, color: "#2fb26a",
      title: `${v === 1 ? "1 serie favorita tiene" : `${v} series favoritas tienen`} capítulos nuevos` } : null);
  }

  // ------------------------------------------------------------ Novedades de los favoritos
  async function favorites() {
    const { favArea } = await api.storage.local.get("favArea");
    let all = {};
    try { all = await (favArea !== "local" && api.storage.sync ? api.storage.sync : api.storage.local).get(null); }
    catch (_) { all = await api.storage.local.get(null); }
    return Object.entries(all).filter(([k, v]) => k.startsWith("fav:") && v?.id && v.type === "series").map(([, v]) => v);
  }
  // Hashes ya mandados (Envíos): esos capítulos no cuentan como pendientes
  async function sentHashes() {
    const { uispaSends = [] } = await api.storage.local.get("uispaSends");
    return new Set(uispaSends.flatMap((e) => e.items.map((it) => it.hash)));
  }
  // changed: { imdb, ids } de lo actualizado, o null si no se sabe. mode: "scan"
  // (segundo plano), "open" (al pulsar «Volver a mirar»: lo de más de media hora)
  // o "local" (sin consultar la API: tras mandar algo, por ejemplo)
  async function scanFavorites(changed, mode = "scan") {
    const favs = await favorites();
    const st = await api.storage.local.get(["qualityPref", "novFound", "favImdb", "novSent"]);
    const favImdb = st.favImdb || {}, old = st.novFound || {}, fresh = {};
    const byId = new Map((changed?.titles || []).map((t) => [String(t.id), t.imdb]));
    const sent = await sentHashes();
    for (const f of favs) {
      const id = String(f.id);
      // su IMDb: guardado al marcarlo, visto en el listado o (una vez) buscándolo por el título
      let imdb = f.imdb || favImdb[id]?.imdb || byId.get(id) || null;
      if (!imdb && mode !== "local" && Date.now() - (favImdb[id]?.at || 0) > 7 * 864e5 && !(await Hs().low())) {
        imdb = await Hs().imdbOfFicha(id, f.title).catch(() => null);
        favImdb[id] = { imdb, at: Date.now() };
      } else if (imdb && !favImdb[id]?.imdb) favImdb[id] = { imdb, at: Date.now() };
      const m = old[id];
      let ask = mode === "local" ? false : !m || m.retry || (mode === "open" ? Date.now() - (m.at || 0) > 30 * 60e3
        : changed ? changed.imdb.has(imdb) || changed.ids.has(id) : C.due(m));
      if (ask && (await Hs().low())) ask = false;   // poco cupo: con lo guardado
      const deps = {
        origin: ORIGIN, qpref: st.qualityPref || null, sent, lastSent: st.novSent?.[id]?.version || "",
        lookup: (query) => globalThis.__uispaMedia.lookup(query),
        hsImdb: (x) => Hs().byImdb(x, null, ask ? { force: true } : { cached: true }).then((r) => ({ ok: true, ...r }), (e) => ({ ok: false, error: e.message }))
      };
      let r;
      try { r = await C.novelties({ ...f, imdb }, deps); } catch (e) { r = { found: false, why: e.message, retry: true }; }
      fresh[id] = { at: ask || !m ? Date.now() : m.at, title: f.title, tag: f.tag || null, poster: f.poster || null, year: f.year || null, imdb, ...r };
    }
    await api.storage.local.set({ novFound: fresh, favImdb });
  }

  // ------------------------------------------------------------ Peticiones
  // changed: IMDb de lo actualizado desde la última pasada, o null si no se sabe
  // (primera pasada, o demasiado movimiento): entonces vale la caducidad normal.
  async function scanRequests(changed) {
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
    const old = st.seerrFound || {}, fresh = {};
    for (const it of items) {
      const m = old[it.key];
      // ¿hace falta preguntar a la API? Si es nueva, si falló la última vez o si su título ha cambiado
      const ask = !m || m.retry || (changed ? changed.has(it.imdb) : C.due(m));
      const deps = {
        origin: ORIGIN, qpref: st.qualityPref || null,
        lookup: (query) => globalThis.__uispaMedia.lookup(query),
        hsImdb: (imdb) => Hs().byImdb(imdb, null, ask ? { force: true } : { cached: true }).then((r) => ({ ok: true, ...r }), (e) => ({ ok: false, error: e.message }))
      };
      let r;
      try { r = await C.find(it, deps); } catch (e) { r = { found: false, why: e.message, retry: true }; }
      fresh[it.key] = { at: Date.now(), ...r };
    }
    // se mezcla con lo guardado ahora (una pestaña ha podido guardar mientras tanto)
    const keys = new Set(items.map((i) => i.key));
    const cur = (await api.storage.local.get("seerrFound")).seerrFound || {};
    for (const [k, v] of Object.entries(fresh)) if (!cur[k] || (cur[k].at || 0) < v.at) cur[k] = v;
    for (const k of Object.keys(cur)) if (!keys.has(k)) delete cur[k];
    await api.storage.local.set({ seerrFound: cur });
  }

  // ------------------------------------------------------------ pasada
  let running = null;
  function run() {
    if (running) return running;
    running = (async () => {
      try { await scan(); } catch (_) {}
      await paint().catch(() => {});   // termina con el icono ya al día
    })().finally(() => { running = null; });
    return running;
  }
  async function scan() {
    const s = await settings();
    if (!s.token || s.every <= 0) return;
    if (await Hs().low()) return;      // quedan pocas consultas: para hispashare-torznab
    const started = Date.now();
    const { hsScanAt } = await api.storage.local.get("hsScanAt");
    let changed = null;
    if (hsScanAt) {
      // 5 min de margen por si algo se actualizó justo durante la pasada anterior
      const feed = await Hs().latest(hsScanAt - 5 * 60e3);
      if (feed.complete) changed = { titles: feed.titles, imdb: new Set(feed.titles.map((t) => t.imdb).filter(Boolean)), ids: new Set(feed.titles.map((t) => String(t.id))) };
    }
    if (s.seerr) await scanRequests(changed && changed.imdb);
    await scanFavorites(changed, "scan");
    await api.storage.local.set({ hsScanAt: started });
  }

  // La alarma se crea una vez (si se volviera a crear cada vez que despierta el
  // segundo plano, nunca llegaría a sonar); si cambia la frecuencia, se rehace
  async function schedule() {
    try {
      const s = await settings();
      const a = await api.alarms.get(ALARM);
      if (s.every > 0 && s.token) { if (!a || a.periodInMinutes !== s.every) api.alarms.create(ALARM, { delayInMinutes: 1, periodInMinutes: s.every }); }
      else if (a) await api.alarms.clear(ALARM);
      await api.alarms.clear("uispa-req");   // la de la 4.9.x
    } catch (_) {}
    paint().catch(() => {});
  }

  api.alarms?.onAlarm.addListener((a) => { if (a.name === ALARM) run(); });
  api.runtime.onStartup?.addListener(schedule);
  api.runtime.onInstalled?.addListener(schedule);
  api.storage.onChanged.addListener((ch, area) => {
    if (area === "sync" && Object.keys(ch).some((k) => k.startsWith("fav:"))) local();
    if (area !== "local") return;
    if (ch.seerrUrl || ch.seerrKey || ch.hsToken || ch.scanEvery) schedule();
    else if (ch.seerrFound || ch.seerrSent || ch.seerrList || ch.novFound || ch.novDismiss) paint().catch(() => {});
    // lo enviado, la calidad preferida o los favoritos cambian lo pendiente: se recalcula sin consultar la API
    if (ch.uispaSends || ch.qualityPref || Object.keys(ch).some((k) => k.startsWith("fav:"))) local();
  });
  let localTimer = null;
  function local() { clearTimeout(localTimer); localTimer = setTimeout(() => scanFavorites(null, "local").catch(() => {}), 800); }

  api.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    // «↻ Volver a mirar» en Novedades: lo que tenga más de media hora (lo pide la persona)
    if (msg?.action === "nov-refresh") { scanFavorites(null, "open").then(() => sendResponse({ ok: true }), (e) => sendResponse({ ok: false, error: e.message })); return true; }
  });
  globalThis.__uispaScan = { run, paint, schedule, settings };
  // compatibilidad con las pruebas y versiones anteriores
  globalThis.__uispaRequests = globalThis.__uispaScan;
})();
