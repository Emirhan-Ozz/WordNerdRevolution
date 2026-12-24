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
1. Aşağıdaki denenmeyenler canlıda denenmeli.

**Karar bekleyenler:** InfinityFree ne zaman kapatılacak; yönetici şifresinin yeni sitede değiştirilmesi.

**Denenenler (PR #1 sırasında):** `npm test` (44 geçti, 1 atlandı). Bütün sayfalar yerel sahte sunucuyla üye, misafir ve yönetici olarak tarayıcıda gezildi. Sonraki tema commit'leri için kayıtlı bir test sonucu yok.
**Denenmeyenler:** canlı Supabase'te girişli kullanım, Realtime (canlı düello ve sohbet), yeni SQL'in veritabanında çalışması, gerçek telefon, `test:auth|challenge|social|define` (canlıda hesap açtıkları için).

**Taşınmayan:** oyun sonu "Nerdy'nin analizi" (gizli cevap listesini tarayıcıya vermeyi gerektirir).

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
