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
