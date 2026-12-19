// Servicios falsos con su propio puerto: Seerr, Download Station, Plex y aMuTorrent
const http = require('http');
const parseForm = (body) => Object.fromEntries(new URLSearchParams(body));
const listen = (handler) => new Promise((ok) => {
  const srv = http.createServer((req, res) => {
    let body = ''; req.on('data', (c) => (body += c));
    req.on('end', () => handler(req, res, body, (code, d) => { res.writeHead(code, { 'content-type': 'application/json', 'access-control-allow-origin': '*' }); res.end(JSON.stringify(d)); }));
  });
  srv.listen(0, '127.0.0.1', () => ok(srv));
});
const url = (srv) => `http://127.0.0.1:${srv.address().port}`;

// ---- Seerr: seis peticiones sin disponer
const SEERR_KEY = 'clave-seerr-de-prueba';
const R = (id, type, tmdbId, by, at, seasons, imdbId) => ({ id, status: 2, type, is4k: false, createdAt: at, requestedBy: { displayName: by }, media: { tmdbId, imdbId, status: 3, seasons: [] }, seasons: (seasons || []).map((n) => ({ seasonNumber: n, status: 2 })) });
const REQS = [
  R(11, 'movie', 603, 'Ana', '2026-12-12T18:00:00Z', null, 'tt0133093'),
  R(12, 'tv', 1396, 'Luis', '2026-12-10T10:00:00Z', [1]),
  R(13, 'tv', 158415, 'Ana', '2026-12-14T21:00:00Z', [3]),
  R(14, 'movie', 999, 'Marta', '2026-12-15T09:00:00Z', null, 'tt9999999'),
  R(15, 'movie', 24128, 'Luis', '2026-11-17T09:00:00Z', null, 'tt0088178'),
  R(16, 'tv', 73223, 'Marta', '2026-11-02T09:00:00Z', [1]),
];
const META = {
  'movie/603': { title: 'Matrix', originalTitle: 'The Matrix', releaseDate: '1999-03-30', posterPath: '/m603.jpg', imdbId: 'tt0133093' },
  'movie/999': { title: 'Una película que no existe', originalTitle: 'A Movie That Does Not Exist', releaseDate: '2026-11-20', posterPath: '/m999.jpg', imdbId: 'tt9999999' },
  'movie/24128': { title: 'Stop Making Sense', originalTitle: 'Stop Making Sense', releaseDate: '1984-04-24', posterPath: '/smk.jpg', imdbId: 'tt0088178' },
  'tv/1396': { name: 'Breaking Bad', originalName: 'Breaking Bad', firstAirDate: '2008-01-20', posterPath: '/t1396.jpg', externalIds: { imdbId: 'tt0903747' }, seasons: [{ seasonNumber: 1, episodeCount: 3, airDate: '2008-01-20' }] },
  'tv/158415': { name: 'Elsbeth', originalName: 'Elsbeth', firstAirDate: '2024-02-29', posterPath: '/t158415.jpg', externalIds: { imdbId: 'tt27004001' }, seasons: [{ seasonNumber: 3, episodeCount: 3, airDate: '2025-10-09' }] },
  'tv/73223': { name: 'Black Clover', originalName: 'Black Clover', firstAirDate: '2017-10-03', posterPath: '/bc.jpg', externalIds: { imdbId: 'tt7441658' }, seasons: [{ seasonNumber: 1, episodeCount: 170, airDate: '2017-10-03' }] },
};
async function seerr() {
  return listen((req, res, _b, j) => {
    const u = new URL(req.url, 'http://x');
    if (u.pathname === '/api/v1/status') return j(200, { version: '3.0.1' });
    if (req.headers['x-api-key'] !== SEERR_KEY) return j(403, { message: 'Forbidden' });
    if (u.pathname === '/api/v1/auth/me') return j(200, { id: 1, displayName: 'Admin' });
    if (u.pathname === '/api/v1/request') { const r = u.searchParams.get('filter') === 'unavailable' ? REQS : []; return j(200, { pageInfo: { results: r.length }, results: r.slice(0, +u.searchParams.get('take') || 20) }); }
    const m = u.pathname.match(/^\/api\/v1\/(movie|tv)\/(\d+)$/);
    if (m && META[`${m[1]}/${m[2]}`]) return j(200, META[`${m[1]}/${m[2]}`]);
    j(404, { message: 'not found' });
  });
}

