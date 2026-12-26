'use strict';
const $ = (id) => document.getElementById(id);
const MAX = 10 * 1024 * 1024;
const say = (t) => { $('msg').textContent = t; };

const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

async function api(url, opts = {}) {
  const res = await fetch('/api/' + url, { ...opts, headers: { 'X-Nexus': '1', ...opts.headers } });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw Object.assign(new Error(body.error || 'Xəta'), { mfa: body.mfa });
  }
  return res;
}

// Format: IV(12) + AES-GCM( ad uzunluğu(4) + ad + fayl )
async function encrypt(file) {
  const name = new TextEncoder().encode(file.name);
  const plain = new Uint8Array(4 + name.length + file.size);
  new DataView(plain.buffer).setUint32(0, name.length);
  plain.set(name, 4);
  plain.set(new Uint8Array(await file.arrayBuffer()), 4 + name.length);
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain);
  return { blob: new Blob([iv, cipher]), key: b64(await crypto.subtle.exportKey('raw', key)) };
}

async function decrypt(buf, keyText) {
  const key = await crypto.subtle.importKey('raw', unb64(keyText), 'AES-GCM', false, ['decrypt']);
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.slice(0, 12) }, key, buf.slice(12)));
  const len = new DataView(plain.buffer).getUint32(0);
  return { name: new TextDecoder().decode(plain.slice(4, 4 + len)), data: plain.slice(4 + len) };
}

async function loadList() {
  const files = await (await api('files')).json();
  $('list').replaceChildren(...files.map((f) => {
    const li = document.createElement('li');
    const info = document.createElement('span');
    info.textContent = `${f.id.slice(0, 6)} · ${(f.size / 1024).toFixed(0)} KB · ${f.downloads}/${f.max_downloads}` +
      ` · ${new Date(f.expires).toLocaleString('az')}` + (f.blocked ? ' · bloklanıb' : '');
    const del = document.createElement('button');
    del.textContent = 'Sil';
    del.onclick = () => run(async () => { await api('files/' + f.id, { method: 'DELETE' }); await loadList(); });
    li.append(info, del);
    return li;
  }));
}

async function run(fn) {
  say('');
  try { await fn(); } catch (e) { say(e.message); }
}

function el(tag, props = {}, ...kids) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids);
  return node;
}

function build() {
  const tile = (id, icon, name) => el('a', { href: '#' + id }, el('span', { textContent: icon }), name);
  const ICONS = ['💬', '🛒', '💳', '🔎', '🔐', '💻', '👥', '🎓', '🖥️', '⚖️'];
  const page = (id, name, ...kids) => el('section', { id, className: 'card page', hidden: true }, el('b', { textContent: name }), ...kids);
  $('home').append(tile('world', '🌍', 'Sanal dünya'), tile('video', '🎬', 'Video lenti'), tile('check', '🛡️', 'Kiber yoxlama'), tile('b/0', '🔥', 'Son paylaşımlar'), tile('safe', '🗄️', 'Şəxsi seyf'), tile('msgs', '💬', 'Mesajlar'), tile('note', '✉️', 'Gizli mesaj'), tile('files', '📁', 'Fayllar'), tile('tip', '🕵️', 'Anonim xəbərdarlıq'), tile('b/117', '🆘', 'Kömək lövhəsi'), tile('official', '📞', 'Rəsmi müraciət'));
  let n = 0;
  SECTIONS.forEach(([name, items, links], i) => {
    const list = el('ol', { start: n + 1 }, ...items.map((text) => {
      n++;
      const kids = [el('a', { href: '#b/' + n, textContent: text })];
      if (TOOLS[n]) kids.push(' · ', el('a', { href: '#' + TOOLS[n], textContent: 'Alət' }));
      return el('li', {}, ...kids);
    }));
    const ext = links.map(([t, href]) => el('a', { href, textContent: t + ' ↗', target: '_blank', rel: 'noopener noreferrer' }));
    $('home').append(tile('s' + i, ICONS[i] || '📌', name));
    $('sections').append(page('s' + i, name, ...ext, list));
  });
  $('home').append(tile('lessons', '🎓', 'Təhlükəsizlik dərsləri'), tile('rules', '⛔', 'Qaydalar'));
  $('sections').append(page('lessons', 'Təhlükəsizlik dərsləri', el('ol', {}, ...[
    'Hər sayta ayrı, uzun parol qoy və parol meneceri işlət.', 'İki mərhələli girişi (MFA) aç.',
    'Gözləmədiyin linkə basmazdan əvvəl ünvanı yoxla.', 'Telefonu və tətbiqləri vaxtında yenilə.',
    'Heç kimə SMS və ya təsdiq kodu demə.'].map((t) => el('li', { textContent: t })))));
  $('sections').append(page('rules', 'NEXUS-da qadağandır', el('ul', {}, ...BANNED.map((t) => el('li', { textContent: t })))));
}

