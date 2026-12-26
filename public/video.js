'use strict';
// Video lenti səhifəsi
(function () {
  let watcher = null;
  function stop() {
    watcher?.disconnect(); watcher = null;
    $('video').replaceChildren();
  }
  async function page() {
    const box = $('video');
    stop();
    const me = await whoami();
    if (!me) return box.append(el('a', { href: '#files', textContent: 'Video lenti üçün əvvəlcə daxil ol' }));
    const rows = await json('feed');
    const input = el('input', { type: 'file', accept: 'video/mp4,video/webm,video/quicktime', required: true });
    const caption = el('input', { maxLength: 150, placeholder: 'Video haqqında (istəyə görə)' });
    const agree = el('input', { type: 'checkbox', required: true });
    const form = el('form', { className: 'card' }, el('b', { textContent: '🎬 Video paylaş' }), input, caption,
      el('label', { className: 'check' }, agree, 'Yaşım 18-dən çoxdur, video mənimdir, açıq-saçıq və zorakı deyil'),
      el('small', { textContent: 'Bura qoyulan videonu daxil olan hər kəs görür. Şəxsi video üçün seyfdən istifadə et.' }),
      el('button', { textContent: 'Hamıya paylaş' }), el('a', { href: '#safe', textContent: '🗄️ Şəxsi videonu seyfə qoy' }));
    form.onsubmit = (e) => {
      e.preventDefault();
      run(async () => {
        const f = input.files[0];
        if (f.size > MAX) throw new Error('Video 10 MB-dan böyük olmamalıdır');
        say('Yüklənir...');
        await api(`feed?adult=1&caption=${encodeURIComponent(caption.value)}`, { method: 'POST', body: f });
        say('Paylaşıldı');
        await page();
      });
    };
    const button = (text, fn, className = 'ghost') => el('button', { type: 'button', textContent: text, className, onclick: () => run(fn) });
    const cards = rows.map((r) => {
      const player = el('video', { src: 'api/feed/video/' + r.id, controls: true, loop: true, muted: true, playsInline: true, preload: 'metadata' });
      let liked = !!r.liked, count = r.likes;
      const heart = button('', async () => {
        await json('feed/like/' + r.id, 'POST', {});
        liked = !liked; count += liked ? 1 : -1; draw();
      });
      const draw = () => { heart.textContent = `${liked ? '❤️' : '🤍'} ${count}`; };
      draw();
      const row = el('div', { className: 'row' }, heart);
      if (!r.mine) row.append(el('a', { href: '#msgs/' + r.user_id, textContent: '✉️ Yaz' }),
        button('Şikayət', async () => { await json('feed/flag/' + r.id, 'POST', {}); say('Şikayət qeydə alındı'); }));
      if (r.mine || me.admin) row.append(button('Sil', async () => {
        if (!confirm('Video silinsin?')) return;
        await json('feed/item/' + r.id, 'DELETE'); await page();
      }, 'danger'));
      if (me.admin && (r.flags || r.hidden)) row.append(button('Saxla', async () => { await json('feed/keep/' + r.id, 'POST', {}); await page(); }),
        button('Müəllifi blokla', async () => { if (confirm('Müəllif bloklansın?')) { await json('feed/ban/' + r.id, 'POST', {}); await page(); } }, 'danger'));
      return el('article', { className: 'card' }, el('small', { textContent: `İstifadəçi #${r.user_id} · ${when(r.created)}${r.hidden ? ' · gizlədilib' : ''}` }),
        player, el('p', { className: 'text', textContent: r.caption }),
        ...(r.fans.length ? [el('small', {}, 'Bəyənənlər: ', ...r.fans.flatMap((id) => [el('a', { href: '#msgs/' + id, textContent: '#' + id }), ' ']))] : []), row);
    });
    box.replaceChildren(form, ...(cards.length ? cards : [el('p', { textContent: 'Hələ video yoxdur. İlk videonu sən paylaş.' })]));
    // Ekranda görünən video oynayır, qalanı dayanır
    watcher = new IntersectionObserver((list) => list.forEach((x) => {
      if (x.intersectionRatio > 0.7) x.target.play().catch(() => {});
      else x.target.pause();
    }), { threshold: [0, 0.7] });
    box.querySelectorAll('video').forEach((v) => watcher.observe(v));
  }
  window.VIDEO = { page, stop };
})();
