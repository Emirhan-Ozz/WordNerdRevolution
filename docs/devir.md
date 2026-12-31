# Devir notu

## Skinler (01.01.2027): `skinler` dalında, YAYINDA DEĞİL

Profil düzenleyicisi bu siteden kalktı. Avatar, kapak, renk ve unvan yalnız NerdHouse ana sayfasındaki Skinler penceresinde seçilir (`/HouseNerd/web/#skinler`). Diğer Nerd oyunlarının skinleri burada da görünür.

- Yeni dosya `web/assets/js/skin.js`: sayfada bir oyun skini varsa listeyi ve çizimi HouseNerd'den canlı yükler. İnmezse avatar varsayılan parçayla, unvan boş görünür.
- `avatar.js`, HouseNerd'deki `oyunlar/ortak/js/wordnerd-avatar.js` ile aynı kalmalı. HouseNerd'in `test/skin.mjs` testi ikisini karşılaştırır ve bu siteyi de dener.
- `profile.js`'te düzenleyici yok; eski `profile.html#avatar` bağlantısı NerdHouse'a gider. Yöneticinin "Tüm kilitleri aç" düğmesi durur. Kullanılmayan yazılar ve stiller silindi. Bütün sayfalar `?v=20`.
- **Yayın sırası:** önce HouseNerd'in skin SQL'leri canlıya, sonra HouseNerd, hemen ardından bu dal. `main`'e giren her `web/` değişikliği kendiliğinden yayınlanır; sıra gelmeden birleştirme. Ayrıntı HouseNerd `docs/emirhan.md` 23. maddede.
- Denenen: HouseNerd'in sahte sunucusuyla profil, takip listesi, İngilizce, yönetici düğmesi ve NerdHouse'a gidip dönme. Gerçek telefon, Safari ve canlı sunucu denenmedi; `rls_anon` ve uçtan uca testler canlıya bağlandığı için çalıştırılmadı.

## Buluttan devir: mobil işi (28.12.2026, YAYINDA)

Bilgisayardaki oturum 17 sayfayı 320, 360, 430 ve 740x360 telefon taklidinde taradı (yana taşma ve hata yok) ve `main`e aldı. Aşağıdaki "Kalan"dan gerçek telefon denemesi hâlâ açık.

İşi bilgisayardaki oturum sürdürecek. `main`e ve canlıya bir şey gönderilmedi, veritabanı değişmedi (yalnız okundu). Deniz bitince sormadan yayınlanmasına izin vermişti, sonra yayını durdurdu; yayına bilgisayardaki oturum karar verir.

**Biten**
- Telefon klavyesi (`play.js`): dokunmatik cihazda, Deniz'in isteğiyle başta açık (`common.js`, `phoneKeys`). Ayarlar sayfasında, dişli menüsünde ve oyun ekranındaki düğmede açılıp kapanır. Çizilmiş klavye renk şeridine iner. Yatay ekranda çizilmiş klavye kullanılır.
- Sohbet (`sohbet.js`, `style.css`): kilitli odada ölü kutu yerine sebep ve düğme çıkıyor; klavye açıkken alan ve gönder görünür kalıyor; dokunmatikte yazı 16 piksel; yönetim düğmesi alanın üstüne binmiyor.
- Aşağıdaki 16 mobil sorun: 14'ü düzeltildi, 12. ve 16. kısmen.
- Sürüm bütün sayfalarda `?v=18`.

**Doğrulama:** klavye denemeleri son hâlde yeniden çalıştırıldı, geçti (64 denetim). Sözlük testi geçti; `import_live` testi bu kopyada paket kurulu olmadığı için açılmadı, düzeltme ajanı geçici kopyada geçtiğini yazdı. `rls_anon` canlıya bağlandığı için çalıştırılmadı.
Deneme notu: Playwright'ta ekranı kısaltınca `screen.orientation` yatay olur ve klavye kapanır; denemede yönü sabitle. Gerçek telefonda klavye yönü değiştirmez.

**Kalan**
- Gerçek iPhone ve Android: sohbete yazma, Gboard, Samsung ve iPhone klavyesi, öneriye dokunma, zamanlı modda "Başla", ekran döndürme.
- Arkadaşın sohbette tam neye takıldığı bilinmiyor. Sunucu kayıtlarında 28.12 sabahı bir iPhone sohbeti açmış, mesaj gönderme isteği yok.
- 568x240 gibi çok alçak yatay ekranda tahta ve klavye birlikte sığmıyor. Üç kişilik düelloda klavyenin altı 740x360'ta 9, 320x568'de 3 piksel taşıyor (20 harfli adla).
- Sonra `main`e alma ve canlıda bakma.

**Mobil denetimde bulunan 16 sorun** (satır numaraları düzeltmeden önceki koda göre)

