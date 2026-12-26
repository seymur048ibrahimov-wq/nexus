'use strict';
// Sanal dünya: kim harada dayanıb, başının üstündə nə yazıb və səs bağlantısı siqnalları.
// Heç nə bazaya yazılmır. Səs serverdən keçmir (WebRTC).
const { hasLink } = require('./public/safe');
const ROOMS = ['park', 'home'];
const MAX_ROOM = 12;

module.exports = function world({ db, send, readJson, limited }) {
  const players = new Map(); // id -> vəziyyət
  const inbox = new Map();   // id -> siqnallar
  const num = (v, lo, hi) => Math.min(hi, Math.max(lo, Number(v) || 0));
  const int = (v) => num(Math.floor(Number(v) || 0), 0, 7);

  async function handle(req, res, user) {
    if (req.method !== 'POST') return send(res, 404, { error: 'Tapılmadı' });
    if (limited('world:' + user.id, 200, 60 * 1000)) return send(res, 429, { error: 'Bir az gözlə' });
    if (db.prepare('SELECT 1 FROM banned WHERE user_id=?').get(user.id)) return send(res, 403, { error: 'Hesabın bloklanıb' });
    const b = await readJson(req, 96 * 1024);
    const now = Date.now();
    for (const [id, p] of players) if (now - p.seen > 8000) { players.delete(id); inbox.delete(id); }
    const room = ROOMS.includes(b.room) ? b.room : 'park';
    const others = [...players].filter(([id, p]) => id !== user.id && p.room === room);
    if (others.length >= MAX_ROOM) return send(res, 409, { error: 'Otaq doludur, bir az sonra gəl' });
    const old = players.get(user.id) || {};
    const l = b.look && typeof b.look === 'object' ? b.look : {};
    const me = {
      room, seen: now, x: num(b.x, -20, 20), z: num(b.z, -20, 20), ry: num(b.ry, -7, 7), sit: !!b.sit, act: ['wave', 'dance'].includes(b.act) ? b.act : '', voice: !!b.voice,
      look: { g: int(l.g), skin: int(l.skin), hair: int(l.hair), top: int(l.top), legs: int(l.legs), kit: int(l.kit) },
      say: old.say || '', said: old.said || 0,
    };
    let warning;
    const text = String(b.say || '').trim().slice(0, 120);
    if (text) {
      if (hasLink(text)) warning = 'Link yazmaq qadağandır';
      else if (limited('say:' + user.id, 20, 60 * 1000)) warning = 'Çox yazdın, bir az gözlə';
      else Object.assign(me, { say: text, said: now });
    }
    players.set(user.id, me);

    // Bir-birini bloklayanlar arasında səs bağlantısı qurulmur
    const blocked = new Set(db.prepare(`SELECT blocked_id id FROM blocks WHERE user_id=?
      UNION SELECT user_id FROM blocks WHERE blocked_id=?`).all(user.id, user.id).map((r) => r.id));
    for (const s of Array.isArray(b.signals) ? b.signals.slice(0, 12) : []) {
      const to = Number(s?.to), target = players.get(to);
      const d = s?.data;
      if (!target || target.room !== room || blocked.has(to) || !['offer', 'answer'].includes(d?.type)
        || typeof d.sdp !== 'string' || d.sdp.length > 20000) continue;
      const q = (inbox.get(to) || []).slice(-20);
      q.push({ from: user.id, data: { type: d.type, sdp: d.sdp } });
      inbox.set(to, q);
    }
    const signals = inbox.get(user.id) || [];
    inbox.delete(user.id);
    return send(res, 200, {
      id: user.id, warning, signals,
      players: others.filter(([id]) => !blocked.has(id)).map(([id, p]) => ({
        id, x: p.x, z: p.z, ry: p.ry, sit: p.sit, act: p.act, voice: p.voice, look: p.look,
        say: now - p.said < 8000 ? p.say : '',
      })),
    });
  }
  return { handle, leave: (id) => { players.delete(id); inbox.delete(id); } };
};
