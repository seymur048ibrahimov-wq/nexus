'use strict';
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-'));
const base = 'http://localhost:3999';
const srv = spawn(process.execPath, [path.join(__dirname, 'server.js')], { env: { ...process.env, PORT: '3999', DATA_DIR: dir } });
let jar = '';
const call = async (url, method = 'GET', body, headers = { 'X-Nexus': '1' }) => {
  const r = await fetch(base + url, { method, body, headers: { ...headers, cookie: jar } });
  const c = r.headers.get('set-cookie');
  if (c) jar = c.split(';')[0];
  return r;
};

(async () => {
  await new Promise((r) => srv.stdout.once('data', r));
  const acc = JSON.stringify({ email: 'a@b.az', born: 1990, password: 'test-only-password' });
  assert.equal((await call('/')).status, 200);
  assert.equal((await call('/api/files')).status, 401);
  assert.equal((await call('/api/register', 'POST', acc, {})).status, 403);
  assert.equal((await call('/api/register', 'POST', acc.replace('1990', String(new Date().getFullYear() - 10)))).status, 400);
  assert.equal((await call('/api/register', 'POST', acc)).status, 200);
  const data = Buffer.alloc(100, 7);
  const { id } = await (await call('/api/files?hours=1&max=1', 'POST', data)).json();
  const first = await call('/api/download/' + id, 'POST');
  assert.deepEqual(Buffer.from(await first.arrayBuffer()), data);
  assert.equal((await call('/api/download/' + id, 'POST')).status, 404);
  assert.equal((await call('/api/files?hours=1&max=1', 'POST', Buffer.alloc(11 * 1024 * 1024))).status, 413);
  assert.equal((await call('/api/report/' + id, 'POST', '{"reason":"test"}')).status, 200);
  assert.equal((await call('/api/files/' + id, 'DELETE')).status, 200);
  // MFA, parol dəyişmə, hesab silmə
  const post = (u, o) => call('/api/' + u, 'POST', JSON.stringify(o));
  const password = 'test-only-password';
  assert.equal((await post('mfa-setup', { password: 'wrong' })).status, 403);
  const { secret } = await (await post('mfa-setup', { password })).json();
  const code = (offset) => {
    const bits = [...secret].map((c) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0')).join('');
    const msg = Buffer.alloc(8);
    msg.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000) + offset));
    const h = require('node:crypto').createHmac('sha1', Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)))).update(msg).digest();
    return String((h.readUInt32BE(h[h.length - 1] & 15) & 0x7fffffff) % 1e6).padStart(6, '0');
  };
  const first6 = code(0);
  const { codes } = await (await post('mfa-enable', { code: first6 })).json();
  assert.equal(codes.length, 8);
  const login = { email: 'a@b.az', password };
  assert.equal((await post('login', login)).status, 401);
  assert.equal((await post('login', { ...login, code: first6 })).status, 401); // təkrar kod
  assert.equal((await post('login', { ...login, code: codes[0] })).status, 200);
  assert.equal((await post('login', { ...login, code: codes[0] })).status, 401);
  assert.equal((await post('password', { password, code: codes[1], next: 'another-test-password' })).status, 200);
  assert.equal((await post('delete-account', { password, code: codes[2] })).status, 403);
  assert.equal((await post('delete-account', { password: 'another-test-password', code: codes[3] })).status, 200);
  assert.equal((await call('/api/me')).status, 401);
  assert.equal((await call('/api/me')).status, 401);
  // Lövhə və moderasiya
  const users = [];
  for (const n of [1, 2, 3, 4]) {
    jar = '';
    assert.equal((await post('register', { email: `u${n}@b.az`, password, born: 1990 })).status, 200);
    users.push(jar);
  }
  jar = users[0];
  const p = await (await post('posts', { item: 7, title: '<b>salam</b>', body: 'ilk paylaşım' })).json();
  assert.equal((await post('posts', { item: 500, title: 'abc', body: 'abc' })).status, 400);
  assert.equal((await post('comment/' + p.id, { body: 'şərh' })).status, 200);
  jar = '';
  const list = await (await call('/api/posts?item=7')).json();
  assert.equal(list.length, 1);
  assert.ok(!JSON.stringify(list).includes('@'));
  assert.equal((await post('posts', { item: 7, title: 'abc', body: 'abc' })).status, 401);
  jar = users[1];
  assert.equal((await call('/api/post/' + p.id, 'DELETE')).status, 404);
  assert.equal((await call('/api/admin')).status, 403);
  for (const u of users.slice(1)) { jar = u; assert.equal((await post('flag/' + p.id, { kind: 'post' })).status, 200); }
  jar = '';
  assert.equal((await call('/api/post/' + p.id)).status, 404);
  // Seyf və mesajlar: başqasının məlumatına çıxış olmamalıdır
  const k = { pub: 'AAAA', box: 'BBBB', salt: 'CCCC', iv: 'DDDD' };
  const ids = [];
  for (const u of [users[1], users[2]]) {
    jar = u;
    assert.equal((await post('vault/key', k)).status, 200);
    assert.equal((await post('vault/key', k)).status, 409);
    ids.push((await (await call('/api/vault/key')).json()).id);
  }
  jar = users[1];
  const item = await (await call('/api/vault/items?meta=AAAA', 'POST', Buffer.alloc(100, 1))).json();
  assert.equal((await call('/api/vault/items/' + item.id)).status, 200);
  assert.equal((await post('vault/msg/' + ids[1], { iv: 'AAAA', body: 'BBBB' })).status, 200);
  assert.equal((await post('vault/msg/' + ids[0], { iv: 'AAAA', body: 'BBBB' })).status, 400);
  jar = users[2];
  assert.equal((await call('/api/vault/items/' + item.id)).status, 404);
  assert.equal((await call('/api/vault/items/' + item.id, 'DELETE')).status, 404);
  const { msgs } = await (await call('/api/vault/msg')).json();
  assert.equal(msgs.length, 1);
  jar = users[3];
  assert.equal((await (await call('/api/vault/msg')).json()).msgs.length, 0);
  assert.equal((await call('/api/vault/msg/' + msgs[0].id, 'DELETE')).status, 404);
  jar = '';
  assert.equal((await call('/api/vault/key')).status, 401);
  jar = users[1];
  await post('posts', { item: 3, title: 'axtarış sınağı', body: 'nar satılır' });
  assert.equal((await (await call('/api/posts?item=0&q=nar')).json()).length, 1);
  assert.equal((await (await call('/api/posts?item=0&q=zzzz')).json()).length, 0);
  jar = users[2];
  const me2 = (await (await call('/api/vault/key')).json()).id;
  jar = users[1];
  const me1 = (await (await call('/api/vault/key')).json()).id;
  assert.equal((await post('vault/block/' + me2, {})).status, 200);
  jar = users[2];
  assert.equal((await post('vault/msg/' + me1, { iv: 'AAAA', body: 'BBBB' })).status, 403);
  assert.equal((await (await call('/api/vault/unread?after=0')).json()).n, 1);
  // Sanal dünya
  const enter = async (u, extra = {}) => { jar = u; return (await post('world', { room: 'park', x: 1, z: 1, ...extra })).json(); };
  await enter(users[3], { say: 'salam park' });
  const seenBy = await enter(users[0] === undefined ? users[3] : users[1]);
  assert.ok(seenBy.players.some((p) => p.say === 'salam park'));
  assert.ok((await enter(users[3], { say: 'bax evil.com' })).warning);
  assert.ok(!(await enter(users[1], {})).players.some((p) => p.say.includes('evil')));
  jar = '';
  assert.equal((await post('world', {})).status, 401);
  // Video lenti
  const mp4 = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom'), Buffer.alloc(200)]);
  const up = (body, q = 'adult=1') => fetch(base + '/api/feed?' + q, { method: 'POST', headers: { 'X-Nexus': '1', Cookie: jar }, body });
  jar = users[1];
  assert.equal((await up(Buffer.from('<html>'.repeat(40)))).status, 400);
  assert.equal((await up(mp4, '')).status, 400);
  const vid = (await (await up(mp4)).json()).id;
  const part = await fetch(`${base}/api/feed/video/${vid}`, { headers: { Cookie: jar, Range: 'bytes=0-9' } });
  assert.equal(part.status, 206);
  assert.equal((await part.arrayBuffer()).byteLength, 10);
  jar = users[3];
  await post('feed/like/' + vid);
  const shown = await (await fetch(base + '/api/feed', { headers: { Cookie: jar } })).json();
  assert.equal(shown[0].likes, 1);
  assert.equal(shown[0].fans.length, 0);
  assert.equal((await fetch(`${base}/api/feed/item/${vid}`, { method: 'DELETE', headers: { 'X-Nexus': '1', Cookie: jar } })).status, 403);
  jar = '';
  assert.equal((await fetch(`${base}/api/feed/video/${vid}`)).status, 401);
  console.log('Bütün testlər keçdi');
})().catch((e) => { console.error(e); process.exitCode = 1; })
  .finally(() => { srv.kill(); fs.rmSync(dir, { recursive: true, force: true }); });

{
  const { checkFile, hasLink } = require('./public/safe');
  const assert = require('node:assert');
  const b = (s) => new Uint8Array(Buffer.from(s, 'latin1'));
  assert.equal(checkFile('a.txt', b('salam')), '');
  assert.equal(checkFile('a.pdf', b('%PDF-1.7 salam')), '');
  for (const [n, d] of [['a.apk', 'PK'], ['a.jpg', 'MZ..'], ['a.pdf', '%PDF- /JavaScript'], ['a.docx', 'PK\x03\x04 word/vbaProject.bin'], ['a\u202Egpj.txt', 'x']])
    assert.notEqual(checkFile(n, b(d)), '', n);
  for (const s of ['bax https://x.y', 'evil.com gir', 'www.a.b', 'ev\u200bil.ru']) assert.ok(hasLink(s), s);
  assert.ok(!hasLink('Salam. Sabah görüşək, qiymət 9.90 AZN.'));
  console.log('Təhlükəsizlik filtri testləri keçdi');
}
