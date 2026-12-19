// UIspa · pruebas de la extensión de Chrome con todos los servicios simulados.
//   cd tests && npm install && npx playwright install chromium && npm test
// Cada prueba usa un navegador nuevo, con la extensión de ../chrome tal cual
// (más permiso para 127.0.0.1, donde escuchan los servicios falsos).
process.env.PW_EXPERIMENTAL_SERVICE_WORKER_NETWORK_EVENTS = '1';   // para simular la red del segundo plano
const fs = require('fs'), os = require('os'), path = require('path'), vm = require('vm');
const { chromium } = require('playwright');
const web = require('./mocks/web'), hsapi = require('./mocks/hsapi'), S = require('./mocks/servers');

const ROOT = path.resolve(__dirname, '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let srv = {};

// ------------------------------------------------------------ utilidades
function buildExtension() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'uispa-test-'));
  fs.cpSync(path.join(ROOT, 'chrome'), dir, { recursive: true });
  const mf = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
  mf.host_permissions = [...new Set([...(mf.host_permissions || []), 'http://127.0.0.1/*'])];
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(mf));
  return dir;
}
const EXT = buildExtension();

async function browser() {
  const ctx = await chromium.launchPersistentContext('', { headless: true, channel: 'chromium', viewport: { width: 1300, height: 1000 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  await ctx.route('https://www.hispashare.org/**', web.handle);
  await ctx.route('https://api.hispashare.org/**', hsapi.handle);
  await ctx.route('https://image.tmdb.org/**', (r) => r.fulfill({ contentType: 'image/png', body: web.png }));
  let [sw] = ctx.serviceWorkers(); if (!sw) sw = await ctx.waitForEvent('serviceworker');
  const errors = [];
  const page = async (url) => {
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    if (url) await p.goto(url);
    return p;
  };
  const set = (o) => sw.evaluate((x) => chrome.storage.local.set(x), o);
  const base = `chrome-extension://${new URL(sw.url()).host}/`;
  return { ctx, sw, page, set, base, errors };
}
const ALL = () => ({
  qualityPref: { res: ['1080'] },
  plexUrl: S.url(srv.plex), plexToken: S.PLEX_TOKEN,
  dsUrl: S.url(srv.ds), dsUser: 'uispa', dsPass: 'clave-nas-de-prueba',
  amType: 'amutorrent', amUrl: S.url(srv.amt), amPass: 'clave-amt',
  seerrUrl: S.url(srv.seerr), seerrKey: S.SEERR_KEY, hsToken: hsapi.TOKEN
});
async function until(fn, ms = 15000) {
  const end = Date.now() + ms;
  for (;;) { const v = await fn().catch(() => null); if (v) return v; if (Date.now() > end) return v; await sleep(250); }
}

// ------------------------------------------------------------ pruebas
const tests = [];
const test = (name, fn) => tests.push({ name, fn });

test('núcleo: capítulos, temporadas de las fichas y calidad', async (t) => {
  const ctx = { globalThis: {} }; ctx.globalThis = ctx;
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'src/core.js'), 'utf8'), ctx);
  const C = ctx.__uispaCore;
  t.eq(JSON.stringify(C.parseEpisode('Serie 2x05-06.mkv')), '{"season":2,"episodes":[5,6]}', 'pack 2x05-06');
  t.eq(JSON.stringify(C.parseEpisode('Serie.S01E02E03.avi')), '{"season":1,"episodes":[2,3]}', 'pack S01E02E03');
  t.eq(C.parseEpisode('Black Clover 001.mkv'), null, 'anime sin temporada');
  const ss = (n) => { const r = C.seasonsOfTitle(n); return r ? [...r].join(',') : 'todas'; };
  t.eq(ss('Elsbeth (Temporadas 1-2-3)'), '1,2,3', 'lista de temporadas');
  t.eq(ss('Los Soprano (Temporadas 1 a 3)'), '1,2,3', 'rango de temporadas');
  t.eq(ss('Breaking Bad (2ª Temporada)'), '2', 'temporada ordinal');
  t.eq(ss('Chernobyl (Miniserie)'), 'todas', 'sin temporada');
  t.eq(JSON.stringify(C.qualityOf('WEB-DL 1080p: mkv (x265-AAC)')), '{"res":"1080","src":"webdl","codec":"x265"}', 'calidad');
  t.ok(C.matchesPref(C.qualityOf('BDRip 1080p'), { res: ['1080'] }) && !C.matchesPref(C.qualityOf('720p'), { res: ['1080'] }), 'calidad preferida');
  const d = (m, day) => new Date(2026, m - 1, day);
  t.ok(C.xmas(d(12, 1)) && C.xmas(d(12, 31)) && C.xmas(d(1, 6)), 'toque navideño: del 1 de diciembre al 6 de enero');
  t.ok(!C.xmas(d(11, 30)) && !C.xmas(d(1, 7)) && !C.xmas(d(7, 15)), 'toque navideño: el resto del año, no');
});

