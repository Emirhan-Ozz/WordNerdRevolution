# Devir notu

## Şu anki durum (24.12.2026)

**Dal:** `main`. Yeni görünüm (PR #1) 24 Aralık 12.14'te birleştirildi ve yayında: https://emirhan-ozz.github.io/WordNerdRevolution/. `asama-0-1` ve `tasarim-yenileme` eski dallar; işe `main`'den başlanır.

**Bitti**
- Bütün sayfaların yeni görünümü; 14 tema (3'ü özel gün teması), renk körü modu, telefon düzeni ve Nerdy.
- Kelimede olmadığı belli olan (gri) harfler yazılabiliyor. İsteyen Ayarlar > "Gri harfleri kilitle" ile kendi tarayıcısında kilitler.
- Silme ve geri alınamaz işlemler, kaydedilmemiş form ve siteden çıkış onay penceresiyle soruluyor.
- Liderlik, arama ve defter sayfa yenilenmeden çalışıyor.
- Tema seçicisinde ve Hakkında sayfasında her temanın resimli simgesi, adın solunda; renk şeritleri kaldırıldı.
- Toprak, Neon, Orman, Altın, Okyanus, Granit, Yakut, Retro Dalga ve Yıldız Tozu için yeni manzaralar: `web/assets/img/scenes/`, `web/assets/css/scenery.css` (`56df448`, `652d471`).
- Özel gün temaları: `xmas` (24-31 Aralık), `ekim29` (29 Ekim), `nisan23` (23 Nisan). Site o günlerde (Türkiye saati) herkese o temayla açılır; o gün başka tema seçenin seçimi o özel gün boyunca geçerlidir, sonra herkes kendi temasına döner. Ayarlar > "Özel gün temalarını aç" ile bütün yıl seçilebilirler. Tarihler `boot.js` `HOLIDAYS`, manzaralar `holidays.css`.
- Üst menüdeki göz düğmesi (`.view-btn`, 404'te sağ üstte) ekrandaki her şeyi gizler, yalnızca tema kalır; yeniden basınca ya da Esc ile geri gelir. Sayfa değişince kapanır.
- Retro Dalga'da güneşe giden, şerit değiştiren araba (`retro-car.svg`).
- Küfür filtresi masum kelimeleri engellemiyor (`text_banned`); oynanmamış ve yalnızca misafire karşı seriler sıralamaya girmiyor; misafir metinleri düzeldi; bağlantı kopunca oyun yeniden deneniyor.
- Girişte "Beni hatırla", "Sıra sende" bildirimi, rövanş düğmesi ve defterde kelime çalışma.
- Bütün migration dosyaları (`20261224140000_challenge_turn.sql` dahil) canlı veritabanında ve kayıtlı.

**Sıradaki**
1. Aşağıdaki "Yarım kalan iş" bölümü.
2. Aşağıdaki denenmeyenler canlıda denenmeli.

**Karar bekleyenler:** InfinityFree ne zaman kapatılacak; yönetici şifresinin yeni sitede değiştirilmesi.

**Denenenler (PR #1 sırasında):** `npm test` (44 geçti, 1 atlandı). Bütün sayfalar yerel sahte sunucuyla üye, misafir ve yönetici olarak tarayıcıda gezildi. Sonraki tema commit'leri için kayıtlı bir test sonucu yok.
**Denenmeyenler:** canlı Supabase'te girişli kullanım, Realtime (canlı düello ve sohbet), yeni SQL'in veritabanında çalışması, gerçek telefon, `test:auth|challenge|social|define` (canlıda hesap açtıkları için).

**Taşınmayan:** oyun sonu "Nerdy'nin analizi" (gizli cevap listesini tarayıcıya vermeyi gerektirir).

## Yarım kalan iş: dal `profil-defter-sohbet` (24.12.2026, ara verildi)

`main`'den (`33e1b5a`) açıldı, yalnızca yerelde; push edilmedi, canlı veritabanına bir şey uygulanmadı. **Bu hâliyle yayınlanmaz:** yeni `banners.css` her arka planda dört `<i>` katmanı bekliyor, `profile.js` bunları henüz basmıyor; profil başlığı bu dalda bozuk görünür.

**Biten**
- Zamanlı mod: tek tahmin satırı, 2 hak, en fazla 2 aday, ilk denemede +3 puan; doğru cevabın süre ödülü +10 sn yerine +5 sn (`20261224150000_timed_pairs.sql`). Eski rekorlar eski kurallarla yapıldı.
- Fısıltı: sohbette `/msg ad mesaj`, `/w`, `/r` (`20261224150100_whisper.sql`, `sohbet.js`, `social.js`). Fısıltılar 30 gün sonra silinir; engelleme özelliği yok.
- Kullanıcı aramada son 5 arama (`WN.searches`, `suggest.js`; tarayıcıda saklanır).
- Profil arka planı çizimleri: eski 13'ü yeniden çizildi (`none` dahil), 13 yeni: istanbul, balloons, sakura, city, sunset, forest, snow, rain, library, rocket, desert, arcade, fireworks. Çizimler `web/assets/img/banners/`, yerleşim ve hareket `banners.css`. Ayrı bir deneme sayfasında yalnızca masaüstü genişliğinde bakıldı.

**Kalan, sırayla**
1. Arka planları bağla: `profile.js` içinde `headCard` ve `editorCard` arka plana dört `<i>` bassın. Profil başlığı kapak düzenine geçsin: üstte sahne (masaüstü yaklaşık 230 px, telefon 150 px), avatar alt kenara binsin, yazılar altta düz zeminde. 13 yeni adın metinleri (`item_banner_*`, tr ve en) ve veritabanı kaydı (`private.avatar_items`; hangileri kilitli olacak belli değil) eklensin.
2. Avatarı yeniden çiz (`avatar.js`): yüz, saç, kıyafet, şapka, gözlük, manzaralı arka planlar; her türe yeni parçalar ve yeni `frame` (çerçeve) türü. Yeni tür için `private.clean_avatar` listesi de genişler. Tek migration: `20261224150200_avatar_items.sql`. Düzenleyicide sekmeler, canlı önizleme, "Rastgele" düğmesi.
3. Kelime defteri: sayılar (toplam, TR, EN, öğrenilen), kart ızgarası, seviye çubukları, arama ve süzgeçler, sıralama, kart/liste seçimi, açılır ekleme formu, yenilenmiş çalışma ekranı.
4. Testler: `npm test`, bütün `supabase/tests` (`board`, `social`, `auth` geçti; `admin` ve `npm test` bu dalda çalıştırılmadı), tr/en anahtar eşitliği, telefon, açık tema, İngilizce, misafir. `?v=11` → `?v=11`.
5. Emirhan'ın sorusu: "verilerimize SQL injection yapılabilir mi, veriler hangi bilgisayar parçasında, RAM'de mi?" Önce migration'lardaki dinamik SQL (`execute format`), RPC'ler, Edge Function'lar ve `scripts/` denetlenecek, sonra sade dille cevaplanacak.
6. Yayın Emirhan'ın onayıyla: önce veritabanı (`npx supabase db push`), sonra `main`.

**Yerel araçlar** (git dışında, bu bilgisayarda `.yerel/`): `art/bn0.mjs`, `bn1.mjs`, `bn2.mjs` arka planları yeniden çizer; `pgm/serve.mjs <port>` siteyi gerçek SQL ile yerelde açar (hazır veritabanı `snap2.tar`; `?as=ali|boss|misafir`, `npm install` ister), `pgm/bannertest.mjs` bütün arka planları `web/_bn.html` sayfasında gösterir (commitlenmez).

## Kod düzeni
- `boot.js` `<head>` içinde çizimden önce çalışır (tema, dil, oturum özeti, girişe yönlendirme), `layout.js` üst menüyü çizer; geri kalan betikler `defer`.
- Metinler `assets/js/lang/tr.js` ve `en.js`; sayfa yalnızca kendi dilini indirir. Yeni anahtar iki dosyaya da eklenir.
- Simgeler tek dosyada: `assets/img/icons.svg`, betikte `WN.icon('ad')`.
- CSS ya da betik değişince HTML dosyalarındaki `?v=` sayısı artırılır; yoksa tarayıcı eski dosyayı kullanabilir.
- `innerHTML` ile basılan her parçadan sonra `WN.paint(kutu)` çağrılır (metin, avatar, Nerdy).

## Bilinmesi gerekenler
- Kurallar, ortam ve şema: `docs/devir-briefi.md` (bölüm 2, 3, 6). Oradaki dal bilgisi ve "yeni oturuma ilk mesaj" eskidir; güncel durum bu dosyadadır.
- Repoda Deniz de çalışıyor: işe başlamadan `git pull`.
- `main`'e giden her `web/**` değişikliği siteyi hemen yayınlar.
