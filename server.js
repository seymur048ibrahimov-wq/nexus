'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { promisify } = require('node:util');
const { DatabaseSync } = require('node:sqlite');

const scrypt = promisify(crypto.scrypt);
const PORT = Number(process.env.PORT || 3000);
const DATA = process.env.DATA_DIR || path.join(__dirname, 'data');
const PROD = process.env.NODE_ENV === 'production';
const PUB = path.join(DATA, 'tip_public.pem');
const MAX_FILE = 10 * 1024 * 1024;        // bir fayl
const QUOTA = 100 * 1024 * 1024;          // bir istifadəçi (Free)
const SESSION_MS = 24 * 3600 * 1000;

fs.mkdirSync(path.join(DATA, 'files'), { recursive: true });
const db = new DatabaseSync(path.join(DATA, 'nexus.db'));
db.exec(`
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, email TEXT UNIQUE, salt BLOB, hash BLOB);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user_id INTEGER, expires INTEGER);
CREATE TABLE IF NOT EXISTS files(id TEXT PRIMARY KEY, user_id INTEGER, size INTEGER, created INTEGER,
  expires INTEGER, max_downloads INTEGER, downloads INTEGER DEFAULT 0, blocked INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS tips(id INTEGER PRIMARY KEY, key BLOB, iv BLOB, body BLOB, created INTEGER);
CREATE TABLE IF NOT EXISTS reports(id INTEGER PRIMARY KEY, file_id TEXT, reason TEXT, created INTEGER);
`);

const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const filePath = (id) => path.join(DATA, 'files', id);

const hits = new Map();
function limited(key, max, ms) {
  const now = Date.now();
  let h = hits.get(key);
  if (!h || h.reset < now) hits.set(key, (h = { n: 0, reset: now + ms }));
  return ++h.n > max;
}

function cleanup() {
  const now = Date.now();
  const dead = db.prepare('SELECT id FROM files WHERE expires < ? OR downloads >= max_downloads').all(now);
  for (const { id } of dead) {
    fs.rmSync(filePath(id), { force: true });
    db.prepare('DELETE FROM files WHERE id=?').run(id);
  }
  db.prepare('DELETE FROM sessions WHERE expires < ?').run(now);
  for (const [k, h] of hits) if (h.reset < now) hits.delete(k);
}
setInterval(cleanup, 10 * 60 * 1000).unref();

function send(res, code, body, headers = {}) {
  const json = !Buffer.isBuffer(body);
  res.writeHead(code, {
    'Content-Type': json ? 'application/json; charset=utf-8' : 'application/octet-stream',
    'Cache-Control': 'no-store', ...headers,
  });
  res.end(json ? JSON.stringify(body) : body);
}

