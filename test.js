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
  const acc = JSON.stringify({ email: 'a@b.az', password: 'test-only-password' });
  assert.equal((await call('/')).status, 200);
  assert.equal((await call('/api/files')).status, 401);
  assert.equal((await call('/api/register', 'POST', acc, {})).status, 403);
  assert.equal((await call('/api/register', 'POST', 'null')).status, 400);
  assert.equal((await call('/api/register', 'POST', acc)).status, 200);
  const data = Buffer.alloc(100, 7);
  const { id } = await (await call('/api/files?hours=1&max=1', 'POST', data)).json();
  const first = await call('/api/download/' + id, 'POST');
  assert.deepEqual(Buffer.from(await first.arrayBuffer()), data);
  assert.equal((await call('/api/download/' + id, 'POST')).status, 404);
  assert.equal((await call('/api/files?hours=1&max=1', 'POST', Buffer.alloc(11 * 1024 * 1024))).status, 413);
  assert.equal((await call('/api/report/' + id, 'POST', '{"reason":"test"}')).status, 200);
  assert.equal((await call('/api/files/' + id, 'DELETE')).status, 200);
  assert.equal((await call('/api/logout', 'POST')).status, 200);
  assert.equal((await call('/api/me')).status, 401);
  console.log('Bütün testlər keçdi');
})().catch((e) => { console.error(e); process.exitCode = 1; })
  .finally(() => { srv.kill(); fs.rmSync(dir, { recursive: true, force: true }); });
