'use strict';
// Şəxsi seyf və mesajlar. Açarlar yalnız bu səhifənin yaddaşında qalır, serverə açıq göndərilmir.
(function () {
  let keys = null; // { id, priv, vault, pub }
  const enc = new TextEncoder(), dec = new TextDecoder();
  const std64 = (b) => { const u = new Uint8Array(b); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
  const raw = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const rand = (n) => crypto.getRandomValues(new Uint8Array(n));
  const aes = (k) => crypto.subtle.importKey('raw', k, 'AES-GCM', false, ['encrypt', 'decrypt']);
  const seal = async (key, bytes, aad) => {
    const iv = rand(12);
    const c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(aad) }, key, bytes));
    const out = new Uint8Array(12 + c.length); out.set(iv); out.set(c, 12); return out;
  };
  const open = async (key, bytes, aad) => new Uint8Array(await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: bytes.slice(0, 12), additionalData: enc.encode(aad) }, key, bytes.slice(12)));
  const kek = async (pass, salt) => crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600000 },
    await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']), { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  async function shared(pubText) {
    const pub = await crypto.subtle.importKey('spki', raw(pubText), { name: 'ECDH', namedCurve: 'P-256' }, false, []);
    const bits = await crypto.subtle.deriveBits({ name: 'ECDH', public: pub }, keys.priv, 256);
    const base = await crypto.subtle.importKey('raw', bits, 'HKDF', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: enc.encode('nexus-msg') },
      base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  const code = async (pubText) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', raw(pubText))).slice(0, 8)]
    .map((b) => b.toString(16).padStart(2, '0')).join('').match(/.{4}/g).join(' ');

  function keyChanged(peer, c) {
    try {
      const name = `peer:${keys.id}:${peer}`, old = localStorage.getItem(name);
      if (!old) localStorage.setItem(name, c);
      return !!old && old !== c;
    } catch { return false; }
  }

  async function create(pass) {
    const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
    const pub = std64(await crypto.subtle.exportKey('spki', pair.publicKey));
    const salt = rand(16), iv = rand(12);
    const secret = JSON.stringify({ p: std64(await crypto.subtle.exportKey('pkcs8', pair.privateKey)), v: std64(rand(32)) });
    const box = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await kek(pass, salt), enc.encode(secret));
    await json('vault/key', 'POST', { pub, box: std64(box), salt: std64(salt), iv: std64(iv) });
  }
  async function unlock(id, k, pass) {
    let s;
    try { s = JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw(k.iv) }, await kek(pass, raw(k.salt)), raw(k.box)))); }
    catch { throw new Error('Seyf parolu səhvdir'); }
    keys = { id, pub: k.pub, vault: await aes(raw(s.v)),
      priv: await crypto.subtle.importKey('pkcs8', raw(s.p), { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']) };
  }

  // Seyf açıq deyilsə, parol formasını göstərir
  async function gate(box, after) {
    box.replaceChildren();
    const me = await whoami();
    if (!me) { keys = null; box.append(el('a', { href: '#files', textContent: 'Əvvəlcə daxil ol' })); return false; }
    const { id, key } = await json('vault/key');
    if (keys && keys.id === id) return true;
    const needCode = box.id === 'msgs' && me.mfa;
    keys = null;
    const pass = el('input', { type: 'password', minLength: 10, required: true, placeholder: 'Seyf parolu (ən azı 10 simvol)', autocomplete: 'off' });
    const again = el('input', { type: 'password', placeholder: 'Parolu təkrar yaz', autocomplete: 'off', hidden: !!key });
    const mfaCode = el('input', { placeholder: 'Authenticator kodu', inputMode: 'numeric', autocomplete: 'one-time-code', hidden: !needCode, required: needCode });
    const form = el('form', { className: 'card' },
      el('b', { textContent: key ? '🔒 Seyfi aç' : '🔐 Seyf yarat' }),
      el('small', { textContent: key ? 'Seyf parolu yalnız bu cihazda işlənir.' : 'Giriş parolundan fərqli parol seç. Unutsan, seyfdəkiləri heç kim, biz də, qaytara bilməz.' }),
      pass, again, mfaCode, el('button', { textContent: key ? 'Aç' : 'Yarat' }));
    form.onsubmit = (e) => {
      e.preventDefault();
      run(async () => {
        if (!key && pass.value !== again.value) throw new Error('Parollar eyni deyil');
        say('Gözlə...');
        if (needCode) await json('gate', 'POST', { code: mfaCode.value });
        if (!key) await create(pass.value);
        await unlock(id, key || (await json('vault/key')).key, pass.value);
        say('');
        await after();
      });
    };
    box.append(form);
    return false;
  }
  const lockButton = (after) => {
    const b = el('button', { type: 'button', className: 'ghost', textContent: '🔒 Seyfi bağla' });
    b.onclick = () => { keys = null; run(after); };
    return b;
  };
  const delButton = (url, after) => {
    const b = el('button', { type: 'button', className: 'danger', textContent: 'Sil' });
    b.onclick = () => run(async () => { if (!confirm('Həmişəlik silinsin?')) return; await json(url, 'DELETE'); await after(); });
    return b;
  };

  async function safePage() {
    const box = $('safe');
    if (!await gate(box, safePage)) return;
    const input = el('input', { type: 'file' });
    const note = el('textarea', { rows: 3, maxLength: 20000, placeholder: 'və ya gizli qeyd yaz' });
    const form = el('form', { className: 'card' }, el('b', { textContent: '🗄️ Şəxsi seyf' }), input, note, el('button', { textContent: 'Seyfə qoy' }));
    form.onsubmit = (e) => {
      e.preventDefault();
      run(async () => {
        const file = input.files[0] || (note.value.trim() && new File([note.value], `qeyd ${new Date().toISOString().slice(0, 16).replace(':', '-')}.txt`));
        if (!file) throw new Error('Fayl seç və ya qeyd yaz');
        if (file.size > MAX) throw new Error('Fayl 10 MB-dan böyük olmamalıdır');
        const bytes = new Uint8Array(await file.arrayBuffer());
        const bad = SAFE.checkFile(file.name, bytes);
        if (bad) throw new Error(bad);
        say('Şifrələnir...');
        const meta = b64(await seal(keys.vault, enc.encode(file.name.slice(-120)), 'name'));
        await api('vault/items?meta=' + meta, { method: 'POST', body: await seal(keys.vault, bytes, 'data') });
        say('Seyfə qoyuldu');
        await safePage();
      });
    };
    const rows = await json('vault/items');
    const list = await Promise.all(rows.map(async (r) => {
      const name = dec.decode(await open(keys.vault, unb64(r.meta), 'name'));
      const get = el('button', { type: 'button', textContent: 'Aç' });
      get.onclick = () => run(async () => {
        const data = await open(keys.vault, new Uint8Array(await (await api('vault/items/' + r.id)).arrayBuffer()), 'data');
        const bad = SAFE.checkFile(name, data);
        if (bad) throw new Error('Fayl bloklandı: ' + bad);
        const a = el('a', { href: URL.createObjectURL(new Blob([data])), download: name });
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      });
      return el('div', { className: 'card' }, el('b', { className: 'text', textContent: name }),
        el('small', { textContent: `${Math.ceil(r.size / 1024)} KB · ${when(r.created)}` }), el('div', { className: 'row' }, get, delButton('vault/items/' + r.id, safePage)));
    }));
    box.replaceChildren(form, ...list, lockButton(safePage));
  }

  async function msgPage(to) {
    const box = $('msgs');
    if (!await gate(box, () => msgPage(to))) return;
    const { msgs } = await json('vault/msg');
    const who = el('input', { placeholder: 'Kimə: istifadəçi nömrəsi (bir neçəsi vergüllə)', value: to || '', required: true });
    const area = el('textarea', { rows: 3, maxLength: 2000, placeholder: 'Mesaj', required: true });
    // Qrup göndərişi: hər alıcıya ayrıca şifrələnir
    async function send(text) {
      const peers = [...new Set(who.value.split(/[,;]/).map((s) => s.replace(/\D/g, '')).filter(Boolean))].slice(0, 10);
      if (!peers.length) throw new Error('Alıcının nömrəsini yaz');
      for (const peer of peers) {
        const { pub } = await json('vault/pub/' + peer);
        const fp = await code(pub);
        if (keyChanged(peer, fp) && !confirm(`#${peer} istifadəçisinin təhlükəsizlik kodu dəyişib (${fp}). Yenə də göndərilsin?`)) continue;
        const c = await seal(await shared(pub), enc.encode(text), `${keys.id}>${peer}`);
        await json('vault/msg/' + peer, 'POST', { iv: std64(c.slice(0, 12)), body: std64(c.slice(12)) });
      }
      await msgPage(peers.join(', '));
      say('Göndərildi');
    }
    const mic = el('button', { type: 'button', className: 'ghost', textContent: '🎤 Səsli mesaj (30 saniyəyədək)' });
    let rec = null;
    mic.onclick = () => run(async () => {
      if (rec) return rec.stop();
      if (!who.value.trim()) throw new Error('Əvvəlcə alıcının nömrəsini yaz');
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const parts = [];
      rec = new MediaRecorder(stream, { audioBitsPerSecond: 24000 });
      const timer = setTimeout(() => rec && rec.stop(), 30000);
      rec.ondataavailable = (e) => parts.push(e.data);
      rec.onstop = () => run(async () => {
        clearTimeout(timer);
        stream.getTracks().forEach((t) => t.stop());
        const type = rec.mimeType.split(';')[0];
        rec = null;
        mic.textContent = 'Göndərilir...';
        await send(`\u0001${type};${std64(await new Blob(parts).arrayBuffer())}`);
      });
      rec.start();
      mic.textContent = '⏹ Dayandır və göndər';
    });
    const form = el('form', { className: 'card' }, el('b', { textContent: '💬 Şifrəli mesajlar' }),
      el('small', { textContent: `Sənin nömrən: ${keys.id} · təhlükəsizlik kodun: ${await code(keys.pub)}` }),
      who, area, el('button', { textContent: 'Göndər' }), mic);
    form.onsubmit = (e) => {
      e.preventDefault();
      run(() => send(area.value));
    };
    const list = await Promise.all(msgs.map(async (m) => {
      const mine = m.from_id === keys.id, peer = mine ? m.to_id : m.from_id;
      let text = 'Açıla bilmədi', check = '';
      if (m.pub) try {
        const iv = raw(m.iv), body = raw(m.body), all = new Uint8Array(12 + body.length);
        all.set(iv); all.set(body, 12);
        text = dec.decode(await open(await shared(m.pub), all, `${m.from_id}>${m.to_id}`));
        check = await code(m.pub);
        if (keyChanged(peer, check)) check += ' ⚠️ kod dəyişib';
      } catch {}
      const reply = el('button', { type: 'button', textContent: 'Cavab yaz' });
      reply.onclick = () => { who.value = peer; area.focus(); };
      const voice = /^\u0001(audio\/(?:webm|ogg|mp4));([A-Za-z0-9+/=]+)$/.exec(text);
      const content = voice ? el('audio', { controls: true, src: URL.createObjectURL(new Blob([raw(voice[2])], { type: voice[1] })) })
        : el('p', { className: 'text', textContent: text });
      const block = el('button', { type: 'button', className: 'ghost', textContent: 'Blokla', hidden: mine });
      block.onclick = () => run(async () => { await json('vault/block/' + peer, 'POST'); await msgPage(to); say('Bloklandı'); });
      return el('div', { className: 'card' + (mine ? ' mine' : '') },
        el('small', { textContent: `${mine ? 'Sən → #' + peer : '#' + peer + ' → sən'} · ${when(m.created)} · kod: ${check}` }),
        content, el('div', { className: 'row' }, reply, block, delButton('vault/msg/' + m.id, () => msgPage(to))));
    }));
    const blocked = (await json('vault/block')).map(({ id }) => {
      const b = el('button', { type: 'button', className: 'ghost', textContent: `#${id}: blokdan çıxar` });
      b.onclick = () => run(async () => { await json('vault/block/' + id, 'DELETE'); await msgPage(to); });
      return b;
    });
    box.replaceChildren(form, ...list, ...blocked, lockButton(() => msgPage(to)));
  }

  window.SEYF = { safePage, msgPage, lock: () => { keys = null; $('safe').replaceChildren(); $('msgs').replaceChildren(); } };
})();
