// UIspa · página de ajustes
const api = typeof browser !== "undefined" ? browser : chrome;
const $ = (id) => document.getElementById(id);
const status = $("status");

const SERVERS = {
  plex: {
    name: "Plex", port: "32400", urlKey: "plexUrl", tokenKey: "plexToken",
    tokenLabel: "Token de Plex", missing: "Falta el token de Plex.", placeholder: "http://192.168.1.50:32400", tokenPlaceholder: "xxxxxxxxxxxxxxxxxxxx"
  },
  jellyfin: {
    name: "Jellyfin", port: "8096", urlKey: "jfUrl", tokenKey: "jfKey",
    tokenLabel: "Clave de API de Jellyfin", missing: "Falta la clave de API de Jellyfin.", placeholder: "http://192.168.1.50:8096", tokenPlaceholder: "clave de 32 caracteres"
  },
  emby: {
    name: "Emby", port: "8096", urlKey: "embyUrl", tokenKey: "embyKey",
    tokenLabel: "Clave de API de Emby", missing: "Falta la clave de API de Emby.", placeholder: "http://192.168.1.50:8096", tokenPlaceholder: "clave de 32 caracteres"
  },
  // Kodi: usuario y contraseña del control remoto por HTTP (la contraseña puede
  // no existir en versiones antiguas, así que no se exige)
  kodi: {
    name: "Kodi", port: "8080", urlKey: "kodiUrl", userKey: "kodiUser", tokenKey: "kodiPass", optionalToken: true,
    tokenLabel: "Contraseña", placeholder: "http://192.168.1.60:8080", tokenPlaceholder: "la del control remoto por HTTP"
  }
};
let stored = {};

const current = () => document.querySelector("input[name=server]:checked").value;

function say(msg, cls = "") {
  status.className = cls;
  status.textContent = msg;
}

function normalizeUrl(raw, port) {
  let v = (raw || "").trim();
  if (!v) return null;
  if (!/^https?:\/\//i.test(v)) v = "http://" + v;
  try {
    const u = new URL(v);
    if (!u.port && u.protocol === "http:" && !/plex\.direct$/i.test(u.hostname)) u.port = port;
    // se conserva la ruta por si Jellyfin está en un subdirectorio (/jellyfin);
    // la de la web de Emby (/emby, /web/index.html) sobra
    if (port === "8096") u.pathname = u.pathname.replace(/\/(emby|web)(\/.*)?$/i, "");
    // Kodi va siempre en la raíz (se quita «/jsonrpc» si se pegó)
    if (port === "8080") u.pathname = "/";
    return (u.origin + u.pathname).replace(/\/+$/, "");
  } catch (_) { return null; }
}

// Muestra los campos del servidor elegido con lo que haya guardado
function showServer() {
  const s = SERVERS[current()];
  $("url").placeholder = s.placeholder;
  $("token").placeholder = s.tokenPlaceholder;
  $("tokenLabel").textContent = s.tokenLabel;
  $("url").value = stored[s.urlKey] || "";
  $("token").value = stored[s.tokenKey] || "";
  $("userBox").hidden = !s.userKey;
  $("user").value = s.userKey ? stored[s.userKey] || "" : "";
  document.querySelectorAll("details[data-for]").forEach((d) => (d.hidden = d.dataset.for !== current()));
  document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("on", t.querySelector("input").checked));
  say(isSet(current()) ? `${s.name} conectado. Puedes probar la conexión cuando quieras.` : "", isSet(current()) ? "ok" : "");
  dots();
}

const isSet = (id) => !!(stored[SERVERS[id].urlKey] && (SERVERS[id].optionalToken || stored[SERVERS[id].tokenKey]));

// Punto verde en la pestaña de cada servidor conectado
function dots() {
  for (const id of Object.keys(SERVERS)) {
    const d = document.querySelector(`[data-dot=${id}]`);
    d.classList.toggle("set", isSet(id));
    d.title = isSet(id) ? "Conectado" : "Sin configurar";
  }
}

// Patrón de permiso para el servidor. Sin puerto: Safari no admite puertos en
// los patrones, y en Chrome y Firefox un patrón sin puerto cubre todos.
function hostPattern(url) {
  const u = new URL(url);
  return `${u.protocol}//${u.hostname}/*`;
}

