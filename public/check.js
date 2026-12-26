'use strict';
// Kibertəhlükəsizlik alətləri: parol gücü, sızmış parol, şübhəli link
(function () {
  const COMMON = ['password', 'parol', '123456', 'qwerty', '111111', 'admin', 'salam', 'azerbaycan', 'iloveyou', 'abc123'];

  function strength(p) {
    const notes = [];
    const kinds = [/\p{Ll}/u, /\p{Lu}/u, /\d/, /[^\p{L}\d]/u].filter((r) => r.test(p)).length;
    let score = Math.min(p.length, 20) + kinds * 4;
    if (p.length < 12) notes.push('Ən azı 12 simvol olsun');
    if (kinds < 3) notes.push('Böyük-kiçik hərf, rəqəm və işarə qarışdır');
    if (COMMON.some((w) => p.toLowerCase().includes(w))) { score -= 15; notes.push('Çox işlənən söz və ya ardıcıllıq var'); }
    if (/(.)\1\1/.test(p)) { score -= 5; notes.push('Eyni simvol təkrarlanır'); }
    if (/(19|20)\d\d/.test(p)) { score -= 4; notes.push('İl (məsələn doğum ili) asan tapılır'); }
    const level = p.length < 10 || score < 22 ? 'Zəif' : p.length < 14 || score < 30 ? 'Orta' : 'Güclü';
    return { level, notes };
  }

  // k-anonimlik: xidmətə parol yox, onun SHA-1 izinin yalnız ilk 5 simvolu gedir
  async function leaked(p) {
    const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(p)))]
      .map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
    const res = await fetch('https://api.pwnedpasswords.com/range/' + hash.slice(0, 5), { headers: { 'Add-Padding': 'true' } });
    if (!res.ok) throw new Error('Yoxlama xidməti cavab vermir');
    const line = (await res.text()).split('\n').find((l) => l.startsWith(hash.slice(5) + ':'));
    return line ? Number(line.split(':')[1]) : 0;
  }

  // Link açılmır və heç yerə göndərilmir, yalnız ünvanın özünə baxılır
  function link(text) {
    let u;
    const s = text.trim();
    try { u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(s) ? s : 'https://' + s); } catch { return ['Bu ünvan düzgün deyil']; }
    const host = u.hostname, out = [];
    if (!['http:', 'https:'].includes(u.protocol)) return ['Bu sayt ünvanı deyil: açma'];
    if (/^http:/i.test(s)) out.push('Şifrəsiz bağlantıdır (http)');
    if (u.username || u.password) out.push('Ünvanda @ var: əsl sayt @ işarəsindən sonrakıdır');
    if (/^[\d.]+$/.test(host) || host.includes(':')) out.push('Sayt adı əvəzinə IP ünvanıdır');
    if (/(^|\.)xn--/.test(host)) out.push('Adda oxşar görünən xarici hərflər ola bilər');
    if (host.split('.').length > 4) out.push('Həddən artıq çox alt ad var');
    if (/(^|\.)(bit\.ly|tinyurl\.com|t\.co|goo\.gl|cutt\.ly|is\.gd|rb\.gy)$/.test(host)) out.push('Qısaldılmış linkdir: hara apardığı görünmür');
    if (/\.(tk|ml|ga|cf|gq|top|xyz|click|zip|mov)$/.test(host)) out.push('Fırıldaqda tez-tez işlənən domen sonluğudur');
    if (/\.(apk|exe|msi|bat|scr|cmd|jar)$/i.test(u.pathname)) out.push('Proqram faylı yükləyir');
    if (/login|verify|secure|update|bonus|gift|prize|wallet|hediyye|udus/i.test(host)) out.push('Adda tələsdirən və ya aldadan söz var');
    return out;
  }

  function page() {
    const box = $('check');
    const card = (title, hint, input, label, action) => {
      const result = el('p', { className: 'text' });
      const form = el('form', { className: 'card' }, el('b', { textContent: title }), el('small', { textContent: hint }), input, el('button', { textContent: label }), result);
      form.onsubmit = (e) => { e.preventDefault(); run(async () => { result.textContent = 'Yoxlanılır...'; try { result.textContent = await action(input.value); } catch { result.textContent = 'Yoxlamaq alınmadı. İnterneti yoxla.'; } }); };
      return form;
    };
    const secret = (placeholder) => el('input', { type: 'password', required: true, maxLength: 200, placeholder, autocomplete: 'off' });
    box.replaceChildren(
      card('🔑 Parol gücü', 'Parol cihazından çıxmır.', secret('Parolu yaz'), 'Gücünü yoxla', async (v) => {
        const r = strength(v);
        return `Nəticə: ${r.level}${r.notes.length ? '. ' + r.notes.join('. ') : ''}`;
      }),
      card('💧 Parol sızıbmı?', 'Parol göndərilmir: Have I Been Pwned xidmətinə yalnız onun izinin ilk 5 simvolu gedir.', secret('Parolu yaz'), 'Sızmanı yoxla', async (v) => {
        const n = await leaked(v);
        return n ? `⚠️ Bu parol sızmalarda ${n} dəfə görünüb. Dərhal dəyiş.` : 'Məlum sızmalarda tapılmadı. Bu, parolun güclü olduğu demək deyil.';
      }),
      card('🔗 Şübhəli link', 'Link açılmır. Yalnız ünvandakı xəbərdarlıq əlamətlərinə baxılır.', el('input', { required: true, maxLength: 500, placeholder: 'Linki bura yapışdır', autocomplete: 'off' }), 'Linkə bax', async (v) => {
        const out = link(v);
        return out.length ? '⚠️ ' + out.join('. ') : 'Açıq xəbərdarlıq əlaməti tapılmadı. Bu, linkin təhlükəsiz olduğuna zəmanət deyil.';
      }),
      el('div', { className: 'card' }, el('b', { textContent: '📧 E-poçtun sızıbmı?' }),
        el('a', { href: 'https://haveibeenpwned.com', target: '_blank', rel: 'noopener noreferrer', textContent: 'Have I Been Pwned saytında yoxla ↗' })));
  }
  window.CHECK = { page, link, strength };
})();