function readBody(req, max) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0, over = false;
    req.on('data', (c) => {
      size += c.length;
      if (size > max) { over = true; chunks.length = 0; }
      else chunks.push(c);
    });
    req.on('end', () => over ? reject(Object.assign(new Error('Fayl çox böyükdür'), { code: 413 }))
      : resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function readJson(req) {
  try {
    const v = JSON.parse((await readBody(req, 4096)).toString() || '{}');
    return v && typeof v === 'object' ? v : {};
  } catch (e) {
    throw Object.assign(new Error('Səhv sorğu'), { code: e.code || 400 });
  }
}

function sessionToken(req) {
  const m = /(?:^|;\s*)sid=([a-f0-9]{64})/.exec(req.headers.cookie || '');
  return m ? m[1] : null;
}
function currentUser(req) {
  const t = sessionToken(req);
  if (!t) return null;
  return db.prepare(`SELECT u.id, u.email FROM sessions s JOIN users u ON u.id=s.user_id
    WHERE s.token=? AND s.expires>?`).get(sha(t), Date.now()) || null;
}
const cookie = (value, age) =>
  `sid=${value}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${age}${PROD ? '; Secure' : ''}`;

function startSession(res, user) {
  const token = crypto.randomBytes(32).toString('hex');
  db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(sha(token), user.id, Date.now() + SESSION_MS);
  send(res, 200, { email: user.email }, { 'Set-Cookie': cookie(token, SESSION_MS / 1000) });
}

async function api(req, res, url) {
  const parts = url.pathname.split('/').slice(2);
  const [route, id] = parts;
  const ip = (process.env.TRUST_PROXY && req.headers['x-forwarded-for']?.split(',').pop().trim())
    || req.socket.remoteAddress;

  // CSRF: başqa sayt bu başlığı icazəsiz göndərə bilmir
  if (req.method !== 'GET' && req.headers['x-nexus'] !== '1') return send(res, 403, { error: 'Qadağandır' });

  if (req.method === 'POST' && (route === 'register' || route === 'login')) {
    if (limited('auth:' + ip, 10, 15 * 60 * 1000)) return send(res, 429, { error: 'Çox cəhd. 15 dəqiqə gözlə.' });
    const body = await readJson(req);
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200 || password.length < 10 || password.length > 200)
      return send(res, 400, { error: 'E-poçt düzgün, parol ən azı 10 simvol olmalıdır' });
    const found = db.prepare('SELECT * FROM users WHERE email=?').get(email);
    if (route === 'register') {
      if (found) return send(res, 409, { error: 'Bu e-poçtla hesab açmaq mümkün olmadı' });
      const salt = crypto.randomBytes(16);
      const hash = await scrypt(password, salt, 64);
      const r = db.prepare('INSERT OR IGNORE INTO users(email,salt,hash) VALUES(?,?,?)').run(email, salt, hash);
      if (!r.changes) return send(res, 409, { error: 'Bu e-poçtla hesab açmaq mümkün olmadı' });
      return startSession(res, { id: Number(r.lastInsertRowid), email });
    }
    const hash = await scrypt(password, found ? found.salt : Buffer.alloc(16), 64);
    if (!found || !crypto.timingSafeEqual(hash, found.hash)) return send(res, 401, { error: 'E-poçt və ya parol səhvdir' });
    return startSession(res, found);
  }

  // Açıq ünvanlar: linki olan hər kəs
  if (req.method === 'POST' && route === 'download' && id) {
    const row = db.prepare(`UPDATE files SET downloads=downloads+1
      WHERE id=? AND blocked=0 AND expires>? AND downloads<max_downloads RETURNING id`).get(id, Date.now());
    if (!row) return send(res, 404, { error: 'Link etibarsızdır və ya vaxtı bitib' });
    return send(res, 200, fs.readFileSync(filePath(row.id)));
  }
  if (req.method === 'POST' && route === 'report' && id) {
    if (limited('report:' + ip, 5, 3600 * 1000)) return send(res, 429, { error: 'Çox şikayət göndərildi' });
    const { reason } = await readJson(req);
    if (!db.prepare('SELECT 1 FROM files WHERE id=?').get(id)) return send(res, 404, { error: 'Tapılmadı' });
    db.prepare('INSERT INTO reports(file_id,reason,created) VALUES(?,?,?)')
      .run(id, String(reason || '').slice(0, 500), Date.now());
    return send(res, 200, { ok: true });
  }

  // Anonim xəbərdarlıq: hesab tələb etmir, IP bazaya yazılmır
  if (route === 'tip' && req.method === 'GET') {
    if (!fs.existsSync(PUB)) return send(res, 503, { error: 'Anonim qəbul hələ aktiv deyil' });
    const key = crypto.createPublicKey(fs.readFileSync(PUB)).export({ type: 'spki', format: 'der' });
    return send(res, 200, { key: key.toString('base64') });
  }
  if (route === 'tip' && req.method === 'POST') {
    if (limited('tip:' + ip, 5, 3600 * 1000)) return send(res, 429, { error: 'Bir az sonra yenə cəhd et' });
    let t;
    try { t = JSON.parse((await readBody(req, 32 * 1024)).toString()); }
    catch (e) { throw Object.assign(new Error('Səhv sorğu'), { code: e.code || 400 }); }
    const bin = (v) => Buffer.from(typeof v === 'string' ? v : '', 'base64');
    const key = bin(t?.key), iv = bin(t?.iv), body = bin(t?.body);
    if (key.length !== 384 || iv.length !== 12 || body.length < 17) return send(res, 400, { error: 'Səhv sorğu' });
    if (db.prepare('SELECT COUNT(*) n FROM tips').get().n >= 1000) return send(res, 503, { error: 'Qutu doludur' });
    db.prepare('INSERT INTO tips(key,iv,body,created) VALUES(?,?,?,?)').run(key, iv, body, Date.now());
    return send(res, 200, { ok: true });
  }

  const user = currentUser(req);
  if (!user) return send(res, 401, { error: 'Daxil ol' });

  if (req.method === 'GET' && route === 'me') return send(res, 200, { email: user.email });
  if (req.method === 'POST' && route === 'logout') {
    db.prepare('DELETE FROM sessions WHERE token=?').run(sha(sessionToken(req)));
    return send(res, 200, { ok: true }, { 'Set-Cookie': cookie('', 0) });
  }
  if (req.method === 'GET' && route === 'files') {
    return send(res, 200, db.prepare(`SELECT id,size,created,expires,downloads,max_downloads,blocked
      FROM files WHERE user_id=? AND expires>? ORDER BY created DESC`).all(user.id, Date.now()));
  }
  if (req.method === 'POST' && route === 'files') {
    const hours = Number(url.searchParams.get('hours'));
    const max = Number(url.searchParams.get('max'));
    if (![1, 24, 168].includes(hours) || !Number.isInteger(max) || max < 1 || max > 100)
      return send(res, 400, { error: 'Müddət və ya yükləmə sayı səhvdir' });
    const data = await readBody(req, MAX_FILE + 4096);
    if (data.length < 29) return send(res, 400, { error: 'Fayl boşdur' });
    // Kvota yoxlaması və yazı arasında await yoxdur, ona görə limiti keçmək olmur
    const used = db.prepare('SELECT COALESCE(SUM(size),0) s FROM files WHERE user_id=?').get(user.id).s;
    if (used + data.length > QUOTA) return send(res, 413, { error: 'Yaddaş limiti dolub (100 MB)' });
    const fid = crypto.randomBytes(16).toString('hex');
    fs.writeFileSync(filePath(fid), data);
    db.prepare('INSERT INTO files(id,user_id,size,created,expires,max_downloads) VALUES(?,?,?,?,?,?)')
      .run(fid, user.id, data.length, Date.now(), Date.now() + hours * 3600 * 1000, max);
    return send(res, 200, { id: fid });
  }
  if (req.method === 'DELETE' && route === 'files' && id) {
    const r = db.prepare('DELETE FROM files WHERE id=? AND user_id=?').run(id, user.id);
    if (!r.changes) return send(res, 404, { error: 'Tapılmadı' });
    fs.rmSync(filePath(id), { force: true });
    return send(res, 200, { ok: true });
  }
  send(res, 404, { error: 'Tapılmadı' });
}

const STATIC = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
  '/sections.js': ['sections.js', 'text/javascript; charset=utf-8'],
  '/style.css': ['style.css', 'text/css; charset=utf-8'],
};

const server = http.createServer(async (req, res) => {
  res.setHeader('Content-Security-Policy', "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  if (PROD) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    const f = STATIC[url.pathname];
    if (!f || req.method !== 'GET') return send(res, 404, { error: 'Tapılmadı' });
    res.writeHead(200, { 'Content-Type': f[1] });
    res.end(fs.readFileSync(path.join(__dirname, 'public', f[0])));
  } catch (e) {
    if (!e.code || typeof e.code !== 'number') console.error(e.message);
    if (!res.headersSent) send(res, typeof e.code === 'number' ? e.code : 500,
      { error: typeof e.code === 'number' ? e.message : 'Server xətası' });
  }
});

cleanup();
server.listen(PORT, () => console.log(`NEXUS: http://localhost:${PORT}`));
