// Web de Hispashare falsa: portada y fichas con su misma estructura (datos inventados)
const crypto = require('crypto');
const H = (s) => crypto.createHash('md5').update(s).digest('hex').toUpperCase();
// como la web real: menús de géneros, populares, búsqueda avanzada y usuario (inventado)
const POPULAR = ['En nombre de otro', 'Tulsa King (Temporada 3)', 'El único carterista (2025)', 'Marshals: Una historia de Yellowstone (Temporada 1)',
  'Dexter: Resurrección (Temporada 1)', 'Percy Jackson y los dioses del Olimpo (Temporada 2)', 'Tiempo de victoria (Temporadas 1 y 2)', 'Un mal día',
  'Quasimodo, el alma de París', 'Sticks: Cracks del golf (Temporada 1)', 'FBI (Temporadas 1 a 7)', 'La que se avecina (Temp. 1 a 17)', 'Marusía. Viento del norte',
  'Numb3rs (Serie completa)', 'La II Guerra Mundial en color (Miniserie)', 'El quinto elemento', 'Los asesinatos de Midsomer (Temporada 24)', 'Bárbaros (1,2ª Temporada)',
  'Matar a un oso (2025)', 'Momo', 'Scorpion', 'Shelter: El protector', 'Ha-chan, Shake Your Booty! (Temporada 1)', 'Cómo robar un banco', 'Las pistolas del diablo'];