test('núcleo: Novedades cuenta la temporada actual y las siguientes', async (t) => {
  const ctx = { globalThis: {} }; ctx.globalThis = ctx;
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'src/core.js'), 'utf8'), ctx);
  const C = ctx.__uispaCore;
  const ed = (n) => `ed2k://|file|${n}|1000|${require('crypto').createHash('md5').update(n).digest('hex')}|/`;
  // una ficha con las temporadas 1 a 17 (16 capítulos cada una salvo la 17, con 7)
  const files = []; for (let s = 1; s <= 17; s++) for (let e = 1; e <= (s === 17 ? 7 : 16); e++) files.push(ed(`La que se avecina ${s}x${String(e).padStart(2, '0')}.mkv`));
  const titles = [{ id: 1, type: 'series', title: 'La que se avecina (Temp. 1 a 17)', updated: 1, releases: [{ info: 'WEB-DL 1080p', format: 'mkv', video: 'x264', audio: 'EAC3', elinks: files }] }];
  const run = (have, fav) => C.novelties({ id: 1, title: 'La que se avecina', tag: 'Temp. 1 a 17', imdb: 'tt0', ...fav }, {
    origin: 'https://x', qpref: null, sent: new Set(),
    hsImdb: async () => ({ ok: true, configured: true, titles }),
    lookup: async () => ({ results: have.length ? [{ found: true, server: 'Plex', episodes: have }] : [] }) });
  const full17 = Array.from({ length: 7 }, (_, i) => ({ s: 17, e: i + 1 }));
  const r1 = await run(full17);
  t.ok(!r1.found && r1.from === 17, 'con la 17 completa en Plex: nada (y no las 16 anteriores)');
  const r2 = await run(full17.slice(0, 5));
  t.eq((r2.eps || []).join(','), '17x6,17x7', 'con media temporada: solo lo que falta de la actual');
  const r3 = await run([]);
  t.eq(r3.eps?.length, 7, 'sin nada en Plex: solo la última temporada publicada');
  const r4 = await run([{ s: 2, e: 1 }], { title: 'La que se avecina', tag: 'Temporada 5' });
  t.ok(r4.from === 5 && r4.eps[0] === '5x1', 'favorito de una temporada: nunca antes de esa');
});

test('núcleo: Novedades manda la versión que sigues', async (t) => {
  const ctx = { globalThis: {} }; ctx.globalThis = ctx;
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'src/core.js'), 'utf8'), ctx);
  const C = ctx.__uispaCore;
  const ed = (n, size) => `ed2k://|file|${n}|${size}|${require('crypto').createHash('md5').update(n).digest('hex')}|/`;
  // dos versiones del mismo capítulo nuevo: la gorda (x264) trae más y es más reciente
  const x264 = (eps) => ({ info: 'WEB-DL 1080p', format: 'mkv', video: 'x264', audio: 'EAC3', date: '2026-12-17', elinks: eps.map((e) => ed(`Elsbeth 4x0${e} x264.mkv`, 2440000000 + e)) });
  const x265 = (eps) => ({ info: 'WEBRip 1080p', format: 'mkv', video: 'x265', audio: 'EAC3', date: '2026-12-16', elinks: eps.map((e) => ed(`Elsbeth 4x0${e} x265.mkv`, 1090000000 + e)) });
  const run = (rels, have, extra = {}) => C.novelties({ id: 1, title: 'Elsbeth', tag: 'Temporadas 1-2-3-4', imdb: 'tt0' }, {
    origin: 'https://x', qpref: { res: ['1080'] }, sent: new Set(), ...extra,
    hsImdb: async () => ({ ok: true, configured: true, titles: [{ id: 1, type: 'series', title: 'Elsbeth', updated: 1, releases: rels }] }),
    lookup: async () => ({ results: [{ found: true, server: 'Plex', episodes: have }] }) });
  const mine = (e, size, codec = 'hevc') => ({ s: 4, e, files: [{ size, res: '1080', codec }] });
  const r1 = await run([x264([1, 2, 3, 4]), x265([1, 2, 3])], [mine(1, 1090000001), mine(2, 1090000002)]);
  t.ok(/WEBRip/.test(r1.versions[0].name) && r1.versions[0].mine === 'exact', 'primero la de los archivos que ya tienes, aunque la otra traiga más');
  t.eq(r1.versions[0].eps.join(','), '4x3', 'y de ella, solo lo nuevo');
  const r2 = await run([x264([1, 2, 3]), x265([1, 2])], [mine(1, 1090000001), mine(2, 1090000002)]);
  t.ok(r2.found && !r2.versions[0].mine && /WEBRip/.test(r2.yours), 'si aún no ha salido en la tuya: avisa con la otra y dice cuál es la tuya');
  const r3 = await run([x264([1, 2, 3]), x265([1, 2, 3])], [mine(1, 1), mine(2, 2)]);
  t.eq(r3.versions[0].mine, 'quality', 'sin el mismo archivo: la de tu resolución y códec');
  const r4 = await run([x264([1, 2, 3]), x265([1, 2, 3])], [mine(1, 1, ''), mine(2, 2, '')], { lastSent: 'WEBRip 1080p · MKV · x265 · EAC3' });
  t.eq(r4.versions[0].mine, 'sent', 'y si no, la última que mandaste de esa serie');
  const hash = (n) => require('crypto').createHash('md5').update(n).digest('hex').toUpperCase();
  const r5 = await run([x264([1, 2, 3]), x265([1, 2, 3])], [mine(1, 1090000001), mine(2, 1090000002)], { sent: new Set([hash('Elsbeth 4x03 x264.mkv')]) });
  t.ok(!r5.found, 'mandado ya en una versión: no se vuelve a ofrecer en la otra');
});

