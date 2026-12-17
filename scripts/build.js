#!/usr/bin/env node
// UIspa · genera chrome/, firefox/ y safari/ a partir de src/.
// Todo el código está en src/; cada navegador recibe una copia con su manifiesto:
//   · Chrome:  Manifest V3, service worker (sw.js) y documento offscreen para el portapapeles.
//   · Firefox: Manifest V3 con el segundo plano como scripts, id y actualizaciones propias.
//   · Safari:  Manifest V3, service worker (sw.js).
// La versión y todo lo común están en src/manifest.json.
// Uso:  node scripts/build.js          genera las tres carpetas
//       node scripts/build.js --check  solo comprueba que estén al día (sale con error si no)
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'src');

// Segundo plano, en orden (background.js, el último)
const BG = ['plex-bg.js', 'jellyfin-bg.js', 'kodi-bg.js', 'media-bg.js', 'synology-bg.js', 'amule-bg.js', 'tmdb-bg.js', 'omdb-bg.js',
  'seerr-bg.js', 'hispashare-bg.js', 'setup-bg.js', 'core.js', 'envios-bg.js', 'busqueda-bg.js', 'background.js'];
const ONLY = { 'offscreen.html': ['chrome'], 'offscreen.js': ['chrome'], 'offscreen-bg.js': ['chrome'] };   // archivos de un solo navegador
const BG_EXTRA = { chrome: ['offscreen-bg.js'] };   // segundo plano de un solo navegador (antes de background.js)
const bgFor = (b) => [...BG.slice(0, -1), ...(BG_EXTRA[b] || []), BG[BG.length - 1]];
const pick = (o, keys) => Object.fromEntries(keys.map((k) => [k, o[k]]));

function manifestFor(browser, base) {
  const m = structuredClone(base);
  if (browser === 'chrome') {
    m.minimum_chrome_version = '116';
    m.icons = pick(base.icons, ['16', '32', '48', '128']);
    m.permissions = [...base.permissions, 'offscreen'].sort();
    m.background = { service_worker: 'sw.js' };
  }
  // Firefox (y Safari) añaden en Manifest V3 «upgrade-insecure-requests», que convierte
  // en https las peticiones http: al NAS, Plex, Kodi o Seerr de casa fallarían. Se usa
  // la misma política que Chrome por defecto, sin esa directiva.
  if (browser !== 'chrome') m.content_security_policy = { extension_pages: "script-src 'self'; object-src 'self'" };
  if (browser === 'firefox') {
    m.icons = pick(base.icons, ['48', '96']);
    m.background = { scripts: bgFor('firefox') };
    m.browser_specific_settings = {
      gecko: {
        id: 'uispa@uispa', strict_min_version: '140.0',
        data_collection_permissions: { required: ['none'] },
        update_url: 'https://raw.githubusercontent.com/ahhhv/UIspa/main/updates.json'
      },
      gecko_android: { strict_min_version: '142.0' }
    };
  }
  if (browser === 'safari') {
    m.icons = pick(base.icons, ['16', '32', '48', '128']);
    m.background = { service_worker: 'sw.js' };
    m.browser_specific_settings = { safari: { strict_min_version: '16.4' } };
  }
  return m;
}

function build(out) {
  const base = JSON.parse(fs.readFileSync(path.join(SRC, 'manifest.json'), 'utf8'));
  for (const f of BG) if (!fs.existsSync(path.join(SRC, f))) throw new Error(`Falta src/${f}`);
  for (const browser of ['chrome', 'firefox', 'safari']) {
    const dir = path.join(out, browser);
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
    for (const name of fs.readdirSync(SRC)) {
      if (name === 'manifest.json' || name.startsWith('.')) continue;
      if (ONLY[name] && !ONLY[name].includes(browser)) continue;
      fs.cpSync(path.join(SRC, name), path.join(dir, name), { recursive: true });
    }
    const m = manifestFor(browser, base);
    // solo los iconos que usa cada uno
    const used = new Set(Object.values(m.icons).concat(Object.values(m.action?.default_icon || {})).map((p) => path.basename(p)));
    for (const s of ['16', '32']) used.add(`xmas${s}.png`);   // icono navideño de la barra (background.js)
    for (const icon of fs.readdirSync(path.join(dir, 'icons'))) if (!used.has(icon)) fs.rmSync(path.join(dir, 'icons', icon));
    fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(m, null, 2) + '\n');
    if (m.background.service_worker) {
      const list = bgFor(browser).map((f) => JSON.stringify(f)).join(', ');
      fs.writeFileSync(path.join(dir, 'sw.js'), `// Generado por scripts/build.js: carga el segundo plano de UIspa (código en src/).\nimportScripts(${list});\n`);
    }
  }
  return base.version;
}

function listFiles(dir, rel = '') {
  return fs.readdirSync(path.join(dir, rel), { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? listFiles(dir, path.join(rel, e.name)) : [path.join(rel, e.name)]).filter((f) => !path.basename(f).startsWith('.')).sort();
}

if (process.argv.includes('--check')) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'uispa-build-'));
  build(tmp);
  const bad = [];
  for (const b of ['chrome', 'firefox', 'safari']) {
    const want = listFiles(path.join(tmp, b)), have = fs.existsSync(path.join(ROOT, b)) ? listFiles(path.join(ROOT, b)) : [];
    for (const f of new Set([...want, ...have])) {
      const a = path.join(tmp, b, f), h = path.join(ROOT, b, f);
      if (!fs.existsSync(h)) bad.push(`Falta ${b}/${f}`);
      else if (!fs.existsSync(a)) bad.push(`Sobra ${b}/${f}`);
      else if (!fs.readFileSync(a).equals(fs.readFileSync(h))) bad.push(`Distinto ${b}/${f}`);
    }
  }
  fs.rmSync(tmp, { recursive: true, force: true });
  if (bad.length) { console.log(bad.join('\n') + '\n→ ejecuta «node scripts/build.js»'); process.exit(1); }
  console.log('chrome/, firefox/ y safari/ están al día con src/');
} else {
  const v = build(ROOT);
  console.log(`Generadas chrome/, firefox/ y safari/ (versión ${v}) a partir de src/`);
}