1. **WordNerd, bozuk** (profile.html, 320/360/390/430 (takipçisi ya da takip ettiği olan herkes)): Profil sayfası yana kayıyor; kartların sağında boş şerit kalıyor. Kısa kullanıcı adında da oluyor.
   - Kanıt: scrollWidth: 360'ta 416, 390'da 431, 430'da 451, 320'de 397 (13 karakterlik ad). Taşan öğe: DIV.follow-pop 206-416, visibility hidden.
   - Sebep: web/assets/css/style.css:977 .follow-pop position:absolute; left:0; min-width:210px. Görünmezken de yer tutuyor, ikinci (Takip) kutusu ekranın dışına çıkıyor. Dokunmatikte display:none ya da sağa yaslama gerekir.
   - Durum: düzeltildi, taklit telefonda ölçüldü.
2. **WordNerd, kullanılamaz** (profile.html#avatar (Avatarı düzenle), 320; uzun adda 360 ve 390 da): Önizleme şeridinde kullanıcı adı ve unvan harf harf alt alta iniyor, şerit devleşiyor. Şerit yapışkan olduğu için 320'de seçenekleri örtüyor. Rastgele düğmesi de şeridin kenarından taşıp kesiliyor.
   - Kanıt: @ayse_yilmaz ile 320'de ekran görüntüsünde yaklaşık 390 px yüksek. 18 karakterlik adla şerit yüksekliği 320'de 555, 360'ta 224, 390'da 136 px (beklenen 104); 320'de ad kutusu 34 px geniş.
   - Sebep: style.css:984 .ep-name overflow-wrap:anywhere ile 1418 flex:1 birlikte: 88 px avatar ve Rastgele düğmesinden sonra ada 34 px kalıyor. 1415 .editor-preview sticky ve yalnız min-height var. Dar ekranda Rastgele yalnız simge olmalı, ad tek satırda ... ile kesilmeli.
   - Durum: düzeltildi, taklit telefonda ölçüldü.
3. **WordNerd, bozuk** (challenge.html?id=..., 320/360/390/430): Canlı tahtalarda rakibin adı ve puanı kartından taşıyor, iki tahta üst üste biniyor, küçük kareler kayıp kesiliyor, sayfa yana kayıyor. 320 ve 360'ta normal adla da oluyor.
   - Kanıt: @mehmet_kaya ile scrollWidth 320'de 357, 360'ta 377. 20 karakterlik adla 360'ta 443, 390'da 458, 430'da 478.
   - Sebep: style.css:741 .rival display:grid ama sütunu minmax(0,1fr) değil; ad (nowrap, 743) sütunu genişletiyor, 742'deki max-width:100% bu genişlemiş sütuna göre hesaplanıyor. 747 yalnız dış kutuyu %50'de tutuyor.
   - Durum: düzeltildi, taklit telefonda ölçüldü.
4. **WordNerd, bozuk** (challenge.html, 320: çekilme onay penceresi): Sayfa yana taştığı için onay penceresi de ekrandan geniş açılıyor, Çekil düğmesi sağdan kesiliyor.
   - Kanıt: dialog genişliği 357, ekran 320.
   - Sebep: Yukarıdaki .rival taşması görünüm alanını genişletiyor, style.css'teki 560 px altı .dialog width:100% bunu izliyor. .rival düzelince kalkar.
   - Durum: düzeltildi, taklit telefonda ölçüldü.
5. **WordNerd, kullanılamaz** (Üst menü, 421-464 genişlik: challenges.html ve challenge.html (iPhone Pro Max 430/440); leaderboard.html yalnız 421-429): Ayarlar (dişli) düğmesi ekranın dışında kalıyor ve sayfa yana kayıyor.
   - Kanıt: 430'da .tools 270-464, dişli 426-464, scrollWidth 464. 440'ta da 464. Liderlikte 421'de 430.
   - Sebep: style.css:1485 etkin sekmenin yazısını yalnız max-width:420px'te gizliyor. 421'den sonra 'Meydan oku' yazısı açılıyor ama yer yok. Sınır yaklaşık 480 olmalı.
   - Durum: düzeltildi, taklit telefonda ölçüldü.
6. **WordNerd, bozuk** (settings.html, forgot.html ve giriş/kayıt penceresi, 320): Yazı alanları, düğmeler ve anahtarlar karttan ve ekrandan taşıyor; sayfa yana kayıyor. Kayıt penceresinde alanların sağ kenarı kesik.
   - Kanıt: settings scrollWidth 358, forgot 340. Inputlar x=30, genişlik 310 (sağ kenar 340). Kayıt penceresinde x=18, genişlik 310 (328).
   - Sebep: style.css:238 .form ve 242 .form label düz grid; input'un kendi varsayılan genişliği (310 px) sütunu büyütüyor. 1408 .settings-grid'i 1fr yapıyor, minmax(0,1fr) değil. Input'a min-width:0 ve width:100%, gridlere minmax(0,1fr) gerekir.
   - Durum: düzeltildi, taklit telefonda ölçüldü.
7. **WordNerd, bozuk** (about.html, 320): İlk kart ekrandan taşıyor ve sayfa yana kayıyor.
   - Kanıt: scrollWidth 357; section.ab-hero 12-357.
   - Sebep: style.css:1252 .ab-hero-art içinde 92 px Nerdy ile 1469'daki sabit --t:37px beş kare 309 px tutuyor, kartta 260 px var. .ab-hero sütunu da minmax(0,1fr) değil.
   - Durum: düzeltildi, taklit telefonda ölçüldü.
8. **WordNerd, bozuk** (profile.html (kendi ve başkasının), 20 karakterlik ad, 320-430): Uzun kullanıcı adı kartın dışına taşıyor. En geniş harflerle ekranın da dışına çıkıyor.
   - Kanıt: @emirhan_ozdemir_2026 320'de 264 px'lik kutudan yaklaşık 340 px'e taşıyor. W/M'li adla scrollWidth 601.
   - Sebep: style.css:967 .profile-info h2 1.8rem ve overflow-wrap yok. Ada kayıtta 20 karaktere kadar izin var (settings.html:74).
   - Durum: düzeltildi, taklit telefonda ölçüldü.
9. **WordNerd, bozuk** (follows.html, geniş harfli 20 karakterlik ad, 320-430): Başlıktaki kullanıcı adı karttan ve ekrandan taşıyor, sayfa yana kayıyor.
   - Kanıt: Bağlantı 462 px geniş; scrollWidth 492 (ekran 360).
   - Sebep: style.css:543-544 .card-head altındaki h2'de min-width:0 / overflow-wrap:anywhere yok.
   - Durum: düzeltildi, taklit telefonda ölçüldü.
10. **WordNerd, bozuk** (search.html, follows.html ve notifications.html, 20 karakterlik ad, 320 ve 360): Uzun adlı satırda 'Takipten çık' düğmesi iki satıra bölünüp karttan çıkıyor. Bildirimlerde tarih ve saat kartın dışına taşıyor.
   - Kanıt: search scrollWidth 320'de 375, 360'ta 376. notifications 320'de 362.
   - Sebep: style.css:583 .player ve 587 .user-list li: ad bölümünde min-width:0 ve kırpma/kırılma yok, uzun ad sağdaki öğeyi itiyor.
   - Durum: düzeltildi, taklit telefonda ölçüldü.
11. **WordNerd, kullanılamaz** (Oyun sayfası dışındaki sayfalar, yönetici hesabı, bütün telefon genişlikleri): Yönetim düğmesinin üstündeki 200x275'lik görünmez alan dokunuşları yutuyor. Altındaki düğmelere (kelime silme, Kalsın, Listeden çıkar, Sunucuda yedek al, ayar anahtarları) basılamıyor. Yalnız yöneticide.
   - Kanıt: 390x760'ta elementFromPoint x=278, y=483-683 arası hep NAV.admin-fab; menü visibility:hidden, nav pointer-events:auto.
   - Sebep: style.css:1235 .admin-fab gizli menünün boyunu kaplıyor (1238 yalnız visibility:hidden). .admin-fab pointer-events:none, düğme ve açık menü auto olmalı. İşaretlemesi page.js:47.
   - Durum: düzeltildi, taklit telefonda ölçüldü.
12. **WordNerd, bozuk** (Oyun dışı sayfalar, 320-390, özellikle ekran klavyesi açıkken (390x400)): Sol alttaki sohbet düğmesi içeriğin üstünde duruyor: defterde 'Not' alanının başını, kelime çalışmada 'Bilmiyorum'un solunu, liderlikte sekme/filtreyi, davette 'Kabul et'in köşesini örtüyor.
   - Kanıt: 390x400'de Not alanının sol ucunda (x=50) elementFromPoint cw-launch veriyor.
   - Sebep: style.css:1182 .chat-widget position:fixed; left/bottom. Yazı alanı odaktayken ya da alçak ekranda gizlenmiyor.
   - Durum: kısmen düzeltildi: yazı yazarken ve kelime çalışırken gizleniyor; liderlik ve davette köşede kalıyor.
13. **WordNerd, bozuk** (index.html ve timed.html, 740x360 yatay): Tahta ile klavye aynı anda ekrana sığmıyor; klavye tamamen ekranın altında, her harf için kaydırmak gerekiyor.
   - Kanıt: index: tahta 159-395, klavye 410-554, sayfa 678 px. timed: tahta 188-406, klavye 430-574. Ekran 360.
   - Sebep: style.css:1508 .game-area min-height:250px ve üst üste dizilim; alçak yatay ekran için yan yana düzen yok.
   - Durum: düzeltildi, taklit telefonda ölçüldü.
14. **WordNerd, kozmetik** (index.html?challenge=... üç kişilik, 320x568): İkinci rakibin kartının altı ('Oynuyor · 4/6') klavyenin altında kalıp kesiliyor.
   - Kanıt: Son rakip kartı 280-409, klavye 401'de başlıyor.
   - Sebep: style.css:769-779 .rivals.slim iki kartı alt alta diziyor, toplam boy oyun alanından uzun.
   - Durum: düzeltildi, taklit telefonda ölçüldü.
15. **WordNerd, bozuk** (Bütün sayfalar, 560 ve altı): Yazılan alanların yazısı 16 pikselden küçük; iPhone'da alana dokununca sayfa yakınlaşır. Giriş, kayıt, şifre, arama, defter, meydan okuma daveti etkileniyor. (Ölçülen yazı boyu; yakınlaştırma gerçek iPhone'da denenmedi.)
   - Kanıt: Input ve select 15.5px; defterdeki sıralama listesi 14.4px.
   - Sebep: style.css:1437 html font-size:15.5px, input'lar font:inherit alıyor. Dar ekranda input/select/textarea için font-size:16px yeter.
   - Durum: düzeltildi, taklit telefonda ölçüldü.