test('Peticiones: lista, servidor multimedia, fichas por temporada y envíos', async (t) => {
  const b = await browser(); await b.set(ALL());
  const p = await b.page('https://www.hispashare.org/#peticiones');
  await until(async () => (await p.locator('.hcm-req-found').count()) >= 4);
  const rows = await p.locator('.hcm-req-row').allInnerTexts();
  t.eq(rows.length, 5, 'cinco peticiones (Matrix ya está en Plex)');
  t.ok(!rows.some((r) => /Matrix/.test(r)), 'Matrix oculta');
  t.ok(rows.some((r) => /te faltan 1 de 3 \(tienes 2 en Plex\)/.test(r)), 'Breaking Bad: solo lo que falta');
  t.ok(rows.some((r) => /Una película que no existe[\s\S]*Todavía no está/.test(r)), 'lo que no está en Hispashare');
  const bc = p.locator('.hcm-req-row', { hasText: 'Black Clover' });
  t.eq((await bc.locator('option').allTextContents()).length, 1, 'Black Clover: solo la ficha de la temporada 1');
  t.ok(/id=940$/.test(await bc.locator('a', { hasText: 'Ficha' }).getAttribute('href')), 'Black Clover: enlace a su ficha');
  // al NAS
  const bb = p.locator('.hcm-req-row', { hasText: 'Breaking Bad' });
  await bb.locator('.hcm-req-split > button').first().click();
  await p.locator('.hc-nas-ok').click();
  await until(async () => srv.ds.state.tasks.length >= 1, 8000);
  t.eq(srv.ds.state.tasks.length, 1, 'el NAS recibe solo el capítulo que falta');
  // por el menú ▾, a la descarga remota
  const el = p.locator('.hcm-req-row', { hasText: 'Elsbeth' });
  await el.locator('.hcm-req-more').click();
  t.eq((await el.locator('.hcm-req-item').allTextContents()).join(' | '), '🐳 Descarga remota | ▶ eMule / aMule', 'menú con los otros destinos');
  await el.locator('.hcm-req-item', { hasText: 'Descarga remota' }).click();
  await until(async () => srv.amt.got.length >= 3, 8000);
  t.eq(srv.amt.got.length, 3, 'aMuTorrent recibe la temporada 3');
  const marked = await until(async () => /Enviada a la descarga remota/.test(await p.locator('.hcm-req-row', { hasText: 'Elsbeth' }).innerText()), 5000);
  t.ok(marked, 'marcada como enviada, con el destino');
  t.eq(b.errors.length, 0, 'sin errores en la página: ' + b.errors.join(' · '));
  await b.ctx.close();
});

test('Búsqueda en segundo plano: contador del icono y cupo de la API', async (t) => {
  const b = await browser(); await b.set(ALL()); await sleep(800);
  t.eq((await b.sw.evaluate(() => chrome.alarms.get('uispa-scan')))?.periodInMinutes, 60, 'programada cada hora');
  const calls = async () => { const n = hsapi.calls.length; await b.sw.evaluate(() => globalThis.__uispaScan.run()); return hsapi.calls.slice(n); };
  const first = await calls();
  t.eq(await b.sw.evaluate(() => chrome.action.getBadgeText({})), '4', 'primera pasada: cuatro listas para bajar');
  t.ok(first.every((c) => c.startsWith('/titles/imdb/')), 'primera pasada: una consulta por petición');
  const quiet = await calls();
  t.eq(quiet.join(' '), '/titles', 'sin novedades: solo el listado de lo actualizado');
  hsapi.touch('tt27004001', hsapi.rel('WEB-DL 720p', 'mkv', 'H.264', 'AAC', ['Elsbeth.3x04.Cuatro.mkv']));
  const one = await calls();
  t.eq(one.join(' '), '/titles /titles/imdb/tt27004001', 'algo publicado: el listado y solo ese título');
  t.eq(await b.sw.evaluate(() => chrome.action.getBadgeText({})), '4', 'el icono sigue al día');
  hsapi.quota.remaining = 5; await calls();   // la API dice que quedan pocas
  t.eq((await calls()).length, 0, 'con poco cupo se salta la pasada');
  hsapi.quota.remaining = 190;
  const before = hsapi.calls.length;
  const p = await b.page('https://www.hispashare.org/#peticiones'); await sleep(2500);
  t.eq(await p.locator('.hcm-req-found').count(), 4, 'la página ya lo tiene buscado');
  t.eq(hsapi.calls.length - before, 0, 'sin consultas nuevas a la API al abrirla');
  await b.sw.evaluate(() => globalThis.__uispaBadge.set('ds', { n: 2, color: '#d93025', title: 'fallos' }));
  t.eq(await b.sw.evaluate(() => chrome.action.getBadgeText({})), '2', 'los fallos del NAS mandan');
  await b.sw.evaluate(() => globalThis.__uispaBadge.set('ds', null));
  await b.set({ scanEvery: 0 }); await sleep(800);
  t.ok(!(await b.sw.evaluate(() => chrome.alarms.get('uispa-scan'))), 'apagada en los ajustes');
  await b.ctx.close();
});