const whoami = async () => { try { return await (await api('me')).json(); } catch { return null; } };
const json = async (url, method, body) => (await api(url, { method, body: body && JSON.stringify(body) })).json();
const itemName = (n) => SECTIONS.flatMap((s) => s[1])[n - 1];
const when = (t) => new Date(t).toLocaleString('az');

async function showBoard(item) {
  const name = item ? itemName(item) : 'Son paylaşımlar';
  if (!name) return;
  $('boardtitle').textContent = name;
  $('postq').value = '';
  $('kind').hidden = !KINDS[item];
  $('kind').replaceChildren(...(KINDS[item]?.options || []).map((t) => el('option', { textContent: t, value: t })));
  $('price').hidden = !KINDS[item]?.price;
  $('posts').replaceChildren();
  $('about').hidden = !item;
  $('about').replaceChildren(...(item ? [el('p', { className: 'text', textContent: INFO[item - 1] }),
    ...(TOOLS[item] ? [el('a', { href: '#' + TOOLS[item], textContent: TOOL[TOOLS[item]] })] : []),
    ...(LINKS[item] || []).map(([t, href]) => el('a', { href, textContent: t + ' ↗', target: '_blank', rel: 'noopener noreferrer' }))] : []));
  const me = await whoami();
  $('newpost').hidden = !me || !item;
  $('loginhint').hidden = !!me || !item;
  await listPosts(item);
}

async function listPosts(item) {
  const q = $('postq').value.trim();
  const rows = await json(`posts?item=${item}&q=${encodeURIComponent(q)}`);
  if (q !== $('postq').value.trim()) return;
  $('posts').replaceChildren(...(rows.length ? rows.map((p) => el('a', { href: '#p/' + p.id, className: 'card' },
    el('b', { textContent: p.title }),
    el('small', { textContent: `${p.author} · ${when(p.created)} · ${p.replies} şərh` })))
    : [el('p', { textContent: q ? 'Heç nə tapılmadı.' : 'Hələ paylaşım yoxdur. İlk paylaşımı sən et.' })]));
}

function actions(kind, row, after) {
  const flag = el('button', { type: 'button', className: 'ghost', textContent: 'Şikayət et' });
  flag.onclick = () => run(async () => { await json(`flag/${row.id}`, 'POST', { kind }); say('Şikayət qeydə alındı'); });
  if (!row.canDelete) return el('div', { className: 'row' }, flag);
  const del = el('button', { type: 'button', className: 'danger', textContent: 'Sil' });
  del.onclick = () => run(async () => {
    if (!confirm('Silinsin?')) return;
    await json(`${kind}/${row.id}`, 'DELETE');
    await after();
  });
  return el('div', { className: 'row' }, flag, del);
}

async function showPost(id) {
  $('post').replaceChildren();
  const { post, comments } = await json('post/' + id);
  const me = await whoami();
  const area = el('textarea', { rows: 3, maxLength: 2000, placeholder: 'Şərh yaz', required: true });
  const form = el('form', { className: 'card' }, area, el('button', { textContent: 'Göndər' }));
  form.onsubmit = (e) => {
    e.preventDefault();
    run(async () => { await json('comment/' + id, 'POST', { body: area.value }); await showPost(id); });
  };
  $('post').replaceChildren(
    el('a', { href: '#b/' + post.item, textContent: itemName(post.item) }),
    el('div', { className: 'card' }, el('b', { textContent: post.title }), el('small', { textContent: `${post.author} · ${when(post.created)}` }),
      el('p', { className: 'text', textContent: post.body }),
      el('a', { href: '#msgs/' + post.author.split('#')[1], textContent: '✉️ Müəllifə gizli yaz' }),
      actions('post', post, async () => { location.hash = 'b/' + post.item; })),
    ...comments.map((c) => el('div', { className: 'card' }, el('small', { textContent: `${c.author} · ${when(c.created)}` }),
      el('p', { className: 'text', textContent: c.body }), actions('comment', c, () => showPost(id)))),
    me ? form : el('a', { href: '#files', textContent: 'Şərh yazmaq üçün daxil ol' }));
}

