// API oficial de Hispashare falsa (forma de /titles/imdb/{tt}, datos inventados)
const crypto = require('crypto');
const H = (s) => crypto.createHash('md5').update(s).digest('hex').toUpperCase();
const el = (name, size = 1200000000) => `ed2k://|file|${encodeURIComponent(name).replace(/%20/g, ' ')}|${size}|${H(name)}|/`;
const rel = (info, format, video, audio, names, size) => ({ date: '2026-12-01T20:00:00Z', release_info: info, format, codec_video: video, codec_audio: audio, language: ['Spanish'], size: String(size || names.length * 1200000000), elinks: names.map((n) => el(n)) });
const T = (id, imdb_id, title, type, year, releases) => ({ id, imdb_id, title, original_title: title, production_year: year, type, updated_at: '2026-12-01T20:00:00Z', releases });
const DATA = {
  tt0133093: [T(901, 'tt0133093', 'Matrix', 'movie', 1999, [rel('BDRip 1080p', 'mkv', 'H.265', 'AC3', ['Matrix.1999.1080p.mkv'])])],
  tt0903747: [T(900, 'tt0903747', 'Breaking Bad (Temporada 1)', 'series', 2008, [
    rel('WEB-DL 1080p', 'mkv', 'H.264', 'AAC', ['Breaking Bad 1x01 Piloto.mkv', 'Breaking Bad 1x02.mkv', 'Breaking Bad 1x03.mkv', 'Breaking Bad 1x01 Piloto.srt']),
    rel('HDTV 720p', 'avi', 'XviD', 'MP3', ['Breaking.Bad.S01E01.avi', 'Breaking.Bad.S01E02E03.avi'])])],
  tt27004001: [T(910, 'tt27004001', 'Elsbeth (Temporadas 1-2-3)', 'series', 2024, [
    rel('WEB-DL 1080p', 'mkv', 'H.264', 'AAC', ['Elsbeth.1x01.mkv', 'Elsbeth.2x01.mkv', 'Elsbeth.3x01.Uno.mkv', 'Elsbeth.3x02.Dos.mkv', 'Elsbeth.3x03.Tres.mkv'])])],
  tt0088178: [T(930, 'tt0088178', 'Stop Making Sense', 'music', 1984, [rel('BDRip 1080p', 'mkv', 'H.264', 'DTS', ['Talking Heads - Stop Making Sense (1984).mkv'])])],
  // una ficha por temporada con el mismo IMDb, y capítulos sin temporada en el nombre
  tt7441658: [T(941, 'tt7441658', 'Black Clover (Temporada 2)', 'series', 2017, [rel('BDRip 1080p', 'mkv', 'H.265', 'FLAC', Array.from({ length: 8 }, (_, i) => `Black Clover ${String(i + 52).padStart(3, '0')}.mkv`), 8 * 350000000)]),
    T(940, 'tt7441658', 'Black Clover (Temporada 1)', 'series', 2017, [rel('WEB-DL 1080p', 'mkv', 'H.264', 'AAC', Array.from({ length: 12 }, (_, i) => `Black Clover ${String(i + 1).padStart(3, '0')}.mkv`), 12 * 350000000)])],
};
exports.TOKEN = 'token-de-prueba';
exports.calls = [];
exports.DATA = DATA;
exports.quota = { limit: 200, remaining: 190 };
exports.PAGE = 2;   // páginas cortas, para probar que se pasa de página
// «Publica» algo nuevo en un título: lo sube al principio del listado
exports.touch = (imdb, rel) => { for (const t of DATA[imdb]) { t.updated_at = new Date().toISOString(); if (rel) t.releases.push(rel); } };
exports.rel = rel;
exports.handle = (route) => {
  const req = route.request(); const u = new URL(req.url());
  const auth = req.headers().authorization || '';
  exports.calls.push(u.pathname);
  const quota = exports.quota;
  const j = (status, body) => route.fulfill({ status, contentType: 'application/json',
    headers: { 'access-control-allow-origin': '*', 'RateLimit-Limit': String(quota.limit), 'RateLimit-Remaining': String(quota.remaining) }, body: JSON.stringify(body) });
  if (auth !== `Bearer ${exports.TOKEN}`) return j(401, { error: 'Invalid token' });
  const m = u.pathname.match(/^\/titles\/imdb\/(tt\d+)$/);
  if (m) return j(200, { data: DATA[m[1]] || [] });
  if (u.pathname === '/titles') {
    const q = (u.searchParams.get('q') || '').toLowerCase();
    const all = Object.values(DATA).flat().filter((t) => !q || t.title.toLowerCase().includes(q)).sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at));
    const from = Number(u.searchParams.get('cursor') || 0), page = all.slice(from, from + exports.PAGE);
    const more = from + exports.PAGE < all.length;
    return j(200, { data: page.map(({ releases, ...t }) => t), has_more: more, next_cursor: more ? String(from + exports.PAGE) : null });
  }
  j(404, { error: 'Not found' });
};
