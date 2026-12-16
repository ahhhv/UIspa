// UIspa · conector de Synology Download Station (segundo plano).
// Envía enlaces ed2k a Download Station mediante su API web (DSM 7).
// Las credenciales se guardan solo en este navegador y únicamente se envían
// a tu NAS.
(() => {
  const api = typeof browser !== "undefined" ? browser : chrome;
  const KEYS = ["dsUrl", "dsUser", "dsPass", "dsDest", "dsRecent"];
  const mem = { apis: null, sids: {}, key: "" }; // una sesión por aplicación de DSM

  const AUTH_ERRORS = {
    400: "Usuario o contraseña incorrectos",
    401: "La cuenta está desactivada",
    402: "La cuenta no tiene permiso para Download Station",
    403: "La cuenta tiene activada la verificación en dos pasos; desactívala para este usuario",
    404: "Falló la verificación en dos pasos",
    406: "La cuenta necesita activar la verificación en dos pasos",
    407: "El NAS ha bloqueado esta IP por demasiados intentos fallidos",
    408: "La contraseña ha caducado",
    409: "La contraseña ha caducado",
    410: "La contraseña debe cambiarse"
  };
  const TASK_ERRORS = {
    400: "No se pudieron enviar los enlaces",
    401: "Download Station ha alcanzado el máximo de descargas",
    402: "El usuario no tiene permiso para escribir en la carpeta de destino",
    403: "La carpeta de destino no existe",
    406: "Download Station no tiene carpeta de destino predeterminada: indica una en los ajustes de UIspa",
    407: "No se pudo usar la carpeta de destino",
    409: "Download Station la ha rechazado (409): seguramente ya la tiene en la lista"
  };
  const COMMON_ERRORS = {
    102: "Download Station no está instalado o no está en marcha",
    103: "Esta versión de Download Station no admite la operación",
    105: "El usuario no tiene permiso para Download Station",
    119: "La sesión ha caducado"
  };

  // "/video/Series/" → "video/Series" (Download Station quiere la ruta sin barra inicial)
  const cleanDir = (d) => String(d || "").trim().replace(/^\/+|\/+$/g, "");

  async function config() {
    const s = await api.storage.local.get(KEYS);
    if (!s.dsUrl || !s.dsUser || !s.dsPass) return null;
    return { url: String(s.dsUrl).replace(/\/+$/, ""), user: s.dsUser, pass: s.dsPass, dest: cleanDir(s.dsDest), recent: Array.isArray(s.dsRecent) ? s.dsRecent : [] };
  }

  // Llamada a la API web de DSM. Los parámetros van en el cuerpo (POST) para
  // que la contraseña no aparezca en direcciones ni registros.
  async function call(cfg, path, params) {
    let res;
    try {
      res = await fetch(`${cfg.url}/webapi/${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8" },
        body: new URLSearchParams(params).toString(),
        credentials: "omit"
      });
    } catch (e) {
      throw new Error(await globalThis.__uispaNoReach(cfg.url, "No se puede conectar con el NAS"));
    }
    if (!res.ok) throw new Error("El NAS respondió con el error " + res.status);
    let data;
    try { data = await res.json(); } catch (_) { throw new Error("La dirección no parece un NAS Synology"); }
    return data;
  }

  // Rutas y versiones de las API que necesitamos (cambian entre versiones de DSM)
  async function apis(cfg) {
    if (mem.apis) return mem.apis;
    const r = await call(cfg, "query.cgi", {
      api: "SYNO.API.Info", version: "1", method: "query",
      query: "SYNO.API.Auth,SYNO.DownloadStation.Task,SYNO.DownloadStation.Info,SYNO.FileStation.List,SYNO.FileStation.CreateFolder"
    });
    if (!r.success || !r.data) throw new Error("La dirección no parece un NAS Synology");
    if (!r.data["SYNO.DownloadStation.Task"]) throw new Error("Download Station no está instalado en el NAS");
    mem.apis = r.data;
    return r.data;
  }

  async function login(cfg, session) {
    const key = `${cfg.url}|${cfg.user}`;
    if (mem.key !== key) { mem.sids = {}; mem.key = key; }
    if (mem.sids[session]) return mem.sids[session];
    const a = (await apis(cfg))["SYNO.API.Auth"];
    const version = String(Math.min(a.maxVersion || 3, 6));
    const r = await call(cfg, a.path, {
      api: "SYNO.API.Auth", version, method: "login",
      account: cfg.user, passwd: cfg.pass, session, format: "sid" // ggignore (variable, no es una contraseña)
    });
    if (!r.success) {
      const code = r.error?.code;
      throw new Error(AUTH_ERRORS[code] || COMMON_ERRORS[code] || `No se pudo iniciar sesión (error ${code})`);
    }
    mem.sids[session] = r.data.sid;
    return mem.sids[session];
  }

  // Llama a una API de DSM; si la sesión ha caducado, vuelve a entrar una vez
  async function syno(cfg, apiName, params, errors = {}, session = "DownloadStation") {
    const info = (await apis(cfg))[apiName];
    if (!info) throw new Error(errors.missing || "Esta versión de DSM no ofrece esa función");
    const version = String(Math.min(info.maxVersion || 1, apiName === "SYNO.FileStation.List" ? 2 : 1));
    for (let attempt = 0; attempt < 2; attempt++) {
      const sid = await login(cfg, session);
      const r = await call(cfg, info.path, { api: apiName, version, ...params, _sid: sid });
      if (r.success) return r.data || {};
      const code = r.error?.code;
      if ((code === 105 || code === 106 || code === 107 || code === 119) && attempt === 0) { delete mem.sids[session]; continue; }
      throw new Error(errors[code] || COMMON_ERRORS[code] || `El NAS respondió con el error ${code}`);
    }
  }
  const ds = (cfg, apiName, params, errors) => syno(cfg, apiName, params, errors, "DownloadStation");

  // ------------------------------------------------------------ carpetas (File Station)
  const FS_ERRORS = {
    missing: "File Station no está disponible en el NAS",
    105: "El usuario no tiene permiso para File Station: actívalo en DSM para poder explorar carpetas",
    119: "La sesión ha caducado",
    407: "No tienes permiso para ver esta carpeta",
    408: "La carpeta no existe"
  };
  // Lista las subcarpetas de una ruta ("" = carpetas compartidas). Las rutas se
  // devuelven sin barra inicial, que es como las espera Download Station.
  async function listFolders(path) {
    const cfg = await config();
    if (!cfg) return { ok: false, error: "Download Station no está configurado" };
    const dir = cleanDir(path);
    const strip = (x) => cleanDir(x);
    if (!dir) {
      const d = await syno(cfg, "SYNO.FileStation.List", { method: "list_share", sort_by: "name" }, FS_ERRORS, "FileStation");
      return { ok: true, path: "", folders: (d.shares || []).map((x) => ({ name: x.name, path: strip(x.path) })) };
    }
    const d = await syno(cfg, "SYNO.FileStation.List", { method: "list", folder_path: "/" + dir, filetype: "dir", sort_by: "name" }, FS_ERRORS, "FileStation");
    return { ok: true, path: dir, folders: (d.files || []).filter((x) => x.isdir !== false).map((x) => ({ name: x.name, path: strip(x.path) })) };
  }

  // Crea una subcarpeta dentro de "parent" (no se pueden crear carpetas compartidas)
  const CREATE_ERRORS = {
    ...FS_ERRORS,
    missing: "Esta versión de DSM no permite crear carpetas desde la extensión",
    407: "No tienes permiso para crear carpetas aquí",
    414: "Ya existe una carpeta con ese nombre",
    418: "Ese nombre no es válido",
    1100: "El NAS no pudo crear la carpeta",
    1101: "Se ha alcanzado el límite de carpetas"
  };
  async function createFolder(parent, rawName) {
    const cfg = await config();
    if (!cfg) return { ok: false, error: "Download Station no está configurado" };
    const dir = cleanDir(parent);
    const name = String(rawName || "").trim();
    if (!dir) return { ok: false, error: "Entra primero en una carpeta compartida" };
    if (!name || name === "." || name === ".." || /[\\/:*?"<>|,]/.test(name) || name.length > 200) {
      return { ok: false, error: "Ese nombre no es válido" };
    }
    const d = await syno(cfg, "SYNO.FileStation.CreateFolder",
      { method: "create", folder_path: "/" + dir, name, force_parent: "false" }, CREATE_ERRORS, "FileStation");
    const made = d.folders?.[0]?.path;
    return { ok: true, path: made ? cleanDir(made) : `${dir}/${name}` };
  }

  // Las comas separan enlaces en la API: se codifican las que haya dentro de un nombre
  const encodeLink = (l) => l.replace(/,/g, "%2C");

  // ------------------------------------------------ comprobar y reintentar
  // Download Station a veces pasa alguna descarga eD2k a «Error», al azar: nada
  // más crearla o al rato de empezar. Reenviándola, entra bien. Así que UIspa
  // vigila cada envío durante 15 minutos (aunque cierres la pestaña: lo guarda y
  // lo revisa con una alarma cada minuto), localiza sus descargas por el hash
  // del enlace y las que pasen a «Error» las borra y las vuelve a mandar, hasta
  // 3 veces. Va contando el resultado a la pestaña que las envió.
  const TASK = "SYNO.DownloadStation.Task";
  const WATCH_MS = 15 * 60 * 1000;
  const QUICK = [6, 12, 20, 30, 45, 60];   // primeras comprobaciones, en segundos
  const MAX_TRIES = 3;
  const ALARM = "uispa-ds-watch";
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  function ed2kOf(link) {
    const m = /^ed2k:\/\/\|file\|([^|]+)\|(\d+)\|([0-9a-f]{32})\|/i.exec(String(link || "").trim());
    if (!m) return null;
    let name = m[1];
    try { name = decodeURIComponent(name); } catch (_) {}
    return { link, name, size: Number(m[2]), hash: m[3].toUpperCase() };
  }
  const same = (a, b) => String(a || "").normalize("NFC").toLowerCase() === String(b || "").normalize("NFC").toLowerCase();
  function findTask(tasks, it) {
    return tasks.find((t) => String(t.additional?.detail?.uri || "").toUpperCase().includes(`|${it.hash}|`))
      || tasks.find((t) => same(t.title, it.name) && (!Number(t.size) || Number(t.size) === it.size));
  }
  const listTasks = async (cfg) => (await ds(cfg, TASK, { method: "list", additional: "detail", offset: 0, limit: -1 })).tasks || [];
  // Borra una descarga y espera a que desaparezca de la lista: si se reenvía
  // antes, Download Station la rechaza porque «ya existe» (error 409)
  async function removeTask(cfg, it, t) {
    await ds(cfg, TASK, { method: "delete", id: t.id, force_complete: "false" }).catch(() => {});
    for (let i = 0; i < 12; i++) {
      await sleep(700);
      const tasks = await listTasks(cfg).catch(() => null);
      if (tasks && !findTask(tasks, it)) return true;
    }
    return false;
  }
  const createParams = (links, dest) => {
    const p = { method: "create", uri: links.map(encodeLink).join(",") };
    if (dest) p.destination = dest;
    return p;
  };

  // dest: carpeta elegida al enviar; si viene vacía, la carpeta por defecto de los ajustes.
  // tabId: pestaña que lo envía, para contarle luego cómo han quedado
  async function add(links, chosen, tabId, meta) {
    const cfg = await config();
    if (!cfg) return { ok: false, error: "Download Station no está configurado" };
    const dest = cleanDir(chosen) || cfg.dest;
    clearBadge();
    // Antes de enviar, lo que ya está en Download Station: si está en «Error» se
    // borra para mandarlo de nuevo; si se está bajando o ya terminó, no se
    // reenvía (Download Station lo rechazaría con el error 409)
    let send = links;
    const already = [];
    const parsed = links.map(ed2kOf);
    if (parsed.some(Boolean)) {
      const tasks = await listTasks(cfg).catch(() => null);
      if (tasks) {
        send = [];
        for (let i = 0; i < links.length; i++) {
          const it = parsed[i];
          const t = it && findTask(tasks, it);
          if (!t) send.push(links[i]);
          else if (t.status === "error") { await removeTask(cfg, it, t); send.push(links[i]); }
          else already.push(it.name);
        }
      }
    }
    if (send.length) await ds(cfg, TASK, createParams(send, dest), TASK_ERRORS);
    // recuerda las últimas carpetas usadas para ofrecerlas la próxima vez
    if (dest && send.length) {
      const recent = [dest, ...cfg.recent.filter((d) => d !== dest)].slice(0, 20);
      await api.storage.local.set({ dsRecent: recent });
    }
    const items = send.map(ed2kOf).filter(Boolean);
    const id = items.length ? `w${Date.now()}${Math.random().toString(36).slice(2, 6)}` : null;
    if (id) await startWatch(id, items, send.length - items.length, dest, tabId);
    // para «🕘 Envíos»: también lo que ya estaba (así se ve cómo va)
    globalThis.__uispaSends?.record({ target: "nas", client: "Download Station", dest, links, meta }).catch(() => {});
    return { ok: true, count: send.length, already: already.length, destination: dest || "", watch: id };
  }

  // La lista de envíos vigilados se cambia siempre de uno en uno y sobre lo que
  // haya guardado en ese momento: una comprobación tarda unos segundos (borra,
  // espera, reenvía) y, si a la vez llegaba otro envío, antes se perdía su vigilancia.
  let watchLock = Promise.resolve();
  function editWatch(fn) {
    const run = watchLock.then(async () => {
      const { dsWatch = {} } = await api.storage.local.get("dsWatch");
      const out = await fn(dsWatch);
      if (Object.keys(dsWatch).length) await api.storage.local.set({ dsWatch });
      else await api.storage.local.remove("dsWatch");
      return out;
    });
    watchLock = run.catch(() => {});
    return run;
  }

  async function startWatch(id, items, others, dest, tabId) {
    const now = Date.now();
    await editWatch((dsWatch) => {
      dsWatch[id] = {
        tabId: tabId ?? null, dest: dest || "", others, until: now + WATCH_MS, told: false, sig: "",
        items: items.map((it) => ({ ...it, tries: 0, state: "pending", since: now, why: "" }))
      };
    });
    try { api.alarms?.create(ALARM, { periodInMinutes: 1 }); } catch (_) {}
    QUICK.forEach((sec) => setTimeout(() => checkAll().catch(() => {}), sec * 1000));
  }

  // Una sola comprobación a la vez, sea por las rápidas o por la alarma
  let checking = null;
  function checkAll() {
    if (!checking) checking = runCheck().finally(() => { checking = null; });
    return checking;
  }

  async function runCheck() {
    const { dsWatch = {} } = await api.storage.local.get("dsWatch");
    const ids = Object.keys(dsWatch);
    if (!ids.length) { try { api.alarms?.clear(ALARM); } catch (_) {} return; }
    const cfg = await config();
    if (!cfg) { await editWatch((w) => { for (const k of Object.keys(w)) delete w[k]; }); return; }
    let tasks;
    try { tasks = await listTasks(cfg); } catch (_) { return; }
    const now = Date.now();
    for (const id of ids) {
      const w = dsWatch[id];
      const expired = now > w.until;
      const redo = [];
      for (const it of w.items) {
        if (it.state === "failed" || it.state === "done") continue;
        const t = findTask(tasks, it);
        if (t && t.status !== "error") { it.state = /^(finished|seeding)$/.test(t.status) ? "done" : "ok"; continue; }
        // ya no está y antes iba bien: la has quitado tú o Download Station la ha retirado al terminar
        if (!t && it.state === "ok") { it.state = "done"; continue; }
        // aún no aparece: se le da un rato antes de darla por perdida
        if (!t && now - it.since < 11000 && !expired) continue;
        if (it.tries >= MAX_TRIES || expired) {
          it.state = "failed";
          it.why = t ? (t.status_extra?.error_detail || "error") : "no aparece en Download Station";
          continue;
        }
        it.tries++;
        it.since = now;
        it.state = "retry";
        it.why = t?.status_extra?.error_detail || "";
        if (t) await removeTask(cfg, it, t);
        redo.push(it);
      }
      if (redo.length) await ds(cfg, TASK, createParams(redo.map((i) => i.link), w.dest), TASK_ERRORS).catch((e) => redo.forEach((i) => { i.why = e.message; }));
      const settled = w.items.every((i) => i.state !== "pending" && i.state !== "retry");
      const sig = w.items.map((i) => i.state[0] + i.tries).join("");
      // a la pestaña: el progreso hasta que todas están colocadas; después, solo si algo cambia
      if (!settled && !w.told) await tell(id, w, false);
      else if (settled && sig !== w.sig) { w.sig = sig; w.told = true; await tell(id, w, true); }
      // terminada la vigilancia (o todas acabadas / fallidas), se olvida
      if (expired || w.items.every((i) => i.state === "done" || i.state === "failed")) delete dsWatch[id];
    }
    // se guardan solo las vigilancias revisadas ahora; las que hayan llegado
    // mientras tanto se quedan como están
    const left = await editWatch((cur) => {
      for (const id of ids) { if (dsWatch[id]) cur[id] = dsWatch[id]; else delete cur[id]; }
      return Object.keys(cur).length;
    });
    if (!left) { try { api.alarms?.clear(ALARM); } catch (_) {} }
  }

  async function tell(id, w, done) {
    const msg = {
      action: "ds-watch", id, done, dest: w.dest, total: w.items.length + w.others,
      ok: w.items.filter((i) => i.state === "ok" || i.state === "done").length + w.others,
      retried: w.items.filter((i) => i.tries > 0 && (i.state === "ok" || i.state === "done")).length,
      failed: w.items.filter((i) => i.state === "failed").map((i) => ({ name: i.name, link: i.link, why: i.why || "" }))
    };
    let reached = false;
    if (w.tabId != null) reached = await api.tabs.sendMessage(w.tabId, msg).then(() => true, () => false);
    // si ya no está la pestaña, que al menos se vea en el icono
    if (!reached && msg.failed.length) badge(msg.failed.length);
  }

  // Número rojo en el icono de UIspa con las descargas que han fallado (setup-bg.js)
  const badge = (n) => globalThis.__uispaBadge?.set("ds", { n, color: "#d93025",
    title: `UIspa: ${n === 1 ? "1 descarga ha fallado" : `${n} descargas han fallado`} en Download Station` });
  const clearBadge = () => globalThis.__uispaBadge?.set("ds", null);

  // Estado de cada descarga para «🕘 Envíos»: hash ed2k → { state, pct, why }
  async function status() {
    const cfg = await config();
    if (!cfg) throw new Error("Download Station no está configurado");
    const d = await ds(cfg, TASK, { method: "list", additional: "detail,transfer", offset: 0, limit: -1 });
    const map = { waiting: "queued", filehosting_waiting: "queued", downloading: "downloading", hash_checking: "downloading", finishing: "downloading",
      extracting: "downloading", paused: "paused", finished: "done", seeding: "done", error: "error" };
    const out = new Map();
    for (const t of d.tasks || []) {
      const m = /\|file\|[^|]+\|\d+\|([0-9a-f]{32})\|/i.exec(String(t.additional?.detail?.uri || ""));
      if (!m) continue;
      const size = Number(t.size) || 0, got = Number(t.additional?.transfer?.size_downloaded) || 0;
      const state = map[t.status] || "downloading";
      out.set(m[1].toUpperCase(), { state, pct: state === "done" ? 100 : size ? Math.min(100, Math.round((100 * got) / size)) : 0, why: t.status_extra?.error_detail || "" });
    }
    return { target: "Download Station", items: out };
  }

  async function test(raw) {
    mem.apis = null; mem.sids = {};
    const cfg = { url: String(raw.url).replace(/\/+$/, ""), user: raw.user, pass: raw.pass };
    const conf = await ds(cfg, "SYNO.DownloadStation.Info", { method: "getconfig" });
    const warnings = [];
    if (conf.emule_enabled === false) warnings.push("eMule está desactivado en Download Station: actívalo en Configuración → General → Habilitar descargas eMule.");
    let browse = true;
    try { await syno(cfg, "SYNO.FileStation.List", { method: "list_share", limit: "1" }, FS_ERRORS, "FileStation"); }
    catch (_) { browse = false; warnings.push("El usuario no tiene permiso para File Station: podrás escribir la carpeta al enviar, pero no explorarla. Actívalo en DSM → Usuario y grupo → Aplicaciones → File Station."); }
    const def = conf.emule_default_destination || conf.default_destination || "";
    if (!def && !cleanDir(raw.dest)) warnings.push("Download Station no tiene carpeta de destino predeterminada: indica una carpeta por defecto.");
    return { defaultDestination: def, warnings, browse };
  }

  // ---------------------------------------------------------------------------
  // Carpeta propuesta según Plex / Jellyfin. El servidor multimedia ve las rutas
  // a su manera: «/volume1/medialibrary/tv/911» si está instalado en el NAS, o
  // «/tv/911» si va en Docker. Se traducen a la carpeta del NAS así:
  //   1. equivalencias escritas en los ajustes («/tv = medialibrary/tv»)
  //   2. equivalencias que UIspa ya descubrió antes
  //   3. quitando «/volumeN/»
  //   4. buscando en el NAS una carpeta que termine igual (y se recuerda)
  async function exists(cfg, dir) {
    try {
      await syno(cfg, "SYNO.FileStation.List", { method: "list", folder_path: "/" + dir, filetype: "dir", limit: 1 }, FS_ERRORS, "FileStation");
      return true;
    } catch (_) { return false; }
  }
  function parseMap(text) {
    return String(text || "").split(/\n/).map((l) => l.split("=")).filter((x) => x.length === 2)
      .map(([from, to]) => ({ from: "/" + cleanDir(from), to: cleanDir(to) })).filter((m) => m.to);
  }
  function applyMap(maps, path) {
    const best = maps.filter((m) => path === m.from || path.startsWith(m.from === "/" ? "/" : m.from + "/"))
      .sort((a, b) => b.from.length - a.from.length)[0];
    if (!best) return null;
    return cleanDir(best.to + "/" + path.slice(best.from === "/" ? 1 : best.from.length));
  }
  async function resolvePath(cfg, raw) {
    const path = "/" + cleanDir(String(raw || "").replace(/\\/g, "/"));
    if (path === "/") return null;
    const { pathMap = "", pathMapAuto = [] } = await api.storage.local.get(["pathMap", "pathMapAuto"]);
    for (const maps of [parseMap(pathMap), pathMapAuto]) {
      const d = applyMap(maps, path);
      if (d && (await exists(cfg, d))) return d;
    }
    const vol = /^\/volume\d+\/(.+)$/.exec(path);
    if (vol && (await exists(cfg, cleanDir(vol[1])))) return cleanDir(vol[1]);
    // Búsqueda: quitando carpetas del principio y probando con cada carpeta compartida
    const segs = cleanDir(path).split("/");
    let shares = [];
    try { shares = (await listFolders("")).folders.map((f) => f.path); } catch (_) {}
    for (let i = 0; i < Math.min(segs.length, 4); i++) {
      const rest = segs.slice(i).join("/");
      const cands = [rest, ...shares.filter((sh) => sh !== segs[i]).map((sh) => sh + "/" + rest)];
      for (const c of cands) {
        if (!(await exists(cfg, c))) continue;
        // Se recuerda la equivalencia para la próxima vez
        const from = "/" + segs.slice(0, i).join("/");
        const to = cleanDir(c.slice(0, c.length - rest.length));
        const learned = (await api.storage.local.get("pathMapAuto")).pathMapAuto || [];
        if (!learned.some((m) => m.from === from && m.to === to)) {
          learned.push({ from, to });
          await api.storage.local.set({ pathMapAuto: learned.slice(-10) });
        }
        return c;
      }
    }
    return null;
  }

  // Las rutas ya traducidas se guardan un rato: cada traducción cuesta peticiones al NAS
  const resolved = new Map();
  async function resolveCached(cfg, raw) {
    const hit = resolved.get(raw);
    if (hit && Date.now() - hit.t < 10 * 60e3) return hit.path;
    const path = await resolvePath(cfg, raw);
    resolved.set(raw, { t: Date.now(), path });
    return path;
  }
  async function libraries(cfg, f) {
    const out = [];
    for (const l of f.libraries) {
      const path = await resolveCached(cfg, l.path);
      if (path && !out.some((x) => x.path === path)) out.push({ name: l.name, path });
    }
    return out;
  }

  // Carpeta propuesta para un título. «def» es la biblioteca para lo que aún no
  // está en tu servidor: la elegida en los ajustes o, si no hay, la primera.
  async function suggest(query) {
    const cfg = await config();
    const media = globalThis.__uispaMedia;
    if (!cfg || !media?.folders || !query) return { ok: true, own: null, libraries: [] };
    const type = query.type === "movie" ? "movie" : "show";
    const f = await media.folders(query);
    const own = f.own ? await resolveCached(cfg, f.own) : null;
    const libs = await libraries(cfg, f);
    const key = type === "movie" ? "nasLibMovie" : "nasLibShow";
    const { [key]: chosen } = await api.storage.local.get(key);
    const def = libs.find((l) => l.path === chosen)?.path || chosen || libs[0]?.path || null;
    return { ok: true, server: f.server, type, own, libraries: libs, def };
  }

  // Bibliotecas de series y de películas, para elegir la de por defecto en los ajustes
  async function allLibraries() {
    const cfg = await config();
    const media = globalThis.__uispaMedia;
    if (!cfg) return { ok: false, error: "Configura primero el NAS" };
    if (!media?.folders) return { ok: true, show: [], movie: [] };
    const [s, m] = [await media.folders({ type: "show" }), await media.folders({ type: "movie" })];
    // Si no sale nada, se dice por qué (antes solo quedaban los desplegables vacíos)
    if (!s.servers) return { ok: true, show: [], movie: [], problem: "Conecta Plex, Jellyfin, Emby o Kodi para elegir las bibliotecas." };
    const raw = [...s.libraries, ...m.libraries];
    if (!raw.length) {
      const err = [...s.errors, ...m.errors][0];
      return { ok: false, show: [], movie: [], error: err ? `No se pueden leer las bibliotecas de ${err}` : `${s.server || "Tu servidor"} no tiene bibliotecas de series ni de películas.` };
    }
    try { await syno(cfg, "SYNO.FileStation.List", { method: "list_share", limit: "1" }, FS_ERRORS, "FileStation"); }
    catch (e) { return { ok: false, show: [], movie: [], error: "No se puede leer el NAS: " + e.message }; }
    const show = await libraries(cfg, s), movie = await libraries(cfg, m);
    if (!show.length && !movie.length) {
      const sample = raw.slice(0, 2).map((l) => l.path).join(", ");
      return { ok: false, show, movie, error: `No encuentro en el NAS las carpetas de ${s.server || "tu servidor"} (${sample}). Añade la equivalencia abajo, en «Equivalencias de rutas».` };
    }
    return { ok: true, show, movie };
  }

  // La pestaña deja abierta esta conexión mientras dura la comprobación: así el
  // segundo plano no se duerme a mitad (sobre todo en Firefox)
  api.runtime.onConnect.addListener((port) => { if (port.name !== "uispa-ds-watch") return; });
  // la vigilancia de los envíos sigue aunque se cierre la pestaña (y tras reiniciar el navegador)
  api.alarms?.onAlarm.addListener((a) => { if (a.name === ALARM) checkAll().catch(() => {}); });
  globalThis.__uispaDsCheck = () => checkAll();   // también para las pruebas
  api.runtime.onStartup?.addListener(() => checkAll().catch(() => {}));

  api.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (globalThis.__uispaRefuse(msg, sender)) return;
    if (msg?.action === "ds-libraries") {
      allLibraries().then(sendResponse, (e) => sendResponse({ ok: false, error: e.message }));
      return true;
    }
    if (msg?.action === "ds-exists") {
      config().then((cfg) => cfg ? exists(cfg, cleanDir(msg.path || "")) : false)
        .then((x) => sendResponse({ ok: true, exists: x }), (e) => sendResponse({ ok: false, error: e.message }));
      return true;
    }
    if (msg?.action === "ds-suggest") {
      suggest(msg.query).then(sendResponse, (e) => sendResponse({ ok: false, error: e.message }));
      return true;
    }
    if (msg?.action === "ds-status") {
      config().then((c) => sendResponse(c ? { configured: true, dest: c.dest, recent: c.recent } : { configured: false }), () => sendResponse({ configured: false }));
      return true;
    }
    if (msg?.action === "ds-add") {
      add(msg.links || [], msg.dest, sender?.tab?.id, msg.meta).then(sendResponse, (e) => sendResponse({ ok: false, error: e.message }));
      return true;
    }
    if (msg?.action === "ds-list") {
      listFolders(msg.path).then(sendResponse, (e) => sendResponse({ ok: false, error: e.message }));
      return true;
    }
    if (msg?.action === "ds-mkdir") {
      createFolder(msg.path, msg.name).then(sendResponse, (e) => sendResponse({ ok: false, error: e.message }));
      return true;
    }
    if (msg?.action === "ds-test") {
      test(msg).then((r) => sendResponse({ ok: true, ...r }), (e) => sendResponse({ ok: false, error: e.message }));
      return true;
    }
    if (msg?.action === "ds-reset") {
      mem.apis = null; mem.sids = {}; mem.key = "";
      sendResponse({ ok: true });
    }
  });

  globalThis.__uispaSynology = { add, test, status, listFolders, createFolder, mem };
})();
