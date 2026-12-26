'use strict';
// Dil seçimi. Açar Azərbaycan mətnidir, sıra: en, ru, tr. İstifadəçilərin yazdığı mətn tərcümə olunmur.
(function () {
  const T = {
    'Ağ veb: məxfi və qanuni': ['White web: private and legal', 'Белый веб: приватно и законно', 'Beyaz web: gizli ve yasal'],
    '🛡️ Ağ veb: məxfi və qanuni': ['🛡️ White web: private and legal', '🛡️ Белый веб: приватно и законно', '🛡️ Beyaz web: gizli ve yasal'],
    'Parolu göstər': ['Show password', 'Показать пароль', 'Parolayı göster'], 'Paylaşımlarda axtar...': ['Search posts...', 'Поиск по постам...', 'Paylaşımlarda ara...'],
    'Heç nə tapılmadı.': ['Nothing found.', 'Ничего не найдено.', 'Hiçbir şey bulunamadı.'], '👋 Xoş gəldin': ['👋 Welcome', '👋 Добро пожаловать', '👋 Hoş geldin'],
    'Şəxsi seyf və mesajlar üçün hesab aç': ['Create an account for your safe and messages', 'Создайте аккаунт для сейфа и сообщений', 'Kasa ve mesajlar için hesap aç'],
    'Daxil ol və ya qeydiyyatdan keç →': ['Log in or sign up →', 'Войти или зарегистрироваться →', 'Giriş yap veya kayıt ol →'],
    '🔒 Seyfi aç': ['🔒 Open safe', '🔒 Открыть сейф', '🔒 Kasayı aç'], '🔐 Seyf yarat': ['🔐 Create safe', '🔐 Создать сейф', '🔐 Kasa oluştur'],
    'Aç': ['Open', 'Открыть', 'Aç'], 'Yarat': ['Create', 'Создать', 'Oluştur'], 'Parolu təkrar yaz': ['Repeat password', 'Повторите пароль', 'Parolayı tekrar yaz'],
    'Seyf parolu (ən azı 10 simvol)': ['Safe password (10+ characters)', 'Пароль сейфа (от 10 символов)', 'Kasa parolası (en az 10 karakter)'],
    'Seyf parolu yalnız bu cihazda işlənir.': ['The safe password is used only on this device.', 'Пароль сейфа используется только на этом устройстве.', 'Kasa parolası yalnız bu cihazda kullanılır.'],
    'Giriş parolundan fərqli parol seç. Unutsan, seyfdəkiləri heç kim, biz də, qaytara bilməz.': ['Use a different password from your login. If you forget it, nobody, including us, can recover the contents.', 'Выберите пароль, отличный от пароля входа. Если забудете, никто, включая нас, не восстановит данные.', 'Giriş parolasından farklı bir parola seç. Unutursan kimse, biz de, geri getiremez.'],
    '🗄️ Şəxsi seyf': ['🗄️ Private safe', '🗄️ Личный сейф', '🗄️ Özel kasa'], 'Seyfə qoy': ['Save to safe', 'Положить в сейф', 'Kasaya koy'],
    'və ya gizli qeyd yaz': ['or write a secret note', 'или напишите секретную заметку', 'veya gizli not yaz'], '🔒 Seyfi bağla': ['🔒 Lock safe', '🔒 Закрыть сейф', '🔒 Kasayı kilitle'],
    '💬 Şifrəli mesajlar': ['💬 Encrypted messages', '💬 Зашифрованные сообщения', '💬 Şifreli mesajlar'], 'Kimə: istifadəçi nömrəsi': ['To: user number', 'Кому: номер пользователя', 'Kime: kullanıcı numarası'],
    'Mesaj': ['Message', 'Сообщение', 'Mesaj'], 'Cavab yaz': ['Reply', 'Ответить', 'Yanıtla'], '✉️ Müəllifə gizli yaz': ['✉️ Message the author', '✉️ Написать автору', '✉️ Yazara gizli yaz'],
    'Kömək lövhəsi': ['Help board', 'Доска помощи', 'Yardım panosu'], 'Rəsmi müraciət': ['Official report', 'Официальное обращение', 'Resmi başvuru'],
    'Sanal dünya': ['Virtual world', 'Виртуальный мир', 'Sanal dünya'],
    'Video lenti': ['Videos', 'Видео', 'Videolar'],
    'Kiber yoxlama': ['Cyber check', 'Киберпроверка', 'Siber kontrol'],
    'Ana': ['Home', 'Главная', 'Ana'], 'Lent': ['Feed', 'Лента', 'Akış'], 'Gizli': ['Secret', 'Секрет', 'Gizli'], 'Hesabım': ['Account', 'Аккаунт', 'Hesabım'], 'Seyf': ['Safe', 'Сейф', 'Kasa'],
    'Şəxsi seyf': ['Private safe', 'Личный сейф', 'Özel kasa'], 'Mesajlar': ['Messages', 'Сообщения', 'Mesajlar'],
    '120 istiqamətdə axtar...': ['Search 120 topics...', 'Поиск по 120 темам...', '120 konuda ara...'],
    '← Ana səhifə': ['← Home', '← Главная', '← Ana sayfa'],
    'Son paylaşımlar': ['Latest posts', 'Новые посты', 'Son paylaşımlar'], 'Gizli mesaj': ['Secret message', 'Секретное сообщение', 'Gizli mesaj'],
    'Fayllar': ['Files', 'Файлы', 'Dosyalar'], 'Anonim xəbərdarlıq': ['Anonymous tip', 'Анонимное сообщение', 'Anonim ihbar'],
    'Ünsiyyət və yazışma': ['Communication', 'Общение', 'İletişim'], 'Ticarət və satış': ['Trade', 'Торговля', 'Ticaret'],
    'Maliyyə və ödəniş': ['Finance and payments', 'Финансы и платежи', 'Finans ve ödeme'], 'İnformasiya və axtarış': ['Information and search', 'Информация и поиск', 'Bilgi ve arama'],
    'Məxfilik və təhlükəsizlik': ['Privacy and security', 'Приватность и защита', 'Gizlilik ve güvenlik'],
    'Kibertəhlükəsizlik və texnologiya': ['Cybersecurity and tech', 'Кибербезопасность и технологии', 'Siber güvenlik ve teknoloji'],
    'İcma və sosial platformalar': ['Community', 'Сообщество', 'Topluluk'], 'Təhsil və iş': ['Education and work', 'Учёба и работа', 'Eğitim ve iş'],
    'Hostinq və infrastruktur': ['Hosting and infrastructure', 'Хостинг и инфраструктура', 'Hosting ve altyapı'],
    'Hüquq, yardım və ictimai maraq': ['Law, help and public interest', 'Право и помощь', 'Hukuk ve yardım'],
    'Təhlükəsizlik dərsləri': ['Security lessons', 'Уроки безопасности', 'Güvenlik dersleri'], 'Qaydalar': ['Rules', 'Правила', 'Kurallar'],
    'Daxil ol və ya qeydiyyatdan keç': ['Log in or sign up', 'Вход или регистрация', 'Giriş yap veya kayıt ol'],
    'Yeni istifadəçi e-poçt və parol yazıb "Qeydiyyat" düyməsini basır.': ['New here? Enter email and password, then press "Sign up".', 'Впервые? Введите почту и пароль, нажмите «Регистрация».', 'Yeni misin? E-posta ve parola yazıp "Kayıt ol"a bas.'],
    'E-poçt': ['Email', 'Эл. почта', 'E-posta'], 'Parol (ən azı 10 simvol)': ['Password (10+ characters)', 'Пароль (от 10 символов)', 'Parola (en az 10 karakter)'],
    'Daxil ol': ['Log in', 'Войти', 'Giriş yap'], 'Qeydiyyat': ['Sign up', 'Регистрация', 'Kayıt ol'], 'Çıxış': ['Log out', 'Выйти', 'Çıkış'],
    'Müddət': ['Duration', 'Срок', 'Süre'], '1 saat': ['1 hour', '1 час', '1 saat'], '24 saat': ['24 hours', '24 часа', '24 saat'], '7 gün': ['7 days', '7 дней', '7 gün'],
    'Neçə dəfə yüklənə bilər': ['Download limit', 'Сколько раз можно скачать', 'İndirme sınırı'],
    'Şifrələ və paylaş': ['Encrypt and share', 'Зашифровать и поделиться', 'Şifrele ve paylaş'], 'Kopyala': ['Copy', 'Копировать', 'Kopyala'],
    'Link yalnız indi göstərilir, kopyala:': ['The link is shown only now, copy it:', 'Ссылка показывается только сейчас:', 'Bağlantı yalnız şimdi gösterilir:'],
    'Fayllarım': ['My files', 'Мои файлы', 'Dosyalarım'], 'Sil': ['Delete', 'Удалить', 'Sil'],
    'Hesab və təhlükəsizlik': ['Account and security', 'Аккаунт и защита', 'Hesap ve güvenlik'],
    'Paylaş': ['Post', 'Опубликовать', 'Paylaş'], 'Başlıq': ['Title', 'Заголовок', 'Başlık'], 'Göndər': ['Send', 'Отправить', 'Gönder'],
    'Şərh yaz': ['Write a comment', 'Напишите комментарий', 'Yorum yaz'], 'Şikayət et': ['Report', 'Пожаловаться', 'Şikayet et'],
    'Hələ paylaşım yoxdur.': ['No posts yet.', 'Пока нет постов.', 'Henüz paylaşım yok.'],
    'Paylaşmaq üçün daxil ol': ['Log in to post', 'Войдите, чтобы писать', 'Paylaşmak için giriş yap'],
    'Birdəfəlik gizli mesaj': ['One-time secret message', 'Одноразовое секретное сообщение', 'Tek kullanımlık gizli mesaj'],
    'Şifrələ və link yarat': ['Encrypt and create link', 'Зашифровать и создать ссылку', 'Şifrele ve bağlantı oluştur'],
    'Yüklə və aç': ['Download and open', 'Скачать и открыть', 'İndir ve aç'], 'Sənə şifrəli fayl göndərilib.': ['You received an encrypted file.', 'Вам прислали зашифрованный файл.', 'Sana şifreli dosya gönderildi.'],
  };
  const LANGS = ['az', 'en', 'ru', 'tr'];
  let lang = 'az';
  try { lang = localStorage.getItem('lang') || (navigator.language || 'az').slice(0, 2); } catch {}
  if (!LANGS.includes(lang)) lang = 'en';
  const i = LANGS.indexOf(lang) - 1;
  const tr = (s) => (Object.hasOwn(T, s.trim()) ? s.replace(s.trim(), T[s.trim()][i]) : s);

  const select = document.getElementById('lang');
  select.value = lang;
  select.onchange = () => { try { localStorage.setItem('lang', select.value); } catch {} location.reload(); };
  document.documentElement.lang = lang;
  if (i < 0) return;

  function walk(node) {
    if (node.nodeType === 3) { const v = tr(node.nodeValue); if (v !== node.nodeValue) node.nodeValue = v; return; }
    if (node.nodeType !== 1 || node.matches('.text, #secretout, a.card b, script')) return;
    if (node.placeholder) node.placeholder = tr(node.placeholder);
    node.childNodes.forEach(walk);
  }
  walk(document.body);
  new MutationObserver((list) => list.forEach((m) => m.addedNodes.forEach(walk))).observe(document.body, { childList: true, subtree: true });
})();
