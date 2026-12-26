'use strict';
// İstifadə: node admin.js            -> şikayətləri göstərir
//           node admin.js block ID   -> faylı bloklayır
//           node admin.js keys       -> anonim qutu üçün açar cütü yaradır
//           node admin.js tips tip_private.pem -> anonim məktubları açır
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const db = new DatabaseSync(path.join(process.env.DATA_DIR || path.join(__dirname, 'data'), 'nexus.db'));
const [cmd, id] = process.argv.slice(2);
const dir = process.env.DATA_DIR || path.join(__dirname, 'data');
if (cmd === 'keys') {
  if (fs.existsSync(path.join(dir, 'tip_public.pem'))) throw new Error('Açar artıq var');
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 3072,
    publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });
  fs.writeFileSync('tip_private.pem', privateKey, { mode: 0o600, flag: 'wx' });
  fs.writeFileSync(path.join(dir, 'tip_public.pem'), publicKey);
  console.log('Hazırdır. tip_private.pem faylını serverdən götür və gizli saxla.');
} else if (cmd === 'tips' && id) {
  const key = fs.readFileSync(id);
  for (const t of db.prepare('SELECT * FROM tips ORDER BY created DESC').all()) {
    const aes = crypto.privateDecrypt({ key, oaepHash: 'sha256', padding: crypto.constants.RSA_PKCS1_OAEP_PADDING }, t.key);
    const d = crypto.createDecipheriv('aes-256-gcm', aes, t.iv);
    const b = Buffer.from(t.body);
    d.setAuthTag(b.subarray(-16));
    const text = Buffer.concat([d.update(b.subarray(0, -16)), d.final()]).toString();
    // İdarəedici simvolları terminala buraxma
    console.log(new Date(t.created).toISOString(), '\n' + text.replace(/[^\P{Cc}\n\t]/gu, '') + '\n');
  }
} else if (cmd === 'block' && id) {
  const r = db.prepare('UPDATE files SET blocked=1 WHERE id=?').run(id);
  console.log(r.changes ? 'Bloklandı' : 'Fayl tapılmadı');
} else {
  console.table(db.prepare('SELECT file_id, reason, datetime(created/1000,\'unixepoch\') AS tarix FROM reports ORDER BY created DESC').all());
}
