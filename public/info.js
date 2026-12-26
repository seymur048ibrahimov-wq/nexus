'use strict';
// Hər istiqamətin qısa izahı və bir məsləhət. Sıra sections.js ilə eynidir.
const INFO = `
Adını açmadan yazışmaq. Özünü tanıdan təfərrüat yazsan, anonimlik itir.
Yalnız sənin və qarşı tərəfin oxuya bildiyi yazışma. Signal kimi açıq kodlu tətbiq seç.
Məzmunu şifrələnən poçt. Qarşı tərəf də şifrələməni dəstəkləməlidir.
Şəxsi nömrə istəməyən poçt ünvanı. Əsas poçtunla əlaqələndirmə.
Yalnız dəvət olunanların girdiyi otaqlar. Dəvət linkini açıq paylaşma.
Hamıya açıq söhbət otaqları. Orada yazdığını hər kəs oxuya bilər.
Mövzu üzrə uzunmüddətli müzakirə. Sualını aydın başlıqla yaz.
Dar çevrə üçün müzakirə. Qrupa kimin girəcəyinə nəzarət et.
İnternet üzərindən danışıq. Uçdan-uca şifrələməsi olan tətbiqə üstünlük ver.
Görüntülü danışıq. Ekranda və arxa fonda şəxsi məlumat görünməsin.
Faylı cihazında şifrələyib linklə göndər. Link olan hər kəs aça bilər.
Bir dəfə oxunan mesaj. Alan adam ekranın şəklini çəkə bilər.
Həqiqi ad göstərməyən profil. Başqa saytlardakı ləqəbini təkrarlama.
Jurnalistə təhlükəsiz müraciət. İş cihazından və iş şəbəkəsindən yazma.
Redaksiyanın adsız məlumat alması. Faylın gizli məlumatlarını (metadata) əvvəlcə sil.
Endirilən məhsulların satışı. Yalnız öz hazırladığın və ya satmağa icazən olanı sat.
Əşya alqı-satqısı. Malı görmədən əvvəlcədən pul göndərmə.
Bacarığını xidmət kimi təklif et. İşin həcmini və qiyməti əvvəlcədən yazılı razılaşdır.
Proqram və lisenziya satışı. Sındırılmış proqram satmaq qadağandır.
Loqo, dizayn və illüstrasiya işləri. Müəllif hüququnun kimə keçəcəyini razılaşdır.
Müəllifin öz kitabını satması. Başqasının kitabını icazəsiz yayma.
Dərs və kurs təklifi. Proqramı, müddəti və geri qaytarma şərtini yaz.
Saytlar üçün hostinq. Ehtiyat nüsxə və dəstək şərtlərini soruş.
Domen adı alqı-satqısı. Başqasının ticarət nişanına oxşar ad götürmə.
Virtual və fiziki server icarəsi. İstifadə qaydalarını oxu.
Aylıq ödənişli xidmətlər. Ləğv qaydasını ödənişdən əvvəl yoxla.
Ən yüksək təklifin qazandığı satış. Maksimum məbləğini əvvəlcədən müəyyən et.
Satıcının bütün məhsulları bir yerdə. Əlaqə və qaytarma qaydalarını göstər.
Alış-verişdə etibar üçün profil. Profildə lazımsız şəxsi məlumat saxlama.
Məhsula verilən qiymət. Yalnız ulduza yox, rəylərin mətninə də bax.
Alıcıların təcrübəsi. Gördüyünü yaz, sübutsuz ittiham irəli sürmə.
Problem olanda alıcının hüquqları. Çeki və yazışmanı saxla.
Tərəflər razılaşmayanda həll yolu. Faktları tarixlə yaz, lazım olsa rəsmi orqana müraciət et.
Pulu şərt yerinə yetənədək saxlayan xidmət. Azərbaycanda lisenziya tələbini araşdır.
Kripto açarlarını saxlayan tətbiq. Bərpa sözlərini heç kimə, heç bir sayta yazma.
Mübadilə haqqında məlumat. Burada alqı-satqı aparılmır, "zəmanətli gəlir" vədi fırıldaqdır.
Onlayn ödəniş vasitələri. Kart məlumatını yalnız rəsmi səhifədə daxil et.
Xeyriyyə üçün vəsait toplama. Təşkilatın hesabatını yoxlamadan ianə etmə.
Təkrarlanan ödənişlər. Bank çıxarışında naməlum abunə axtar.
Blokçeyndə avtomatik icra olunan kod. Audit olunmamış müqaviləyə pul qoyma.
Əməliyyat üçün bir neçə imza tələb edən pul kisəsi. Açarları ayrı yerlərdə saxla.
Xərcləri izləmək. Çıxarışları paylaşmazdan əvvəl hesab nömrələrini ört.
Rəqəmsal aktivlərin qorunması. Açar itsə, aktiv geri qayıtmaya bilər.
Qanuni, lisenziyalı vasitəçilər. Lisenziyanı tənzimləyicinin siyahısında yoxla.
Tor şəbəkəsində axtarış. Nəticələrin çoxu yoxlanmayıb, fayl endirmə.
Onion ünvanları siyahısı. Ünvanı rəsmi mənbə ilə tutuşdur, saxta nüsxələr çoxdur.
Faydalı saytların siyahısı. Tanımadığın linkə parol yazma.
Gündəlik xəbərlər. Vacib xəbəri ən azı iki mənbədən yoxla.
Müstəqil araşdırma yazıları. Müəllifin sübutlarına bax.
Elmi məqalələrin açıq arxivləri. arXiv və DOAJ-dan başla.
Pulsuz və qanuni kitablar. Project Gutenberg müəllif hüququ bitmiş əsərlər verir.
Proqram və cihaz sənədləri. İstehsalçının rəsmi sənədinə üstünlük ver.
Köhnə sənədlər və qəzetlər. Mənbəni və tarixi qeyd et.
Hamının istifadə edə biləcəyi statistika. Lisenziyasını yoxla.
Sual ver, cavab yaz. Əvvəlcə oxşar sualın olub-olmadığına bax.
Faydalı bilik paylaşımı. Başqasının şəxsi məlumatını yayma.
Kimliyi və yeri gizlədən brauzer. Yalnız torproject.org saytından yüklə.
Yalnız Tor ilə açılan xidmətlər. NEXUS-un onion ünvanı hələ yoxdur.
Faylları buluda şifrəli göndərmək. Açarı itirsən, fayl açılmır.
Müvəqqəti şifrəli link. Vaxt və yükləmə sayını az seç.
İnternet trafikini tunelə salır. VPN tam anonimlik vermir.
Axtarışını izləməyən sistemlər. DuckDuckGo ilə başla.
İzləyiciləri və reklamı kəsir. uBlock Origin açıq kodludur.
Cihaz xarab olsa, məlumat qalsın. Nüsxəni ayrı yerdə saxla və bərpanı sına.
Sənədin kimdən gəldiyini təsdiqləyir. Azərbaycanda ASAN İmza mövcuddur.
Hansı məlumatını kimə verdiyini izlə. Lazımsız icazələri söndür.
Hər sayta ayrı uzun parol. Parol meneceri və MFA işlət.
Hesab oğurluğundan qorunma. SMS kodunu heç kimə demə.
Bloklamaya qarşı davamlı rabitə. Yaşadığın yerin qanunlarını nəzərə al.
Yeni təhdidlər barədə məlumat. CISA xəbərdarlıqlarını izlə.
Sahə xəbərləri. Təcili yeniləmə xəbərini gecikdirmə.
İcazəli sınaq mühitində öyrənmə. Başqasının sisteminə icazəsiz toxunma.
Tapdığın boşluğu əvvəlcə sistem sahibinə bildir. Məlumat götürmə və yayma.
Şirkətlərin mükafatlı zəiflik proqramları. Yalnız qaydada göstərilən sərhəddə işlə.
Kodu açıq proqramlar. Rəsmi repozitoriyadan yüklə.
Təlim üçün qapalı mühit. Real şəbəkədən ayrı saxla.
Şübhəli faylı yoxlamaq. VirusTotal-a yüklənən fayl başqalarına görünə bilər, məxfi sənəd yükləmə.
Saxta sayt və mesajlar barədə xəbərdarlıq. Ünvanı hərf-hərf yoxla.
E-poçtun sızmada olubmu yoxla: Have I Been Pwned. Sızıbsa, parolu dəyiş.
Öz şəbəkəndə qeyri-adi hərəkəti izləmək. Yalnız icazən olan şəbəkədə.
Hücum baş verəndə: cihazı şəbəkədən ayır, sübutu saxla, mütəxəssisə müraciət et.
Öyrənmə materialları. OWASP ilə başla.
Ləqəblə ünsiyyət. Qarşındakının kim olduğunu bilmədiyini unutma.
Texnologiya barədə söhbət. Təcrübəni və sualını paylaş.
Oyunçular üçün müzakirə. Hesab satışı və hiylə proqramları qadağandır.
İctimai mövzularda fikir mübadiləsi. Təhqir və hədə olmaz.
Elmi mövzular. İddianı mənbə ilə əsaslandır.
Maraq dairəsi üzrə qruplar. İşlərini və məsləhətlərini paylaş.
Öz yazılarını dərc et. Başqasının mətnini öz adınla yayma.
Özün haqqında səhifə. Ev ünvanı və sənəd nömrəsi yazma.
İcmanın topladığı xəbərlər. Şayiəni fakt kimi yazma.
İstifadəçilərin hazırladığı məzmun. Yalnız öz hüququn olanı yerləşdir.
Onlayn dərslər. Khan Academy pulsuzdur.
Kod yazmağı öyrən. freeCodeCamp ilə hər gün bir az çalış.
Müdafiə yönümlü təlim. Yalnız icazəli laboratoriyada sına.
Dil öyrənmək. Duolingo və gündəlik danışıq məşqi.
İş təklif et və ya axtar. İşə görə əvvəlcədən pul istəyən elandan uzaq dur.
Evdən işləmək imkanları. Ödəniş şərtini yazılı al.
Usta və mütəxəssis axtarışı. Əvvəlki işlərinə bax.
Təcrübəli adamdan məsləhət. Tibbi və hüquqi məsələdə lisenziyalı mütəxəssisə müraciət et.
Canlı onlayn görüşlər. Vaxtı, mövzunu və qatılma qaydasını yaz.
Praktiki tapşırıq mühiti. Addımları və nəticəni qeyd et.
Saytın yalnız Tor ilə açılan versiyası. Server təhlükəsizliyi ayrıca qurulmalıdır.
Öz səhifəni yayımlamaq. HTTPS aktiv olsun.
Server qurmaq və saxlamaq. SSH açarı işlət, yeniləmələri gecikdirmə.
Faylları saxlamaq və bölüşmək. Giriş hüquqlarını məhdudlaşdır.
Sayt adının ünvana çevrilməsi. Domen hesabında MFA aç.
Məlumatı nizamlı saxlamaq. Ehtiyat nüsxə və şifrələmə vacibdir.
Proqramların bir-biri ilə əlaqəsi. API açarını koda və ya forumda yazma.
Təşkilat daxili qapalı şəbəkə. Giriş siyahısını vaxtaşırı yoxla.
Məlumatın bir neçə yerdə saxlanması. Yükləməzdən əvvəl şifrələ.
Sayt qurma alətləri. Sadə başla, sonra genişləndir.
Adını açmadan şikayət. Tarix və yer yaz, özünü tanıdan detalı yazma.
Jurnalistə sənəd ötürmək. Metadata-nı sil və təhlükəni əvvəlcə qiymətləndir.
Hüquqi sualın üçün yol göstərmə. Rəsmi qərar üçün vəkilə müraciət et.
İnsan hüquqları resursları: BMT və digər təşkilatlar.
Yardım istəmək və təklif etmək. Təcili təhlükədə 112-yə zəng et.
Dövlət və ictimai xərcləri izləmək. Yalnız yoxlanmış faktı paylaş.
İtkin barədə əvvəlcə polisə (102) xəbər ver. Ailənin razılığı olmadan məlumat yayma.
Yeni fırıldaq üsulları barədə xəbərdar et. Pul itirmisənsə, dərhal banka və polisə müraciət et.
`.trim().split('\n');
