'use strict';
// Elanlar, müzakirələr, şərhlər və moderasiya
const { hasLink } = require('./public/safe');
const FLAGS_TO_HIDE = 3;

module.exports = function forum({ db, send, readJson, limited, admin }) {
  db.exec(`
  CREATE TABLE IF NOT EXISTS posts(id INTEGER PRIMARY KEY, user_id INTEGER, item INTEGER, title TEXT, body TEXT,
    created INTEGER, hidden INTEGER DEFAULT 0);
  CREATE TABLE IF NOT EXISTS comments(id INTEGER PRIMARY KEY, post_id INTEGER, user_id INTEGER, body TEXT,
    created INTEGER, hidden INTEGER DEFAULT 0);
  CREATE TABLE IF NOT EXISTS flags(kind TEXT, ref INTEGER, user_id INTEGER, UNIQUE(kind, ref, user_id));
  CREATE INDEX IF NOT EXISTS posts_item ON posts(item, id);
  CREATE INDEX IF NOT EXISTS comments_post ON comments(post_id);
  `);
  db.exec('CREATE TABLE IF NOT EXISTS banned(user_id INTEGER PRIMARY KEY)');
  const tables = { post: 'posts', comment: 'comments' };
  const text = (v, max) => String(v || '').trim().slice(0, max);
  const num = (v) => (/^\d{1,12}$/.test(v) ? Number(v) : 0);
  // E-poçt heç vaxt göstərilmir, yalnız hesab nömrəsi
  const view = (row, user) => {
    const { user_id, ...rest } = row;
    return { ...rest, author: 'İstifadəçi #' + user_id, canDelete: !!user && (user.id === user_id || admin(user)) };
  };

  return async function handle(req, res, url, route, id, user) {
    if (req.method === 'GET' && route === 'posts') {
      const item = num(url.searchParams.get('item'));
      const q = text(url.searchParams.get('q'), 60);
      const rows = db.prepare(`SELECT p.id, p.user_id, p.item, p.title, p.created,
        (SELECT COUNT(*) FROM comments c WHERE c.post_id=p.id AND c.hidden=0) AS replies
        FROM posts p WHERE p.hidden=0 ${item ? 'AND p.item=?' : ''} ${q ? 'AND (instr(p.title,?)>0 OR instr(p.body,?)>0)' : ''}
        ORDER BY p.id DESC LIMIT 50`)
        .all(...(item ? [item] : []), ...(q ? [q, q] : []));
      return send(res, 200, rows.map((r) => view(r, user)));
    }
    if (req.method === 'GET' && route === 'post') {
      const post = db.prepare('SELECT * FROM posts WHERE id=?').get(num(id));
      if (!post || (post.hidden && !(user && admin(user)))) return send(res, 404, { error: 'Tapılmadı' });
      const comments = db.prepare(`SELECT * FROM comments WHERE post_id=? ${user && admin(user) ? '' : 'AND hidden=0'}
        ORDER BY id LIMIT 200`).all(post.id);
      return send(res, 200, { post: view(post, user), comments: comments.map((c) => view(c, user)) });
    }
    if (!['posts', 'post', 'comment', 'flag', 'admin'].includes(route)) return false;
    if (!user) return send(res, 401, { error: 'Bunun üçün daxil ol' });

    if (route === 'admin') {
      if (!admin(user)) return send(res, 403, { error: 'Qadağandır' });
      if (req.method === 'GET') {
        return send(res, 200, db.prepare(`
          SELECT 'post' AS kind, p.id, p.id AS post_id, p.title AS text, p.hidden FROM posts p
            WHERE p.hidden=1 OR EXISTS(SELECT 1 FROM flags f WHERE f.kind='post' AND f.ref=p.id)
          UNION ALL SELECT 'comment', c.id, c.post_id, substr(c.body,1,100), c.hidden FROM comments c
            WHERE c.hidden=1 OR EXISTS(SELECT 1 FROM flags f WHERE f.kind='comment' AND f.ref=c.id)`).all());
      }
      const body = await readJson(req);
      const table = Object.hasOwn(tables, body.kind) && tables[body.kind];
      if (table && body.action === 'ban') {
        const row = db.prepare(`SELECT user_id FROM ${table} WHERE id=?`).get(Number(body.id) || 0);
        if (!row || row.user_id === user.id) return send(res, 400, { error: 'Səhv sorğu' });
        db.prepare('INSERT OR IGNORE INTO banned VALUES(?)').run(row.user_id);
        db.prepare('UPDATE posts SET hidden=1 WHERE user_id=?').run(row.user_id);
        db.prepare('UPDATE comments SET hidden=1 WHERE user_id=?').run(row.user_id);
        return send(res, 200, { ok: true });
      }
      if (!table || body.action !== 'restore') return send(res, 400, { error: 'Səhv sorğu' });
      db.prepare(`UPDATE ${table} SET hidden=0 WHERE id=?`).run(Number(body.id) || 0);
      db.prepare('DELETE FROM flags WHERE kind=? AND ref=?').run(body.kind, Number(body.id) || 0);
      return send(res, 200, { ok: true });
    }

    if (req.method === 'DELETE' && (route === 'post' || route === 'comment')) {
      const table = tables[route];
      const row = db.prepare(`SELECT user_id FROM ${table} WHERE id=?`).get(num(id));
      if (!row || (row.user_id !== user.id && !admin(user))) return send(res, 404, { error: 'Tapılmadı' });
      if (route === 'post') db.prepare('DELETE FROM comments WHERE post_id=?').run(num(id));
      db.prepare(`DELETE FROM ${table} WHERE id=?`).run(num(id));
      db.prepare('DELETE FROM flags WHERE kind=? AND ref=?').run(route, num(id));
      return send(res, 200, { ok: true });
    }
    if (req.method !== 'POST') return send(res, 404, { error: 'Tapılmadı' });
    if (db.prepare('SELECT 1 FROM banned WHERE user_id=?').get(user.id)) return send(res, 403, { error: 'Hesabın paylaşım üçün bloklanıb' });

    if (route === 'flag') {
      const body = await readJson(req);
      const table = Object.hasOwn(tables, body.kind) && tables[body.kind];
      if (!table || !db.prepare(`SELECT 1 FROM ${table} WHERE id=?`).get(num(id))) return send(res, 404, { error: 'Tapılmadı' });
      db.prepare('INSERT OR IGNORE INTO flags VALUES(?,?,?)').run(body.kind, num(id), user.id);
      const n = db.prepare('SELECT COUNT(*) n FROM flags WHERE kind=? AND ref=?').get(body.kind, num(id)).n;
      if (n >= FLAGS_TO_HIDE) db.prepare(`UPDATE ${table} SET hidden=1 WHERE id=?`).run(num(id));
      return send(res, 200, { ok: true });
    }
    if (route === 'posts') {
      if (limited('post:' + user.id, 10, 3600 * 1000)) return send(res, 429, { error: 'Saatda 10 elan limiti' });
      const body = await readJson(req, 32 * 1024);
      const item = Number(body.item), title = text(body.title, 120), msg = text(body.body, 5000);
      if (!Number.isInteger(item) || item < 1 || item > 120 || title.length < 3 || msg.length < 3)
        return send(res, 400, { error: 'Başlıq və mətn ən azı 3 simvol olmalıdır' });
      if (hasLink(title + ' ' + msg)) return send(res, 400, { error: 'Link yerləşdirmək qadağandır' });
      const r = db.prepare('INSERT INTO posts(user_id,item,title,body,created) VALUES(?,?,?,?,?)')
        .run(user.id, item, title, msg, Date.now());
      return send(res, 200, { id: Number(r.lastInsertRowid) });
    }
    if (route === 'comment') {
      if (limited('comment:' + user.id, 60, 3600 * 1000)) return send(res, 429, { error: 'Çox şərh yazdın, bir az gözlə' });
      const msg = text((await readJson(req, 16 * 1024)).body, 2000);
      if (!msg || !db.prepare('SELECT 1 FROM posts WHERE id=? AND hidden=0').get(num(id)))
        return send(res, 400, { error: 'Şərh göndərilmədi' });
      if (hasLink(msg)) return send(res, 400, { error: 'Link yerləşdirmək qadağandır' });
      db.prepare('INSERT INTO comments(post_id,user_id,body,created) VALUES(?,?,?,?)').run(num(id), user.id, msg, Date.now());
      return send(res, 200, { ok: true });
    }
    return send(res, 404, { error: 'Tapılmadı' });
  };
};