// ¿Va sin cifrar (http) a algo que no es tu red de casa? Entonces la contraseña o
// la clave viajarían a la vista por internet. No cuentan las IP privadas, los
// nombres locales (.local, .lan, sin punto…) ni Tailscale (100.64-127.x, .ts.net),
// que ya va cifrado.
function plainOutside(url) {
  let u;
  try { u = new URL(/^\w+:\/\//.test(url) ? url : "http://" + url); } catch (_) { return false; }
  if (u.protocol !== "http:") return false;
  const h = u.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (h === "localhost" || (!h.includes(".") && !h.includes(":"))) return false;
  if (/\.(local|lan|home|home\.arpa|internal|localdomain|ts\.net)$/.test(h)) return false;
  const ip = h.split(".");
  if (ip.length === 4 && ip.every((n) => /^\d{1,3}$/.test(n) && Number(n) <= 255)) {
    const [a, b] = ip.map(Number);
    return !(a === 10 || a === 127 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254) || (a === 100 && b >= 64 && b <= 127));
  }
  if (h.includes(":")) return !(h === "::1" || /^f[cd]/.test(h) || /^fe80/.test(h));
  return true;   // un dominio de internet
}
// Aviso debajo de cada campo de dirección
for (const id of ["url", "dsUrl", "amUrl", "seerrUrl"]) {
  const input = document.getElementById(id);
  if (!input) continue;
  const warn = document.createElement("p");
  warn.className = "url-warn";
  warn.hidden = true;
  warn.textContent = "⚠ Esta dirección va por http (sin cifrar) y no es de tu red de casa: la contraseña o la clave viajarían a la vista por internet. Usa https o una VPN como Tailscale.";
  input.after(warn);
  const check = () => { warn.hidden = !input.value.trim() || !plainOutside(input.value.trim()); };
  for (const ev of ["input", "change", "blur"]) input.addEventListener(ev, check);
  setTimeout(check, 800);   // los valores guardados se rellenan un poco después
}

// En Firefox (Manifest V3) el permiso para entrar en Hispashare se puede quitar
// desde los ajustes de complementos: si falta, se avisa arriba con un botón
{
  const SITE = ["*://*.hispashare.org/*", "*://*.hispashare.com/*"];
  const box = $("sitePerm");
  const check = async () => { try { box.hidden = await api.permissions.contains({ origins: SITE }); } catch (_) { box.hidden = true; } };
  $("sitePermBtn").addEventListener("click", async () => {
    try { await api.permissions.request({ origins: SITE }); } catch (_) {}
    check();
  });
  api.permissions.onAdded?.addListener(check);
  api.permissions.onRemoved?.addListener(check);
  check();
}

// Quita el permiso de una dirección solo si ningún otro servicio configurado
// (Plex, Jellyfin, NAS, descarga remota) usa ese mismo equipo: el permiso va
// por equipo, no por puerto, y quitarlo dejaría a los demás sin conexión.
async function releaseHost(url) {
  if (!url) return;
  try {
    const pat = hostPattern(url);
    const s = await api.storage.local.get(["plexUrl", "jfUrl", "embyUrl", "kodiUrl", "seerrUrl", "dsUrl", "amUrl"]);
    const inUse = Object.values(s).some((u) => { try { return u && hostPattern(u) === pat; } catch (_) { return false; } });
    if (!inUse) await api.permissions.remove({ origins: [pat] });
  } catch (_) {}
}

// Pide permiso para hablar con el servidor (solo esa dirección).
// Debe llamarse directamente desde un clic.
async function withServer(fn) {
  const id = current();
  const s = SERVERS[id];
  const url = normalizeUrl($("url").value, s.port);
  const token = s.optionalToken ? $("token").value : $("token").value.trim();
  const user = s.userKey ? $("user").value.trim() || "kodi" : "";
  if (!url) { say(`Escribe una dirección válida, por ejemplo ${s.placeholder}`, "err"); return; }
  if (!token && !s.optionalToken) { say(s.missing, "err"); return; }
  const origin = new URL(url).origin;
  let granted = false;
  try { granted = await api.permissions.request({ origins: [hostPattern(url)] }); }
  catch (e) { say("No se pudo pedir permiso: " + e.message, "err"); return; }
  if (!granted) { say(`Sin permiso para acceder a ${origin}, la extensión no puede consultar tu ${s.name}.`, "err"); return; }
  $("url").value = url;
  if (s.userKey) $("user").value = user;
  await fn(id, url, token, user);
}

async function testConnection(id, url, token, user) {
  say("Conectando…");
  const r = await api.runtime.sendMessage({ action: "media-test", server: id, url, token, user });
  if (!r?.ok) { say(r?.error || "No se pudo conectar.", "err"); return false; }
  status.className = "ok";
  const n = (k, one, many) => `${r.counts[k]} ${r.counts[k] === 1 ? one : many}`;
  status.textContent = r.counts
    ? `Conectado a «${r.name}» (${n("movie", "película", "películas")} y ${n("show", "serie", "series")}). Fuentes con películas o series:`
    : `Conectado a «${r.name}». Bibliotecas encontradas:`;
  const ul = document.createElement("ul");
  const items = r.sections.length ? r.sections.map((x) => `${x.title} (${x.type === "show" ? "series" : "películas"})`) : ["Ninguna biblioteca de películas o series."];
  for (const t of items) {
    const li = document.createElement("li");
    li.textContent = t;
    ul.append(li);
  }
  status.append(ul);
  return true;
}

$("test").addEventListener("click", () => withServer(testConnection));

$("save").addEventListener("click", () => withServer(async (id, url, token, user) => {
  const s = SERVERS[id];
  const data = { [s.urlKey]: url, [s.tokenKey]: token };
  if (s.userKey) data[s.userKey] = user;
  await api.storage.local.set(data);
  await api.storage.local.remove("server"); // ya no hay un único servidor activo
  Object.assign(stored, data);
  dots();
  await api.runtime.sendMessage({ action: "media-reset" });
  const others = Object.keys(SERVERS).filter((k) => k !== id && isSet(k)).map((k) => SERVERS[k].name);
  if (await testConnection(id, url, token, user)) status.prepend(`Guardado. ${others.length ? `UIspa consultará ${s.name} y ${others.join(" y ")}. ` : ""}`);
}));

$("clear").addEventListener("click", async () => {
  const s = SERVERS[current()];
  const url = stored[s.urlKey];
  const remove = [s.urlKey, s.tokenKey, ...(s.userKey ? [s.userKey] : [])];
  await api.storage.local.remove(remove);
  remove.forEach((k) => delete stored[k]);
  dots();
  await api.runtime.sendMessage({ action: "media-reset" });
  await releaseHost(url);
  $("url").value = ""; $("token").value = ""; $("user").value = "";
  say(`${s.name} desconectado. Se han borrado la dirección y ${s.userKey ? "el usuario y la contraseña" : "la clave"}.`);
});

$("show").addEventListener("click", () => {
  $("token").type = $("token").type === "password" ? "text" : "password";
});

document.querySelectorAll("input[name=server]").forEach((r) => r.addEventListener("change", showServer));

api.storage.local.get(["server", "plexUrl", "plexToken", "jfUrl", "jfKey", "embyUrl", "embyKey", "kodiUrl", "kodiUser", "kodiPass"]).then((s) => {
  stored = s;
  // Se abre en Plex salvo que solo esté configurado otro
  const id = isSet("plex") ? "plex" : ["jellyfin", "emby", "kodi"].find(isSet) || "plex";
  document.querySelector(`input[name=server][value=${id}]`).checked = true;
  showServer();
});

// Título según la extensión
{
  const name = api.runtime.getManifest().name;
  if (name !== "UIspa") { $("title").textContent = name + " · Ajustes"; document.title = name + " · Ajustes"; }
}

// ------------------------------------------------------------ Synology Download Station
{
  const st = $("dsStatus");
  const dsSay = (msg, cls = "") => { st.className = cls; st.textContent = msg; };
  const DS_KEYS = ["dsUrl", "dsUser", "dsPass", "dsDest"];

  function dsUrl(raw) {
    let v = (raw || "").trim();
    if (!v) return null;
    if (!/^https?:\/\//i.test(v)) v = "http://" + v;
    try {
      const u = new URL(v);
      if (!u.port) u.port = u.protocol === "https:" ? "5001" : "5000";
      return u.origin;
    } catch (_) { return null; }
  }

  // Lee el formulario y pide permiso para la dirección del NAS (desde el clic)
  async function withNas(fn) {
    const url = dsUrl($("dsUrl").value);
    const user = $("dsUser").value.trim();
    const pass = $("dsPass").value;
    if (!url) { dsSay("Escribe la dirección del NAS, por ejemplo http://192.168.1.10:5000", "err"); return; }
    if (!user || !pass) { dsSay("Faltan el usuario o la contraseña.", "err"); return; }
    let granted = false;
    try { granted = await api.permissions.request({ origins: [hostPattern(url)] }); }
    catch (e) { dsSay("No se pudo pedir permiso: " + e.message, "err"); return; }
    if (!granted) { dsSay(`Sin permiso para acceder a ${url}, la extensión no puede usar tu NAS.`, "err"); return; }
    $("dsUrl").value = url;
    await fn({ url, user, pass, dest: $("dsDest").value.trim() });
  }

  async function dsTest(cfg) {
    dsSay("Conectando…");
    const r = await api.runtime.sendMessage({ action: "ds-test", ...cfg });
    if (!r?.ok) { dsSay(r?.error || "No se pudo conectar.", "err"); return false; }
    dsSay(`Conectado a Download Station como «${cfg.user}».` + (r.defaultDestination ? ` Carpeta predeterminada: ${r.defaultDestination}.` : ""), "ok");
    for (const w of r.warnings || []) {
      const span = document.createElement("span");
      span.className = "warn";
      span.textContent = "⚠ " + w;
      st.append(span);
    }
    return true;
  }

  $("dsTest").addEventListener("click", () => withNas(dsTest));
  $("dsSave").addEventListener("click", () => withNas(async (cfg) => {
    const dest = cfg.dest.replace(/^\/+|\/+$/g, "");
    $("dsDest").value = dest;
    await api.storage.local.set({ dsUrl: cfg.url, dsUser: cfg.user, dsPass: cfg.pass, dsDest: dest });
    await api.runtime.sendMessage({ action: "ds-reset" });
    if (await dsTest(cfg)) st.prepend("Guardado. Recarga Hispashare para ver los botones 📥. ");
  }));
  $("dsClear").addEventListener("click", async () => {
    const { dsUrl: old } = await api.storage.local.get("dsUrl");
    await api.storage.local.remove([...DS_KEYS, "dsRecent"]);
    await api.runtime.sendMessage({ action: "ds-reset" });
    await releaseHost(old);
    DS_KEYS.forEach((k) => ($(k).value = ""));
    dsSay("Download Station desconectado. Se han borrado la dirección y las credenciales.");
  });

  api.storage.local.get(DS_KEYS).then((s) => {
    DS_KEYS.forEach((k) => { if (s[k]) $(k).value = s[k]; });
    if (s.dsUrl && s.dsUser && s.dsPass) dsSay("Download Station configurado. Puedes probar la conexión cuando quieras.", "ok");
  });
}

// ------------------------------------------------------------ descarga remota (amuleapi, aMuTorrent, Rucio o Mularr)
{
  const st = $("amStatus");
  const amSay = (msg, cls = "") => { st.className = cls; st.textContent = msg; };
  const AM_KEYS = ["amType", "amUrl", "amUser", "amPass", "amCat"];
  const TYPES = {
    amuleapi: { name: "aMule", port: "4711", placeholder: "http://192.168.1.10:4711", pass: "Contraseña", passRequired: true },
    amutorrent: { name: "aMuTorrent", port: "4000", placeholder: "http://192.168.1.10:4000", pass: "Clave de API (si la pide)", passRequired: false },
    rucio: { name: "Rucio", port: "3003", placeholder: "http://127.0.0.1:3003", pass: "Contraseña del proxy (opcional)", passRequired: false },
    mularr: { name: "Mularr", port: "8940", placeholder: "http://192.168.1.10:8940", pass: "Clave de API (API_KEY)", passRequired: true }
  };
  const numericCat = (t) => t === "amuleapi" || t === "mularr";
  const type = () => { const v = document.querySelector("input[name=amType]:checked")?.value; return TYPES[v] ? v : "amuleapi"; };
  function applyType() {
    const t = TYPES[type()];
    $("amUrl").placeholder = t.placeholder;
    $("amPassLabel").textContent = t.pass;
    $("amPass").type = type() === "amutorrent" || type() === "mularr" ? "text" : "password";
    $("amUserBox").hidden = type() !== "rucio";
  }

  function amUrl(raw) {
    let v = (raw || "").trim();
    if (!v) return null;
    if (!/^https?:\/\//i.test(v)) v = "http://" + v;
    try {
      const u = new URL(v);
      if (!u.port && u.protocol === "http:" && u.pathname === "/") u.port = TYPES[type()].port;
      // se respeta una ruta (detrás de un proxy inverso)
      return (u.origin + u.pathname).replace(/\/+$/, "");
    } catch (_) { return null; }
  }
  function fillCats(categories, selected) {
    const sel = $("amCat");
    sel.textContent = "";
    const list = categories?.length ? categories : [{ index: numericCat(type()) ? 0 : "", name: "Por defecto" }];
    for (const c of list) {
      const o = document.createElement("option");
      o.value = String(c.index);
      o.textContent = c.name || `Categoría ${c.index}`;
      sel.append(o);
    }
    sel.value = String(selected ?? list[0].index);
    if (sel.selectedIndex < 0) sel.selectedIndex = 0;
  }
  const catValue = () => numericCat(type()) ? Number($("amCat").value) || 0
    : type() === "rucio" ? ($("amCat").value === "" ? "" : Number($("amCat").value)) : $("amCat").value;

  // Lee el formulario y pide permiso para esa dirección (desde el clic)
  async function withAmule(fn) {
    const t = type();
    const url = amUrl($("amUrl").value);
    const pass = $("amPass").value.trim();
    const user = t === "rucio" ? $("amUser").value.trim() : "";
    if (!url) { amSay(`Escribe la dirección de ${TYPES[t].name}, por ejemplo ${TYPES[t].placeholder}`, "err"); return; }
    if (TYPES[t].passRequired && !pass) { amSay(t === "mularr" ? "Falta la clave de API de Mularr (API_KEY)." : "Falta la contraseña de la interfaz web de aMule.", "err"); return; }
    let granted = false;
    try { granted = await api.permissions.request({ origins: [hostPattern(url)] }); }
    catch (e) { amSay("No se pudo pedir permiso: " + e.message, "err"); return; }
    if (!granted) { amSay(`Sin permiso para acceder a ${url}, la extensión no puede usarlo.`, "err"); return; }
    $("amUrl").value = url;
    await fn({ type: t, url, user, pass });
  }

  async function amTest(cfg) {
    amSay("Conectando…");
    const r = await api.runtime.sendMessage({ action: "am-test", ...cfg });
    if (!r?.ok) { amSay(r?.error || "No se pudo conectar.", "err"); return false; }
    fillCats(r.categories, $("amCat").value);
    const what = `${TYPES[cfg.type].name}${r.version ? " " + r.version : ""}`;
    amSay(`Conectado a ${what}.` + (r.categories?.length > 1 ? ` ${r.categories.length} categorías.` : ""), "ok");
    return true;
  }

  document.querySelectorAll("input[name=amType]").forEach((i) => i.addEventListener("change", () => {
    applyType();
    fillCats([], null);
    amSay("");
  }));
  $("amTest").addEventListener("click", () => withAmule(amTest));
  $("amSave").addEventListener("click", () => withAmule(async (cfg) => {
    if (!(await amTest(cfg))) return;
    await api.storage.local.set({ amType: cfg.type, amUrl: cfg.url, amUser: cfg.user, amPass: cfg.pass, amCat: catValue() });
    await api.runtime.sendMessage({ action: "am-reset" });
    st.prepend("Guardado. Recarga Hispashare para ver la fila 🐳 Descarga remota. ");
  }));
  $("amCat").addEventListener("change", async () => {
    const { amUrl: saved, amType: savedType } = await api.storage.local.get(["amUrl", "amType"]);
    if (saved && (savedType || "amuleapi") === type()) await api.storage.local.set({ amCat: catValue() });
  });
  $("amClear").addEventListener("click", async () => {
    const { amUrl: old } = await api.storage.local.get("amUrl");
    await api.storage.local.remove(AM_KEYS);
    await api.runtime.sendMessage({ action: "am-reset" });
    await releaseHost(old);
    $("amUrl").value = $("amPass").value = $("amUser").value = "";
    fillCats([], null);
    amSay("Descarga remota desconectada. Se han borrado la dirección y la contraseña.");
  });

  api.storage.local.get(AM_KEYS).then((s) => {
    const t = TYPES[s.amType] ? s.amType : "amuleapi";
    document.querySelector(`input[name=amType][value=${t}]`).checked = true;
    applyType();
    if (s.amUrl) $("amUrl").value = s.amUrl;
    if (s.amUser) $("amUser").value = s.amUser;
    if (s.amPass) $("amPass").value = s.amPass;
    const cat = s.amCat ?? null;
    const isDefault = cat === null || cat === "" || cat === 0 || cat === "Default";
    fillCats(isDefault ? [] : [{ index: numericCat(t) ? 0 : "", name: "Por defecto" }, { index: cat, name: t === "amutorrent" ? cat : `Categoría ${cat}` }], cat);
    if (s.amUrl && (!TYPES[t].passRequired || s.amPass)) amSay(`${TYPES[t].name} configurado. Prueba la conexión para ver sus categorías.`, "ok");
  });
}

// ------------------------------------------------------------ apariencia
const LOOK_DEFAULT = { theme: "dark", layout: "grid", size: "m", titleSize: "m", infinite: true, xmas: true };
async function loadLook() {
  const { look } = await api.storage.local.get("look");
  const l = { ...LOOK_DEFAULT, ...(look || {}) };
  $("lookTheme").value = l.theme;
  $("lookLayout").value = l.layout || "grid";
  $("lookSize").value = l.size;
  $("lookTitleSize").value = l.titleSize || "m";
  $("lookInfinite").checked = !!l.infinite;
  $("lookXmas").checked = l.xmas !== false;
}
async function saveLook() {
  // se parte de lo guardado para no perder lo que se cambia desde el menú ◐
  const { look: prev } = await api.storage.local.get("look");
  const look = {
    ...LOOK_DEFAULT, ...(prev || {}),
    theme: $("lookTheme").value,
    layout: $("lookLayout").value,
    size: $("lookSize").value,
    titleSize: $("lookTitleSize").value,
    infinite: $("lookInfinite").checked,
    xmas: $("lookXmas").checked
  };
  await api.storage.local.set({ look });
  $("lookStatus").textContent = "Guardado. Se aplica al momento en las pestañas de Hispashare abiertas.";
}
for (const id of ["lookTheme", "lookLayout", "lookSize", "lookTitleSize", "lookInfinite", "lookXmas"]) $(id).addEventListener("change", saveLook);
loadLook();


// ------------------------------------------------------------ pestañas de los ajustes
// Fuera del asistente se ve una sección (o grupo) cada vez. El punto verde de
// cada pestaña indica que hay algo conectado. La pestaña va en la dirección
// (#descargas/nas), así que recargar o enlazar abre la misma.
const uiNav = (() => {
  const TABS = [
    { id: "apariencia", label: "🎨 Apariencia", secs: ["sec-look"] },
    { id: "multimedia", label: "📺 Servidor multimedia", secs: ["sec-media"],
      dot: (s) => !!((s.plexUrl && s.plexToken) || (s.jfUrl && s.jfKey) || (s.embyUrl && s.embyKey) || s.kodiUrl) },
    { id: "descargas", label: "⬇ Descargas", subs: [
      { id: "local", label: "En este ordenador", sec: "sec-local" },
      { id: "nas", label: "NAS Synology", sec: "sec-nas", dot: (s) => !!(s.dsUrl && s.dsUser && s.dsPass) },
      { id: "remota", label: "Descarga remota", sec: "sec-amule", dot: (s) => !!s.amUrl }
    ] },
    { id: "favoritos", label: "⭐ Favoritos", secs: ["sec-favs"] },
    { id: "queveo", label: "🎲 Qué veo esta noche", secs: ["sec-discover"] },
    { id: "claves", label: "🎬 Tráileres y notas", secs: ["sec-keys"], dot: (s) => !!(s.tmdbKey || s.omdbKey) },
    { id: "seerr", label: "🙋 Seerr", secs: ["sec-seerr"], dot: (s) => !!(s.seerrUrl && s.seerrKey && s.hsToken) },
    { id: "copia", label: "💾 Copia de seguridad", secs: ["sec-backup"] }
  ];
  TABS[2].dot = (s) => TABS[2].subs.some((x) => x.dot?.(s));
  const KEYS = ["plexUrl", "plexToken", "jfUrl", "jfKey", "embyUrl", "embyKey", "kodiUrl", "dsUrl", "dsUser", "dsPass", "amUrl", "tmdbKey", "omdbKey", "seerrUrl", "seerrKey", "hsToken"];
  let cur = "apariencia", sub = "local";

  const mk = (label, onclick) => {
    const b = document.createElement("button");
    b.type = "button";
    b.append(label);
    b.addEventListener("click", onclick);
    return b;
  };
  const nav = $("nav"), subnav = $("subnav");
  for (const t of TABS) {
    const b = mk(t.label, () => go(t.id));
    b.dataset.tab = t.id;
    if (t.dot) { const d = document.createElement("span"); d.className = "dot"; b.append(d); }
    nav.append(b);
  }
  for (const x of TABS[2].subs) {
    const b = mk(x.label, () => go("descargas", x.id));
    b.dataset.sub = x.id;
    b.setAttribute("role", "tab");
    if (x.dot) { const d = document.createElement("span"); d.className = "dot"; b.append(d); }
    subnav.append(b);
  }

  function apply() {
    if (document.body.classList.contains("wizard")) return;
    const t = TABS.find((x) => x.id === cur) || TABS[0];
    const visible = t.subs ? [t.subs.find((x) => x.id === sub)?.sec || t.subs[0].sec] : t.secs;
    document.querySelectorAll("main > section").forEach((sec) => (sec.hidden = !visible.includes(sec.id)));
    nav.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.tab === t.id));
    subnav.hidden = !t.subs;
    subnav.querySelectorAll("button").forEach((b) => {
      b.classList.toggle("on", b.dataset.sub === sub);
      b.setAttribute("aria-selected", String(b.dataset.sub === sub));
    });
  }
  function go(tab, subId) {
    cur = tab;
    if (subId) sub = subId;
    const hash = "#" + tab + (tab === "descargas" ? "/" + sub : "");
    if (location.hash !== hash) history.replaceState(null, "", hash);
    apply();
  }
  function fromHash() {
    const [t, x] = location.hash.replace(/^#/, "").split("/");
    if (TABS.some((y) => y.id === t)) { cur = t; if (x && TABS[2].subs.some((y) => y.id === x)) sub = x; }
  }
  async function dots() {
    const s = await api.storage.local.get(KEYS);
    for (const t of TABS) nav.querySelector(`[data-tab="${t.id}"] .dot`)?.classList.toggle("set", !!t.dot?.(s));
    for (const x of TABS[2].subs) subnav.querySelector(`[data-sub="${x.id}"] .dot`)?.classList.toggle("set", !!x.dot?.(s));
  }
  document.addEventListener("click", (e) => {
    const a = e.target.closest?.("[data-go]");
    if (!a) return;
    e.preventDefault();
    const [t, x] = a.dataset.go.split("/");
    go(t, x);
    window.scrollTo({ top: 0 });
  });
  api.storage.onChanged.addListener((ch, area) => { if (area === "local" && KEYS.some((k) => k in ch)) dots(); });
  fromHash();
  dots();
  return { apply, go };
})();

// ------------------------------------------------------------ asistente de configuración
// Muestra las secciones de una en una. «Siguiente» guarda lo que hayas escrito
// en ese paso (con su prueba de conexión) antes de avanzar.
{
  const STEPS = [
    { id: "sec-welcome", name: "Bienvenida", intro: "" },
    { id: "sec-look", name: "Apariencia", intro: "Elige cómo quieres ver Hispashare. Se guarda al momento." },
    { id: "sec-media", name: "Servidor multimedia", intro: "Si tienes Plex, Jellyfin, Emby o Kodi, conéctalo para ver en cada ficha qué ya tienes. Puedes configurar varios (pestañas). Si no usas ninguno, pulsa Omitir.",
      dirty: () => {
        const s = SERVERS[current()];
        const url = $("url").value.trim(), token = $("token").value.trim(), user = $("user").value.trim();
        return !!(url && (token || s.optionalToken)) && (url !== (stored[s.urlKey] || "") || token !== (stored[s.tokenKey] || "")
          || (s.userKey && user !== (stored[s.userKey] || "")));
      }, save: "save", status: "status" },
    { id: "sec-nas", name: "NAS", intro: "Si tienes un Synology con Download Station, conéctalo para mandar descargas con 📥. Sigue los pasos de «¿Cómo lo preparo en el NAS?». Si no, pulsa Omitir.",
      dirty: () => !!($("dsUrl").value.trim() && $("dsUser").value.trim() && $("dsPass").value) && !nasSaved(), save: "dsSave", status: "dsStatus" },
    { id: "sec-amule", name: "Descarga remota", intro: "Si tienes aMule en Docker, en un NAS o en otro ordenador, aMuTorrent, Rucio o Mularr, conéctalo para mandarle los enlaces con 🐳. Si usas eMule o aMule en este mismo ordenador no hace falta: pulsa Omitir.",
      dirty: () => !!$("amUrl").value.trim() && !amSaved(), save: "amSave", status: "amStatus" },
    { id: "sec-done", name: "Listo", intro: "" }
  ];
  let step = 0, nasStored = {};
  const nasSaved = () => $("dsUrl").value.trim() === (nasStored.dsUrl || "") && $("dsUser").value.trim() === (nasStored.dsUser || "") && $("dsPass").value === (nasStored.dsPass || "");
  const refreshNas = () => api.storage.local.get(["dsUrl", "dsUser", "dsPass"]).then((s) => { nasStored = s; });
  refreshNas();
  let amStored = {};
  const amSaved = () => $("amUrl").value.trim() === (amStored.amUrl || "") && $("amPass").value.trim() === (amStored.amPass || "") && $("amUser").value.trim() === (amStored.amUser || "")
    && (document.querySelector("input[name=amType]:checked")?.value || "amuleapi") === (amStored.amType || "amuleapi");
  const refreshAm = () => api.storage.local.get(["amType", "amUrl", "amUser", "amPass"]).then((s) => { amStored = s; });
  refreshAm();

  const all = () => [...document.querySelectorAll("main > section")];
  function render() {
    const cur = STEPS[step];
    all().forEach((sec) => (sec.hidden = sec.id !== cur.id));
    const ol = $("wizSteps");
    ol.textContent = "";
    STEPS.forEach((s, i) => {
      const li = document.createElement("li");
      li.textContent = s.name;
      li.className = i < step ? "done" : i === step ? "on" : "";
      ol.append(li);
    });
    $("wizIntro").textContent = cur.intro;
    $("wizIntro").hidden = !cur.intro;
    $("wizBack").hidden = step === 0;
    $("wizSkip").hidden = !cur.save;
    $("wizNext").textContent = step === 0 ? "Empezar →" : step === STEPS.length - 1 ? "Cerrar" : "Siguiente →";
    if (cur.id === "sec-done") summary();
    // en el asistente, la ayuda de cada paso se muestra abierta
    document.querySelectorAll(`#${cur.id} details`).forEach((d) => (d.open = true));
    window.scrollTo({ top: 0 });
  }
  async function summary() {
    const s = await api.storage.local.get(["plexUrl", "plexToken", "jfUrl", "jfKey", "embyUrl", "embyKey", "kodiUrl", "dsUrl", "dsUser", "dsPass", "amType", "amUrl", "amPass", "look"]);
    const ul = $("wizSummary");
    ul.textContent = "";
    const theme = { dark: "oscuro", light: "claro", auto: "automático" }[s.look?.theme || "dark"];
    const items = [
      `Tema ${theme}.`,
      s.plexUrl && s.plexToken ? "✓ Plex conectado." : "Plex: sin configurar.",
      s.jfUrl && s.jfKey ? "✓ Jellyfin conectado." : "Jellyfin: sin configurar.",
      s.embyUrl && s.embyKey ? "✓ Emby conectado." : "Emby: sin configurar.",
      s.kodiUrl ? "✓ Kodi conectado." : "Kodi: sin configurar.",
      s.dsUrl && s.dsUser && s.dsPass ? "✓ NAS conectado (botones 📥)." : "NAS: sin configurar.",
      s.amUrl && (s.amPass || (s.amType && s.amType !== "amuleapi" && s.amType !== "mularr")) ? `✓ Descarga remota conectada: ${{ amutorrent: "aMuTorrent", rucio: "Rucio", mularr: "Mularr" }[s.amType] || "aMule"} (botones 🐳).` : "Descarga remota: sin configurar."
    ];
    for (const t of items) { const li = document.createElement("li"); li.textContent = t; ul.append(li); }
  }
  // Espera a que el estado de la sección termine (ok / err) tras pulsar Guardar
  function waitStatus(id) {
    const el = $(id);
    return new Promise((resolve) => {
      const t0 = Date.now();
      const tick = () => {
        const done = /\b(ok|err)\b/.test(el.className) && !/…$/.test(el.textContent.trim());
        if (done) return resolve(el.className.includes("ok"));
        if (Date.now() - t0 > 25000) return resolve(false);
        setTimeout(tick, 150);
      };
      setTimeout(tick, 150);
    });
  }
  function open() {
    document.body.classList.add("wizard");
    $("wizBar").hidden = $("wizNav").hidden = false;
    $("wizStart").hidden = true;
    step = 0;
    render();
  }
  function close() {
    document.body.classList.remove("wizard");
    $("wizBar").hidden = $("wizNav").hidden = true;
    $("wizStart").hidden = false;
    if (location.hash === "#asistente") history.replaceState(null, "", location.pathname);
    uiNav.apply();
  }
  $("wizOpen").addEventListener("click", open);
  $("wizBack").addEventListener("click", () => { if (step > 0) { step--; render(); } });
  $("wizSkip").addEventListener("click", () => { step++; render(); });
  $("wizNext").addEventListener("click", async () => {
    const cur = STEPS[step];
    if (step === STEPS.length - 1) { close(); return; }
    if (cur.save && cur.dirty?.()) {
      // se pulsa «Guardar» dentro del mismo clic (los permisos lo necesitan)
      const st = $(cur.status);
      st.className = "";
      $(cur.save).click();
      const btn = $("wizNext");
      btn.disabled = true;
      const ok = await waitStatus(cur.status);
      btn.disabled = false;
      if (cur.id === "sec-nas") await refreshNas();
      if (cur.id === "sec-amule") await refreshAm();
      if (!ok) return; // se queda en el paso para que veas el error
    }
    step++;
    render();
  });
  if (location.hash === "#asistente") open();
  else uiNav.apply();
}

// ------------------------------------------------------------ favoritos
{
  let area = api.storage.local;
  const PREFIX = "fav:";
  const st = $("favStatus");
  const favSay = (msg, cls = "") => { st.className = cls; st.textContent = msg; };
  const areaOf = (name) => (name === "local" || !api.storage.sync ? api.storage.local : api.storage.sync);
  const readFavs = async (a) => Object.entries((await a.get(null)) || {}).filter(([k, v]) => k.startsWith(PREFIX) && v?.id);
  async function all() {
    const { favArea } = await api.storage.local.get("favArea");
    area = areaOf(favArea);
    let items;
    try { items = await area.get(null); } catch (_) { area = api.storage.local; items = await area.get(null); }
    return Object.entries(items || {}).filter(([k, v]) => k.startsWith(PREFIX) && v?.id).map(([, v]) => v)
      .sort((a, b) => (b.updated || 0) - (a.updated || 0) || (b.added || 0) - (a.added || 0));
  }
  async function render() {
    const list = await all();
    const ul = $("favList");
    ul.textContent = "";
    if (!list.length) {
      const li = document.createElement("li");
      li.className = "muted";
      li.textContent = "Todavía no tienes favoritos.";
      ul.append(li);
    }
    for (const f of list) {
      const li = document.createElement("li");
      const a = document.createElement("a");
      a.href = "https://www.hispashare.org" + f.url;
      a.target = "_blank";
      a.rel = "noopener";
      a.textContent = f.title + (f.year ? ` (${f.year})` : "");
      li.append(a);
      if (f.news) { const n = document.createElement("span"); n.className = "fav-new"; n.textContent = f.news; li.append(n); }
      if (f.updated) {
        const w = document.createElement("span");
        w.className = "fav-when";
        w.textContent = "actualizado " + new Date(f.updated).toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "numeric" });
        li.append(w);
      }
      const x = document.createElement("button");
      x.type = "button"; x.className = "ghost fav-x"; x.textContent = "Quitar"; x.title = "Quitar de favoritos";
      x.addEventListener("click", async () => { await area.remove(PREFIX + f.id); render(); });
      li.append(x);
      ul.append(li);
    }
    $("favClear").disabled = $("favExport").disabled = !list.length;
  }
  // Carpetas del NAS recordadas por serie
  async function renderNasSeries() {
    const ul = $("nasSeriesList");
    if (!ul) return;
    const { nasSeries: m = {} } = await api.storage.local.get("nasSeries");
    ul.textContent = "";
    const list = Object.entries(m).sort((a, b) => a[1].name.localeCompare(b[1].name, "es"));
    if (!list.length) {
      const li = document.createElement("li");
      li.className = "muted";
      li.textContent = "Todavía no hay ninguna.";
      ul.append(li);
    }
    for (const [key, v] of list) {
      const li = document.createElement("li");
      const b = document.createElement("b");
      b.textContent = v.name;
      const w = document.createElement("span");
      w.className = "fav-when";
      w.textContent = "📁 " + v.path;
      const x = document.createElement("button");
      x.type = "button"; x.className = "ghost fav-x"; x.textContent = "Olvidar";
      x.addEventListener("click", async () => {
        const { nasSeries: cur = {} } = await api.storage.local.get("nasSeries");
        delete cur[key];
        await api.storage.local.set({ nasSeries: cur });
      });
      li.append(b, w, x);
      ul.append(li);
    }
  }
  renderNasSeries();
  // Calidad preferida: se resalta en la ficha. Los presets solo rellenan las
  // casillas; si luego las cambias, pasa a «Personalizado».
  const ORIG = ["webdl", "webrip", "bdrip"];
  const QPRESETS = [
    { id: "appletv", name: "Apple TV + Plex", res: ["1080"], src: ORIG, codec: ["x264", "x265"],
      why: "El Apple TV 4K reproduce H.264 y HEVC directamente. Ningún Apple TV decodifica AV1 por hardware, así que el NAS tendría que convertirlo." },
    { id: "smarttv", name: "Smart TV con app de Plex (LG, Samsung…)", res: ["1080", "2160"], src: ORIG, codec: ["x264", "x265"],
      why: "Las teles modernas leen H.264 y HEVC, también en 4K. AV1 solo lo leen algunos modelos recientes, por eso queda fuera." },
    { id: "firetv", name: "Fire TV Stick (HD, Lite, 4K)", res: ["1080", "2160"], src: ORIG, codec: ["x264", "x265"],
      why: "Todos los Fire TV salvo los de primera generación leen HEVC. Los modelos HD, Lite y 4K no tienen AV1 por hardware." },
    { id: "firetvmax", name: "Fire TV Stick 4K Max", res: ["1080", "2160"], src: ORIG, codec: ["x264", "x265", "av1"],
      why: "El 4K Max sí decodifica AV1 por hardware, además de H.264 y HEVC." },
    { id: "ccgtv", name: "Chromecast con Google TV (4K)", res: ["1080", "2160"], src: ORIG, codec: ["x264", "x265"],
      why: "Lee HEVC (también 10 bits y HDR). El modelo 4K no decodifica AV1 por hardware (el HD sí)." },
    { id: "shield", name: "Nvidia Shield", res: ["1080", "2160"], src: [...ORIG, "remux"], codec: ["x264", "x265"],
      why: "Reproduce prácticamente todo, incluidos Remux 4K con HDR, pero no tiene AV1 por hardware." },
    { id: "kodi", name: "Kodi en PC o mini PC", res: ["1080", "2160"], src: [...ORIG, "remux"], codec: ["x264", "x265", "av1"],
      why: "Kodi lee todos los códecs. AV1 va fluido si la gráfica del PC lo decodifica por hardware (las de los últimos años, sí; las antiguas, no)." },
    { id: "mobile", name: "Móvil o tablet", res: ["720", "1080"], src: ["webdl", "webrip"], codec: ["x264", "x265"],
      why: "En pantalla pequeña sobra con 720p o 1080p, y los archivos ocupan menos." },
    { id: "nohw", name: "NAS sin conversión por hardware", res: ["720", "1080"], src: ORIG, codec: ["x264"],
      why: "Si tu Plex no puede convertir por hardware (sin Plex Pass, sin acceso a la gráfica o NAS ARM), H.264 es lo que menos le cuesta si alguna vez hay que convertir." },
    { id: "space", name: "Ahorrar espacio", res: ["720", "1080"], src: ["webdl", "webrip"], codec: ["x265"],
      why: "HEVC ocupa casi la mitad que H.264 con calidad parecida." },
    { id: "balanced", name: "Equilibrado", res: ["1080"], src: ["webdl"], codec: ["x264", "x265"],
      why: "1080p directo de la plataforma (WEB-DL), sin recompresiones: buena calidad y tamaño razonable." },
    { id: "max", name: "Máxima calidad", res: ["2160"], src: ["remux", "bdrip", "webdl"], codec: ["x265"],
      why: "4K de la mejor fuente. Asegúrate de que tu reproductor lo lee directamente: el NAS no suele poder convertir Remux 4K." },
  ];
  (async () => {
    const box = $("qpref");
    if (!box) return;
    const inputs = [...box.querySelectorAll("input[data-q]")];
    const sel = $("qprefPreset"), why = $("qprefWhy");
    sel.append(new Option("Ninguno", "none"), new Option("Personalizado", "custom"));
    for (const p of QPRESETS) sel.append(new Option(p.name, p.id));
    const read = () => {
      const pref = { res: [], src: [], codec: [] };
      for (const i of inputs) if (i.checked) pref[i.dataset.q].push(i.value);
      return pref;
    };
    const same = (a = [], b = []) => a.length === b.length && a.every((x) => b.includes(x));
    const fits = (p, pref) => p && same(p.res, pref.res) && same(p.src, pref.src) && same(p.codec, pref.codec);
    // Varios presets coinciden (Smart TV, Fire TV, Chromecast…): se recuerda cuál elegiste
    let chosen = null;
    const syncPreset = () => {
      const pref = read();
      const empty = !pref.res.length && !pref.src.length && !pref.codec.length;
      const hit = fits(QPRESETS.find((p) => p.id === chosen), pref) ? QPRESETS.find((p) => p.id === chosen) : null;
      sel.value = empty ? "none" : hit ? hit.id : "custom";
      sel.querySelector('option[value="custom"]').hidden = sel.value !== "custom";
      why.textContent = hit ? hit.why : empty ? "Elige un preset o marca las casillas." : "Combinación a tu medida.";
    };
    const show = (pref) => { for (const i of inputs) i.checked = !!pref?.[i.dataset.q]?.includes(i.value); syncPreset(); };
    const save = () => { syncPreset(); return api.storage.local.set({ qualityPref: read(), qualityPreset: sel.value }); };
    const { qualityPref, qualityPreset } = await api.storage.local.get(["qualityPref", "qualityPreset"]);
    // sin preset guardado (versiones anteriores): el primero que encaje
    chosen = qualityPreset || QPRESETS.find((p) => qualityPref && fits(p, qualityPref))?.id || null;
    show(qualityPref);
    inputs.forEach((i) => i.addEventListener("change", save));
    sel.addEventListener("change", () => {
      if (sel.value === "custom") return;
      chosen = sel.value;
      show(QPRESETS.find((p) => p.id === sel.value) || null);
      save();
    });
    $("qprefClear").addEventListener("click", () => { chosen = null; show(null); save(); });
  })();

  // Bibliotecas por defecto para lo que aún no está en tu servidor multimedia
  async function loadLibraries() {
    const selS = $("nasLibShow"), selM = $("nasLibMovie"), noteEl = $("nasLibNote");
    if (!selS) return;
    const { nasLibShow = "", nasLibMovie = "" } = await api.storage.local.get(["nasLibShow", "nasLibMovie"]);
    let r;
    try { r = await api.runtime.sendMessage({ action: "ds-libraries" }); } catch (e) { r = { ok: false, error: e.message }; }
    const fill = (sel, libs, cur) => {
      sel.textContent = "";
      const first = new Option(libs.length ? "La primera de la lista" : "—", "");
      sel.append(first);
      for (const l of libs) sel.append(new Option(`${l.name} · ${l.path}`, l.path));
      if (cur && !libs.some((l) => l.path === cur)) sel.append(new Option(`${cur} (guardada)`, cur));
      sel.value = cur;
      sel.disabled = !libs.length && !cur;
    };
    fill(selS, r?.show || [], nasLibShow);
    fill(selM, r?.movie || [], nasLibMovie);
    noteEl.textContent = !r?.ok ? (r?.error || "No se pudieron leer las bibliotecas")
      : r.problem || (!r.show.length && !r.movie.length ? "Conecta Plex, Jellyfin, Emby o Kodi y el NAS para elegir las bibliotecas." : "");
    noteEl.classList.toggle("err", !r?.ok);
  }
  for (const [id, key] of [["nasLibShow", "nasLibShow"], ["nasLibMovie", "nasLibMovie"]]) {
    $(id)?.addEventListener("change", (e) => api.storage.local.set({ [key]: e.target.value }));
  }
  loadLibraries();

  // Equivalencias de rutas entre Plex / Jellyfin y el NAS
  (async () => {
    const box = $("pathMap"), auto = $("pathMapAuto");
    if (!box) return;
    const show = async () => {
      const { pathMap = "", pathMapAuto = [] } = await api.storage.local.get(["pathMap", "pathMapAuto"]);
      if (document.activeElement !== box) box.value = pathMap;
      auto.textContent = "";
      if (!pathMapAuto.length) return;
      auto.append("Descubiertas por UIspa: " + pathMapAuto.map((m) => `${m.from} = ${m.to || "(raíz)"}`).join(" · ") + " ");
      const b = document.createElement("button");
      b.type = "button"; b.className = "ghost"; b.textContent = "Olvidar";
      b.addEventListener("click", () => api.storage.local.remove("pathMapAuto"));
      auto.append(b);
    };
    box.addEventListener("change", () => api.storage.local.set({ pathMap: box.value.trim() }));
    api.storage.onChanged.addListener((ch, area) => { if (area === "local" && (ch.pathMap || ch.pathMapAuto)) show(); });
    show();
  })();

  // Número de carpetas recientes en el recuadro del NAS
  (async () => {
    const box = $("dsRecentMax");
    if (!box) return;
    const { dsRecentMax } = await api.storage.local.get("dsRecentMax");
    if (Number.isInteger(dsRecentMax)) box.value = dsRecentMax;
    box.addEventListener("change", async () => {
      const n = Math.max(0, Math.min(20, parseInt(box.value, 10) || 0));
      box.value = n;
      await api.storage.local.set({ dsRecentMax: n });
    });
  })();
  api.storage.onChanged.addListener((ch, area) => { if (area === "local" && ch.nasSeries) renderNasSeries(); });

  $("emuleBtns").addEventListener("change", async (e) => {
    if (e.target.checked) await api.storage.local.remove("emuleOff");
    else await api.storage.local.set({ emuleOff: true });
    $("localStatus").textContent = "Guardado. Recarga las pestañas de Hispashare para verlo.";
  });
  api.storage.local.get("emuleOff").then((s) => { $("emuleBtns").checked = !s.emuleOff; });
  $("favCheck").addEventListener("change", async (e) => {
    if (e.target.checked) await api.storage.local.remove("favCheckOff");
    else await api.storage.local.set({ favCheckOff: true });
  });
  $("favExport").addEventListener("click", async () => {
    const list = await all();
    const blob = new Blob([JSON.stringify({ uispa: "favoritos", version: 1, items: list }, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "uispa-favoritos.json";
    document.body.append(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    favSay(`Exportados ${list.length} favoritos.`, "ok");
  });
  $("favImport").addEventListener("click", () => $("favFile").click());
  $("favFile").addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      const items = (Array.isArray(data) ? data : data.items || []).filter((f) => f && /^\d+$/.test(String(f.id)) && f.title && /^\/?\?view=title&id=\d+/.test(String(f.url || "").replace(/^\/(index\.php)?/, "/")));
      if (!items.length) { favSay("El archivo no tiene favoritos de UIspa.", "err"); return; }
      const clean = items.map((f) => ({
        id: String(f.id), url: String(f.url), title: String(f.title).slice(0, 200), year: String(f.year || "").slice(0, 4),
        poster: /^https?:\/\//.test(f.poster || "") ? String(f.poster).slice(0, 500) : "",
        type: ["movie", "series", "doc", "music"].includes(f.type) ? f.type : "movie",
        added: Number(f.added) || Date.now(), seen: "", sig: "", checked: 0, news: null
      }));
      await area.set(Object.fromEntries(clean.map((f) => [PREFIX + f.id, f])));
      favSay(`Importados ${clean.length} favoritos.`, "ok");
      render();
    } catch (err) {
      favSay("No se pudo leer el archivo: " + err.message, "err");
    }
  });
  $("favClear").addEventListener("click", async () => {
    const list = await all();
    if (!list.length) return;
    if (!confirm(`¿Borrar tus ${list.length} favoritos?`)) return;
    await area.remove(list.map((f) => PREFIX + f.id));
    favSay("Favoritos borrados.");
    render();
  });
  // Cambiar dónde se guardan: se mueven los favoritos de un sitio al otro
  if (!api.storage.sync) {
    document.querySelector("input[name=favArea][value=sync]").disabled = true;
    document.querySelector("input[name=favArea][value=local]").checked = true;
  }
  document.querySelectorAll("input[name=favArea]").forEach((r) => r.addEventListener("change", async () => {
    const to = r.value;
    const { favArea } = await api.storage.local.get("favArea");
    const from = favArea === "local" ? "local" : "sync";
    if (to === from) return;
    try {
      const items = await readFavs(areaOf(from));
      if (items.length) {
        await areaOf(to).set(Object.fromEntries(items));
        await areaOf(from).remove(items.map(([k]) => k));
      }
      await api.storage.local.set({ favArea: to });
      favSay(items.length
        ? `${items.length} favoritos movidos ${to === "sync" ? "a tu cuenta del navegador" : "a este navegador"}.`
        : `Los favoritos se guardarán ${to === "sync" ? "en tu cuenta del navegador" : "solo en este navegador"}.`, "ok");
      render();
    } catch (e) {
      favSay("No se pudieron mover los favoritos: " + e.message, "err");
      document.querySelector(`input[name=favArea][value=${from}]`).checked = true;
    }
  }));
  api.storage.local.get(["favCheckOff", "favArea"]).then((s) => {
    $("favCheck").checked = !s.favCheckOff;
    const v = s.favArea === "local" || !api.storage.sync ? "local" : "sync";
    document.querySelector(`input[name=favArea][value=${v}]`).checked = true;
  });
  api.storage.onChanged.addListener((changes) => { if (Object.keys(changes).some((k) => k.startsWith(PREFIX))) render(); });
  render();
}

// ------------------------------------------------------------ ¿Qué veo esta noche? y tráileres
{
  const li = (kids, muted) => {
    const x = document.createElement("li");
    if (muted) x.className = "muted";
    x.append(...kids);
    return x;
  };
  const btn = (label, title, fn) => {
    const b = document.createElement("button");
    b.type = "button"; b.className = "ghost fav-x"; b.textContent = label; b.title = title;
    b.addEventListener("click", fn);
    return b;
  };
  const link = (x) => {
    const a = document.createElement("a");
    a.href = new URL(x.href || "", "https://www.hispashare.org/").href;
    a.target = "_blank"; a.rel = "noopener";
    a.textContent = x.title + (x.year ? ` (${x.year})` : "");
    return a;
  };
  async function render() {
    const { discoverLater: later = [], discoverNope: nope = {}, discoverPrefs: prefs = {} } = await api.storage.local.get(["discoverLater", "discoverNope", "discoverPrefs"]);
    $("discoverAlways").value = prefs.always || "";
    const ul = $("laterList");
    ul.textContent = "";
    if (!later.length) ul.append(li(["Todavía no has guardado ninguna."], true));
    for (const x of later) ul.append(li([link(x), btn("Quitar", "Quitar de «Para luego»", async () => {
      const { discoverLater: l = [] } = await api.storage.local.get("discoverLater");
      await api.storage.local.set({ discoverLater: l.filter((y) => y.id !== x.id) });
      render();
    })]));
    const nl = $("nopeList");
    nl.textContent = "";
    const list = Object.entries(nope).sort((a, b) => (b[1].t || 0) - (a[1].t || 0));
    if (!list.length) nl.append(li(["No has descartado ninguna."], true));
    for (const [id, x] of list) nl.append(li([link({ ...x, href: x.href || "/?view=title&id=" + id }), btn("Recuperar", "Que vuelva a salir en «¿Qué veo esta noche?»", async () => {
      const { discoverNope: n = {} } = await api.storage.local.get("discoverNope");
      delete n[id];
      await api.storage.local.set({ discoverNope: n });
      render();
    })]));
    $("nopeClear").disabled = !list.length;
  }
  $("discoverAlways").addEventListener("change", async (e) => {
    const { discoverPrefs: p = {} } = await api.storage.local.get("discoverPrefs");
    await api.storage.local.set({ discoverPrefs: { ...p, always: e.target.value } });
  });
  $("nopeClear").addEventListener("click", async () => {
    if (!confirm("¿Recuperar todas las películas descartadas?")) return;
    await api.storage.local.set({ discoverNope: {} });
    render();
  });
  api.storage.onChanged.addListener((ch, area) => {
    if (area === "local" && (ch.discoverLater || ch.discoverNope || ch.discoverPrefs)) render();
  });
  render();

  // TMDB
  const say = (msg, cls = "") => { const st = $("tmdbStatus"); st.className = cls; st.textContent = msg; };
  api.storage.local.get("tmdbKey").then(({ tmdbKey }) => {
    $("tmdbKey").value = tmdbKey || "";
    if (tmdbKey) say("TMDB configurado.", "ok");
  });
  $("tmdbSave").addEventListener("click", async () => {
    const key = $("tmdbKey").value.trim();
    if (!key) { say("Pega primero tu clave de TMDB.", "err"); return; }
    let granted = false;
    try { granted = await api.permissions.request({ origins: ["https://api.themoviedb.org/*"] }); } catch (_) {}
    if (!granted) { say("Sin el permiso para acceder a api.themoviedb.org no se puede usar TMDB.", "err"); return; }
    say("Probando…");
    const r = await api.runtime.sendMessage({ action: "tmdb-test", key }).catch((e) => ({ ok: false, error: e.message }));
    if (!r?.ok) { say("No funciona: " + (r?.error || "error desconocido"), "err"); return; }
    await api.storage.local.set({ tmdbKey: key });
    api.runtime.sendMessage({ action: "tmdb-reset" }).catch(() => {});
    say("¡Funciona! Guardado. Recarga las fichas de Hispashare que tengas abiertas.", "ok");
  });
  $("tmdbRemove").addEventListener("click", async () => {
    await api.storage.local.remove("tmdbKey");
    $("tmdbKey").value = "";
    api.runtime.sendMessage({ action: "tmdb-reset" }).catch(() => {});
    try { await api.permissions.remove({ origins: ["https://api.themoviedb.org/*"] }); } catch (_) {}
    say("Clave quitada.");
  });
}

// ------------------------------------------------------------ Seerr
{
  const say = (msg, cls = "") => { const st = $("seerrStatus"); st.className = cls; st.textContent = msg; };
  api.storage.local.get(["seerrUrl", "seerrKey"]).then((s) => {
    $("seerrUrl").value = s.seerrUrl || "";
    $("seerrKey").value = s.seerrKey || "";
    if (s.seerrUrl && s.seerrKey) say("Seerr configurado.", "ok");
  });
  $("seerrSave").addEventListener("click", async () => {
    let url = $("seerrUrl").value.trim();
    const key = $("seerrKey").value.trim();
    if (!/^https?:\/\//i.test(url) && url) url = "http://" + url;
    try { const u = new URL(url); u.pathname = u.pathname.replace(/\/(api\/v1\/?)?$/i, ""); url = u.href.replace(/\/+$/, ""); } catch (_) { url = ""; }
    if (!url) { say("Escribe la dirección de tu Seerr, por ejemplo http://192.168.1.50:5055", "err"); return; }
    if (!key) { say("Pega la clave de API de Seerr (Ajustes → General).", "err"); return; }
    $("seerrUrl").value = url;
    let granted = false;
    try { granted = await api.permissions.request({ origins: [hostPattern(url)] }); } catch (_) {}
    if (!granted) { say("Sin el permiso para acceder a esa dirección no se puede usar Seerr.", "err"); return; }
    say("Probando…");
    const r = await api.runtime.sendMessage({ action: "seerr-test", url, key }).catch((e) => ({ ok: false, error: e.message }));
    if (!r?.ok) { say("No funciona: " + (r?.error || "error desconocido"), "err"); return; }
    const { seerrUrl: prevUrl } = await api.storage.local.get("seerrUrl");
    await api.storage.local.set({ seerrUrl: url, seerrKey: key });
    // con otro Seerr, lo encontrado y lo enviado del anterior ya no vale
    await api.storage.local.remove(prevUrl && prevUrl !== url ? ["seerrList", "seerrFound", "seerrSent"] : ["seerrList"]);
    api.runtime.sendMessage({ action: "seerr-reset" }).catch(() => {});
    const n = r.pending;
    say(`¡Funciona! Conectado${r.user ? " como " + r.user : ""}${r.version ? " (Seerr " + r.version + ")" : ""}.` +
      (n != null ? ` ${n === 0 ? "No hay peticiones pendientes." : n === 1 ? "Hay 1 petición sin disponer." : `Hay ${n} peticiones sin disponer.`}` : "") +
      " Las verás en «🙋 Peticiones», en la barra de arriba de Hispashare.", "ok");
  });
  $("seerrRemove").addEventListener("click", async () => {
    const { seerrUrl } = await api.storage.local.get("seerrUrl");
    await api.storage.local.remove(["seerrUrl", "seerrKey", "seerrList", "seerrFound", "seerrSent"]);
    $("seerrUrl").value = ""; $("seerrKey").value = "";
    api.runtime.sendMessage({ action: "seerr-reset" }).catch(() => {});
    await releaseHost(seerrUrl);
    say("Seerr desconectado.");
  });
}

// ------------------------------------------------------------ Token de Hispashare (API)
{
  const say = (msg, cls = "") => { const st = $("hsStatus"); st.className = cls; st.textContent = msg; };
  api.storage.local.get("hsToken").then(({ hsToken }) => {
    $("hsToken").value = hsToken || "";
    if (hsToken) say("Token guardado.", "ok");
  });
  // Frecuencia de la búsqueda en segundo plano (minutos; 0 = nunca)
  api.storage.local.get(["scanEvery", "reqBadgeOff", "hsQuota"]).then(({ scanEvery, reqBadgeOff, hsQuota }) => {
    $("scanEvery").value = String(scanEvery != null ? scanEvery : reqBadgeOff ? 0 : 60);
    showQuota(hsQuota);
  });
  $("scanEvery").addEventListener("change", async () => {
    await api.storage.local.set({ scanEvery: Number($("scanEvery").value) });
    await api.storage.local.remove("reqBadgeOff");
  });
  function showQuota(q) {
    const line = $("hsQuotaLine");
    if (!q || q.remaining == null || Date.now() - q.at > 3600e3) { line.hidden = true; return; }
    line.hidden = false;
    line.textContent = `Cupo de la API: te quedaban ${q.remaining}${q.limit ? ` de ${q.limit}` : ""} consultas en esta hora (${new Date(q.at).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })}).`;
  }
  api.storage.onChanged.addListener((ch, area) => { if (area === "local" && ch.hsQuota) showQuota(ch.hsQuota.newValue); });
  $("hsSave").addEventListener("click", async () => {
    const token = $("hsToken").value.trim();
    if (!token) { say("Pega primero tu token (hispashare.org/token).", "err"); return; }
    // api.hispashare.org ya está entre los permisos de la extensión (todo hispashare.org)
    say("Probando…");
    const r = await api.runtime.sendMessage({ action: "hs-test", token }).catch((e) => ({ ok: false, error: e.message }));
    if (!r?.ok) { say("No funciona: " + (r?.error || "error desconocido"), "err"); return; }
    await api.storage.local.set({ hsToken: token });
    api.runtime.sendMessage({ action: "hs-reset" }).catch(() => {});
    say("¡Funciona! Token guardado. Abre «🙋 Peticiones» en Hispashare.", "ok");
  });
  $("hsRemove").addEventListener("click", async () => {
    await api.storage.local.remove("hsToken");
    $("hsToken").value = "";
    api.runtime.sendMessage({ action: "hs-reset" }).catch(() => {});
    say("Token quitado.");
  });
}

// ------------------------------------------------------------ OMDb
{
  const say = (msg, cls = "") => { const st = $("omdbStatus"); st.className = cls; st.textContent = msg; };
  api.storage.local.get("omdbKey").then(({ omdbKey }) => {
    $("omdbKey").value = omdbKey || "";
    if (omdbKey) say("OMDb configurado.", "ok");
  });
  $("omdbSave").addEventListener("click", async () => {
    const key = $("omdbKey").value.trim();
    if (!key) { say("Pega primero tu clave de OMDb.", "err"); return; }
    let granted = false;
    try { granted = await api.permissions.request({ origins: ["https://www.omdbapi.com/*"] }); } catch (_) {}
    if (!granted) { say("Sin el permiso para acceder a omdbapi.com no se puede usar OMDb.", "err"); return; }
    say("Probando…");
    const r = await api.runtime.sendMessage({ action: "omdb-test", key }).catch((e) => ({ ok: false, error: e.message }));
    if (!r?.ok) { say("No funciona: " + (r?.error || "error desconocido"), "err"); return; }
    await api.storage.local.set({ omdbKey: key });
    say("¡Funciona! Guardado. Recarga las fichas de Hispashare que tengas abiertas.", "ok");
  });
  $("omdbRemove").addEventListener("click", async () => {
    await api.storage.local.remove(["omdbKey", "omdbCache"]);
    $("omdbKey").value = "";
    try { await api.permissions.remove({ origins: ["https://www.omdbapi.com/*"] }); } catch (_) {}
    say("Clave quitada.");
  });
}

// ------------------------------------------------------------ copia de seguridad
// Archivo JSON con todo lo de storage.local (y storage.sync, donde pueden ir los
// favoritos), menos las cachés. Las contraseñas y claves solo si se marca la
// casilla, y entonces cifradas con una contraseña (AES-GCM, clave derivada con
// PBKDF2): sin ella, la copia sirve igual pero sin las claves.
{
  const SECRETS = ["plexToken", "jfKey", "embyKey", "kodiPass", "seerrKey", "hsToken", "dsPass", "amPass", "tmdbKey", "omdbKey"];
  // cachés y estado de paso (se rehacen solos): no van en la copia y, al
  // importar, se quedan los de este navegador
  const SKIP = (k) => /Cache$/.test(k) || ["dsWatch", "seerrList", "seerrFound"].includes(k);
  const say = (msg, cls = "") => { const st = $("bkStatus"); st.className = cls; st.textContent = msg; };
  const version = api.runtime.getManifest().version;

  // ---- cifrado
  const ITER = 310000;
  const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
  const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  async function keyFrom(pass, salt) {
    const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pass), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations: ITER }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  }
  async function seal(obj, pass) {
    const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await keyFrom(pass, salt), new TextEncoder().encode(JSON.stringify(obj)));
    return { v: 1, kdf: "PBKDF2-SHA256", iter: ITER, cipher: "AES-GCM", salt: b64(salt), iv: b64(iv), data: b64(data) };
  }
  async function open(box, pass) {
    const key = await keyFrom(pass, unb64(box.salt));
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(box.iv) }, key, unb64(box.data));
    return JSON.parse(new TextDecoder().decode(plain));
  }

  const passRow = $("bkPassRow");
  $("bkSecrets").addEventListener("change", () => { passRow.hidden = !$("bkSecrets").checked; if (!passRow.hidden) $("bkPass").focus(); });

  $("bkExport").addEventListener("click", async () => {
    const withSecrets = $("bkSecrets").checked;
    const pass = $("bkPass").value;
    if (withSecrets && pass.length < 8) { say("Para incluir las claves, escribe una contraseña de al menos 8 caracteres: con ella se cifran.", "err"); $("bkPass").focus(); return; }
    const local = await api.storage.local.get(null);
    let sync = {};
    try { if (api.storage.sync) sync = await api.storage.sync.get(null); } catch (_) {}
    const secrets = {};
    for (const k of Object.keys(local)) {
      if (SECRETS.includes(k)) { if (withSecrets) secrets[k] = local[k]; delete local[k]; }
      else if (SKIP(k)) delete local[k];
    }
    const data = { app: "UIspa", version, exported: new Date().toISOString(), secrets: withSecrets, local, sync };
    if (withSecrets) {
      say("Cifrando…");
      try { data.secretsEnc = await seal(secrets, pass); } catch (e) { say("No se han podido cifrar las claves: " + e.message, "err"); return; }
    }
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `uispa-config-${new Date().toISOString().slice(0, 10)}${withSecrets ? "-con-claves" : ""}.json`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    $("bkPass").value = "";
    const favs = Object.keys(local).concat(Object.keys(sync)).filter((k) => k.startsWith("fav:")).length;
    say(`Exportado${withSecrets ? " con las contraseñas y claves cifradas (guarda bien la contraseña)" : " sin contraseñas ni claves"} (${favs === 1 ? "1 favorito" : favs + " favoritos"}).`, "ok");
  });

  $("bkImport").addEventListener("click", () => $("bkFile").click());
  let pending = [], locked = null;
  $("bkFile").addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    let data;
    try { data = JSON.parse(await file.text()); } catch (_) { say("Ese archivo no es una copia de UIspa (no se puede leer).", "err"); return; }
    if (data?.app !== "UIspa" || typeof data.local !== "object") { say("Ese archivo no es una copia de UIspa.", "err"); return; }
    const when = data.exported ? new Date(data.exported).toLocaleString("es-ES", { dateStyle: "medium", timeStyle: "short" }) : "fecha desconocida";
    if (!confirm(`¿Sustituir toda la configuración de UIspa de este navegador por la de la copia (${when}, UIspa ${data.version || "?"})?\n\nSe cambian los ajustes, los favoritos y las listas por los del archivo.`)) return;
    if (data.secretsEnc) {
      // las claves van cifradas: se pide la contraseña (o se importa sin ellas)
      locked = data;
      $("bkUnlockBox").hidden = false;
      $("bkUnlockPass").value = "";
      $("bkUnlockPass").focus();
      say("Esta copia lleva las contraseñas y claves cifradas: escribe la contraseña con la que la exportaste.");
      return;
    }
    // copias antiguas: las claves sin cifrar dentro de «local»
    const secrets = {};
    if (data.secrets) for (const k of SECRETS) if (k in data.local) secrets[k] = data.local[k];
    await doImport(data, data.secrets ? secrets : null);
  });
  async function unlock() {
    if (!locked) return;
    let secrets;
    try { secrets = await open(locked.secretsEnc, $("bkUnlockPass").value); }
    catch (_) { say("Esa contraseña no es la de la copia.", "err"); $("bkUnlockPass").select(); return; }
    $("bkUnlockBox").hidden = true;
    const data = locked; locked = null;
    await doImport(data, secrets);
  }
  $("bkUnlock").addEventListener("click", unlock);
  $("bkUnlockPass").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); unlock(); } });
  $("bkNoKeys").addEventListener("click", async () => {
    if (!locked) return;
    $("bkUnlockBox").hidden = true;
    const data = locked; locked = null;
    await doImport(data, null);
  });

  // secrets: las claves de la copia, o null para quedarse con las de este navegador
  async function doImport(data, secrets) {
    try {
      const now = await api.storage.local.get(null);
      const keep = {};
      for (const k of Object.keys(now)) if (SKIP(k)) keep[k] = now[k];
      if (!secrets) for (const k of SECRETS) if (now[k] != null) keep[k] = now[k];
      const local = { ...data.local };
      for (const k of Object.keys(local)) if (SKIP(k) || SECRETS.includes(k)) delete local[k];
      if (secrets) for (const k of SECRETS) if (secrets[k] != null) local[k] = secrets[k];
      await api.storage.local.clear();
      await api.storage.local.set({ ...local, ...keep });
      if (api.storage.sync) {
        try { await api.storage.sync.clear(); if (data.sync && Object.keys(data.sync).length) await api.storage.sync.set(data.sync); }
        catch (_) { /* sin sincronización: los favoritos van en local */ }
      }
      // que el segundo plano olvide las sesiones y cachés de la configuración anterior
      for (const action of ["tmdb-reset", "media-reset", "ds-reset", "am-reset", "seerr-reset", "hs-reset"]) {
        api.runtime.sendMessage({ action }).catch(() => {});
      }
    } catch (err) { say("No se ha podido importar: " + err.message, "err"); return; }

    // permisos de las direcciones de la copia (hay que darlos con un clic)
    const s = await api.storage.local.get(null);
    const origins = new Set();
    for (const k of ["plexUrl", "jfUrl", "embyUrl", "kodiUrl", "seerrUrl", "dsUrl", "amUrl"]) if (s[k]) { try { origins.add(hostPattern(s[k])); } catch (_) {} }
    if (s.tmdbKey) origins.add("https://api.themoviedb.org/*");
    if (s.omdbKey) origins.add("https://www.omdbapi.com/*");
    pending = [];
    for (const o of origins) { try { if (!(await api.permissions.contains({ origins: [o] }))) pending.push(o); } catch (_) { pending.push(o); } }
    const note = secrets ? "" : " Las contraseñas y claves no venían en el archivo (o no se han descifrado): se han quedado las que ya tenías.";
    if (pending.length) {
      say(`Copia importada.${note} Falta darle permiso a UIspa para conectar con ${pending.map((o) => o.replace(/^\w+:\/\/|\/\*$/g, "")).join(", ")}.`, "ok");
      $("bkPermsBox").hidden = false;
    } else {
      say(`Copia importada.${note} Recargando los ajustes…`, "ok");
      setTimeout(() => location.reload(), 1500);
    }
  }
  $("bkPerms").addEventListener("click", async () => {
    let ok = false;
    try { ok = await api.permissions.request({ origins: pending }); } catch (_) {}
    if (!ok) { say("Sin esos permisos, UIspa no podrá conectar con tus servidores. Puedes darlos luego en cada pestaña.", "err"); return; }
    $("bkPermsBox").hidden = true;
    say("Permisos dados. Recargando los ajustes…", "ok");
    setTimeout(() => location.reload(), 1200);
  });
}
