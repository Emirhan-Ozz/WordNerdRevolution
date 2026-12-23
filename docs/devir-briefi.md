# WordNerdRevolution devir brief'i

Son güncelleme: 2026-12-23 · Durum: bütün aşamalar bitti; site 2026-12-23 akşamı yayına alındı.

Bu dosya, işe yeni bir Claude Code oturumunda (masaüstü uygulaması) kaldığı yerden devam etmek içindir. Ana plan `docs/supabase-gecis.md` dosyasındadır; önce onu, sonra bu dosyayı baştan sona oku. İkisi çelişirse bu dosya geçerlidir. Kök klasördeki "WordNerd Supabase geçiş brief'i.md" eski bir kopyadır, dikkate alma.

## 1. Proje

WordNerd, PHP 8 + JSON dosyalarından statik HTML/CSS/JS + Supabase yapısına taşınıyor. Arayüz ve davranış aynı kalır; veri katmanı ve sunucu mantığı değişir. Eski site, taşıma bitene kadar InfinityFree'de çalışır.

## 2. Çalışma ortamı

| Ne | Nerede / değer |
| --- | --- |
| Çalışma klasörü | `C:\xampp\htdocs\WordNerdRevolution` |
| Repo | `https://github.com/Emirhan-Ozz/WordNerdRevolution` (herkese açık) |
| Çalışılan dal | `asama-0-1` (Aşama 7'ye kadar GitHub'da). `main` hâlâ ilk yüklemede |
| PHP referansı | `C:\xampp\htdocs\WordNerd-referans` (`Emirhan-Ozz/WordNerd` klonu, yalnızca okunur) |
| Eski yerel site | `C:\xampp\htdocs\WordNerd` (dokunulmaz) |
| Canlı yedek | `C:\xampp\htdocs\WordNerd\data\backups\canli-2026-12-22\` (tek yedek, yalnızca okunur) |
| Supabase projesi | ref `zxpyncdaylrmxkyutmkb`, Postgres 17, `https://zxpyncdaylrmxkyutmkb.supabase.co` |
| Supabase MCP | Kökteki `.mcp.json`; yalnızca bu projeye erişir |
| Sistem | Windows 10, Node 24, Git Bash ve PowerShell 5.1 |
| Kurulu olmayanlar | Docker (`supabase start` çalışmaz), `gh`, genel Supabase CLI (`npx supabase` ile kullanılır) |

Docker olmadığı için şema doğrulaması doğrudan uzak projede yapıldı.

### Masaüstü uygulamasında başlarken

1. Claude Code'da yerel klasör olarak `C:\xampp\htdocs\WordNerdRevolution` klasörünü aç. Bulut oturumu uygun değildir: canlı yedek ve PHP referansı yalnızca bu bilgisayarda.
2. Dalın `asama-0-1` olduğunu doğrula. Uygulama ayrı bir worktree açarsa orada `npm install` yeniden gerekir.
3. `/mcp` ile `supabase` sunucusunun bağlı olduğunu kontrol et; değilse yeniden giriş yap.
4. `npm install`, ardından `npm test` çalıştır; 41 testin 41'i geçmeli.

## 3. Kesin kurallar

**Veri koruma**

- Canlı yedek klasöründe hiçbir dosya silinmez, taşınmaz, değiştirilmez.
- `users_import.json` şifre hash'leri içerir: repoya kopyalanmaz, içeriği ekrana yazdırılmaz.
- Veri içeren bir tabloda `DROP`, `TRUNCATE`, `DELETE` ya da sütun silmeden önce dur, neyin silineceğini söyle ve onay bekle.
- Aktarım betikleri gerçek veriyle çalıştırılmaz. Önce `--dry-run` çıktısı gösterilir; gerçek aktarımı Emirhan kendi terminalinde `service_role` anahtarıyla yapar.
- `service_role` anahtarı, veritabanı şifresi ve token'lar hiçbir dosyaya, commit'e ya da çıktıya girmez.
- PHP reposunda hiçbir şey değiştirilmez.

