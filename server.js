'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { promisify } = require('node:util');
const { DatabaseSync } = require('node:sqlite');
const forum = require('./forum');
const vault = require('./vault');
const world = require('./world');
const feed = require('./feed');

const scrypt = promisify(crypto.scrypt);
const PORT = Number(process.env.PORT || 3000);
const DATA = process.env.DATA_DIR || path.join(__dirname, 'data');
const PROD = process.env.NODE_ENV === 'production';
const PUB = path.join(DATA, 'tip_public.pem');
const MAX_FILE = 10 * 1024 * 1024;        // bir fayl
const QUOTA = 100 * 1024 * 1024;          // bir istifadəçi (Free)
const SESSION_MS = 24 * 3600 * 1000;
const TOTAL_QUOTA = Number(process.env.TOTAL_QUOTA_MB || 400) * 1024 * 1024; // bütün disk
// Admin: bu e-poçtla ƏVVƏLCƏ qeydiyyatdan keç, sonra dəyişəni əlavə et
const ADMIN = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
const SCRYPT = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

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

// Əvvəlki versiyanın bazasına yeni sütunlar
const cols = db.prepare('PRAGMA table_info(users)').all().map((c) => c.name);
if (!cols.includes('kdf')) db.exec('ALTER TABLE users ADD COLUMN kdf INTEGER DEFAULT 1');
for (const [c, t] of [['totp', 'TEXT'], ['totp_pending', 'TEXT'], ['totp_last', 'INTEGER DEFAULT 0'], ['recovery', 'TEXT']])
  if (!cols.includes(c)) db.exec(`ALTER TABLE users ADD COLUMN ${c} ${t}`);

const hashPassword = (password, salt, kdf = 2) => scrypt(password, salt, 64, kdf === 2 ? SCRYPT : {});
async function passwordOk(user, password) {
  const hash = await hashPassword(String(password || '').slice(0, 200), user ? user.salt : Buffer.alloc(16), user?.kdf ?? 2);
  return !!user && crypto.timingSafeEqual(hash, user.hash);
}

// TOTP (RFC 6238): 6 rəqəm, 30 saniyə
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function newSecret() {
  return Array.from(crypto.randomBytes(32), (b) => B32[b & 31]).join('');
}
function totp(secret, counter) {
  const bits = [...secret].map((c) => B32.indexOf(c).toString(2).padStart(5, '0')).join('');
  const key = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)));
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const h = crypto.createHmac('sha1', key).update(msg).digest();
  return String((h.readUInt32BE(h[h.length - 1] & 15) & 0x7fffffff) % 1e6).padStart(6, '0');
}
// Uyğun gələn zaman addımını qaytarır; işlənmiş kod təkrar qəbul olunmur
function matchTotp(secret, code, last) {
  const now = Math.floor(Date.now() / 30000);
  return [now - 1, now, now + 1].find((c) => c > last && totp(secret, c) === code);
}
function secondFactor(user, input) {
  const code = String(input || '').replace(/[\s-]/g, '').toLowerCase();
  const step = matchTotp(user.totp, code, user.totp_last);
  if (step) { db.prepare('UPDATE users SET totp_last=? WHERE id=?').run(step, user.id); return true; }
  const fresh = db.prepare('SELECT recovery FROM users WHERE id=?').get(user.id);
  const list = JSON.parse(fresh.recovery || '[]');
  const i = list.indexOf(sha(code));
  if (i < 0) return false;
  list.splice(i, 1);
  db.prepare('UPDATE users SET recovery=? WHERE id=?').run(JSON.stringify(list), user.id);
  return true;
}

function tipPublicKey() {
  const pem = process.env.TIP_PUBLIC_KEY?.replace(/\\n/g, '\n') || (fs.existsSync(PUB) && fs.readFileSync(PUB));
  return pem ? crypto.createPublicKey(pem) : null;
}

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

