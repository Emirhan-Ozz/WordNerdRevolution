# WordNerdRevolution devir brief'i

Son güncelleme: 2026-12-22 · Durum: Aşama 0 ve 1 bitti, Aşama 2 onay bekliyor.

Bu dosya, işe yeni bir Claude Code oturumunda (masaüstü uygulaması) kaldığı yerden devam etmek içindir. Ana plan `docs/supabase-gecis.md` dosyasındadır; önce onu, sonra bu dosyayı baştan sona oku. İkisi çelişirse bu dosya geçerlidir. Kök klasördeki "WordNerd Supabase geçiş brief'i.md" eski bir kopyadır, dikkate alma.

## 1. Proje

WordNerd, PHP 8 + JSON dosyalarından statik HTML/CSS/JS + Supabase yapısına taşınıyor. Arayüz ve davranış aynı kalır; veri katmanı ve sunucu mantığı değişir. Eski site, taşıma bitene kadar InfinityFree'de çalışır.

## 2. Çalışma ortamı

| Ne | Nerede / değer |
| --- | --- |
| Çalışma klasörü | `C:\xampp\htdocs\WordNerdRevolution` |
| Repo | `https://github.com/Emirhan-Ozz/WordNerdRevolution` (herkese açık) |
| Çalışılan dal | `asama-0-1` (yerelde; bu dosya yazıldığında push edilmemişti). `main` hâlâ ilk yüklemede |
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
4. `npm install`, ardından `npm test` çalıştır; 40 testin 40'ı geçmeli.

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

Veritabanında yalnızca kelimeler var. Kullanıcı, skor ya da başka canlı veri aktarılmadı.

## 5. Dosyalar

| Yol | Görev |
| --- | --- |
| `docs/supabase-gecis.md` | Ana plan |
| `web/` | Yayınlanacak statik site. JS dosyaları hâlâ eski `api/*.php` adreslerini çağırıyor |
| `supabase/migrations/20261221230108_schema.sql` | Şema, RLS, yetkiler |
| `supabase/words/*.json` | Kelime listelerinin kaynağı |
| `supabase/seed.sql` | `npm run seed:build` ile üretilir, elle düzenlenmez |
| `supabase/tests/rls_authenticated.sql` | MCP ile çalıştırılan, sonunda geri alınan SQL testi |
| `tests/rls_anon.test.mjs` | `npm test` ile çalışan anon testi |
| `scripts/build_seed.mjs` | JSON listelerinden seed üretir |
| `scripts/import_users.mjs` | Kullanıcı aktarımı; şu ana kadar yalnızca `--dry-run` ile çalıştırıldı |

## 6. Şema: bilinmesi gerekenler

- **Gizli tablolar** (istemciye GRANT ve policy yok): `words`, `daily_words`, `user_recovery`, `challenge_rounds`.
- **Gizli kolonlar:** `games.answer`, `scores.answer`, `scores.words`, `timed_runs.answer`, `challenge_boards.words`, `definitions.fetched_at`. Bu tablolarda `select('*')` hata verir; kolon adları yazılmalıdır.
- **Herkese açık okuma:** `profiles`, `follows`, `scores`, `seasons`, `season_awards`, `definitions`.
- **Girişle okuma:** `games`, `timed_runs`, `notifications`, `notebook_entries` (sahibi); `challenges`, `challenge_players`, `challenge_boards` (oyuncular ve davetliler); `chat_messages` (girenler, silinenler hariç).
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

**Emirhan'ın dashboard'da yapacağı** (2026-12-22 kontrolünde ikisi de henüz yapılmamıştı)

1. Authentication → Sign In / Providers → Email → **Confirm email** kapatılacak, **Save**.
2. Aynı sayfada **Allow new users to sign up** kapatılacak. Kullanıcı aktarımı bitene kadar kapalı kalmalı. `import_users.mjs` admin API kullandığı için bundan etkilenmez.

**Verilecek kararlar**

- `asama-0-1` dalı push edilsin mi, `main`'e nasıl alınsın?
- Aşama 2'ye başlansın mı?
- Docker Desktop kurulup yerel Supabase kullanılsın mı?

## 8. Aşama 2: giriş sistemi (onaydan sonra)

Kapsam: kayıt, giriş, çıkış, misafir modu, kurtarma kodları, `profiles` tetikleyicisi. Bitiş ölçütü: kullanıcı adı ve şifreyle giriş yapılıyor, oturum yenileniyor.

- PHP karşılıkları: `includes/auth.php`, `includes/account.php`, `register.php`, `login.php`, `forgot.php`, `guest.php`.
- Öneri: açık kayıt kapalı kalsın, hesabı `register` Edge Function'ı admin API ile oluştursun. Böylece kullanıcı adı kuralları atlanamaz.
- Korunacak kurallar: 3–20 karakter `[A-Za-z0-9_]`, büyük-küçük harf duyarsız benzersizlik, yasaklı kökler, `guest` ile başlayan ve sabit hesap adlarının ayrılmış olması, en az 6 karakterlik şifre, demo hesapta şifre değiştirme ve kurtarmanın kapalı olması.
- `profiles` tetikleyicisi, `import_users.mjs` içindeki `upsert` ile çakışmamalı.
- Misafir modu için Supabase anonim girişi düşünülebilir; şu an projede kapalı.
- Admin kontrolü `app_metadata.role` üzerinden yapılır.

Sonraki aşamalar için not: günün kelimesi tarihten hesaplanmasın, `daily_rollover` içinde sunucuda rastgele seçilsin (Aşama 3).

## 9. Yeni oturuma ilk mesaj

```text
docs/supabase-gecis.md ve docs/devir-briefi.md dosyalarını baştan sona oku.
Kaldığımız yerden devam ediyoruz: Aşama 0 ve 1 bitti. Kurallar devir brief'inin 3. bölümünde.
Önce dalı, Supabase MCP bağlantısını ve npm test sonucunu kontrol edip durumu özetle.
Aşama 2 için planını göster; onayımı almadan uygulamaya başlama ve push etme.
```