// ---- Download Station: un enlace con «FALLA» en el nombre entra en «Error» la primera vez
async function ds() {
  const state = { tasks: [], log: [], failed: new Set() }; let n = 0;
  const srv = await listen((req, res, body, j) => {
    const p = parseForm(body); const u = req.url;
    if (u.includes('query.cgi')) return j(200, { success: true, data: { 'SYNO.API.Auth': { path: 'auth.cgi', maxVersion: 6 }, 'SYNO.DownloadStation.Task': { path: 'DownloadStation/task.cgi', maxVersion: 3 }, 'SYNO.DownloadStation.Info': { path: 'DownloadStation/info.cgi', maxVersion: 2 }, 'SYNO.FileStation.List': { path: 'entry.cgi', maxVersion: 2 } } });
    if (u.includes('auth.cgi')) return j(200, { success: true, data: { sid: 'SID' } });
    if (p.api === 'SYNO.DownloadStation.Task') {
      if (p.method === 'create') {
        for (const raw of p.uri.split(',')) {
          const l = raw.replace(/%2C/g, ','); const f = l.split('|'); const hash = (f[4] || '').toUpperCase();
          const fail = l.includes('SIEMPRE') || (l.includes('FALLA') && !state.failed.has(hash)); if (fail) state.failed.add(hash);
          state.tasks.push({ id: 'dbid_' + (++n), type: 'emule', title: decodeURIComponent(f[2]), size: f[3], status: fail ? 'error' : l.includes('HECHO') ? 'finished' : 'downloading', status_extra: fail ? { error_detail: 'unknown' } : null, additional: { detail: { uri: l, destination: p.destination || 'docker/data' }, transfer: { size_downloaded: l.includes('HECHO') ? Number(f[3]) : Math.round(Number(f[3]) * 0.43) } } });
          state.log.push(`crear ${decodeURIComponent(f[2])} → ${fail ? 'error' : 'ok'}`);
        }
        return j(200, { success: true });
      }
      if (p.method === 'list') return j(200, { success: true, data: { total: state.tasks.length, offset: 0, tasks: state.tasks } });
      if (p.method === 'delete') { const i = state.tasks.findIndex((t) => t.id === p.id); if (i >= 0) { state.log.push(`borrar ${state.tasks[i].title}`); state.tasks.splice(i, 1); } return j(200, { success: true, data: [{ id: p.id, error: 0 }] }); }
    }
    if (p.api === 'SYNO.DownloadStation.Info') return j(200, { success: true, data: { default_destination: 'docker/data', emule_enabled: true } });
    if (p.api === 'SYNO.FileStation.List') return j(200, { success: true, data: { shares: [{ name: 'docker', path: '/docker', isdir: true }], files: [{ name: 'data', path: '/docker/data', isdir: true }], total: 1 } });
    j(200, { success: false, error: { code: 103 } });
  });
  srv.state = state;
  return srv;
}

// ---- Plex: Matrix y los capítulos 1 y 2 de Breaking Bad
const PLEX_TOKEN = 'token-plex-de-prueba';
async function plex() {
  const MC = (o) => ({ MediaContainer: o });
  return listen((req, res, _b, j) => {
    const u = new URL(req.url, 'http://x');
    if (req.headers['x-plex-token'] !== PLEX_TOKEN) return j(401, {});
    if (u.pathname === '/') return j(200, MC({ friendlyName: 'Plex de prueba' }));
    if (u.pathname === '/library/sections') return j(200, MC({ Directory: [
      { key: '1', type: 'movie', title: 'Películas', Location: [{ path: '/data/movies' }] },
      { key: '2', type: 'show', title: 'Series', Location: [{ path: '/data/tv' }] }] }));
    if (u.pathname === '/library/sections/1/all') return j(200, MC({ Metadata: [{ ratingKey: '10', title: 'Matrix', originalTitle: 'The Matrix', year: 1999, Guid: [{ id: 'imdb://tt0133093' }], Media: [{ videoResolution: '1080', videoCodec: 'hevc', Part: [{ size: 22241 }] }] }] }));
    if (u.pathname === '/library/sections/2/all') return j(200, MC({ Metadata: [{ ratingKey: '20', title: 'Breaking Bad', year: 2008, Guid: [{ id: 'imdb://tt0903747' }] }] }));
    if (u.pathname === '/library/metadata/20/allLeaves') return j(200, MC({ Metadata: [
      { parentIndex: 1, index: 1, Media: [{ videoResolution: '1080', videoCodec: 'h264', Part: [{ size: 34621 }] }] },
      { parentIndex: 1, index: 2, Media: [{ videoResolution: '720', videoCodec: 'h264', Part: [{ size: 22948 }] }] }] }));
    if (u.pathname === '/library/metadata/20') return j(200, MC({ Metadata: [{ Location: [{ path: '/data/tv/Breaking Bad' }] }] }));
    j(404, {});
  });
}

// ---- aMuTorrent: acepta todo y apunta lo que recibe
async function amutorrent() {
  const got = [];
  const srv = await listen((req, res, body, j) => {
    let b = null; try { b = JSON.parse(body || 'null'); } catch (_) {}
    if (req.url.startsWith('/api/v1/downloads/ed2k')) { got.push(...(b?.links || [])); return j(200, { results: (b?.links || []).map((link) => ({ link, success: true })) }); }
    if (req.url.startsWith('/api/v1/categories')) return j(200, { data: [{ name: 'Default' }] });
    if (req.url.startsWith('/api/v1/data/snapshot')) return j(200, { type: 'batch-update', data: { items: got.map((l) => ({ hash: (l.split('|')[4] || '').toLowerCase(), status: 'active', progress: 20, complete: false })) } });
    j(404, {});
  });
  srv.got = got;
  return srv;
}

module.exports = { seerr, ds, plex, amutorrent, url, SEERR_KEY, PLEX_TOKEN };