async function readJson(req, max = 4096) {
  try {
    const v = JSON.parse((await readBody(req, max)).toString() || '{}');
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

const forumApi = forum({ db, send, readJson, limited, admin: (u) => !!ADMIN && u.email === ADMIN });

const diskUsed = () => db.prepare('SELECT (SELECT COALESCE(SUM(size),0) FROM files) + (SELECT COALESCE(SUM(size),0) FROM vitems) + (SELECT COALESCE(SUM(LENGTH(body)),0) FROM msgs) + (SELECT COALESCE(SUM(size),0) FROM videos) s').get().s;
const vaultApi = vault({ db, data: DATA, send, readJson, readBody, limited, totalQuota: () => TOTAL_QUOTA - diskUsed() });

const worldApi = world({ db, send, readJson, limited });
const feedApi = feed({ db, data: DATA, send, readJson, readBody, limited, admin: (u) => !!ADMIN && u.email === ADMIN,
  freeDisk: () => TOTAL_QUOTA - diskUsed() });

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
      // Yalnız 18+. Doğum ili saxlanmır, amma istifadəçinin öz sözüdür, sənədlə yoxlanmır
      const born = Number(body.born);
      if (!Number.isInteger(born) || born < 1900 || born > new Date().getFullYear() - 18)
        return send(res, 400, { error: 'Qeydiyyat yalnız 18 yaşdan yuxarı üçündür. Doğum ilini yaz.' });
      if (found || (ADMIN && email === ADMIN)) return send(res, 409, { error: 'Bu e-poçtla hesab açmaq mümkün olmadı' });
      const salt = crypto.randomBytes(16);
      const hash = await hashPassword(password, salt);
      const r = db.prepare('INSERT OR IGNORE INTO users(id,email,salt,hash,kdf) VALUES(?,?,?,?,2)').run(crypto.randomInt(100000, 1e12), email, salt, hash);
      if (!r.changes) return send(res, 409, { error: 'Bu e-poçtla hesab açmaq mümkün olmadı' });
      return startSession(res, { id: Number(r.lastInsertRowid), email });
    }
    // Bir hesaba müxtəlif IP-lərdən parol sınamağın qarşısı
    if (limited('mail:' + email, 20, 15 * 60 * 1000)) return send(res, 429, { error: 'Çox cəhd. 15 dəqiqə gözlə.' });
    if (!await passwordOk(found, password)) return send(res, 401, { error: 'E-poçt və ya parol səhvdir' });
    if (found.totp) {
      if (!body.code) return send(res, 401, { error: 'Təsdiq kodunu yaz', mfa: true });
      if (!secondFactor(found, body.code)) return send(res, 401, { error: 'Kod səhvdir', mfa: true });
    }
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
    const pub = tipPublicKey();
    if (!pub) return send(res, 503, { error: 'Anonim qəbul hələ aktiv deyil' });
    return send(res, 200, { key: pub.export({ type: 'spki', format: 'der' }).toString('base64') });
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
  if (await forumApi(req, res, url, route, id, user) !== false) return;
  if (!user) return send(res, 401, { error: 'Daxil ol' });

  if (route === 'feed') return feedApi.handle(req, res, url, parts, user);
  // Mesaj bölməsinə girəndə MFA kodu (aktivdirsə)
  if (route === 'gate' && req.method === 'POST') {
    if (limited('gate:' + user.id, 10, 15 * 60 * 1000)) return send(res, 429, { error: 'Çox cəhd. 15 dəqiqə gözlə.' });
    const { code } = await readJson(req);
    const u = db.prepare('SELECT * FROM users WHERE id=?').get(user.id);
    if (u.totp && !secondFactor(u, code)) return send(res, 403, { error: 'Təsdiq kodu səhvdir' });
    return send(res, 200, { ok: true });
  }
  if (route === 'world') return worldApi.handle(req, res, user);
  if (route === 'vault') return vaultApi.handle(req, res, url, parts, user);
  if (req.method === 'GET' && route === 'me') {
    const u = db.prepare('SELECT totp FROM users WHERE id=?').get(user.id);
    // Xal pul deyil: hər paylaşıma 5, hər şərhə 1
    const points = db.prepare('SELECT (SELECT COUNT(*)*5 FROM posts WHERE user_id=? AND hidden=0) + (SELECT COUNT(*) FROM comments WHERE user_id=? AND hidden=0) p').get(user.id, user.id).p;
    return send(res, 200, { email: user.email, points, mfa: !!u.totp, admin: !!ADMIN && user.email === ADMIN });
  }
  if (req.method === 'POST' && ['mfa-setup', 'mfa-enable', 'mfa-disable', 'password', 'delete-account'].includes(route)) {
    if (limited('account:' + user.id, 15, 15 * 60 * 1000)) return send(res, 429, { error: 'Çox cəhd. 15 dəqiqə gözlə.' });
    const body = await readJson(req);
    const u = db.prepare('SELECT * FROM users WHERE id=?').get(user.id);
    if (route === 'mfa-enable') {
      const step = u.totp_pending && matchTotp(u.totp_pending, String(body.code || '').trim(), 0);
      if (!step) return send(res, 400, { error: 'Kod səhvdir' });
      const codes = Array.from({ length: 8 }, () => crypto.randomBytes(5).toString('hex'));
      db.prepare('UPDATE users SET totp=totp_pending, totp_pending=NULL, totp_last=?, recovery=? WHERE id=?')
        .run(step, JSON.stringify(codes.map(sha)), u.id);
      db.prepare('DELETE FROM sessions WHERE user_id=? AND token<>?').run(u.id, sha(sessionToken(req)));
      return send(res, 200, { codes });
    }
    // Qalan əməliyyatlar parol tələb edir
    if (!await passwordOk(u, body.password)) return send(res, 403, { error: 'Parol səhvdir' });
    if (route === 'mfa-setup') {
      if (u.totp) return send(res, 409, { error: 'MFA artıq aktivdir' });
      const secret = newSecret();
      db.prepare('UPDATE users SET totp_pending=? WHERE id=?').run(secret, u.id);
      return send(res, 200, { secret, url: `otpauth://totp/NEXUS:${encodeURIComponent(u.email)}?secret=${secret}&issuer=NEXUS` });
    }
    if (u.totp && !secondFactor(u, body.code)) return send(res, 403, { error: 'Təsdiq kodu səhvdir' });
    if (route === 'mfa-disable') {
      db.prepare('UPDATE users SET totp=NULL, recovery=NULL WHERE id=?').run(u.id);
      return send(res, 200, { ok: true });
    }
    if (route === 'password') {
      const next = String(body.next || '');
      if (next.length < 10 || next.length > 200) return send(res, 400, { error: 'Yeni parol ən azı 10 simvol olmalıdır' });
      const salt = crypto.randomBytes(16);
      db.prepare('UPDATE users SET salt=?, hash=?, kdf=2 WHERE id=?').run(salt, await hashPassword(next, salt), u.id);
      db.prepare('DELETE FROM sessions WHERE user_id=? AND token<>?').run(u.id, sha(sessionToken(req)));
      return send(res, 200, { ok: true });
    }
    if (ADMIN && u.email === ADMIN) return send(res, 403, { error: 'Admin hesabı silinmir' });
    feedApi.wipe(u.id);
    vaultApi.wipe(u.id);
    worldApi.leave(u.id);
    db.prepare('DELETE FROM comments WHERE user_id=? OR post_id IN (SELECT id FROM posts WHERE user_id=?)').run(u.id, u.id);
    db.prepare('DELETE FROM posts WHERE user_id=?').run(u.id);
    db.prepare('DELETE FROM flags WHERE user_id=?').run(u.id);
    for (const f of db.prepare('SELECT id FROM files WHERE user_id=?').all(u.id)) fs.rmSync(filePath(f.id), { force: true });
    db.prepare('DELETE FROM files WHERE user_id=?').run(u.id);
    db.prepare('DELETE FROM sessions WHERE user_id=?').run(u.id);
    db.prepare('DELETE FROM users WHERE id=?').run(u.id);
    return send(res, 200, { ok: true }, { 'Set-Cookie': cookie('', 0) });
  }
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
    if (diskUsed() + data.length > TOTAL_QUOTA) return send(res, 507, { error: 'Server yaddaşı doludur' });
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
  '/i18n.js': ['i18n.js', 'text/javascript; charset=utf-8'],
  '/info.js': ['info.js', 'text/javascript; charset=utf-8'],
  '/seyf.js': ['seyf.js', 'text/javascript; charset=utf-8'],
  '/tools.js': ['tools.js', 'text/javascript; charset=utf-8'],
  '/world.js': ['world.js', 'text/javascript; charset=utf-8'],
  '/three.module.min.js': ['three.module.min.js', 'text/javascript; charset=utf-8'],
  '/video.js': ['video.js', 'text/javascript; charset=utf-8'],
  '/check.js': ['check.js', 'text/javascript; charset=utf-8'],
  '/safe.js': ['safe.js', 'text/javascript; charset=utf-8'],
  '/sections.js': ['sections.js', 'text/javascript; charset=utf-8'],
  '/manifest.webmanifest': ['manifest.webmanifest', 'application/manifest+json'],
  '/icon-192.png': ['icon-192.png', 'image/png'],
  '/icon-512.png': ['icon-512.png', 'image/png'],
  '/style.css': ['style.css', 'text/css; charset=utf-8'],
};

const server = http.createServer(async (req, res) => {
  res.setHeader('Content-Security-Policy', "default-src 'self'; connect-src 'self' https://api.pwnedpasswords.com; media-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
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
