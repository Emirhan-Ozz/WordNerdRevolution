# WordNerd Supabase geçiş brief’i

Dec 22, 2026 · @Emirhan Öz

## Amaç ve kapsam

WordNerd, PHP 8 + JSON dosyalarından statik HTML/CSS/JS ön yüz + Supabase (Postgres, Auth, Realtime, Edge Functions) yapısına taşınacak. Arayüz, temalar, Nerdy animasyonları ve CSS olduğu gibi kalır; değişen şey veri katmanı ve sunucu mantığıdır.

- **Hedefler:** InfinityFree bağımlılığını bitirmek, meydan okuma ve sohbeti WebSocket (Supabase Realtime) ile anlık yapmak, JSON dosyaları yerine Postgres kullanmak, siteyi GitHub Pages veya Cloudflare Pages’ten yayınlamak.
- **Kırmızı çizgi:** Cevap kelime ve puan hesabı asla tarayıcıya güvenilmez. Tahmin kontrolü, puanlama, zamanlı mod süresi ve meydan okuma sonuçları sunucu tarafında (Postgres fonksiyonları veya Edge Functions) çalışır.
- **Kapsam dışı (şimdilik):** Yeni oyun özellikleri, tasarım değişiklikleri. Taşıma bitene kadar yalnızca mevcut davranış korunur.
- **Repo:** Supabase sürümü yeni ve ayrı bir repoda geliştirilir: [Emirhan-Ozz/WordNerdRevolution](https://github.com/Emirhan-Ozz/WordNerdRevolution). PHP sürümü `Emirhan-Ozz/WordNerd`’de olduğu gibi kalır ve yalnızca referans olarak okunur. Canlı site taşıma bitene kadar InfinityFree’de çalışmaya devam eder.

## Mevcut sistem

Bugünkü uygulama 23 sayfa PHP, 8 API ucu, 21 `includes/` modülü (yaklaşık 3.700 satır) ve 11 JS dosyasından oluşuyor. Tüm veri `data/` klasöründeki JSON dosyalarında duruyor.

| Veri dosyası | İçerik | Supabase karşılığı |
| --- | --- | --- |
| `users.json` | kullanıcı adı, bcrypt şifre, rol, avatar, takip edilenler, kurtarma kodları, sezon unvanları, `session_salt`, misafir bayrağı | `auth.users` + `profiles`, `follows` |
| `scores.json` | günlük ve sınırsız oyun sonuçları (dil, mod, zor mod, deneme, kelimeler) | `scores` |
| `timed_v2.json` | zamanlı mod koşuları ve skorları | `timed_runs` |
| `daily.json` | günün kelimesi (dil başına) ve bir önceki gün | `daily_words` (gizli) |
| `challenges.json` | meydan okumalar: oyuncular, davetliler, format (bo3 vb.), cevaplar, sonuçlar, çekilenler | `challenges`, `challenge_players`, `challenge_rounds` |
| `typing.json` | meydan okumada “yazıyor” bilgisi | tablo yok, Realtime Broadcast |
| `chat.json` | genel ve günlük odalar, GIF, spoiler, silinenler | `chat_messages` |
| `notifications.json` | kullanıcı başına bildirimler | `notifications` |
| `notebook.json` | kullanıcının kelime defteri | `notebook_entries` |
| `seasons.json` | sezon kapanışları ve ödüller | `seasons`, `season_awards` |
| `definitions.json` | TDK/sözlük anlam önbelleği | `definitions` |
| `login_attempts.json` | giriş denemesi kilidi | gerek yok, Supabase Auth hız sınırı |
| `words/words_{tr,en}_5.json` | kelime listeleri | `words` (gizli) + istemcide geçerli kelime listesi |

Korunması gereken davranışlar: zor mod kuralları, tekrar kelime engeli (`repeat_rule_error`; olmayan harf engeli kalktı, isteyen ayarlardan kendi tarayıcısında açar), yasaklı kelime filtresi, günlük ve zamanlı puanlama, meydan okumadan çekilme ve seri hesabı (`challenge_series`), sezonlar (S0 test sezonu, başlangıç 2026-12-28), ödüller ve avatarlar, sohbet kuralları (2 sn bekleme, 400 karakter, kelime geçerse otomatik spoiler, günlüğü çözmeden yazamama), bildirimler, yönetim paneli ve yedekleme.

## Hedef mimari ve güvenlik ilkeleri

*Diagram: Tarayıcı veriye yalnızca sunucu fonksiyonları üzerinden yazar (hedef mimari · statik site, Supabase servisleri, dış sözlük)*

WordNerd hedef mimarisi: statik site + Supabase\
Supabase projesi\
giriş\
WebSocket\
rpc()\
invoke()\
fetch\
Statik site · HTML/CSS/JS + supabase-js · GitHub/Cloudflare Pages · yalnızca anon anahtar · tablolara doğrudan · yazmaz, cevabı görmez\
Supabase Auth · kullanıcı adı + şifre · sahte e-posta, oturum\
Realtime · tahtalar, sohbet, bildirim · yazıyor: Broadcast\
RPC fonksiyonları · submit\_guess, timed\_\* · challenge\_\*, chat\_post\
Edge Functions · define, register, admin · service\_role yalnızca burada\
Postgres · tablolar + RLS · gizli: words, daily\_words, · tur cevapları · değişiklikler Realtime'a · pg\_cron · daily\_rollover (00:00) · season\_settle · keepalive\
TDK / sözlük API · dış servis, CORS yüzünden

Tarayıcı yalnızca okuma yapar ve RPC veya Edge Function çağırır; cevap kelimeler ve puan hesabı Postgres içinde kalır.

- **En az yetki:** İstemcide yalnızca `anon` anahtarı bulunur. Her tabloda RLS açıktır, yazma policy’si yalnızca kullanıcının kendi defteri, avatarı ve takipleri için verilir.
- **Cevap gizliliği:** Cevap yalnızca oyun veya tur bittikten sonra döner. Tahmin yanıtı sadece renkleri ve hata anahtarını (`err_*`) taşır.
- **Sunucu saati:** Zamanlı mod, sohbet bekleme süresi ve günlük kelime `now()` ile sunucuda hesaplanır; istemci saatine güvenilmez.
- **Kötüye kullanım:** Tahmin, sohbet ve kayıt fonksiyonlarında kullanıcı başına hız sınırı tutulur.

## Veritabanı şeması taslağı

Tüm tablolarda RLS açık olur. “Gizli” işaretli tablolarda istemciye hiçbir policy verilmez; bunlara yalnızca `security definer` fonksiyonlar ve Edge Functions erişir. Kesin kolonlar ilk aşamada mevcut JSON alanlarından çıkarılır.

| Tablo | Ana kolonlar | İstemci erişimi (RLS) |
| --- | --- | --- |
| `profiles` | `id` (= auth.users.id), `username` (benzersiz, küçük harf indeksli), `role`, `avatar` jsonb, `unlock_all`, `season_titles` jsonb, `created_at` | herkes okur; sahibi yalnızca avatarı günceller |
| `follows` | `follower`, `followee`, `created_at` | herkes okur; sahibi ekler ve siler |
| `words` | `lang`, `word`, `is_answer` | gizli |
| `daily_words` | `date`, `lang`, `word` | gizli |
| `games` | `id`, `user_id`, `lang`, `mode` (daily/unlimited), `hard`, `answer`, `rows` jsonb, `status`, `started_at` | sahibi okur, ama `answer` yalnızca oyun bitince döner (view veya RPC ile) |
| `scores` | `id`, `user_id`, `lang`, `mode`, `hard`, `hard_bonus`, `won`, `attempts`, `words` jsonb, `answer`, `date` | herkes okur; yazma yok |
| `timed_runs` | `id`, `user_id`, `lang`, `minutes`, `score`, `solved`, `words`, `guesses`, `bonus`, `clues` jsonb, `started_at`, `ends_at`, `date` | sahibi okur; yazma yok |
| `challenges` | `id`, `creator`, `lang`, `format`, `size`, `hard`, `status`, `ended_by`, `created_at` | oyuncular ve davetliler okur |
| `challenge_players` | `challenge_id`, `user_id`, `invited`, `joined_at`, `forfeited_at` | aynı meydan okumadakiler okur |
| `challenge_rounds` | `challenge_id`, `round`, `answer` (gizli kolon), `results` jsonb | oyuncular okur, `answer` yalnızca tur bitince |
| `chat_messages` | `id`, `room` (general, daily:tr, daily:en), `user_id`, `text`, `gif_url`, `spoiler`, `deleted_at`, `created_at` | girenler okur; yazma yalnızca RPC ile |
| `notifications` | `id`, `user_id`, `type`, `actor`, `data` jsonb, `read`, `created_at` | sahibi okur ve okundu işaretler |
| `notebook_entries` | `user_id`, `lang`, `word`, `note`, `created_at` | sahibi tam yetkili |
| `seasons` / `season_awards` | `index`, `start`, `end`, `settled_at` / `season`, `user_id`, `rank`, `title` | herkes okur |
| `definitions` | `lang`, `word`, `data` jsonb, `fetched_at` | herkes okur; yazım Edge Function ile |

Kullanıcı aktarımı için iki ek: `profiles` tablosuna `is_demo` boolean kolonu (demo hesabın şifresi değiştirilemez, kurtarma kodu yoktur) ve gizli `user_recovery` tablosu (`user_id`, `code_hash`). Kurtarma kodu hash’leri istemciye hiç açılmaz; yalnızca `recover` Edge Function’ı okur.

**Proje ayarları:** Supabase projesi (Frankfurt bölgesi) “yeni tabloları Data API’ye otomatik aç” kapalı, “yeni tablolarda RLS’yi otomatik aç” açık olarak kuruldu. Bu yüzden her migration, istemcinin erişeceği tablo ve fonksiyonlar için `anon` ve `authenticated` rollerine açıkça `GRANT` verir. Gizli tablolara (`words`, `daily_words`, `user_recovery`, tur cevapları) bu rollere hiç grant verilmez.

Kullanıcı adıyla giriş korunacak: Supabase Auth e-posta istediğinden her kullanıcıya `kullaniciadi@users.wordnerd.local` biçiminde sahte bir e-posta verilir, arayüz yalnızca kullanıcı adı sorar. Kurtarma kodlarıyla şifre sıfırlama bir Edge Function’a taşınır.

## Sunucu mantığı

PHP’deki her yazma işlemi aşağıdaki fonksiyonlardan birine taşınır. İstemci tablolara doğrudan yazmaz; yalnızca `supabase.rpc()` veya `functions.invoke()` çağırır.

| Fonksiyon | Tür | Yerine geçtiği PHP | Görev |
| --- | --- | --- | --- |
| `start_game(lang, mode, hard)` | RPC | `api/game.php` | yeni oyun açar, cevabı sunucuda seçer |
| `submit_guess(game_id, guess)` | RPC | `includes/game.php` `apply_guess` | kelime geçerliliği, zor mod, olmayan harf, tekrar ve yasaklı kelime kontrolü; renkleri döner; bitince `scores` satırı yazar |
| `forfeit_game(game_id)` | RPC | oyundan vazgeçme | oyunu kaybedilmiş kapatır |
| `timed_start` / `timed_guess` / `timed_finish` | RPC | `api/timed.php` | süreyi `ends_at` ile sunucu saatinden kontrol eder |
| `challenge_create` / `_join` / `_guess` / `_forfeit` | RPC | `api/challenge.php`, `includes/challenges.php` | turlar, seri hesabı, çekilme, bildirim üretir |
| `chat_post` / `chat_delete` | RPC | `includes/chat.php` | bekleme süresi, 400 karakter, GIF beyaz listesi, otomatik spoiler, günlük oda kuralı |
| `follow` / `unfollow`, `notebook_*`, `set_avatar` | RPC veya RLS | ilgili PHP sayfaları | basit yazmalar |
| `leaderboard(scope, lang, season)` | RPC (salt okuma) | `leaderboard.php` | sıralamaları SQL ile hesaplar |
| `define` | Edge Function | `api/define.php`, `includes/dictionary.php` | TDK ve İngilizce sözlükten anlam çeker, `definitions` önbelleğine yazar |
| `register` / `recover` | Edge Function | `register.php`, `forgot.php` | kullanıcı adı kuralları, kurtarma kodları, sahte e-posta üretimi |
| `admin` | Edge Function | `admin.php`, `includes/backup.php` | yönetici işlemleri ve JSON dışa aktarma; `role = admin` kontrolü |
| `daily_rollover` | pg\_cron (her gün 00:00 İstanbul) | `daily.json` mantığı | günün kelimesini seçer |
| `season_settle` | pg\_cron | `includes/seasons.php` | sezonu kapatır, ödülleri dağıtır |
| `keepalive` | pg\_cron veya GitHub Actions | yok | ücretsiz projenin duraklatılmasını önler |

**Realtime:** meydan okuma tahtaları ve sohbet için Postgres Changes; “yazıyor” bilgisi için Broadcast (veritabanına yazılmaz); çevrimiçi durumu için Presence. Rakibe giden tahta verisi yalnızca renkleri taşır, harfleri taşımaz.

## Aşamalı yol haritası

Her aşama ayrı commit’lerle biter ve bir sonrakine geçmeden önce yerelde test edilir. Migration’lar `supabase/migrations/` altında SQL dosyası olarak tutulur.

0. **Hazırlık** — yeni repo, PHP reposunun referans için yan klasöre klonlanması, arayüz dosyalarının (CSS, JS, görseller, `i18n.js`, kelime listeleri) yeni repoya taşınması, Supabase CLI ile yerel geliştirme (`supabase init`, `supabase start`), `web/` klasörü.
   - Bitiş: yerel Supabase ayakta, boş statik sayfa açılıyor.
1. **Şema ve RLS** — yukarıdaki tablolar, indeksler, policy’ler, kelime listelerinin `words` tablosuna yüklenmesi.
   - Bitiş: anon anahtarla gizli tablolar okunamıyor; testlerle doğrulanmış.
2. **Giriş sistemi** — kayıt, giriş, çıkış, misafir modu, kurtarma kodları, `profiles` tetikleyicisi.
   - Bitiş: kullanıcı adı ve şifreyle giriş yapılıyor, oturum yenileniyor.
3. **Oyun çekirdeği** — `start_game`, `submit_guess`, günlük ve sınırsız mod, zor mod, `daily_rollover`; `game.js` RPC’ye bağlanır.
   - Bitiş: PHP sürümüyle aynı tahmin dizileri aynı renkleri ve hataları veriyor; cevap ağ trafiğinde görünmüyor.
4. **Zamanlı mod, liderlik, sezonlar, ödüller** — `timed_*`, `leaderboard`, `season_settle`, avatar kilitleri.
   - Bitiş: S0 sezonu ve liderlik tabloları PHP’dekiyle aynı sonucu veriyor.
5. **Meydan okuma + Realtime** — `challenge_*`, canlı tahtalar, “yazıyor”, çekilme.
   - Bitiş: iki tarayıcıda uzun yoklama (long polling) olmadan anlık güncelleme.
6. **Sohbet, bildirimler, takip, defter** — sohbet penceresi ve sayfası, bildirim menüsü.
   - Bitiş: tüm sohbet kuralları sunucuda zorlanıyor.
7. **Yönetim paneli, sözlük, yedek** — `admin`, `define` Edge Functions, `keepalive`.
   - Bitiş: panel çalışıyor, TDK anlamları geliyor, dışa aktarma alınıyor.
8. **Veri aktarımı ve yayın** — canlı JSON’ların aktarılması, Pages’e yayın, InfinityFree’nin kapatılması.
   - Bitiş: mevcut kullanıcılar eski şifreleriyle giriş yapıyor, skorları duruyor.

## Veri aktarımı, yayın ve kurallar

**Veri aktarımı**

- Canlı `data/` klasörü 2026-12-22’de indirildi: `C:\xampp\htdocs\WordNerd\data\backups\canli-2026-12-22\` (git dışı). İçinde 22 kullanıcı ve 158 skor var. Aktarım betikleri bu kopyadan okur; veri repoya **eklenmez**.
- Şifreler PHP `$2y$` bcrypt biçiminde. Supabase Auth bunları `createUser` içindeki `password_hash` alanıyla olduğu gibi kabul ediyor; kullanıcılar eski şifreleriyle giriş yapar. Ayrıntı aşağıdaki Kullanıcı aktarımı bölümünde.
- Sıra: kullanıcılar → profiller ve takipler → skorlar ve zamanlı koşular → meydan okumalar → bildirimler, defter, sohbet → sezon ödülleri.
- Aktarımdan sonra kullanıcı başına skor sayısı ve liderlik ilk 10’u eski ve yeni sistemde karşılaştırılır.
- Sıra önemli: önce veriler indirilip aktarılır ve kontrol edilir, InfinityFree en son kapatılır. Hesap kapanınca `data/` klasörüne erişim de gider.

**Yayın**

- Statik site GitHub Pages veya Cloudflare Pages’ten yayınlanır; push ile otomatik güncellenir. Karar özel alan adı ihtiyacına göre verilir.
- İstemcide yalnızca Supabase URL’si ve `anon` anahtarı bulunur. `service_role` anahtarı sadece Edge Function ortam değişkenlerinde ve yerel `.env` dosyasında durur; `.env` `.gitignore`’a eklenir.
- Ücretsiz planda yedek olmadığı için haftalık `supabase db dump` (GitHub Actions, gizli repo veya yerel klasör) kurulur.
- GitHub Pages ücretsiz hesapta yalnızca public repolarda çalışır; yeni repo public olmalı. `anon` anahtarının kodda görünmesi sorun değildir, güvenlik RLS ve fonksiyonlarda sağlanır.
- Yeni alan adı alınırsa Pages ayarlarına eklenir ve DNS kayıtları GitHub’a yönlendirilir; HTTPS ücretsiz gelir. Supabase Auth’taki Site URL ve izinli yönlendirme adresleri de yeni alan adıyla güncellenir.
- `wordnerd.gamer.free` InfinityFree’nin alt alan adıdır; hosting kapanınca bu adres de çalışmaz. Kapatmadan 1–2 hafta önce oraya yalnızca yeni adrese yönlendiren bir `index.html` yüklenir.
- Pages sunucu kodu çalıştıramaz; `.php` adresleri `.html` olur, bilinmeyen adresler için `404.html` eklenir. Oturumlar taşınamaz, herkes bir kez yeniden giriş yapar.

**Çalışma kuralları**

- Commit yazarı: `Emirhan Öz <Emirhan-Ozz@users.noreply.github.com>`. Commit mesajlarında Claude veya yapay zekâ adı, `Co-Authored-By` satırı yok.
- Force-push ve `--amend` yok; normal commit’ler.
- Şifre, anahtar ve yönetici bilgisi README’ye, koda ya da commit’e girmez.
- Mevcut testler (`tests/smoke.py`) yeni yapıya göre güncellenir; her aşama sonunda çalıştırılır.
- Türkçe metinler TDK yazım kurallarına uyar; `i18n.js` anahtarları korunur.

## Kullanıcı aktarımı

Canlıdaki 22 kullanıcı (1 admin, 1 demo, 20 oyuncu) Supabase Auth’a eski şifreleriyle taşınır; aktarım dosyaları hazır ve test edildi (deneme modu). Dosyalar `data\backups\canli-2026-12-22\import\` klasöründe, git dışında duruyor.

| Eski alan (`users.json`) | Yeni yer | Not |
| --- | --- | --- |
| `username` | `profiles.username`, `user_metadata.username` | 3–20 karakter, `[A-Za-z0-9_]`; büyük-küçük harf duyarsız benzersiz |
| — | `auth.users.email` = `kullaniciadi@users.wordnerd.local` | Auth e-posta istediği için sahte adres; arayüz yalnızca kullanıcı adı sorar ve e-postayı kendisi üretir |
| `password` (`$2y$` bcrypt) | `auth.users` (`password_hash`) | şifre sıfırlamaya gerek yok |
| `role` | `profiles.role`, `app_metadata.role` | 1 admin; admin kontrolü `app_metadata`’dan yapılır, kullanıcı değiştiremez |
| demo hesap (`GoncaHocam`) | `profiles.is_demo = true` | şifre değiştirme ve kurtarma kapalı |
| `recovery` (bcrypt) | gizli `user_recovery.code_hash` | 16 kullanıcıda var |
| `avatar`, `unlock_all`, `season_titles` | `profiles` | 6 kullanıcıda avatar var |
| `following` (kullanıcı adları) | `follows` (uuid çiftleri) | 24 takip |
| `created_at` | `profiles.created_at` | korunur |
| `fixed_hash`, `session_salt` | — | taşınmaz; PHP’ye özgü |

**Dosyalar**

- `users_import.json` — canlı `users.json`’dan hazırlanmış kayıtlar. Şifre hash’leri içerir; repoya ve sohbete girmez.
- `import_users.mjs` — Node betiği: Auth kullanıcılarını `password_hash` ile oluşturur, `profiles`, `user_recovery` ve `follows` tablolarını doldurur. Tekrar çalıştırılabilir; var olan kullanıcıyı atlar.
- `OKU.md` — çalıştırma adımları.

**Çalıştırma sırası**

1. Aşama 1 şeması (`profiles`, `user_recovery`, `follows`) Supabase’e uygulanır.
2. `node import_users.mjs users_import.json --dry-run` ile liste kontrol edilir.
3. `SUPABASE_URL` ve `SUPABASE_SERVICE_ROLE_KEY` yalnızca o terminal oturumunda tanımlanıp betik çalıştırılır.
4. Çıkan `user_id_map.json` (kullanıcı adı → uuid), skor, meydan okuma, bildirim ve defter aktarımında kullanıcı adlarını uuid’ye çevirmek için kullanılır.
5. Kontrol: Supabase’de 22 kullanıcı var mı, bir test hesabıyla eski şifreyle giriş yapılabiliyor mu.

Betik, `profiles` tablosunda `id, username, role, is_demo, avatar, unlock_all, season_titles, created_at` kolonlarını; `follows` tablosunda `(follower, followee)` üzerinde benzersiz kısıt bekler. Şema bunlara göre yazılır.

## Claude Code’a ilk mesaj

Yeni repoyu Claude Code’da aç, bu brief’i `docs/supabase-gecis.md` olarak repoya koy ve aşağıdaki mesajla başla. Başlamadan önce supabase.com’da ücretsiz bir proje açman ve [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started)’ı kurman gerekiyor; yerel geliştirme için Docker Desktop da lazım.

```text
Bu repo (Emirhan-Ozz/WordNerdRevolution) WordNerd'ün yeni sürümü: statik HTML/CSS/JS + Supabase.
PHP 8 + JSON ile çalışan eski sürüm Emirhan-Ozz/WordNerd reposunda duruyor.
Tüm plan docs/supabase-gecis.md dosyasında; önce onu oku.

Kurallar:
- Commit yazarı "Emirhan Öz <Emirhan-Ozz@users.noreply.github.com>".
  Commit mesajlarında Claude/yapay zekâ adı ve Co-Authored-By satırı olmayacak.
- Force-push ve --amend yok.
- PHP reposunda hiçbir şeyi değiştirme; yalnızca referans olarak oku.
- Canlı veri, şifre hash'leri ve service_role anahtarı repoya girmeyecek.
  Canlı yedek ve hazır kullanıcı aktarımı:
  C:\xampp\htdocs\WordNerd\data\backups\canli-2026-12-22\ (import\ alt klasörü).
- Cevap kelime ve puanlama asla istemciye güvenilmeyecek; tüm yazmalar RPC/Edge Function ile.

Şimdi yalnızca Aşama 0 ve Aşama 1'i yap:
1. Emirhan-Ozz/WordNerd'ü bu reponun yanındaki bir klasöre referans için klonla.
2. Oradan assets/ (css, js, img) ve kelime listelerini bu repoya taşı; PHP dosyalarını taşıma.
3. supabase init; web/ klasörünü oluştur.
4. PHP reposundaki includes/ kodundan veri alanlarını çıkar,
   brief'teki şemayı SQL migration olarak yaz (RLS dahil).
   profiles, user_recovery ve follows tabloları import\import_users.mjs'in beklediği
   kolonlarla birebir uyumlu olsun; betiği scripts/ altına kopyala (users_import.json'ı değil).
5. Kelime listelerini words tablosuna yükleyen seed yaz.
6. anon anahtarla gizli tabloların okunamadığını gösteren bir test ekle.
Bitince ne yaptığını ve brief'ten saptığın yerleri özetle; Aşama 2'ye geçmeden onayımı bekle.
```