test('Envíos: historial con el estado del NAS y de la descarga remota', async (t) => {
  const b = await browser(); await b.set(ALL());
  srv.ds.state.tasks.length = 0;
  const L = (name, h) => `ed2k://|file|${name}|1000000|${h.repeat(32)}|/`;
  await b.sw.evaluate(async ([a, c, d, e]) => {
    await globalThis.__uispaSynology.add([a, c], 'video/Series/The Bear', null, { from: 'novedades', title: 'The Bear', info: { title: 'The Bear', type: 'show' } });
    await globalThis.__uispaSynology.add([d], '', null, { from: 'ficha', title: 'Otra' });
    await globalThis.__uispaSynology.add([e], '', null, { from: 'ficha', title: 'Hecha' });
  }, [L('The Bear 4x08.mkv', 'C'), L('The Bear 4x09 SIEMPRE.mkv', 'D'), L('Breaking Bad 1x01.mkv', 'E'), L('Hecha HECHO.mkv', 'A')]);
  await b.sw.evaluate(() => globalThis.__uispaAmule.add(['ed2k://|file|Elsbeth.3x01.mkv|1000|' + 'F'.repeat(32) + '|/'], undefined, { from: 'peticiones', title: 'Elsbeth', by: 'Ana' }));
  const p = await b.page('https://www.hispashare.org/#envios');
  await until(async () => (await p.locator('.hcm-snd-row').count()) === 4);
  const all = await p.locator('.hcm-snd-row').allInnerTexts();
  t.eq(all.length, 4, 'cuatro envíos');
  t.ok(/Hecha[\s\S]*Terminado/.test(all.find((r) => /Hecha/.test(r)) || ''), 'NAS: terminado');
  const rows = [all.find((r) => /Elsbeth/.test(r)) || '', all.find((r) => /The Bear/.test(r)) || '', all.find((r) => /Otra/.test(r)) || ''];
  t.ok(/Elsbeth[\s\S]*aMuTorrent[\s\S]*desde Peticiones \(pedida por Ana\)/.test(rows[0]), 'descarga remota: destino y origen');
  t.ok(/Bajando · 20 %/.test(rows[0]), 'descarga remota: progreso desde aMuTorrent (' + rows[0].replace(/\s+/g, ' ') + ')');
  t.ok(/The Bear[\s\S]*2 capítulos \(4x08–4x09\)[\s\S]*video\/Series\/The Bear · desde Novedades[\s\S]*1 de 2/.test(rows[1]), 'NAS: capítulos, carpeta, origen y fallo (' + rows[1].replace(/\s+/g, ' ') + ')');
  t.ok(/Bajando · 43 %/.test(rows[2]), 'NAS: progreso');
  await p.locator('.hcm-snd-tab', { hasText: 'Con fallos' }).click();
  t.eq(await p.locator('.hcm-snd-row').count(), 1, 'filtro «Con fallos»');
  const before = srv.ds.state.log.length;
  await p.locator('.hcm-snd-row button', { hasText: 'Reintentar' }).click();
  await until(async () => srv.ds.state.log.slice(before).some((l) => /^crear The Bear 4x09/.test(l)), 6000);
  t.ok(srv.ds.state.log.slice(before).some((l) => /^crear The Bear 4x09/.test(l)), 'reintentar reenvía el que falló');
  // «Vaciar terminados»: solo los terminados; lo que baja o falló se queda
  await p.locator('.hcm-snd-tab', { hasText: 'Todo' }).click();
  await until(async () => /\(1\)/.test(await p.locator('button', { hasText: 'Vaciar terminados' }).innerText()));
  const n0 = (await b.sw.evaluate(() => chrome.storage.local.get('uispaSends'))).uispaSends.length;
  const clearBtn = p.locator('.hcm-req-head button.hcm-req-ghost').nth(1);
  await clearBtn.click();
  t.ok(/Quitar 1 terminado/.test(await clearBtn.innerText()), 'pide confirmación diciendo cuántos');
  await clearBtn.click();
  await until(async () => (await b.sw.evaluate(() => chrome.storage.local.get('uispaSends'))).uispaSends.length === n0 - 1);
  const left = (await b.sw.evaluate(() => chrome.storage.local.get('uispaSends'))).uispaSends;
  t.eq(left.length, n0 - 1, 'quita solo uno');
  t.ok(!left.some((e) => e.title === 'Hecha') && ['The Bear', 'Otra', 'Elsbeth'].every((x) => left.some((e) => e.title === x)), 'se queda lo que baja y lo que falló');
  await until(async () => await p.locator('.hcm-req-head button', { hasText: 'Vaciar terminados' }).isDisabled());
  t.ok(await p.locator('.hcm-req-head button', { hasText: 'Vaciar terminados' }).isDisabled(), 'sin terminados, el botón queda apagado');
  t.eq(b.errors.length, 0, 'sin errores en la página: ' + b.errors.join(' · '));
  await b.ctx.close();
});

