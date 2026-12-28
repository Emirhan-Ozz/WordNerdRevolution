# Devir notu

## Veritabanı düzeni (27.12.2026): SQL yazmadan önce oku

Tablolar 27 Aralık 2026 16.40'ta `public` ve `private` yerine bölümlere (şema) taşındı. İşi Deniz yaptı; dosya HouseNerd deposunda: `supabase/migrations/20261227200000_nerdhouse_bolumler.sql`. Güncel durum aynı deponun `docs/devir.md` dosyasının başında yazar, veritabanına dokunmadan önce orası okunur.

- `nerdhouse`: profiles, user_recovery, follows, settings, attempts, avatar_items, backups.
- `wordnerd`: games, scores, words, daily_words, definitions, timed_runs, timed_clues, challenges ve challenge_*, chat_messages, whispers, notifications, notebook_entries, seasons, season_awards, achievement_list.
- Öbür dokuz oyunun verisi kendi bölümünde (`chessnerd`, `runnerd`, ...). Kullanıcı kimlikleri, şifreler ve oturumlar değişmedi.
- İşlevlerin yeri ve adı aynı (`public`, `private`); sitedeki `rpc` çağrıları değişmez. `public.profiles`, `notebook_entries`, `words` ve `definitions` artık görünüm (view): site ve Edge Function'lar okumaya devam eder.

**Kurallar**
1. Yeni SQL tabloyu yeni adıyla anar: `wordnerd.games`, `nerdhouse.profiles`.
2. Eski migration dosyaları ve `20261227200000` canlıda yeniden çalıştırılmaz.
3. Bir işlev değişecekse eski dosyadan kopyalanmaz; canlıdaki hâli `pg_get_functiondef` ile alınır, onun üstünde değiştirilir. Bu depodaki eski migration'lar tabloları hâlâ `public.` adıyla anar.
4. Geri alma dosyası (HouseNerd `supabase/tasima/geri.sql`) Deniz'e sorulmadan çalıştırılmaz.
5. `scripts/import_users.mjs` `user_recovery` ve `follows` tablolarını `public`'ten okur; bu ikisinin görünümü yok, betik yeni düzende çalışmaz.

**27 Aralık 18.38'de salt okuyarak bakıldı:** eski yerde tablo ve eski yere bakan işlev kalmadı, dört görünüm yerinde, satır sayıları sabahki yedekle aynı (yalnızca `games` iki yeni oyunla arttı). `anon` ve `authenticated` hiçbir tabloya doğrudan yazamıyor; settings, attempts, backups, avatar_items, timed_clues ve achievement_list onlara kapalı. Gece çalışan üç zamanlanmış iş taşımadan sonra henüz çalışmamıştı.

## Telefon turu (28.12.2026)

`mobil/telefon-klavyesi` dalı; HouseNerd deposunda aynı adlı dal var, ikisi birlikte yayınlanmalı. `?v=18`.

