-- WordNerd: yayın (Aşama 8). Canlı veri aktarıldıktan sonra uygulanır.

-- Yeni kayıtlar açılır.
update private.settings set registration_open = true where id;

-- Biten sezonun ödülleri her gece 00.10'da (İstanbul) dağıtılır; kapanmış sezon yeniden ödüllendirilmez.
select cron.schedule('wn_settle_seasons', '10 21 * * *', 'select private.settle_seasons()');

-- Tek seferlik aktarım fonksiyonu artık gerekmez.
drop function public.import_live(jsonb);