const MENU = (id, name) => `<div id="EXP_${id}"><span>${name}</span><ul><li><a href="/?genre=${id}1">Acción</a></li><li><a href="/?genre=${id}2">Drama</a></li></ul></div>`;
const shell = (c) => `<!doctype html><html><head><meta charset="utf-8"><title>HispaShare</title></head><body>
<div class="EXPAND">${MENU(1, 'Películas')}${MENU(2, 'Series')}${MENU(3, 'Documentales')}${MENU(4, 'Música')}</div>
<div class="CONTAINER"><div class="LEFT"><div class="BLOCK_CONTAINER"><div class="TITLE">Menú</div><div class="CONTENT"><a href="/">Inicio</a></div></div>
<div class="BLOCK_CONTAINER"><div class="TITLE">Usuario</div><div class="CONTENT"><img src="/img/avatar.png"><form name="form_login"><span class="SEPC">usuario_de_prueba</span></form></div></div>
<div class="BLOCK_CONTAINER"><div class="TITLE">Lo más popular</div><div class="CONTENT">${POPULAR.map((t, i) => `\n<b>·</b> <a href="?view=title&amp;id=${1000 + i}" title="${t} (${2500 - i * 37})">${t.length > 17 ? t.slice(0, 16) + '...' : t}</a><br>`).join('')}</div></div>
<div id="BLOCK_SEARCH3"><form><input name="q"></form></div></div><div class="CENTER">${c}</div></div></body></html>`;
const CAT = [
  { id: 901, type: 'Películas', title: 'Matrix', year: 1999 },
  { id: 900, type: 'Series', title: 'Breaking Bad (Temporada 1)', year: 2008 },
  { id: 902, type: 'Series', title: 'Breaking Bad (Temporada 2)', year: 2009 },
];
const list = (items) => `<div class="WIN1_CONTAINER"><table>${items.map((d) => `<tr><td class="L1"><a href="/?view=title&id=${d.id}"><img src="/img/${d.id}.jpg"></a></td>
<td class="R1"><h1><a href="/?view=title&id=${d.id}">${d.title} <small>(Director Falso, ${d.year})</small></a></h1><div class="STARS_CONTAINER">Puntuación 7,5</div>
<p class="INFO"><strong>Género:</strong> ${d.type} &gt; <a href="/?genre=1">Drama</a></p><p class="INFO"><strong>Calidad:</strong> WEB-DL 1080p</p><p class="INFO"><strong>Última publicación:</strong> ayer</p><p class="TEXT">Sinopsis.</p></td></tr>`).join('')}</table></div>`;
const FILES = {};
const fileRow = (gid, i, n, name, size) => { const m = '0'.repeat(i) + '1' + '0'.repeat(n - i - 1); return `<tr><td><input type="checkbox" id="elink_${gid}_${i}"></td><td><a href="javascript:Download(${gid},'${m}')">${name}</a></td><td class="SIZE">${size}</td></tr>`; };
const vers = (gid, title, files) => { FILES[gid] = files.map((f) => f[0]); return `<tr><td colspan="2"><h2>${title}</h2><table class="T3"><tr><td><strong>Ripper:</strong> FalsoRip</td></tr></table><table class="T2">${files.map(([f, s], i) => fileRow(gid, i, files.length, f, s)).join('')}</table></td></tr>`; };
const page = (h1, year, imdb, genre, orig, versions) => shell(`<div class="WIN1_CONTAINER"><table><tr><td class="L2"><img src="/img/x.jpg"><a href="https://www.imdb.com/title/${imdb}/">IMDb</a></td><td class="R2"><h1>${h1} <small>(${year})</small></h1><div id="STARS_CONTAINER"><div class="SEP"><small>Puntuación media</small> 7,8</div></div><p class="INFO"><strong>Título original:</strong> ${orig}</p><p class="INFO"><strong>Género:</strong> ${genre}</p><p class="TEXT">Resumen falso.</p></td></tr></table></div><div class="WIN1_CONTAINER"><table><tr><th>eLinks</th></tr><tr><td><table class="T1"><tbody>${versions.join('')}</tbody></table></td></tr></table></div>`);
const PAGES = {
  900: () => page('Breaking Bad (Temporada 1)', 2008, 'tt0903747', 'Series &gt; <a href="/?genre=1">Drama</a>', 'Breaking Bad', [
    vers(700, 'WEB-DL 1080p: mkv (x264-AAC)', [['Breaking Bad 1x01.mkv', '33,81 KB'], ['Breaking Bad 1x02.mkv', '512,0 MB'], ['Breaking Bad 1x03.mkv', '498,1 MB']])]),
  901: () => page('Matrix', 1999, 'tt0133093', 'Películas &gt; <a href="/?genre=3">Ciencia ficción</a>', 'The Matrix', [
    vers(710, 'BDRip 1080p: mkv (x265-AC3)', [['Matrix.1999.1080p.x265.mkv', '21,72 KB']])]),
  902: () => page('Breaking Bad (Temporada 2)', 2009, 'tt0903747', 'Series &gt; Drama', 'Breaking Bad', [vers(760, 'WEB-DL 1080p: mkv (x264-AAC)', [['Breaking Bad 2x01.mkv', '500 MB']])]),
  903: () => page('Breaking Bad (Temporada 1)', 2008, 'tt0903747', 'Series &gt; Drama', 'Breaking Bad', [vers(780, 'HDTV 720p: avi (XviD-MP3)', [['Breaking Bad 1x01-02.avi', '700 MB'], ['Breaking Bad 1x02-03.avi', '700 MB'], ['Breaking.Bad.S01E03.avi', '350 MB']])]),
};
// imagen de 1×1 para carátulas y carteles
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
exports.png = PNG;
exports.handle = (route) => {
  const u = new URL(route.request().url());
  if (/\.(js|png|gif|jpg)$/.test(u.pathname)) return route.fulfill({ contentType: 'image/png', body: PNG });
  if (u.pathname.startsWith('/ajax/download.php')) {
    const gid = u.searchParams.get('id'), mask = u.searchParams.get('code') || '';
    const links = (FILES[gid] || []).filter((_, i) => mask[i] === '1').map((f) => `ed2k://|file|${f}|1000000|${H(gid + f)}|/`).join('\n');
    return route.fulfill({ contentType: 'text/html; charset=utf-8', body: `<textarea id="ELINKSLIST">${links}</textarea>` });
  }
  const id = u.searchParams.get('view') === 'title' ? Number(u.searchParams.get('id')) : null;
  route.fulfill({ contentType: 'text/html; charset=utf-8', body: id ? (PAGES[id] ? PAGES[id]() : shell('nada')) : shell(list(CAT)) });
};
