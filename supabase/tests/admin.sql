-- Yönetim paneli, yedek ve sözlük yetkileri. Sonda geri alınır.
begin;
insert into auth.users (id, email, encrypted_password, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000d1', 'zz_test_a@users.wordnerd.local', '$2a$10$zzsahtezzsahte', '{"username":"zz_test_a"}'),
  ('00000000-0000-4000-8000-0000000000d2', 'zz_test_b@users.wordnerd.local', 'x', '{"username":"zz_test_b"}'),
  ('00000000-0000-4000-8000-0000000000d3', 'zz_test_c@users.wordnerd.local', 'x', '{"username":"zz_test_c"}'),
  ('00000000-0000-4000-8000-0000000000d4', 'guest0001@users.wordnerd.local', 'x', '{"username":"Guest0001"}');
update public.profiles set role = 'admin' where id = '00000000-0000-4000-8000-0000000000d1';
update public.profiles set is_demo = true where id = '00000000-0000-4000-8000-0000000000d3';
insert into public.user_recovery (user_id, code_hash) values ('00000000-0000-4000-8000-0000000000d2', 'zz_gizli_kod');
create function pg_temp.login(id uuid) returns void language sql as
  $$ select set_config('request.jwt.claims', case when id is null then '{}' else jsonb_build_object('sub', id)::text end, true) $$;
create function pg_temp.err(r jsonb, want text) returns void language plpgsql as
  $$ begin if r ->> 'error' is distinct from want then raise exception 'beklenen %, gelen %', want, left(r::text, 200); end if; end $$;
-- Zamanlı mod, ilk 1.200 sıradaki her kelime için hazır tahmin ister.
create function pg_temp.clues_ok() returns void language plpgsql as $$ begin
  if exists (select 1 from public.words w where w.is_answer and w.rank <= 1200
             and not exists (select 1 from private.timed_clues c where c.lang = w.lang and c.answer = w.word)) then
    raise exception 'hazır tahmini olmayan zamanlı mod kelimesi var';
  end if; end $$;
do $$
declare
  a uuid := '00000000-0000-4000-8000-0000000000d1';
  b uuid := '00000000-0000-4000-8000-0000000000d2';
  who uuid; r jsonb; f record; args text; w text; n int; before jsonb; bid bigint; top int;
begin
  -- her admin_* fonksiyonu: oturumsuz err_session; üye, demo ve misafir err_forbidden; anon hiç çağıramaz
  n := 0;
  for f in select p.oid, p.proname, p.pronargs from pg_proc p
           where p.pronamespace = 'public'::regnamespace and p.proname like 'admin\_%' loop
    n := n + 1;
    if has_function_privilege('anon', f.oid, 'execute') then raise exception 'anon çağırabiliyor: %', f.proname; end if;
    args := array_to_string(array_fill('null'::text, array[f.pronargs]), ',');
    foreach who in array array[null, b, '00000000-0000-4000-8000-0000000000d3', '00000000-0000-4000-8000-0000000000d4']::uuid[] loop
      perform pg_temp.login(who);
      execute format('select public.%I(%s)', f.proname, args) into r;
      perform pg_temp.err(r, case when who is null then 'err_session' else 'err_forbidden' end);
    end loop;
  end loop;
  if n <> 12 then raise exception 'admin fonksiyonu sayısı: %', n; end if;
  if exists (select 1 from pg_proc p where p.pronamespace = 'private'::regnamespace and p.proname <> 'in_challenge'
             and (has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('anon', p.oid, 'execute'))) then
    raise exception 'private fonksiyon istemciye açık';
  end if;

  perform pg_temp.login(a);

  -- kelimeler
  before := public.admin_words('tr');
  select max(rank) into top from public.words where lang = 'tr';
  if jsonb_array_length(before -> 'items') <> 400 or (before ->> 'found') <> (before ->> 'answers') then raise exception 'liste: %', before - 'items'; end if;
  perform pg_temp.err(public.admin_word_save('tr', 'kısa'), 'err_word_format');
  perform pg_temp.err(public.admin_word_save('tr', 'waxqz'), 'err_word_format');
  perform pg_temp.err(public.admin_word_save('en', 'çzzzz'), 'err_word_format');
  perform pg_temp.err(public.admin_word_save('tr', 'PENİS'), 'err_banned_word');
  perform pg_temp.err(public.admin_word_save('de', 'zzzzz'), 'err_bad_request');
  select x.word into w from public.words x where x.lang = 'tr' and x.rank = 5;
  perform pg_temp.err(public.admin_word_save('tr', w), 'err_word_exists');
  perform pg_temp.err(public.admin_word_save('tr', 'zzzıi', 'yokyo'), 'err_not_found');

  perform pg_temp.err(public.admin_word_save('tr', ' ZZZIİ '), null);
  if (select rank from public.words where lang = 'tr' and word = 'zzzıi') <> top + 1 then raise exception 'sona eklenmedi'; end if;
  r := public.admin_words('tr', 'ZZZI');
  if r -> 'items' <> '["zzzıi"]' or (r ->> 'answers')::int <> (before ->> 'answers')::int + 1
     or (r ->> 'valid')::int <> (before ->> 'valid')::int + 1 then raise exception 'arama/sayı: %', r; end if;

  -- güncelleme: eski kelime (zamanlı mod havuzundan) listeden çıkar, geçerli tahmin olarak kalır
  perform pg_temp.err(public.admin_word_save('tr', 'zzzöö', w), null);
  if (select is_answer from public.words where lang = 'tr' and word = w) then raise exception 'eski kelime listede'; end if;
  perform pg_temp.clues_ok();
  -- çıkarılan kelime geri eklenebilir
  perform pg_temp.err(public.admin_word_save('tr', w), null);
  perform pg_temp.clues_ok();
  perform pg_temp.err(public.admin_word_remove('tr', 'zzzöö'), null);
  perform pg_temp.err(public.admin_word_remove('tr', 'zzzöö'), 'err_not_found');
  r := public.admin_words('tr');
  if (r ->> 'valid')::int <> (before ->> 'valid')::int + 2 then raise exception 'geçerli sayısı: %', r - 'items'; end if;
  -- günün kelimesi seçildikten sonra listeden çıkarılabilir
  w := private.daily_word('tr');
  perform pg_temp.err(public.admin_word_remove('tr', w), null);
  if private.daily_word('tr') <> w then raise exception 'günün kelimesi değişti'; end if;
  perform pg_temp.clues_ok();

  -- sözlük kontrolü
  insert into public.definitions (lang, word, data) values
    ('tr', 'zzzıi', '{"found": false}'), ('en', 'zzzzz', '{"found": false}'), ('en', 'light', '{"found": true, "meanings": []}');
  r := public.admin_dictionary();
  if jsonb_array_length(r -> 'items') < 2 or r::text like '%light%' then raise exception 'sözlük listesi: %', r; end if;
  perform pg_temp.err(public.admin_dictionary_review('tr', 'yokyo', true), 'err_not_found');
  perform pg_temp.err(public.admin_dictionary_review('tr', 'zzzıi', false), null);
  if (select is_answer from public.words where lang = 'tr' and word = 'zzzıi') then raise exception 'listeden çıkmadı'; end if;
  perform pg_temp.err(public.admin_dictionary_review('en', 'zzzzz', true), null);
  if public.admin_dictionary()::text ~ 'zzz' then raise exception 'incelenen kelime hâlâ listede'; end if;

  -- skorlar
  insert into public.scores (id, user_id, lang, mode, hard, won, attempts, words, answer, date)
    values ('zzskor000001', b, 'tr', 'daily', false, true, 1, '["kalem"]', 'kalem', private.today());
  r := public.admin_scores();
  if r -> 'items' -> 0 ->> 'id' <> 'zzskor000001' or r -> 'items' -> 0 -> 'words' <> '["kalem"]' then raise exception 'skorlar: %', r; end if;
  if not exists (select 1 from jsonb_array_elements(public.admin_users() -> 'items') u where u ->> 'username' = 'zz_test_b' and u ->> 'played' = '1' and u ->> 'fixed' = 'false') then raise exception 'kullanıcı listesi'; end if;

  -- yedek: şifre, kurtarma kodu ve deneme kaydı içermez; user_recovery dışındaki her tablo vardır
  r := public.admin_backup_get() -> 'backup';
  if r::text ~ '\$2[aby]\$' or r::text like '%zz_gizli_kod%' or r::text like '%encrypted_password%' then raise exception 'yedekte gizli veri var'; end if;
  if exists (select c.relname from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relname <> 'user_recovery'
             except select jsonb_object_keys(r -> 'tables')) then raise exception 'yedekte eksik tablo var'; end if;
  if jsonb_array_length(r -> 'tables' -> 'words') <> (select count(*) from public.words) then raise exception 'yedekte eksik kelime'; end if;
  for i in 1..11 loop perform pg_temp.err(public.admin_backup_now(), null); end loop;
  r := public.admin_backups();
  if jsonb_array_length(r -> 'items') <> 10 then raise exception 'yedek sayısı: %', jsonb_array_length(r -> 'items'); end if;
  bid := (r -> 'items' -> 0 ->> 'id')::bigint;
  if public.admin_backup_get(bid) -> 'backup' ->> 'app' <> 'WordNerd' then raise exception 'yedek okunamadı'; end if;
  perform pg_temp.err(public.admin_backup_get(-1), 'err_not_found');

  -- silme
  perform pg_temp.err(public.admin_score_delete('zzskor000001'), null);
  perform pg_temp.err(public.admin_score_delete('zzskor000001'), 'err_not_found');
  perform pg_temp.err(public.admin_user_delete('ZZ_test_a'), 'err_self_delete');
  perform pg_temp.err(public.admin_user_delete('zz_test_c'), 'err_demo_fixed');
  perform pg_temp.err(public.admin_user_delete('zz_yok'), 'err_not_found');
  update public.profiles set role = 'admin' where id = b;
  perform pg_temp.err(public.admin_user_delete('zz_test_b'), 'err_admin_fixed');
  update public.profiles set role = 'user' where id = b;
  perform pg_temp.err(public.admin_user_delete('zz_test_b'), null);
  if exists (select 1 from auth.users where id = b) or exists (select 1 from public.user_recovery where user_id = b) then raise exception 'silinmedi'; end if;

  r := public.site_stats();
  if (select count(*) from jsonb_object_keys(r)) <> 4 or (r ->> 'players')::int <> (select count(*) from public.profiles where role <> 'guest') then raise exception 'sayılar: %', r; end if;
end $$;
select 'tamam' as sonuc;
rollback;