- Yönetim paneli NerdHouse'un ana ekranına taşındı: HouseNerd `web/assets/js/yonetim.js`. Buradaki `admin.js`, "Yönetim" düğmesi ve yazıları kaldırıldı; `admin.html` yalnızca oraya yönlendirir. SQL değişmedi, yetkiyi yine `admin_*` işlevleri denetler.
- Telefonda ve tablette harfler cihazın kendi klavyesinden yazılır (`play.js` `phoneKeyboard`, `WN.viewport`). Çizilen klavye yalnızca hangi harflerin denendiğini gösterir.
- Dar ekranda açılan sohbet tahtanın üstünü bütünüyle örter; arkasında kalan tuşlar basılabilir gibi görünmüyor.
- Telefon ısınmasın diye: Nerdy dururken seyrek çizilir, manzara tahta açıkken ve 15 saniye dokunulmayınca durur (`common.js`'in sonu, `html.dinlen`). `nerdy.js`'in çizim döngüsü HouseNerd'deki `ortak/js/nerdy.js` ile aynı kalmalı.
- `npm test`: `rls_anon.test.mjs` 31 denemede düşüyor. Tablolar 27 Aralık'ta bölümlere taşındı; test hâlâ eski adları soruyor ve 401/403 beklerken 404 (tablo yok) alıyor. Öbür testler geçiyor. Test yeni düzene göre yazılmalı.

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
1. Aşağıdaki denenmeyenler canlıda denenmeli.

**Karar bekleyenler:** yönetici şifresinin yeni sitede değiştirilmesi.

**Eski site kapandı:** InfinityFree hesabı (`wordnerd.gamer.free`) 24.12.2026'da Emirhan'ın onayıyla silindi; `data/` yedeği alınmadı, eski adres artık yönlendirmiyor. `docs/eski-site/` yalnızca kayıt için duruyor.

**Denenenler (PR #1 sırasında):** `npm test` (44 geçti, 1 atlandı). Bütün sayfalar yerel sahte sunucuyla üye, misafir ve yönetici olarak tarayıcıda gezildi. Sonraki tema commit'leri için kayıtlı bir test sonucu yok.
**Denenmeyenler:** canlı Supabase'te girişli kullanım, Realtime (canlı düello ve sohbet), yeni SQL'in veritabanında çalışması, gerçek telefon, `test:auth|challenge|social|define` (canlıda hesap açtıkları için).

**Taşınmayan:** oyun sonu "Nerdy'nin analizi" (gizli cevap listesini tarayıcıya vermeyi gerektirir).

## Son yayın: `profil-defter-sohbet` (24.12.2026)

Yayında: üç migration (`20261224150000_timed_pairs`, `20261224150100_whisper`, `20261224150200_avatar_items`) canlı veritabanında, dal `main`'e alındı (`10d8ccc`). Sonraki yayınlarda da sıra aynı: önce `npx supabase db push --remote --dry-run`, sonra `--yes`, en son `main`.

**İçinde ne var**
- Zamanlı mod: tek tahmin satırı, 2 hak, en fazla 2 aday, ilk denemede +3 puan; doğru cevabın süre ödülü +10 sn yerine +5 sn. Eski rekorlar eski kurallarla yapıldı.
- Fısıltı: sohbette `/msg ad mesaj`, `/w`, `/r`. Fısıltılar 30 gün sonra silinir ve yedeğe girer; engelleme özelliği yok.
- Kullanıcı aramada son 5 arama (tarayıcıda saklanır).
- Profil: kapak düzeni ve 26 arka plan (`banners.css`, `img/banners/`), yeniden çizilen avatar (`avatar.js`), yeni çerçeve türü, sekmeli düzenleyici, "Rastgele" düğmesi.
- Kelime defteri: kartlar, süzgeç ve sıralama, kart/liste görünümü, sesli okuma, 10 soruluk çalışma turu. Çalışma ilerlemesi tarayıcıda saklanır.
- Nerdy: `nerdy.js` SVG kukla (25 hareket, 14 kıyafet `OUTFITS`, en yakın `[data-theme]`'e göre giyinir), `nerdylife.js` davranışlar (tıklama, kart arkasından bakma, sayfa altında gezme, şifrede göz kapama, uyku, ipuçları). Ayarlar > "Nerdy gezinsin" gezinmeyi ve ipuçlarını kapatır. Eski `img/nerdy/*.webp` silindi. Yeni tema eklenince `OUTFITS`'e kıyafeti de eklenir.

**Denenenler:** `npm test` (44 geçti, 1 atlandı); `supabase/tests` içinden `board`, `social`, `auth`, `admin`, `challenge`, `game`, `rls_authenticated` yerel veritabanında geçti; tr/en anahtarları eşit; yerel sunucuda masaüstü ve telefon genişliği, açık ve koyu temalar, İngilizce, misafir, "hareketi azalt".
**Canlıda bakılan:** giriş ve Hakkında sayfaları, bütün dosyaların gelmesi.
**Denenmeyenler:** canlıda girişli kullanım (profil düzenleyici, defter, fısıltı, zamanlı mod), Realtime (fısıltının anında düşmesi dahil), gerçek telefon.

**SQL injection denetimi (24.12.2026):** açık bulunmadı. İstemci yalnızca parametreli RPC çağırıyor; dinamik SQL yalnızca sabit tablo adlarıyla (`private.make_backup`, içe aktarma) ve migration sırasında çalışıyor. Yerel kopyada saldırı metinleri denendi, hepsi düz yazı sayıldı.

**Yerel araçlar** (git dışında, bu bilgisayarda `.yerel/`): `art/bn0.mjs`, `bn1.mjs`, `bn2.mjs` arka planları yeniden çizer; `pgm/serve.mjs <port>` siteyi gerçek SQL ile yerelde açar (hazır veritabanı `snap2.tar`; `?as=ali|boss|misafir`, `npm install` ister).

## Giriş penceresi (27.12.2026): yayında

Giriş ekranı kalktı; oyun girmeden açılır. Yalnızca `web/` değişti, SQL ve Edge Function yok. Dal `giris-penceresi` 27 Aralık 2026'da `main`'e alındı.

- `assets/js/signin.js` (yeni): giriş ve kayıt penceresi, oturum isteyen sayfada çıkan "Bu sayfa için giriş gerekiyor" ekranı. `login.html` ve `register.html` bağlantıları bu pencereyi açar; iki dosya yalnızca dışarıdan gelen eski bağlantıları `#giris` / `#kayit` ile yönlendirir.
- Misafir hesabı ilk tahminde (`WN.enter`, `auth.js`), zamanlı modda "Başla"ya basınca açılır. O ana kadar tahta tarayıcıda boş durur (`blank`, `game.js`) ve sunucudan oyun istenmez.
- Liderlik, arama, profil, sohbet ve düellolar giriş ya da misafir oturumu ister: RPC'ler oturumsuz çağrıya veri vermez. Girmeden görünmeleri istenirse SQL değişikliği gerekir.
- "Admin girişi" sekmesi kalktı; rol girişten sonra sunucudan okunur, yöneticide 30 dakika kuralı sürer.
- Çıkış ana sayfaya döner. Süresi dolan ya da düşen oturumda sayfa giriş penceresiyle açılır.
- Kurtarma kodu "Not aldım" denene kadar pencerede kalır; sayfa yenilenirse yeniden gösterilir.

**Denenenler:** sahte sunucuyla başsız Chrome'da 60 denetim (ziyaretçi, misafir, üye, yönetici, kayıt, kopuk ağ, 30 dakika, eski bağlantılar, İngilizce, 320-1280 piksel, HouseNerd düğmeleriyle üst menü).
**Denenmeyenler:** gerçek Supabase, davetle gelen misafirin canlı düellosu, gerçek telefon, Safari ve Firefox.

## Kod düzeni
- `boot.js` `<head>` içinde çizimden önce çalışır (tema, dil, oturum özeti), `layout.js` üst menüyü çizer; geri kalan betikler `defer`.
- Metinler `assets/js/lang/tr.js` ve `en.js`; sayfa yalnızca kendi dilini indirir. Yeni anahtar iki dosyaya da eklenir.
- Simgeler tek dosyada: `assets/img/icons.svg`, betikte `WN.icon('ad')`.
- CSS ya da betik değişince HTML dosyalarındaki `?v=` sayısı artırılır; yoksa tarayıcı eski dosyayı kullanabilir.
- `innerHTML` ile basılan her parçadan sonra `WN.paint(kutu)` çağrılır (metin, avatar, Nerdy).

## Bilinmesi gerekenler
- Kurallar, ortam ve şema: `docs/devir-briefi.md` (bölüm 2, 3, 6). Oradaki dal bilgisi ve "yeni oturuma ilk mesaj" eskidir; güncel durum bu dosyadadır.
- Repoda Deniz de çalışıyor: işe başlamadan `git pull`.
- `main`'e giden her `web/**` değişikliği siteyi hemen yayınlar.