**Kod ve Supabase**

- Cevap kelime ve puanlama istemciye güvenilmez; tüm yazmalar RPC veya Edge Function ile yapılır.
- Şema değişikliği önce `supabase/migrations/` altına SQL dosyası olarak yazılır, sonra MCP ile uygulanır. Dosya adındaki sürüm, uzaktaki migration sürümüyle aynı olmalıdır.
- Yeni tablolar API'ye kendiliğinden açılmaz: `anon`/`authenticated` için gereken GRANT açıkça verilir, gizli tablolara hiç verilmez. `service_role` için de açık GRANT gerekir.
- Yeni fonksiyonlarda da `EXECUTE` yetkisi açıkça verilir.
- Dashboard'da elle yapılacak ayarları Emirhan yapar; ona adım adım nereye tıklayacağı söylenir, ekran kontrol edilmez.

**Git ve metin**

- Commit yazarı `Emirhan Öz <Emirhan-Ozz@users.noreply.github.com>`. Bilgisayardaki git ayarında başka bir e-posta var; bu yüzden yazar ve committer her commit'te açıkça verilmelidir.
- Commit mesajlarında Claude/yapay zekâ adı ve `Co-Authored-By` satırı olmaz. Force-push ve `--amend` yok.
- Onay alınmadan push edilmez ve sonraki aşamaya geçilmez. Her aşama sonunda yapılanlar ve plandan sapmalar özetlenir.
- Türkçe metinler TDK yazım kurallarına uyar.

## 4. Yapılanlar

**Aşama 0** (`3216867`)

- PHP reposu referans için klonlandı.
- `assets/` olduğu gibi `web/assets/` altına, kelime listeleri `supabase/words/` altına taşındı. PHP dosyası taşınmadı.
- `supabase init` çalıştırıldı; bu CLI sürümü `config.toml` yerine `supabase/config.jsonc` üretiyor.
- `web/index.html` geçici sayfa, `web/assets/js/config.js` herkese açık proje adresi ve publishable anahtar.

**Aşama 1** (`7ccfba9`)

- 18 tabloluk şema, RLS ve GRANT'ler yazıldı ve uygulandı: `20261221230108_schema.sql`.
- 14.896 kelime yüklendi: Türkçe 2.775 cevap + 3.545 geçerli, İngilizce 3.075 cevap + 5.501 geçerli. Her blok md5 ile denetlendi.
- anon testi 40/40 geçti; giriş yapmış kullanıcı ve `service_role` için SQL testi geçti.
- `import_users.mjs --dry-run`: 22 kullanıcı (1 admin, 1 demo), 24 takip, 16 kurtarma kodu.

**Aşama 2** (giriş sistemi)

- `20261222194229_auth.sql`: profil tetikleyicisi, demo ve e-posta koruması, kullanıcı adı kuralları, kurtarma kodu, deneme sınırları.
- Edge Functions: `register`, `recover`, `guest`, `account`. Ortak kod `supabase/functions/_shared/wn.ts`. `verify_jwt` kapalıdır; `account` oturumu kendisi doğrular.
- Sayfalar: `login.html`, `register.html`, `forgot.html`, `settings.html`. Oturum `auth.js`, üst menü `layout.js` içindedir.
- 22 kullanıcı, 24 takip ve 16 kurtarma kodu aktarıldı (2026-12-22). `user_id_map.json` kök klasörde ve git dışında; sonraki aktarımlarda gerekir, silinmez.
- Testler: `supabase/tests/auth.sql` (geri alınır) ve `npm run test:auth` (canlı projede `zz_test_*` ve misafir hesabı açar; önce kayıt anahtarı açılmalıdır).

**Kayıt anahtarı kapalıdır.** Yayında açmak için: `update private.settings set registration_open = true;`. Dashboard'daki "Allow new users to sign up" her zaman kapalı kalır.

