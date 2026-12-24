# Devir notu

## Şu anki durum (24.12.2026)

**Dal:** `tasarim-yenileme` (main'e birleştirilmedi), PR: https://github.com/Emirhan-Ozz/WordNerdRevolution/pull/1. Deniz'in eski PHP reposunda hazırladığı yeni görünüm bu siteye taşındı.

**Ne değişti**
- Bütün sayfaların görünümü yenilendi; 11 tema, renk körü modu, telefon düzeni ve Nerdy korunuyor.
- Kelimede olmadığı belli olan (gri) harfler artık yazılabiliyor. İsteyen Ayarlar > "Gri harfleri kilitle" ile kendi tarayıcısında kilitler.
- Her silme ve geri alınamaz işlem neyin silineceğini yazan bir pencereyle soruluyor; kaydedilmemiş formdan ve siteden çıkarken de soruluyor (site çıkış sorusu ayarlardan kapanır).
- Liderlik, arama ve defter sayfa yenilenmeden çalışıyor.

**Birleştirmeden önce sırayla**
1. `supabase/migrations/20261224120000_grey_letters.sql` veritabanına uygulanmalı (Emirhan). Uygulanmazsa site çalışır, ama sunucu gri harfli kelimeyi hâlâ "harfi kelimede yok" diye reddeder.
2. PR birleştirilince `web/**` değiştiği için site GitHub Pages'te hemen yayına girer.

**Denenenler:** `npm test` (44 geçti, 1 atlandı). Bütün sayfalar yerel sahte sunucuyla üye, misafir ve yönetici olarak tarayıcıda gezildi; Türkçe/İngilizce, masaüstü/telefon genişliği.
**Denenmeyenler:** canlı Supabase'te girişli kullanım, Realtime (canlı düello ve sohbet), yeni SQL'in veritabanında çalışması, gerçek telefon, `test:auth|challenge|social|define` (canlıda hesap açtıkları için).

**Taşınmayan:** oyun sonu "Nerdy'nin analizi" (gizli cevap listesini tarayıcıya vermeyi gerektirir).

## Kod düzeni
- `boot.js` `<head>` içinde çizimden önce çalışır (tema, dil, oturum özeti, girişe yönlendirme), `layout.js` üst menüyü çizer; geri kalan betikler `defer`.
- Metinler `assets/js/lang/tr.js` ve `en.js`; sayfa yalnızca kendi dilini indirir. Yeni anahtar iki dosyaya da eklenir.
- Simgeler tek dosyada: `assets/img/icons.svg`, betikte `WN.icon('ad')`.
- CSS ya da betik değişince HTML dosyalarındaki `?v=2` sayısı artırılır; yoksa tarayıcı eski dosyayı kullanabilir.
- `innerHTML` ile basılan her parçadan sonra `WN.paint(kutu)` çağrılır (metin, avatar, Nerdy).