async function showQueue() {
  $('modq').replaceChildren();
  const rows = await json('admin');
  $('modq').replaceChildren(el('b', { textContent: 'Şikayət olunanlar' }), ...rows.map((r) => {
    const ok = el('button', { type: 'button', textContent: 'Saxla' });
    ok.onclick = () => run(async () => { await json('admin', 'POST', { kind: r.kind, id: r.id, action: 'restore' }); await showQueue(); });
    const ban = el('button', { type: 'button', className: 'danger', textContent: 'Müəllifi blokla' });
    ban.onclick = () => run(async () => {
      if (!confirm('Müəllif bloklansın və bütün paylaşımları gizlədilsin?')) return;
      await json('admin', 'POST', { kind: r.kind, id: r.id, action: 'ban' });
      await showQueue();
    });
    return el('div', { className: 'card' }, el('a', { href: '#p/' + r.post_id, textContent: r.text }),
      el('small', { textContent: r.hidden ? 'gizlədilib' : 'görünür' }), el('div', { className: 'row' }, ok, ban));
  }));
}

let lastPage = '';
async function show() {
  const share = /^#f\/([a-f0-9]{32})\/([A-Za-z0-9_-]{43})$/.exec(location.hash);
  $('share').hidden = !share;
  const [page, arg] = share ? [''] : location.hash.slice(1).split('/');
  let current = false;
  for (const el of document.querySelectorAll('.page')) {
    el.hidden = el.id !== page;
    if (!el.hidden) current = true;
  }
  $('home').hidden = !!share || current;
  $('search').hidden = !!share || current;
  $('search').value = '';
  $('found').hidden = true;
  $('back').hidden = !share && !current;
  for (const a of $('tabs').children) a.classList.toggle('on', a.getAttribute('href') === (location.hash || '#'));
  $('hello').hidden = true;
  if (!share && !current) greet();
  // Mesajlara hər girişdə parol (və MFA aktivdirsə kod) yenidən istənir
  if ((page === 'msgs') !== (lastPage === 'msgs')) SEYF.lock();
  lastPage = page;
  if (page !== 'video') window.VIDEO?.stop();
  run(badge);
  if (page === 'check') return run(() => CHECK.page());
  if (page !== 'check') $('check').replaceChildren();
  if (page === 'video') return run(() => VIDEO.page());
  if (page === 'world') return run(() => WORLD.enter());
  window.WORLD?.leave();
  if (page === 'board') return run(() => showBoard(Number(arg) || 0));
  if (page === 'b') { $('board').hidden = false; $('home').hidden = $('search').hidden = true; $('back').hidden = false; return run(() => showBoard(Number(arg) || 0)); }
  if (page === 'p') { $('post').hidden = false; $('home').hidden = $('search').hidden = true; $('back').hidden = false; return run(() => showPost(Number(arg))); }
  if (page === 'note') { $('slink').hidden = true; if (!await whoami()) { say('Gizli mesaj üçün daxil ol'); location.hash = 'files'; } return; }
  if (page === 'modq') return run(showQueue);
  if (page === 'safe') return run(() => SEYF.safePage());
  if (page === 'msgs') return run(() => SEYF.msgPage(arg));
  if (page !== 'files') return;
  let me = null;
  try { me = await (await api('me')).json(); } catch {}
  $('auth').hidden = !!me;
  $('panel').hidden = !me;
  $('mfabox').hidden = $('codes').hidden = true;
  $('codes').textContent = '';
  if (me) {
    $('who').textContent = me.email;
    $('mfastate').textContent = 'MFA: ' + (me.mfa ? 'aktivdir' : 'söndürülüb');
    $('mfasetup').hidden = me.mfa;
    $('mfadisable').hidden = !me.mfa;
    $('adminlink').hidden = !me.admin;
    await run(loadList);
  }
}