**Aşama 2 sapmaları**

- Anonim giriş, açık kayıt kapalıyken çalışmaz; misafir hesabını `guest` function'ı açar.
- Kullanıcı aktarımı Aşama 8'den öne alındı; ayarlar sayfası bu aşamaya eklendi.
- 5 hatalı girişte 1 saatlik kilit yok; Supabase'in IP sınırı geçerli. 30 dakikalık hareketsizlik süresini tarayıcı uygular.
- Bildirim zili, arama kutusu ve sohbet penceresi üst menüye Aşama 6'da eklenecek.

**Aşama 3** (oyun çekirdeği)

- `20261222201806_game.sql`: kurallar `private` şemasında (`apply_guess` zamanlı mod ve meydan okumada da kullanılacak), istemci yalnızca `start_game` ve `submit_guess` çağırır.
- `web/index.html` oyun sayfası oldu. Yarım kalan oyun sunucuda durur, cihazlar arasında sürer.
- Günün kelimesini o gün oyunu ilk açan istek rastgele seçer (`private.daily_word`); son bir yılın kelimeleri tekrar çıkmaz. Ayrı bir `daily_rollover` görevi yoktur.
- Misafir çıkınca hesabı silinir (`account` function'ı, `leave`). 7 gündür kullanılmayan misafirleri `pg_cron` görevi `wn_guest_cleanup` her gün 04.30'da siler.
- Testler: `supabase/tests/game.sql` (geri alınır); `tests/game_parity.php` ile `supabase/tests/game_parity.sql` çıktıları satır satır aynı olmalıdır (1.200 oyun).

**Aşama 3 sapmaları ve notları**

- Ana plandaki `forfeit_game` eklenmedi; PHP sürümünde normal oyunlarda çekilme yok.
- Dakikada 90 tahmin ve 60 oyun açma sınırı eklendi.
- Hazır olmayan sayfaların bağlantıları `layout.js` içindeki `SOON` listesiyle gizlenir; sayfa yazılınca adı listeden çıkarılır.
- `game.js` içinde yorumlar ve defter (Aşama 6), kelime anlamı (Aşama 7) kapalıdır; bu kısımlar hâlâ eski `api/*.php` adreslerini çağırır. "Seni geçti" bildirimi Aşama 6'da eklenecek.
- Skor aktarımı gün ortasında yapılırsa, o gün eski sitede günlüğü oynamış kullanıcı yeni sitede yeniden oynayabilir; Aşama 8'de ele alınmalı.

**Aşama 4** (zamanlı mod, liderlik, profil)

- `20261222211659_timed.sql`, `20261222212033_board.sql`, `20261222212601_timed_best_fix.sql`.
- Zamanlı mod RPC'leri: `timed_start`, `timed_state`, `timed_guess`, `timed_finish`. Hazır tahminler `private.timed_clues` tablosunda önceden hesaplıdır (yaklaşık 90.700 satır). Listenin ilk 1.200 sırası değişirse `private.build_timed_clues('tr')` ve `('en')` yeniden çalıştırılmalıdır.
- `leaderboard`, `get_profile`, `save_avatar`, `set_unlock_all`. Sıralamalar `private.board_rows`, başarımlar `private.achievements` içindedir. Avatar kataloğunun tek kaynağı `private.avatar_items` tablosudur.
- Sayfalar: `timed.html`, `leaderboard.html`, `profile.html` (`?u=ad` ile başkasının profili). Ortak RPC çağrısı `WN.rpc` (`auth.js`).
- Testler: `supabase/tests/board.sql` (geri alınır); `tests/board_parity.php` ile `supabase/tests/board_parity.sql` aynı gün çalıştırılmalı, çıktıları satır satır aynı olmalıdır (96 tablo, 9 profil, sezon, zamanlı puanlama).

**Aşama 4 sapmaları ve notları**

- **Sezon ödülleri otomatik dağıtılmıyor.** `private.settle_seasons()` hazır ama zamanlanmadı; skorlar aktarıldıktan sonra Aşama 8'de `pg_cron` ile açılmalı. Skorlar aktarılmadan çalıştırılırsa ödülleri yanlış kişilere verir. S0: 2026-12-28 – 2027-01-10.
- Profil sayfası ana planda hiçbir aşamada yoktu, bu aşamaya eklendi.
- Takip düğmesi ve takipçi listeleri Aşama 6'da eklenecek; şimdilik yalnızca sayılar görünür.

**Aşama 5** (meydan okuma)

- `20261222224934_challenge.sql`. İstemci RPC'leri: `challenge_create`, `challenge_action` (join, decline, cancel, end, forfeit), `challenge_start`, `challenge_guess`, `challenge_view`, `challenge_list`.
- Seri sonucunu `private.challenge_sync(id)` hesaplar; `challenges.rounds`, `challenges.winner`, `challenges.status` ve `challenge_players.wins` alanlarına yazar. Bu alanlar başka yerden değiştirilmez.
- Canlı tahta: sunucu özel `challenge:<id>` kanalına boş bir `change` yayını yapar, istemci `challenge_view` ile yeniden okur (`WN.watchChallenge`, `challenge.js`). Kanal kapalıyken 3, açıkken 20 saniyede bir yedek yoklama vardır. "Yazıyor" bilgisi istemciler arasında gider ve yalnızca harf sayısını taşır.
- Sayfalar: `challenges.html` (`?invite=ad`), `challenge.html?id=`, oyun `index.html?challenge=`. Liderlikte sekme, profilde istatistik kartı eklendi.
- Testler: `supabase/tests/challenge.sql` (geri alınır); `tests/challenge_parity.php` ile `supabase/tests/challenge_parity.sql` aynı gün çalıştırılmalı, çıktıları satır satır aynı olmalıdır (300 seri, 18 tablo); `npm run test:challenge` (canlı projede hesap açar; önce kayıt anahtarı açılmalıdır).

**Aşama 5 sapmaları ve notları**

- Berabere tur seriyi uzatmaz (PHP kodu da uzatmıyordu); yanlış olan arayüz metinleri düzeltildi. Seri dolmadan ilk turun oynanabileceğini söyleyen metin de düzeltildi.
- Ayrılan ya da 7 gündür gelmeyen misafir `public.retire_guest` ile işlenir: süren seriden çekilir, dolmamış seriden çıkar. Adı bir seride kalıyorsa hesabı silinmez, girişi kapatılır.
- Üye hesabını silince oynadığı bütün seriler silinir (`profiles_drop_challenges` tetikleyicisi).
- Misafirler meydan okuma liderliğinde görünmez.
- Aşama 8'de seriler aktarılırken satırlar eklendikten sonra `private.challenge_sync` çağrılmalı, ardından eski `finished_at` değeri geri yazılmalıdır (fonksiyon boş olan tarihi şimdiki zamanla doldurur).

**Aşama 6** (sohbet, bildirim, takip, arama, defter)

- `20261223000430_social.sql`. İstemci RPC'leri: `chat_view`, `chat_post`, `chat_delete`, `notifications_list`, `set_follow`, `follow_list`, `search_users`, `note_save`, `note_delete`. Defter listesi doğrudan `notebook_entries` tablosundan okunur.
- Sohbet odaları `general`, `daily:tr`, `daily:en`. Sunucu `chat:<oda>` ve `user:<kullanıcı kimliği>` özel kanallarına boş bir `change` yayını yapar, istemci RPC ile yeniden okur (`WN.live`, `social.js`). İstemci bu kanallara yazamaz, başkasının `user:` kanalını dinleyemez.
- Yasaklı kelime denetimi tek yerdedir: `private.contains_banned` (kullanıcı adı, sohbet, defter).
- Yeni sayfalar: `sohbet.html`, `notifications.html`, `follows.html`, `search.html`, `notebook.html`. Üst menüye zil ve arama, sayfalara köşe sohbet penceresi, oyun sonuna "Yorumlar" ve "Deftere ekle" eklendi. `social.js`, `suggest.js` ve `sohbet.js` her sayfada yüklenir.
- Testler: `supabase/tests/social.sql` (geri alınır); `tests/social_parity.php` ile `supabase/tests/social_parity.sql` çıktıları satır satır aynı olmalıdır; `npm run test:social` (canlı projede hesap açar; önce kayıt anahtarı açılmalıdır).

**Aşama 6 sapmaları ve notları**

- Günün kelimesini bitirmeyene o odanın mesajları hiç gönderilmez; "Yine de göster" denince gönderilir. PHP mesajları gönderip bulanıklaştırıyordu.
- `chat_messages` tablosu istemciye tamamen kapatıldı; sohbet yalnızca `chat_view` ile okunur.
- Silinen mesajın içeriği silinir, kimliği açık ekranlardan da kalksın diye bir süre tutulur.
- Takip ve defter işlemlerinde dakikada 30 işlem sınırı vardır.
- GIF yalnızca Giphy/Tenor linkiyle eklenir. Arama için `config.js` içine `giphyKey` yazmak yeterlidir.
- "Deftere ekle", kelimenin anlamı bulunamazsa kelimeyi yazılı hâlde defter sayfasını açar.
- Aşama 8'de bildirim aktarılırken `wn_notifications_added` tetikleyicisi kişi başına son 50 kaydı bırakır.

**Aşama 7** (sözlük, yönetim paneli, yedek)

- `20261223112301_admin.sql`. Yönetim RPC'leri: `admin_words`, `admin_word_save`, `admin_word_remove`, `admin_dictionary`, `admin_dictionary_review`, `admin_users`, `admin_user_delete`, `admin_scores`, `admin_score_delete`, `admin_backups`, `admin_backup_now`, `admin_backup_get`. Her biri yetkiyi `private.admin_error()` ile kendisi denetler (`profiles.role`).
- `define` Edge Function'ı anlamı TDK'den ya da Free Dictionary API'den alır, `definitions` tablosunda saklar. Çevrim kodu `supabase/functions/_shared/dictionary.ts` içindedir. Kesin yanıt gelmezse hiçbir şey saklanmaz. Kullanıcı başına 10 dakikada 60 soruş sınırı vardır.
- Yedekler `private.backups` tablosundadır; `pg_cron` görevi `wn_weekly_backup` her pazar 05.00'te alır, son 10 yedek kalır.
- Sayfalar: `admin.html` (`?tab=words|dict|users|backup|scores`), `about.html`. Yöneticide sağ altta "Yönetim" düğmesi çıkar.
- `.github/workflows/keepalive.yml` projenin duraklatılmasını önlemek için günde üç istek atar. Yalnızca `main` dalında çalışır; depoda 60 gün hareket olmazsa GitHub kapatır.
- Testler: `supabase/tests/admin.sql` (geri alınır); `npm test` içindeki `dictionary.test.mjs` (PHP ile karşılaştırır); `npm run test:define` (canlı projede misafir hesabı açıp siler, `definitions` tablosuna iki kelime yazar).

**Aşama 7 sapmaları ve notları**

- Ana plandaki `admin` Edge Function'ı yazılmadı; aynı işi RPC'ler yapıyor.
- `definitions` istemciye tamamen kapatıldı: herkese açık kalsaydı yeni eklenen satır, o gün oynanan kelimeyi ele verirdi.
- Yedekte şifre, kurtarma kodu ve deneme kayıtları yoktur; panelde geri yükleme yoktur. Sunucudaki yedekler projenin kendi veritabanındadır, proje silinirse onlar da gider. Asıl yedek indirilen dosyadır.
- Eklenen ya da değiştirilen kelime listenin sonuna eklenir ve zamanlı moda girmez (ilk 1.200 sıra). Listeden çıkarılan kelimenin sırası boş kalır. Bu yüzden panel işlemlerinden sonra `build_timed_clues` çalıştırmak gerekmez.
- Panelden günlük skoru silinen oyuncu o günü yeniden oynayamaz; PHP'de oynayabiliyordu.
- Kelime aramasında öneri kutusu yerine liste yazdıkça süzülür.
- Hakkında sayfasındaki "Nasıl yapıldı?" bölümü yeni altyapıya göre yazıldı. GitHub bağlantıları Aşama 8'de yeni repoya çevrildi.
- Aşama 8'de `definitions.json` aktarılırken `checked_at` → `fetched_at`, `reviewed` → `reviewed` kolonuna yazılır; `data` içinde bırakılmaz.

**Aşama 8** (2026-12-23'te tamamlandı)

- **Geçiş sonucu:** 23 Aralık 21.52 yedeği aktarıldı: 22 üye, 159 skor, 8 zamanlı oyun, 16 seri, 85 bildirim, 69 defter kaydı, 7 mesaj, 153 anlam. `compare_old.php` ile `live_compare.sql` sekiz satırda da aynı çıktı.
- `20261223192659_golive.sql`: kayıtlar açıldı, `wn_settle_seasons` görevi eklendi, `import_live` silindi. Bu yüzden `import_live.mjs` ve `import.sql` artık çalışmaz; kayıt olarak durur.
- Eski sitede özgün `.htaccess`, `.htaccess-eski` adıyla saklanıyor. Geri dönmek için yeni dosyanın adı değiştirilip bu dosya `.htaccess` yapılır.
- Aşağıdaki maddeler ve geçiş sırası, geçişten önce yazılmış kayıtlardır.

- `20261223140721_import.sql`: `public.import_live(jsonb)`. Yalnızca `service_role` çağırabilir, tek işlemdir (hata olursa hiçbir şey yazılmaz) ve oyun, skor, mesaj gibi tablolardan biri doluysa çalışmaz. Yayından sonra silinecek.
- `scripts/import_live.mjs`: panelden inen yedeği ya da `data/` klasörünü okur. Yeni üyeleri açar, değişen şifreleri, avatarları ve kurtarma kodlarını günceller, kalan her şeyi `import_live` ile gönderir. `--dry-run` hiçbir şey yazmaz ve anahtar istemez.
- `scripts/compare_old.php` (eski kod, yedekten) ile `supabase/tests/live_compare.sql` (yeni veritabanı) aynı sekiz özet satırı üretir. Aktarımdan sonra ikisi aynı olmalı.
- `.github/workflows/pages.yml`: `main` dalına gelen `web/` değişikliklerini GitHub Pages'te yayınlar. `web/404.html` bulunamayan adresler içindir.
- `docs/eski-site/.htaccess`: eski sitedeki bütün adresleri yeni siteye yönlendirir (`challenge.php?id=…` → `challenge.html?id=…`).
- Testler: `npm test` içindeki `import_live.test.mjs` (sahte sunucuyla uçtan uca); `supabase/tests/import.sql` (geri alınır, yalnızca tablolar boşken çalışır, sohbet mesajı sayacını değiştirir).

**Aşama 8 sapmaları ve notları**

- 22 Aralık yedeğiyle deneme: 22 üye, 24 takip, 158 skor, 8 zamanlı oyun, 16 seri, 85 bildirim, 69 defter kaydı, 7 mesaj, 152 anlam; atlanan kayıt yok.
- `timed.json` (eski puanlama, 4 kayıt), silinmiş mesajlar, giriş denemeleri ve PHP oturumundaki yarım günlük/sınırsız oyunlar taşınmaz. Yarım meydan okuma turları taşınır.
- Geçiş günü eski sitede günlüğü bitiren üye yeni sitede yeniden oynayamaz; o günün kelimesi de aynı kalır (o gün en az bir kişi bitirdiyse).
- Aktarılmış bir üye yeni yedekte yoksa (ad değiştirme ya da hesap silme) betik hiçbir şey yazmadan durur; önce karar verilir.
- Betik, kayıtlar zaman sırasında değilse ya da eski sitede kapanmış sezon varsa da durur (sıra seriyi, sezon ödülleri etkiler).
- `import.sql` testinde `live_compare.sql`'in "kisi" sorgusuna `and p.username like 'zz%'` eklenir; yoksa gerçek üyelerin takipleri de sayılır.
- Yedekteki kelime listesi repodakinden farklıysa betik yalnızca farkı yazar, uygulamaz.
- Yeni yedekte bırakılmış takipler silinmez; betiğin yazdığı takip sayısı yedektekinden büyükse elle bakılır.

### Geçiş günü sırası

1. `npm test` ve `import_live.mjs --dry-run` çalışıyor mu bakılır. Yeni sitede oyun kaydı kalmadığı doğrulanır: `index.html` açılır açılmaz oyun başlatır, giriş yapmak bile `games` satırı bırakıp aktarımı durdurur. Satır varsa Emirhan'ın onayıyla silinir. O güne kadar giriş denemesi yalnızca `login.html?admin=1&next=admin.html` ile yapılmalı.
2. Emirhan: GitHub → Settings → Pages → Source: **GitHub Actions**.
3. Emirhan: eski panel → Yedekleme → yedeği indirir; hemen ardından `docs/eski-site/.htaccess` dosyasını eski sitenin kök klasörüne yükler (orada `.htaccess` varsa önce adını değiştirir). Yönlendirmeden sonra eski panele girilemez.
4. Yeni yedekle `--dry-run`; çıktı uygunsa gerçek aktarımı Emirhan kendi terminalinde çalıştırır.
5. `compare_old.php` ile `live_compare.sql` karşılaştırılır. Aynı değilse yayına ve kayıtlara geçilmez; `-v` ile farklı satır bulunur. Aktarım ikinci kez çalışmaz; yeniden aktarmak için dolan tabloların boşaltılması gerekir, bu da Emirhan'ın ayrı onayını ister.
6. Onayla `asama-0-1` dalı `main`'e alınır; Pages yayınlar. Site gerçek adreste denenir.
7. Yeni bir migration ile `private.settings.registration_open = true` yapılır, `private.settle_seasons()` için `pg_cron` görevi açılır ve `import_live` silinir.
8. Emirhan yönetici şifresini yeni sitede değiştirir (aktarımdan önce değiştirirse aktarım eskisini geri yazar). InfinityFree 1–2 hafta sonra kapatılır.

## 5. Dosyalar

| Yol | Görev |
| --- | --- |
| `docs/supabase-gecis.md` | Ana plan |
| `web/` | Yayınlanacak statik site |
| `supabase/migrations/20261221230108_schema.sql` | Şema, RLS, yetkiler |
| `supabase/words/*.json` | Kelime listelerinin kaynağı |
| `supabase/seed.sql` | `npm run seed:build` ile üretilir, elle düzenlenmez |
| `supabase/tests/rls_authenticated.sql` | MCP ile çalıştırılan, sonunda geri alınan SQL testi |
| `tests/rls_anon.test.mjs` | `npm test` ile çalışan anon testi |
| `scripts/build_seed.mjs` | JSON listelerinden seed üretir |
| `scripts/import_users.mjs` | İlk kullanıcı aktarımı (2026-12-22'de çalıştırıldı) |
| `scripts/import_live.mjs` | Geçiş günündeki asıl aktarım |

## 6. Şema: bilinmesi gerekenler

- **Gizli tablolar** (istemciye GRANT ve policy yok): `words`, `daily_words`, `user_recovery`, `challenge_rounds`, `definitions`.
- **Gizli kolonlar:** `games.answer`, `scores.answer`, `scores.words`, `timed_runs.answer`, `challenge_boards.words`. Bu tablolarda `select('*')` hata verir; kolon adları yazılmalıdır.
- **Herkese açık okuma:** `profiles`, `follows`, `scores`, `seasons`, `season_awards`.
- **Girişle okuma:** `games`, `timed_runs`, `notifications`, `notebook_entries` (sahibi); `challenges`, `challenge_players`, `challenge_boards` (oyuncular ve davetliler).
- `private.in_challenge(text)`, meydan okuma policy'lerinin kullandığı `security definer` fonksiyondur; `private` şeması API'ye açık değildir.
- `profiles.role` değerleri: `user`, `admin`, `guest`.
- Skor, zamanlı koşu, meydan okuma, bildirim ve defter kimlikleri metindir; eski 12 haneli kimlikler aktarımda korunabilir.

### Ana plandan sapmalar

- İstemciye hiç yazma yetkisi verilmedi; avatar, takip ve defter de RPC ile yazılacak.
- `scores` herkese açık, ama `answer` ve `words` gizli. Uygun durumda bunları döndürecek RPC sonraki aşamalarda yazılacak.
- `challenge_rounds.results` yerine oyuncu başına satır tutan `challenge_boards` tablosu eklendi.
- Eklenen kolonlar: `words.rank` (zamanlı mod ilk 1.200 kelimeyi kullanır), `notebook_entries.meaning`, `chat_messages.day`, `season_awards.board`.
- `seasons` kolonları `id`, `starts_on`, `ends_on`, `settled_at`.
- Günlük oyunun tekilliği `games` üzerinde zorlanıyor; canlı veride aynı kullanıcı, gün ve dil için bir çift skor olduğundan `scores` üzerinde benzersiz kısıt yok.
- Yerel Supabase ayakta değil (Docker yok).

## 7. Bekleyen işler

**Verilecek kararlar**

- Yönetici şifresi yeni sitede değiştirilecek.
- InfinityFree 1–2 hafta sonra kapatılsın mı?
- Docker Desktop kurulup yerel Supabase kullanılsın mı?

## 8. Aşama 2: giriş sistemi (tamamlandı; plan notları)

Kapsam: kayıt, giriş, çıkış, misafir modu, kurtarma kodları, `profiles` tetikleyicisi. Bitiş ölçütü: kullanıcı adı ve şifreyle giriş yapılıyor, oturum yenileniyor.

- PHP karşılıkları: `includes/auth.php`, `includes/account.php`, `register.php`, `login.php`, `forgot.php`, `guest.php`.
- Öneri: açık kayıt kapalı kalsın, hesabı `register` Edge Function'ı admin API ile oluştursun. Böylece kullanıcı adı kuralları atlanamaz.
- Korunacak kurallar: 3–20 karakter `[A-Za-z0-9_]`, büyük-küçük harf duyarsız benzersizlik, yasaklı kökler, `guest` ile başlayan ve sabit hesap adlarının ayrılmış olması, en az 6 karakterlik şifre, demo hesapta şifre değiştirme ve kurtarmanın kapalı olması.
- `profiles` tetikleyicisi, `import_users.mjs` içindeki `upsert` ile çakışmamalı.
- Misafir modu için Supabase anonim girişi düşünülebilir; şu an projede kapalı.
- Admin kontrolü `app_metadata.role` üzerinden yapılır.

## 9. Yeni oturuma ilk mesaj

```text
docs/supabase-gecis.md ve docs/devir-briefi.md dosyalarını baştan sona oku.
Kaldığımız yerden devam ediyoruz: Aşama 0–7 ve Aşama 8'in hazırlığı bitti. Kurallar devir brief'inin 3. bölümünde.
Önce dalı, Supabase MCP bağlantısını ve npm test sonucunu kontrol edip durumu özetle.
Sonra brief'teki "Geçiş günü sırası"nı benimle adım adım uygula; aktarım, main ve yayın için ayrıca onayımı al.
```