16. **WordNerd, kozmetik** (Bütün sayfalar, 320-430): Dokunma hedefleri 40 pikselden küçük: üst menü düğmeleri 34 px geniş, dil/mod düğmeleri TR 30x34 ve EN 31x34, liderlik sekme ve filtreleri 37-38 px, Takip et / Kabul et 36 px, profildeki Takipçi/Takip bağlantısı 19 px, yönetimdeki kelime silme düğmesi 26 px yüksek.
   - Kanıt: 320 ve 360'ta getBoundingClientRect ölçümleri, örn. a#bell 34x40, button TR 30x34, 'a 120 Takipçi' 86x19, .chip 86x26.
   - Sebep: style.css: .icon-btn 1444 ve 1494; .seg 408, 1447, 1495; .btn.small min-height 36px; .filters 38px; .follow-stat > a 974; .chip 580.
   - Durum: kısmen düzeltildi: sekme, filtre, küçük düğme, takipçi bağlantısı ve kelime silme en az 40 piksel. Üst menü simgeleri 360 ve altında 34, TR/EN düğmeleri yaklaşık 30 piksel genişlikte kaldı.

**Bakılamayan:** Gerçek iPhone/Android ve Safari denenmedi; yalnız Chromium telefon taklidi, ekran klavyesi yükseklik küçültülerek taklit edildi. Sohbet yazma alanı ve oyun klavyesi (yeni 'Telefon klavyesi' düğmesi dahil) başka ajanlarda olduğu için atlandı. Kullanıcının söylediği TR/EN yazısı bozukluğunu WordNerd'de göremedim: oyun sayfasındaki TR/EN seçicisi ve ayarlardaki dil düğmesi 320-430'da düzgün çıktı. 404.html yerelde kendi dosyalarını yükleyemediği için (canlıdaki adresi kullanıyor) değerlendirilmedi. Temaların çoğuna bakılmadı; ekranların çoğu o günkü X-mas temasıyla, birkaçı klasik temayla görüldü. Tarama sürerken style.css başka ajanlarca değiştiriliyordu, satır numaraları birkaç satır kayabilir. HouseNerd menüsünden eklenen eve dönüş düğmesi yalnız canlı adreste yüklendiği için üst menüde onunla birlikte ölçülemedi; menü canlıda daha da daralabilir.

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

`mobil/telefon-klavyesi` dalı; HouseNerd deposunda aynı adlı dal var, ikisi birlikte yayınlanmalı. Deniz'in aynı gün yayınladığı mobil işle birleştirildi; **YAYINLANMADI**. `?v=19`.

- Yönetim paneli NerdHouse'un ana ekranına taşındı: HouseNerd `web/assets/js/yonetim.js`. Buradaki `admin.js`, "Yönetim" düğmesi ve yazıları kaldırıldı; `admin.html` yalnızca oraya yönlendirir. SQL değişmedi, yetkiyi yine `admin_*` işlevleri denetler.
- Telefon klavyesi Deniz'inki (yukarıdaki bölüm); bu daldaki ikinci klavye birleştirmede bırakıldı.
- Dar ekranda açılan sohbet tahtanın üstünü bütünüyle örter; arkasında kalan tuşlar basılabilir gibi görünmüyor, boşluğa dokununca kapanır (`.chat-widget.over`). Yazarken yerini Deniz'in `.typing` düzeni belirler.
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