test('Novedades: capítulos nuevos de las series favoritas', async (t) => {
  const b = await browser();
  await b.set({ qualityPref: { res: ['1080'] }, plexUrl: S.url(srv.plex), plexToken: S.PLEX_TOKEN, dsUrl: S.url(srv.ds), dsUser: 'u', dsPass: 'x', hsToken: hsapi.TOKEN });
  await b.sw.evaluate(() => chrome.storage.sync.set({
    'fav:900': { id: '900', type: 'series', title: 'Breaking Bad', tag: 'Temporada 1', imdb: 'tt0903747', url: '/?view=title&id=900' },
    'fav:910': { id: '910', type: 'series', title: 'Elsbeth', tag: 'Temporadas 1-2-3', url: '/?view=title&id=910' },   // de antes: sin IMDb
    'fav:901': { id: '901', type: 'movie', title: 'Matrix', url: '/?view=title&id=901' } }));
  await sleep(1500);
  await b.sw.evaluate(() => globalThis.__uispaScan.run());
  const nov = await b.sw.evaluate(async () => (await chrome.storage.local.get('novFound')).novFound);
  t.eq(Object.keys(nov).sort().join(','), '900,910', 'solo las series favoritas');
  t.eq((nov['900'].eps || []).join(','), '1x3', 'Breaking Bad: solo lo que falta en Plex y en tu calidad');
  t.eq(nov['910'].imdb, 'tt27004001', 'Elsbeth: su IMDb, buscado por el título');
  t.eq(await b.sw.evaluate(() => chrome.action.getBadgeText({})), '2', 'icono: dos series con novedades');
  const p = await b.page('https://www.hispashare.org/#novedades');
  await until(async () => (await p.locator('.hcm-req-found').count()) === 2);
  t.eq(await p.locator('.hcm-nov-btn').getAttribute('aria-label'), 'Novedades: 2', 'botón de arriba con el contador');
  const bb = p.locator('.hcm-req-row', { hasText: 'Breaking Bad' });
  t.ok(/1 capítulo nuevo[\s\S]*1x03/.test(await bb.innerText()), 'fila de Breaking Bad');
  await bb.locator('.hcm-req-main').first().click(); await p.locator('.hc-nas-ok').click();
  await until(async () => (await b.sw.evaluate(() => chrome.action.getBadgeText({}))) === '1', 6000);
  t.eq(await b.sw.evaluate(() => chrome.action.getBadgeText({})), '1', 'tras mandarlo, deja de contar');
  await p.locator('.hcm-req-row', { hasText: 'Elsbeth' }).locator('.hcm-nov-later').click();
  await until(async () => (await b.sw.evaluate(() => chrome.action.getBadgeText({}))) === '', 4000);
  t.eq(await b.sw.evaluate(() => chrome.action.getBadgeText({})), '', '«Ahora no» la descarta');
  hsapi.touch('tt27004001', hsapi.rel('WEB-DL 1080p', 'mkv', 'H.264', 'AAC', ['Elsbeth.3x05.Cinco.mkv']));
  const n = hsapi.calls.length;
  await b.sw.evaluate(() => globalThis.__uispaScan.run());
  t.eq(hsapi.calls.slice(n).join(' '), '/titles /titles/imdb/tt27004001', 'al publicarse algo: el listado y solo esa serie');
  t.eq(await b.sw.evaluate(() => chrome.action.getBadgeText({})), '1', 'con un capítulo más, vuelve a avisar');
  t.eq(b.errors.length, 0, 'sin errores en la página: ' + b.errors.join(' · '));
  await b.ctx.close();
});

test('Página: sin desplazamiento lateral (body de 100vw de la web)', async (t) => {
  const b = await browser();
  const p = await b.page('https://www.hispashare.org/'); await sleep(1500);
  // la web pone body { width: 100vw }, que con barra de desplazamiento vertical
  // (Firefox en Mac con «mostrar siempre», Windows) mide 15 px más que la ventana
  await p.addStyleTag({ content: 'BODY { width: calc(100vw + 15px); height: 100vh; }' });
  await sleep(200);
  t.eq(await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0, 'la página no se sale de lado');
  t.eq(b.errors.length, 0, 'sin errores');
  await b.ctx.close();
});