// Oxunmamış gələn mesajların sayı (mətn açılmır)
async function badge() {
  const tab = $('tabs').querySelector('a[href="#msgs"]');
  let n = 0;
  if (await whoami()) {
    const open = location.hash.startsWith('#msgs');
    let seen = 0;
    try { seen = Number(localStorage.getItem('seen')) || 0; } catch {}
    const r = await json('vault/unread?after=' + seen);
    if (open) { try { localStorage.setItem('seen', r.last); } catch {} } else n = r.n;
  }
  tab.dataset.n = n || '';
}

// Ana səhifədə: kim daxil olub və nə etmək olar
async function greet() {
  const me = await whoami();
  if (location.hash.length > 1) return;
  $('hello').replaceChildren(...(me
    ? [el('b', { textContent: '👋 Xoş gəldin' }), el('small', { textContent: me.email }), el('small', { textContent: `⭐ Xal: ${me.points}` })]
    : [el('b', { textContent: 'Şəxsi seyf və mesajlar üçün hesab aç' }), el('a', { href: '#files', textContent: 'Daxil ol və ya qeydiyyatdan keç →' })]));
  $('hello').hidden = false;
}

$('showpass').onchange = () => { $('password').type = $('showpass').checked ? 'text' : 'password'; };
let searchTimer;
$('postq').oninput = () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => run(() => listPosts(Number(location.hash.split('/')[1]) || 0)), 300);
};

$('auth').onsubmit = (e) => {
  e.preventDefault();
  const action = e.submitter?.value || 'login';
  run(async () => {
    try {
      await api(action, { method: 'POST', body: JSON.stringify({ email: $('email').value, password: $('password').value, code: $('code').value, born: Number($('born').value) }) });
    } catch (err) {
      if (err.mfa) { $('code').hidden = false; $('code').focus(); }
      throw err;
    }
    $('password').value = $('code').value = '';
    $('code').hidden = true;
    $('showpass').checked = false;
    $('password').type = 'password';
    location.hash = '';
    say(action === 'register' ? 'Hesab yaradıldı. İndi seyfini qura bilərsən.' : 'Daxil oldun');
  });
};

$('upload').onsubmit = (e) => {
  e.preventDefault();
  run(async () => {
    const file = $('file').files[0];
    if (file.size > MAX) throw new Error('Fayl 10 MB-dan böyük olmamalıdır');
    say('Yoxlanılır...');
    const bad = SAFE.checkFile(file.name, new Uint8Array(await file.arrayBuffer()));
    if (bad) throw new Error(bad);
    say('Şifrələnir...');
    const { blob, key } = await encrypt(file);
    const { id } = await (await api(`files?hours=${$('hours').value}&max=${$('max').value}`, { method: 'POST', body: blob })).json();
    // Açar # işarəsindən sonradır: brauzer onu serverə göndərmir
    $('link').value = `${location.origin}/#f/${id}/${key}`;
    $('result').hidden = false;
    $('file').value = '';
    say('Hazırdır');
    await loadList();
  });
};

$('copy').onclick = () => run(async () => { await navigator.clipboard.writeText($('link').value); say('Kopyalandı'); });
$('logout').onclick = () => run(async () => {
  await api('logout', { method: 'POST' });
  window.WORLD?.leave();
  SEYF.lock();
  $('result').hidden = true; $('link').value = '';
  await show();
});

$('download').onclick = () => run(async () => {
  const [, id, key] = location.hash.split('/');
  const res = await api('download/' + id, { method: 'POST' });
  const { name, data } = await decrypt(await res.arrayBuffer(), key);
  if (name === '__mesaj__') {
    $('secretout').textContent = new TextDecoder().decode(data);
    $('secretout').hidden = false;
    $('download').hidden = true;
    return;
  }
  const bad = SAFE.checkFile(name, data);
  if (bad) throw new Error('Fayl bloklandı: ' + bad);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data]));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});

$('report').onclick = () => run(async () => {
  const reason = prompt('Şikayətin səbəbi:');
  if (!reason) return;
  await api('report/' + location.hash.split('/')[1], { method: 'POST', body: JSON.stringify({ reason }) });
  say('Şikayət göndərildi');
});

