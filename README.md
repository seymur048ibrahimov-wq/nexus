# NEXUS

Qanuni, məxfilik yönümlü platforma: şəxsi seyf, uçdan-uca şifrəli mesajlar, müvəqqəti fayl və mesaj linkləri, mövzu lövhələri.

## Railway-də işə salmaq
1. Servis → Settings → Source → Connect Repo, budaq `main`.
2. Variables: `NODE_ENV=production`, `TRUST_PROXY=1`, `DATA_DIR=/data`. Volume yolu: `/data`.
3. Deploy bitəndə saytın aşağısında versiya nömrəsi görünməlidir. Görünmürsə, köhnə kod işləyir.

Kod fork-dan götürülürsə: hər yenilikdən sonra GitHub-da **Sync fork → Update branch**.

## Məhdudiyyətlər
- Müstəqil təhlükəsizlik auditi keçməyib.
- Mesaj açarları (ECDH P-256) kvant kompüterinə davamlı deyil.
- Fayl filtri antivirus deyil.

## 2.1
- Sanal dünya: 3D park və ev, avatarlar, baş üstündə yazı, hava, səsli söhbət (WebRTC). Səs serverdən keçmir, qarşı tərəf IP ünvanını görə bilər. TURN serveri yoxdur, bəzi mobil şəbəkələrdə səs qoşulmaya bilər. Otaqlarda canlı moderator yoxdur.
- Video lenti: açıq videolar (MP4/WebM, 10 MB), bəyənmə, şikayət (3 şikayət gizlədir). Videonun məzmunu avtomatik yoxlanmır: ADMIN_EMAIL təyin edin.
- Mesaj bölməsi hər girişdə seyf parolunu (MFA aktivdirsə kodu da) istəyir. Mətn uçdan-uca şifrəlidir, amma server kimin kimə və nə vaxt yazdığını görür.
- three.js (MIT), lisenziya: public/three.LICENSE.txt