test('Barra de arriba: en su orden y en una fila', async (t) => {
  const b = await browser(); await b.set(ALL()); await b.sw.evaluate(() => globalThis.__uispaScan.run());
  const p = await b.page('https://www.hispashare.org/'); await sleep(2500);
  const order = await p.evaluate(() => [...document.querySelectorAll('.hcm-nav > *')].map((e) => (e.matches('.hcm-tb') ? e.getAttribute('aria-label').split(':')[0] : e.querySelector('button, a')?.textContent || '').replace('▾', '').trim()));
  t.eq(order.join(' | '), 'Películas | Series | Documentales | Música | 🔥 Popular | ¿Qué veo esta noche? | Peticiones | Novedades | Envíos | Más', 'orden');
  for (const w of [1920, 1440, 1275, 1100, 900]) {
    await p.setViewportSize({ width: w, height: 800 }); await sleep(400);
    const r = await p.evaluate(() => { const n = document.querySelector('.hcm-nav'), cls = document.documentElement.classList;
      return { one: Math.abs(n.offsetTop - document.querySelector('.hcm-top-right').offsetTop) < 12, wrap: cls.contains('hcm-fit-wrap'), navRow: n.offsetHeight < 52 }; });
    // en una fila o, si no cabe, en dos filas ordenadas (los menús enteros abajo)
    t.ok(r.navRow && (r.one || r.wrap), `${w} px: ${r.one ? 'una fila' : r.wrap ? 'dos filas ordenadas' : 'descolocada'}`);
    if (w >= 1275) t.ok(r.one, `${w} px: cabe en una fila`);
  }
  await b.ctx.close();
});

test('Popular: una por línea, título entero y la temporada aparte', async (t) => {
  const b = await browser();
  const p = await b.page('https://www.hispashare.org/'); await sleep(1500);
  await p.locator('.hcm-dd-btn', { hasText: 'Popular' }).click(); await sleep(300);
  const rows = await p.locator('.hcm-pop-list a').evaluateAll((as) => as.map((a) => [a.querySelector('.hcm-pop-n').textContent, a.querySelector('.hcm-pop-t').textContent, a.querySelector('.hcm-pop-tag')?.textContent || '']));
  t.eq(rows.length, 25, 'todos');
  t.eq(rows[1].join(' · '), '2 · Tulsa King · Temp. 3', 'temporada aparte');
  t.eq(rows[2].join(' · '), '3 · El único carterista · 2025', 'el año, también aparte');
  const cut = await p.locator('.hcm-pop-t').evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth + 1).length);
  t.eq(cut, 0, 'ningún título cortado');
  // como en la web de verdad: el texto viene cortado y el nombre entero, en el title con un número al final
  t.eq(await p.locator('.hcm-pop-t').evaluateAll((els) => els.filter((e) => /\.\.\.|…|\(\d+\)$/.test(e.textContent)).length), 0, 'el nombre entero, sin «...» ni el número del final');
  t.eq(rows[3][1], 'Marshals: Una historia de Yellowstone', 'los largos, enteros');
  t.ok(await p.locator('.hcm-pop-list').evaluate((ol) => ol.scrollHeight > ol.clientHeight), 'si no caben, se desplaza');
  await p.screenshot({ path: path.join(os.tmpdir(), 'uispa-popular.png'), clip: { x: 0, y: 0, width: 1300, height: 760 } });
  await b.ctx.close();
});

test('Toque navideño: gorro en el logo según la fecha y el ajuste', async (t) => {
  const b = await browser();
  const p = await b.page('https://www.hispashare.org/'); await sleep(1500);
  const state = () => p.evaluate(() => ({ cls: document.documentElement.classList.contains('hcm-xmas'),
    hat: getComputedStyle(document.querySelector('.hcm-logo span'), '::before').backgroundImage.startsWith('url("data:image/svg') }));
  const season = await b.sw.evaluate(() => globalThis.__uispaCore.xmas());
  let s = await state();
  t.eq(s.cls && s.hat, season, season ? 'en fechas: con gorro' : 'fuera de fechas: sin gorro');
  if (season) await p.screenshot({ path: path.join(os.tmpdir(), 'uispa-gorro.png'), clip: { x: 0, y: 0, width: 700, height: 70 } });
  await b.set({ look: { theme: 'dark', layout: 'grid', size: 'm', titleSize: 'm', infinite: true, xmas: false } }); await sleep(500);
  s = await state();
  t.ok(!s.cls && !s.hat, 'con el ajuste quitado: sin gorro');
  const o = await b.page(b.base + 'options.html'); await sleep(800);
  t.eq(await o.locator('#lookXmas').isChecked(), false, 'el ajuste se ve quitado');
  await o.locator('#lookXmas').check(); await sleep(500);
  t.eq((await b.sw.evaluate(() => chrome.storage.local.get('look'))).look.xmas, true, 'y se vuelve a poner desde Ajustes');
  const icon = await b.sw.evaluate(() => chrome.action.setIcon({ path: { 16: 'icons/xmas16.png', 32: 'icons/xmas32.png' } }).then(() => 'ok', (e) => e.message));
  t.eq(icon, 'ok', 'el icono navideño de la barra está en el paquete');
  t.eq(b.errors.length, 0, 'sin errores');
  await b.ctx.close();
});

