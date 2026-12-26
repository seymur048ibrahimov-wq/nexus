'use strict';
// Şəxsi seyf və uçdan-uca şifrəli mesajlar. Server yalnız şifrəli məlumat görür.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const USER_QUOTA = 50 * 1024 * 1024;
const MAX_ITEM = 10 * 1024 * 1024 + 64;

module.exports = function vault({ db, data, send, readJson, readBody, limited, totalQuota }) {
  const dir = path.join(data, 'vault');
  fs.mkdirSync(dir, { recursive: true });
  db.exec(`
  CREATE TABLE IF NOT EXISTS vkeys(user_id INTEGER PRIMARY KEY, pub TEXT, box TEXT, salt TEXT, iv TEXT);
  CREATE TABLE IF NOT EXISTS vitems(id TEXT PRIMARY KEY, user_id INTEGER, meta TEXT, size INTEGER, created INTEGER);
  CREATE TABLE IF NOT EXISTS msgs(id INTEGER PRIMARY KEY, from_id INTEGER, to_id INTEGER, iv TEXT, body TEXT, created INTEGER);
  CREATE TABLE IF NOT EXISTS blocks(user_id INTEGER, blocked_id INTEGER, UNIQUE(user_id, blocked_id));
  CREATE INDEX IF NOT EXISTS msgs_to ON msgs(to_id);
  CREATE INDEX IF NOT EXISTS msgs_from ON msgs(from_id);
  `);
  const b64 = (v, max) => typeof v === 'string' && v.length > 0 && v.length <= max && /^[A-Za-z0-9+/=_-]+$/.test(v);
  const num = (v) => (/^\d{1,12}$/.test(v) ? Number(v) : 0);
  const file = (id) => path.join(dir, id);
  const no = (res) => send(res, 404, { error: 'Tapılmadı' });

  async function handle(req, res, url, [, what, arg], user) {
    const m = req.method;
    if (what === 'key' && m === 'GET') {
      const k = db.prepare('SELECT pub,box,salt,iv FROM vkeys WHERE user_id=?').get(user.id);
      return send(res, 200, { id: user.id, key: k || null });
    }
    if (what === 'key' && m === 'POST') {
      const k = await readJson(req, 8192);
      if (!b64(k.pub, 200) || !b64(k.box, 2000) || !b64(k.salt, 40) || !b64(k.iv, 30)) return send(res, 400, { error: 'Səhv sorğu' });
      const r = db.prepare('INSERT OR IGNORE INTO vkeys VALUES(?,?,?,?,?)').run(user.id, k.pub, k.box, k.salt, k.iv);
      return r.changes ? send(res, 200, { ok: true }) : send(res, 409, { error: 'Seyf artıq yaradılıb' });
    }
    if (what === 'pub' && m === 'GET') {
      if (limited('pub:' + user.id, 60, 3600 * 1000)) return send(res, 429, { error: 'Bir az gözlə' });
      const k = db.prepare('SELECT pub FROM vkeys WHERE user_id=?').get(num(arg));
      return k ? send(res, 200, k) : send(res, 404, { error: 'Bu nömrəli istifadəçi mesaj qəbul etmir (seyfi yoxdur)' });
    }
    if (what === 'items' && !arg && m === 'GET')
      return send(res, 200, db.prepare('SELECT id,meta,size,created FROM vitems WHERE user_id=? ORDER BY created DESC').all(user.id));
    if (what === 'items' && !arg && m === 'POST') {
      const meta = url.searchParams.get('meta');
      if (!b64(meta, 1500)) return send(res, 400, { error: 'Səhv sorğu' });
      const body = await readBody(req, MAX_ITEM);
      if (body.length < 29) return send(res, 400, { error: 'Fayl boşdur' });
      const used = db.prepare('SELECT COALESCE(SUM(size),0) s, COUNT(*) n FROM vitems WHERE user_id=?').get(user.id);
      if (used.s + body.length > USER_QUOTA || used.n >= 500) return send(res, 413, { error: 'Seyf doludur (50 MB)' });
      if (totalQuota() < body.length) return send(res, 507, { error: 'Server yaddaşı doludur' });
      const id = crypto.randomBytes(16).toString('hex');
      fs.writeFileSync(file(id), body);
      db.prepare('INSERT INTO vitems VALUES(?,?,?,?,?)').run(id, user.id, meta, body.length, Date.now());
      return send(res, 200, { id });
    }
    if (what === 'items' && arg) {
      const row = db.prepare('SELECT id FROM vitems WHERE id=? AND user_id=?').get(arg, user.id);
      if (!row) return no(res);
      if (m === 'GET') return send(res, 200, fs.readFileSync(file(row.id)));
      if (m === 'DELETE') {
        db.prepare('DELETE FROM vitems WHERE id=?').run(row.id);
        fs.rmSync(file(row.id), { force: true });
        return send(res, 200, { ok: true });
      }
    }
    if (what === 'msg' && !arg && m === 'GET')
      return send(res, 200, { id: user.id, msgs: db.prepare(`SELECT m.*, k.pub FROM msgs m
        LEFT JOIN vkeys k ON k.user_id = CASE WHEN m.from_id=? THEN m.to_id ELSE m.from_id END
        WHERE m.from_id=? OR m.to_id=? ORDER BY m.id DESC LIMIT 100`).all(user.id, user.id, user.id) });
    if (what === 'unread' && m === 'GET') {
      const after = num(url.searchParams.get('after') || '');
      return send(res, 200, db.prepare('SELECT COUNT(CASE WHEN id>? THEN 1 END) n, COALESCE(MAX(id),0) last FROM msgs WHERE to_id=?').get(after, user.id));
    }
    if (what === 'block' && !arg && m === 'GET')
      return send(res, 200, db.prepare('SELECT blocked_id AS id FROM blocks WHERE user_id=?').all(user.id));
    if (what === 'block' && arg && (m === 'POST' || m === 'DELETE')) {
      if (!num(arg) || num(arg) === user.id) return send(res, 400, { error: 'Səhv sorğu' });
      db.prepare(m === 'POST' ? 'INSERT OR IGNORE INTO blocks VALUES(?,?)' : 'DELETE FROM blocks WHERE user_id=? AND blocked_id=?').run(user.id, num(arg));
      return send(res, 200, { ok: true });
    }
    if (what === 'msg' && arg && m === 'POST') {
      if (limited('msg:' + user.id, 30, 60 * 1000)) return send(res, 429, { error: 'Çox mesaj göndərdin, bir az gözlə' });
      const to = num(arg), body = await readJson(req, 256 * 1024);
      if (db.prepare('SELECT 1 FROM banned WHERE user_id=?').get(user.id)
        || db.prepare('SELECT 1 FROM blocks WHERE user_id=? AND blocked_id=?').get(to, user.id))
        return send(res, 403, { error: 'Mesaj göndərilmədi' });
      // Səsli mesajlar böyükdür: istifadəçiyə cəmi 8 MB, server limitindən də kənara çıxmır
      const sent = db.prepare('SELECT COALESCE(SUM(LENGTH(body)),0) s FROM msgs WHERE from_id=?').get(user.id).s;
      if (sent + String(body.body || '').length > 8 * 1024 * 1024 || totalQuota() < String(body.body || '').length)
        return send(res, 413, { error: 'Mesaj yaddaşı dolub, köhnələri sil' });
      if (!b64(body.iv, 30) || !b64(body.body, 220000) || to === user.id
        || !db.prepare('SELECT 1 FROM vkeys WHERE user_id=?').get(to)) return send(res, 400, { error: 'Mesaj göndərilmədi' });
      if (db.prepare('SELECT COUNT(*) n FROM msgs WHERE from_id=?').get(user.id).n >= 2000)
        return send(res, 413, { error: 'Mesaj limiti dolub, köhnələri sil' });
      db.prepare('INSERT INTO msgs(from_id,to_id,iv,body,created) VALUES(?,?,?,?,?)').run(user.id, to, body.iv, body.body, Date.now());
      return send(res, 200, { ok: true });
    }
    if (what === 'msg' && arg && m === 'DELETE') {
      const r = db.prepare('DELETE FROM msgs WHERE id=? AND (from_id=? OR to_id=?)').run(num(arg), user.id, user.id);
      return r.changes ? send(res, 200, { ok: true }) : no(res);
    }
    return no(res);
  }

  function wipe(userId) {
    for (const { id } of db.prepare('SELECT id FROM vitems WHERE user_id=?').all(userId)) fs.rmSync(file(id), { force: true });
    db.prepare('DELETE FROM vitems WHERE user_id=?').run(userId);
    db.prepare('DELETE FROM vkeys WHERE user_id=?').run(userId);
    db.prepare('DELETE FROM msgs WHERE from_id=? OR to_id=?').run(userId, userId);
    db.prepare('DELETE FROM blocks WHERE user_id=? OR blocked_id=?').run(userId, userId);
  }
  return { handle, wipe };
};
