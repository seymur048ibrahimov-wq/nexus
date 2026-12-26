'use strict';
// Video lenti: açıq videolar, bəyənmə, şikayət. Şəxsi videolar burada deyil, şifrəli seyfdə saxlanır.
const fs = require('node:fs');
const path = require('node:path');
const { checkFile, hasLink } = require('./public/safe');

const MAX_VIDEO = 10 * 1024 * 1024;
const PER_USER = 60 * 1024 * 1024;
const FLAGS_TO_HIDE = 3;

module.exports = function feed({ db, data, send, readJson, readBody, limited, admin, freeDisk }) {
  const dir = path.join(data, 'videos');
  fs.mkdirSync(dir, { recursive: true });
  db.exec(`
  CREATE TABLE IF NOT EXISTS videos(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, size INTEGER, type TEXT, caption TEXT,
    created INTEGER, hidden INTEGER DEFAULT 0);
  CREATE TABLE IF NOT EXISTS likes(video_id INTEGER, user_id INTEGER, UNIQUE(video_id, user_id));
  CREATE TABLE IF NOT EXISTS vflags(video_id INTEGER, user_id INTEGER, UNIQUE(video_id, user_id));
  `);
  const file = (id) => path.join(dir, String(Number(id)));
  const banned = (id) => !!db.prepare('SELECT 1 FROM banned WHERE user_id=?').get(id);
  const blocked = (a, b) => !!db.prepare('SELECT 1 FROM blocks WHERE (user_id=? AND blocked_id=?) OR (user_id=? AND blocked_id=?)').get(a, b, b, a);
  function remove(id) {
    fs.rmSync(file(id), { force: true });
    for (const t of ['likes', 'vflags']) db.prepare(`DELETE FROM ${t} WHERE video_id=?`).run(id);
    db.prepare('DELETE FROM videos WHERE id=?').run(id);
  }

  function stream(req, res, row) {
    const buf = fs.readFileSync(file(row.id));
    const headers = { 'Content-Type': row.type, 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, max-age=600' };
    // iPhone videonu yalnız hissə-hissə istəyir
    const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    if (!m || (!m[1] && !m[2])) { res.writeHead(200, { ...headers, 'Content-Length': buf.length }); return res.end(buf); }
    const start = m[1] ? Number(m[1]) : Math.max(0, buf.length - Number(m[2]));
    const end = m[1] && m[2] ? Math.min(Number(m[2]), buf.length - 1) : buf.length - 1;
    if (start >= buf.length || start > end) { res.writeHead(416, { 'Content-Range': `bytes */${buf.length}` }); return res.end(); }
    res.writeHead(206, { ...headers, 'Content-Range': `bytes ${start}-${end}/${buf.length}`, 'Content-Length': end - start + 1 });
    res.end(buf.subarray(start, end + 1));
  }

  async function handle(req, res, url, parts, user) {
    const [, what, arg] = parts;
    const m = req.method, isAdmin = admin(user);
    if (!what && m === 'GET') {
      const rows = db.prepare(`SELECT v.id, v.user_id, v.caption, v.created, v.hidden,
        (SELECT COUNT(*) FROM likes l WHERE l.video_id=v.id) AS likes,
        EXISTS(SELECT 1 FROM likes l WHERE l.video_id=v.id AND l.user_id=?) AS liked,
        (SELECT COUNT(*) FROM vflags f WHERE f.video_id=v.id) AS flags
        FROM videos v ${isAdmin ? '' : 'WHERE v.hidden=0'} ORDER BY ${isAdmin ? 'v.hidden DESC, flags DESC,' : ''} v.id DESC LIMIT 100`).all(user.id);
      return send(res, 200, rows.filter((r) => !blocked(user.id, r.user_id)).map(({ flags, ...r }) => {
        const mine = r.user_id === user.id;
        return { ...r, mine, flags: isAdmin ? flags : 0,
          // Kim bəyənib: yalnız videonun sahibi görür
          fans: mine ? db.prepare('SELECT user_id id FROM likes WHERE video_id=? LIMIT 50').all(r.id).map((x) => x.id) : [] };
      }));
    }
    if (!what && m === 'POST') {
      if (banned(user.id)) return send(res, 403, { error: 'Hesabın paylaşım üçün bloklanıb' });
      if (limited('video:' + user.id, 6, 3600 * 1000)) return send(res, 429, { error: 'Saatda 6 video limiti' });
      const caption = String(url.searchParams.get('caption') || '').trim().slice(0, 150);
      if (hasLink(caption)) return send(res, 400, { error: 'Link yazmaq qadağandır' });
      if (url.searchParams.get('adult') !== '1') return send(res, 400, { error: 'Qaydaları təsdiq et' });
      const body = await readBody(req, MAX_VIDEO);
      const mp4 = !checkFile('v.mp4', body);
      const webm = body[0] === 0x1a && body[1] === 0x45 && body[2] === 0xdf && body[3] === 0xa3;
      if (body.length < 100 || (!mp4 && !webm)) return send(res, 400, { error: 'Yalnız MP4, MOV və ya WebM video, 10 MB-a qədər' });
      const used = db.prepare('SELECT COALESCE(SUM(size),0) s FROM videos WHERE user_id=?').get(user.id).s;
      if (used + body.length > PER_USER) return send(res, 413, { error: 'Video limitin dolub (60 MB). Köhnəsini sil.' });
      if (body.length > freeDisk()) return send(res, 507, { error: 'Server yaddaşı doludur' });
      const r = db.prepare('INSERT INTO videos(user_id,size,type,caption,created) VALUES(?,?,?,?,?)')
        .run(user.id, body.length, mp4 ? 'video/mp4' : 'video/webm', caption, Date.now());
      fs.writeFileSync(file(r.lastInsertRowid), body);
      return send(res, 200, { id: Number(r.lastInsertRowid) });
    }
    const row = db.prepare('SELECT * FROM videos WHERE id=?').get(Number(arg) || 0);
    if (!row || (row.hidden && !isAdmin && row.user_id !== user.id) || blocked(user.id, row.user_id))
      return send(res, 404, { error: 'Tapılmadı' });
    if (what === 'video' && m === 'GET') return stream(req, res, row);
    if (what === 'item' && m === 'DELETE') {
      if (row.user_id !== user.id && !isAdmin) return send(res, 403, { error: 'Qadağandır' });
      remove(row.id);
      return send(res, 200, { ok: true });
    }
    if (m !== 'POST') return send(res, 404, { error: 'Tapılmadı' });
    await readJson(req);
    if (what === 'like') {
      const gone = db.prepare('DELETE FROM likes WHERE video_id=? AND user_id=?').run(row.id, user.id);
      if (!gone.changes) db.prepare('INSERT INTO likes VALUES(?,?)').run(row.id, user.id);
    } else if (what === 'flag') {
      db.prepare('INSERT OR IGNORE INTO vflags VALUES(?,?)').run(row.id, user.id);
      if (db.prepare('SELECT COUNT(*) n FROM vflags WHERE video_id=?').get(row.id).n >= FLAGS_TO_HIDE)
        db.prepare('UPDATE videos SET hidden=1 WHERE id=?').run(row.id);
    } else if (what === 'keep' && isAdmin) {
      db.prepare('UPDATE videos SET hidden=0 WHERE id=?').run(row.id);
      db.prepare('DELETE FROM vflags WHERE video_id=?').run(row.id);
    } else if (what === 'ban' && isAdmin && row.user_id !== user.id) {
      db.prepare('INSERT OR IGNORE INTO banned VALUES(?)').run(row.user_id);
      for (const t of ['videos', 'posts', 'comments']) db.prepare(`UPDATE ${t} SET hidden=1 WHERE user_id=?`).run(row.user_id);
    } else return send(res, 404, { error: 'Tapılmadı' });
    return send(res, 200, { ok: true });
  }

  function wipe(userId) {
    for (const { id } of db.prepare('SELECT id FROM videos WHERE user_id=?').all(userId)) remove(id);
    for (const t of ['likes', 'vflags']) db.prepare(`DELETE FROM ${t} WHERE user_id=?`).run(userId);
  }
  return { handle, wipe };
};