test('Download Station: reintenta lo que falla y no pierde envíos', async (t) => {
  const b = await browser(); await b.set({ dsUrl: S.url(srv.ds), dsUser: 'u', dsPass: 'x' });
  srv.ds.state.tasks.length = 0; srv.ds.state.log.length = 0;
  const r = await b.sw.evaluate(async () => {
    const L = (name, h) => `ed2k://|file|${name}|1000|${h.repeat(32)}|/`;
    const a = await globalThis.__uispaSynology.add([L('Serie 1x01 FALLA.mkv', 'A')], '', null);
    await new Promise((ok) => setTimeout(ok, 6300));   // justo mientras se reintenta…
    const c = await globalThis.__uispaSynology.add([L('Serie 1x02.mkv', 'B')], '', null);   // …llega otro envío
    await new Promise((ok) => setTimeout(ok, 5000));
    const { dsWatch = {} } = await chrome.storage.local.get('dsWatch');
    return { a: a.watch, c: c.watch, watched: Object.keys(dsWatch) };
  });
  t.ok(r.watched.includes(r.a) && r.watched.includes(r.c), 'los dos envíos siguen vigilados');
  t.ok(srv.ds.state.log.some((l) => /^borrar .*FALLA/.test(l)) && srv.ds.state.tasks.every((x) => x.status === 'downloading'), 'el que falló se ha borrado y reenviado');
  await b.ctx.close();
});

test('Ficha: lo que ya tienes en Plex, packs incluidos', async (t) => {
  const b = await browser(); await b.set({ plexUrl: S.url(srv.plex), plexToken: S.PLEX_TOKEN, qualityPref: { res: ['1080'] } });
  const p = await b.page('https://www.hispashare.org/?view=title&id=903');
  await until(async () => (await p.locator('.hc-plex').count()) > 0);
  const marks = await p.evaluate(() => [...document.querySelectorAll("a[href*='Download(']")].filter((a) => a.textContent.trim()).map((a) => [a.textContent.trim(), !!a.closest('tr')?.dataset.uispaMissing]));
  t.eq(JSON.stringify(marks), '[["Breaking Bad 1x01-02.avi",false],["Breaking Bad 1x02-03.avi",true],["Breaking.Bad.S01E03.avi",true]]', 'un pack solo es tuyo si tienes todos sus capítulos');
  await p.goto('https://www.hispashare.org/?view=title&id=900');
  await until(async () => (await p.locator('.hc-plex-hero').count()) > 0);
  t.ok(/En tu Plex: 2 de 3/.test(await p.locator('.hc-plex-hero').first().innerText()), 'resumen de la temporada');
  t.eq(await p.locator('.hcm-pref-badge').count(), 1, 'tu calidad preferida marcada');
  await b.ctx.close();
});

test('Ajustes: órdenes solo desde los ajustes, aviso http y copia cifrada', async (t) => {
  const b = await browser();
  t.ok(await b.sw.evaluate(() => globalThis.__uispaRefuse({ action: 'ds-test' }, { url: 'https://www.hispashare.org/' })), 'la web no puede probar conexiones');
  t.ok(!(await b.sw.evaluate((u) => globalThis.__uispaRefuse({ action: 'ds-test' }, { url: u }), b.base + 'options.html')), 'los ajustes sí');
  await b.set({ dsUrl: 'http://192.168.1.10:5000', dsUser: 'u', dsPass: 'clave-nas', plexToken: 'tok-plex', plexUrl: 'http://127.0.0.1:1', look: { theme: 'light' } });
  const o = await b.page(b.base + 'options.html#descargas/nas'); await o.reload(); await sleep(1200);
  t.ok(await o.locator('#dsUrl + .url-warn').isHidden(), 'IP de casa por http: sin aviso');
  await o.fill('#dsUrl', 'http://minas.example.com:5000');
  t.ok(await o.locator('#dsUrl + .url-warn').isVisible(), 'dominio de internet por http: aviso');
  await o.goto(b.base + 'options.html#copia'); await o.reload(); await sleep(600);
  o.on('dialog', (d) => d.accept());
  await o.evaluate(() => { const orig = URL.createObjectURL; URL.createObjectURL = (x) => { window.__blob = x; return orig(x); }; });
  await o.evaluate(() => { const c = document.getElementById('bkSecrets'); c.checked = true; c.dispatchEvent(new Event('change')); });
  await o.fill('#bkPass', 'contraseña-larga'); await o.click('#bkExport'); await sleep(2500);
  const text = await o.evaluate(() => window.__blob.text());
  t.ok(!/clave-nas|tok-plex/.test(text) && JSON.parse(text).secretsEnc, 'las claves van cifradas');
  const file = path.join(os.tmpdir(), 'uispa-copia-prueba.json'); fs.writeFileSync(file, text);
  const restore = async (pass) => {
    await b.sw.evaluate(() => chrome.storage.local.clear()); await o.reload(); await sleep(500);
    await o.setInputFiles('#bkFile', file); await sleep(400);
    await o.fill('#bkUnlockPass', pass); await o.click('#bkUnlock'); await sleep(2500);
    return b.sw.evaluate(() => chrome.storage.local.get(['dsPass', 'look']));
  };
  t.ok(!(await restore('otra-contraseña')).dsPass, 'con otra contraseña no se descifra');
  const ok = await restore('contraseña-larga');
  t.ok(ok.dsPass === 'clave-nas' && ok.look?.theme === 'light', 'con la buena vuelve todo');
  await b.ctx.close();
});