const std = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));

$('tip').onsubmit = (e) => {
  e.preventDefault();
  run(async () => {
    const { key } = await (await api('tip')).json();
    const pub = await crypto.subtle.importKey('spki', Uint8Array.from(atob(key), (c) => c.charCodeAt(0)),
      { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['encrypt']);
    const aes = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt']);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const body = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aes, new TextEncoder().encode($('tiptext').value));
    const wrapped = await crypto.subtle.encrypt({ name: 'RSA-OAEP' }, pub, await crypto.subtle.exportKey('raw', aes));
    await api('tip', { method: 'POST', body: JSON.stringify({ key: std(wrapped), iv: std(iv), body: std(body) }) });
    $('tiptext').value = '';
    say('Göndərildi');
  });
};

const account = async (route, extra = {}) => (await api(route, { method: 'POST',
  body: JSON.stringify({ password: $('curpass').value, code: $('curcode').value, ...extra }) })).json();
const clearAccount = () => { for (const id of ['curpass', 'curcode', 'nextpass', 'newcode', 'secret']) $(id).value = ''; };

$('mfasetup').onclick = () => run(async () => {
  const { secret, url } = await account('mfa-setup');
  $('secret').value = secret;
  $('otplink').href = url;
  $('mfabox').hidden = false;
});
$('mfaenable').onclick = () => run(async () => {
  const { codes } = await account('mfa-enable', { code: $('newcode').value });
  clearAccount();
  await show();
  $('codes').textContent = 'Bərpa kodları (yalnız indi görünür, yadda saxla):\n' + codes.join('\n');
  $('codes').hidden = false;
  say('MFA aktiv edildi');
});
$('mfadisable').onclick = () => run(async () => { await account('mfa-disable'); clearAccount(); await show(); say('MFA söndürüldü'); });
$('chpass').onclick = () => run(async () => { await account('password', { next: $('nextpass').value }); clearAccount(); say('Parol dəyişdirildi'); });
$('delacc').onclick = () => run(async () => {
  if (!confirm('Hesab və bütün fayllar silinəcək. Geri qaytarmaq olmur. Davam edilsin?')) return;
  await account('delete-account');
  SEYF.lock();
  clearAccount();
  await show();
  say('Hesab silindi');
});

$('search').oninput = () => {
  const q = $('search').value.trim().toLocaleLowerCase('az');
  const hits = [];
  if (q.length > 1) SECTIONS.forEach(([, items], i) => items.forEach((t) => {
    if (t.toLocaleLowerCase('az').includes(q)) hits.push(el('li', {}, el('a', { href: '#s' + i, textContent: t })));
  }));
  $('found').replaceChildren(...hits);
  $('found').hidden = !hits.length;
};

$('newpost').onsubmit = (e) => {
  e.preventDefault();
  run(async () => {
    const item = Number(location.hash.split('/')[1]);
    const k = KINDS[item];
    const prefix = k ? $('kind').value + ': ' : '';
    const price = k?.price && $('price').value ? ` · ${$('price').value} AZN` : '';
    await json('posts', 'POST', { item, title: (prefix + $('ptitle').value).slice(0, 120 - price.length) + price, body: $('pbody').value });
    $('newpost').reset();
    await showBoard(item);
  });
};
$('note').onsubmit = (e) => {
  e.preventDefault();
  run(async () => {
    const { blob, key } = await encrypt(new File([$('stext').value], '__mesaj__'));
    const { id } = await (await api('files?hours=24&max=1', { method: 'POST', body: blob })).json();
    $('slink').value = `${location.origin}/#f/${id}/${key}`;
    $('slink').hidden = false;
    $('stext').value = '';
    say('Linki kopyala. Yalnız bir dəfə açılır.');
  });
};

// Tətbiqdən çıxanda mesajlar bağlanır
document.addEventListener('visibilitychange', () => {
  if (document.hidden && location.hash.startsWith('#msgs')) { SEYF.lock(); show(); lastPage = ''; }
});

// Yönləndirmədə təzə mesaj silinməsin
window.onhashchange = () => { if (location.hash.length > 1) say(''); show(); };
build();
// seyf.js yüklənəndən sonra açılır
window.addEventListener('DOMContentLoaded', show);