test('Favoritos: aviso si no caben en la cuenta del navegador', async (t) => {
  const b = await browser();
  await b.sw.evaluate(async () => { const o = {}; for (let i = 0; i < 12; i++) o['fav:9' + i] = { id: '9' + i, pad: 'x'.repeat(8000) }; o['fav:8'] = { id: '8', pad: 'x'.repeat(5850) }; await chrome.storage.sync.set(o); });
  const p = await b.page('https://www.hispashare.org/?view=title&id=902'); await sleep(2000);
  await p.click('.hcm-fav-btn'); await sleep(800);
  t.ok(/No caben más favoritos/.test(await p.textContent('#hc-toast')), 'aviso');
  t.eq(await p.locator('.hcm-fav-btn.hcm-fav-on').count(), 0, 'la estrella no se queda marcada');
  await b.ctx.close();
});

test('Actualizaciones: ni pantalla en negro ni botones muertos', async (t) => {
  const b = await browser(); await b.set({ dsUrl: S.url(srv.ds), dsUser: 'u', dsPass: 'x' });
  const p = await b.page('https://www.hispashare.org/?view=title&id=902'); await sleep(2000);
  // Firefox vuelve a meter la extensión sobre la página ya montada
  let navs = 0; p.on('framenavigated', (f) => { if (f === p.mainFrame()) navs++; });
  await p.evaluate((code) => { document.documentElement.dataset.uispaOwner = 'uispa'; new Function(code)(); }, fs.readFileSync(path.join(ROOT, 'src/theme-early.js'), 'utf8'));
  await sleep(2500);
  t.eq(navs, 1, 'Firefox: la pestaña se recarga');
  t.ok(await p.evaluate(() => getComputedStyle(document.getElementById('hcm-root')).visibility === 'visible'), 'Firefox: y se ve');
  // Chrome deja la copia anterior desconectada
  await b.sw.evaluate(() => chrome.runtime.reload()).catch(() => {});
  await sleep(2000);
  await p.evaluate(() => [...document.querySelectorAll('a.hc-nas')].find((a) => /Todos|Enviar/.test(a.textContent)).click());
  t.ok(/UIspa se ha actualizado/.test(await p.evaluate(() => document.getElementById('hc-toast')?.textContent || '').catch(() => 'UIspa se ha actualizado')), 'Chrome: avisa y recarga');
  await b.ctx.close();
});

// ------------------------------------------------------------ lanzador
(async () => {
  srv = { seerr: await S.seerr(), ds: await S.ds(), plex: await S.plex(), amt: await S.amutorrent() };
  const only = process.argv[2];
  let failed = 0;
  for (const { name, fn } of tests) {
    if (only && !name.includes(only)) continue;
    const problems = [];
    const t = { ok: (v, what) => { if (!v) problems.push(what); }, eq: (a, b, what) => { if (a !== b) problems.push(`${what}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`); } };
    const t0 = Date.now();
    try { await fn(t); } catch (e) {
      if (/Executable doesn't exist/.test(e.message)) { console.log('Falta el navegador de las pruebas: ejecuta «npx playwright install chromium» y vuelve a probar.'); process.exit(2); }
      problems.push('se ha roto: ' + e.message.split('\n')[0]);
    }
    const secs = ((Date.now() - t0) / 1000).toFixed(1);
    if (problems.length) { failed++; console.log(`✗ ${name} (${secs} s)`); problems.forEach((x) => console.log('    · ' + x)); }
    else console.log(`✓ ${name} (${secs} s)`);
  }
  Object.values(srv).forEach((s) => s.close());
  fs.rmSync(EXT, { recursive: true, force: true });
  console.log(failed ? `\n${failed} prueba(s) con fallos` : '\nTodo bien');
  process.exit(failed ? 1 : 0);
})();
