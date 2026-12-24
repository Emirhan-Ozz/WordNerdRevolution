-- Zamanlı mod, liderlik, profil ve avatar RPC testi: süre, gizli cevap, misafir, kilitler. Sonda geri alınır.
begin;
insert into auth.users (id, email, encrypted_password, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000a1', 'zz_test_a@users.wordnerd.local', 'x', '{"username":"zz_test_a"}'),
  ('00000000-0000-4000-8000-0000000000a2', 'zz_test_b@users.wordnerd.local', 'x', '{"username":"zz_test_b"}'),
  ('00000000-0000-4000-8000-0000000000a3', 'guest0001@users.wordnerd.local', 'x', '{"username":"Guest0001"}');
create function pg_temp.login(id uuid) returns void language sql as
  $$ select set_config('request.jwt.claims', case when id is null then '{}' else jsonb_build_object('sub', id)::text end, true) $$;
do $$
declare
  a uuid := '00000000-0000-4000-8000-0000000000a1';
  b uuid := '00000000-0000-4000-8000-0000000000a2';
  g uuid := '00000000-0000-4000-8000-0000000000a3';
  r jsonb; run public.timed_runs; fn text; ans text;
begin
  -- oturumsuz
  perform pg_temp.login(null);
  foreach r in array array[public.timed_start('tr', 1), public.leaderboard('daily'), public.get_profile(), public.save_avatar('{}')] loop
    if r ->> 'error' is distinct from 'err_session' then raise exception 'oturumsuz çalıştı: %', r; end if;
  end loop;
  if public.timed_guess('kalem') ->> 'error' is distinct from 'err_no_game' then raise exception 'oturumsuz tahmin'; end if;

  -- zamanlı: cevap gizli, süre bitmeden bitmez, ilk hak +3 puan ve +5 sn sunucuda
  perform pg_temp.login(a);
  if public.timed_start('tr', 3) ->> 'error' is distinct from 'err_bad_request' then raise exception 'dakika denetlenmedi'; end if;
  r := public.timed_start('tr', 1);
  select * into run from public.timed_runs where user_id = a;
  if r::text like '%"' || run.answer || '"%' or jsonb_array_length(r -> 'state' -> 'clues') <> 1
     or (r -> 'state' ->> 'remaining')::int <> 60000 then raise exception 'başlangıç durumu yanlış: %', r; end if;
  if public.timed_finish() ->> 'error' is distinct from 'err_timed_running' then raise exception 'erken bitti'; end if;
  r := public.timed_guess(run.answer);
  if (r -> 'state' ->> 'score')::int <> 4 or (r -> 'state' ->> 'remaining')::int <> 65000
     or r -> 'state' -> 'completed' ->> 'answer' <> run.answer then raise exception 'ilk hak puanı yanlış: %', r; end if;
  -- süre dolunca tahmin sayılmaz
  update public.timed_runs set ends_at = now() - interval '3 seconds' where user_id = a returning * into run;
  r := public.timed_guess(run.answer);
  if r -> 'state' ->> 'status' <> 'finished' or (r -> 'state' ->> 'score')::int <> 4 or (r -> 'state' ->> 'best')::int <> 4 then
    raise exception 'süre dolunca puan verildi: %', r; end if;
  if public.timed_guess(run.answer) ->> 'error' is distinct from 'err_no_game' then raise exception 'biten koşuya tahmin'; end if;
  -- yarıda bırakılan koşu sayılmaz
  perform public.timed_start('en', 1);
  select * into run from public.timed_runs where user_id = a and status = 'playing';
  perform public.timed_guess(run.answer);
  r := public.timed_start('en', 2);
  if (r -> 'state' ->> 'score')::int <> 0 or (select count(*) from public.timed_runs where user_id = a) <> 2 then
    raise exception 'yeniden başlatma yanlış: %', r; end if;
  if public.timed_state() -> 'best' <> '{"1":4,"2":0}' then raise exception 'en iyi skor yanlış'; end if;

  -- 2 hak: ikinci hakta bilene yalnızca seri puanı, ikisi de yanlışsa seri sıfırlanır
  perform public.timed_start('tr', 1);
  for i in 1..2 loop
    update public.timed_runs set clues = '[]' where user_id = a and status = 'playing' returning * into run;
    perform public.timed_guess((select d.word from public.words d where d.lang = 'tr' and d.word <> run.answer order by d.rank limit 1));
    r := public.timed_guess(case when i = 1 then run.answer else (select d.word from public.words d where d.lang = 'tr' and d.word <> run.answer order by d.rank offset 1 limit 1) end);
    if (r -> 'state' ->> 'score')::int <> 1 or (r -> 'state' ->> 'streak')::int <> 2 - i or (r -> 'state' ->> 'bonus') is not null
       or (r -> 'state' -> 'completed' ->> 'bonus')::int <> 0 or r -> 'state' -> 'completed' ->> 'answer' <> run.answer then
      raise exception 'ikinci hak yanlış: %', r; end if;
  end loop;

  -- hazır tahmin geriye en fazla 2 olası kelime bırakır
  if exists (select 1 from (select * from private.timed_clues order by md5(clue || answer) limit 40) c
             where (select count(*) from public.words w where w.lang = c.lang and w.is_answer and w.rank <= 1200
                    and private.evaluate_guess(c.clue, w.word) = private.evaluate_guess(c.clue, c.answer)) > 2) then
    raise exception 'ipucu ikiden fazla aday bırakıyor'; end if;

  -- misafir oynar, liderliğe girmez
  perform pg_temp.login(g);
  perform public.timed_start('tr', 1);
  select * into run from public.timed_runs where user_id = g;
  perform public.timed_guess(run.answer);
  update public.timed_runs set ends_at = now() - interval '3 seconds' where user_id = g;
  r := public.timed_finish();
  if (r -> 'state' ->> 'score')::int <> 4 or r -> 'state' ->> 'best' is not null then raise exception 'misafir sonucu yanlış: %', r; end if;
  if exists (select 1 from jsonb_array_elements(public.leaderboard('timed1') -> 'rows') x where x ->> 'username' = 'Guest0001')
     or not exists (select 1 from jsonb_array_elements(public.leaderboard('timed1') -> 'rows') x where x ->> 'username' = 'zz_test_a') then
    raise exception 'liderlik misafir süzgeci yanlış'; end if;
  if public.get_profile() ->> 'error' is distinct from 'msg_guest_only' or public.save_avatar('{}') ->> 'error' is distinct from 'msg_guest_only' then
    raise exception 'misafire profil açıldı'; end if;

  -- profil: bugünün cevabını ancak kendi günlüğünü bitiren görür
  perform pg_temp.login(a);
  r := public.start_game('tr', 'daily');
  select answer into ans from public.games where id = (r -> 'state' ->> 'id')::uuid;
  perform public.submit_guess((r -> 'state' ->> 'id')::uuid, ans);
  if public.get_profile() -> 'recent' -> 0 ->> 'answer' is distinct from ans then raise exception 'kendi cevabı gizli'; end if;
  perform pg_temp.login(b);
  r := public.get_profile('ZZ_TEST_A');
  if not (r ->> 'ok')::boolean or r -> 'recent' -> 0 ->> 'answer' is not null or r::text like '%"' || ans || '"%'
     or (r ->> 'me')::boolean then raise exception 'bugünün cevabı sızdı: %', r; end if;
  if public.get_profile('zz_yok') ->> 'error' is distinct from 'err_user_not_found' then raise exception 'olmayan kullanıcı'; end if;
  if public.leaderboard('olmayan') ->> 'error' is distinct from 'err_bad_request' then raise exception 'tablo adı denetlenmedi'; end if;

  -- takip filtresi
  if exists (select 1 from jsonb_array_elements(public.leaderboard('daily', '', 'today', 'following') -> 'rows') x where x ->> 'username' = 'zz_test_a') then
    raise exception 'takip filtresi süzmüyor'; end if;
  insert into public.follows (follower, followee) values (b, a);
  if not exists (select 1 from jsonb_array_elements(public.leaderboard('daily', '', 'today', 'following') -> 'rows') x where x ->> 'username' = 'zz_test_a') then
    raise exception 'takip edilen görünmüyor'; end if;

  -- avatar: kilitli ve uydurma parçalar varsayılana döner; kazanılan parça kalır
  r := public.save_avatar('{"hat":"crown","hair":"long","face":"<b>","title":"s0_daily_1","outfit":7,"glasses":"none"}');
  if r -> 'avatar' ->> 'hat' <> 'none' or r -> 'avatar' ->> 'hair' <> 'long' or r -> 'avatar' ->> 'face' <> 'smile'
     or r -> 'avatar' ->> 'title' <> 'none' or r -> 'avatar' ->> 'outfit' <> 'tshirt' then raise exception 'kilit aşıldı: %', r; end if;
  if public.save_avatar('[]') ->> 'error' is distinct from 'err_bad_request' then raise exception 'dizi kabul edildi'; end if;
  perform pg_temp.login(a);
  if public.save_avatar('{"hat":"beanie"}') -> 'avatar' ->> 'hat' <> 'beanie' then raise exception 'kazanılan parça verilmedi'; end if;
  update public.profiles set season_titles = '[{"season":0,"board":"daily","rank":1}]' where id = a;
  if public.save_avatar('{"title":"s0_daily_1","bg":"gold"}') -> 'avatar' @> '{"title":"s0_daily_1","bg":"gold"}' is not true then
    raise exception 'sezon ödülü takılamadı'; end if;

  -- yönetici kilidi
  if public.set_unlock_all(true) ->> 'error' is distinct from 'err_bad_request' then raise exception 'üye kilit açtı'; end if;
  update public.profiles set role = 'admin' where id = b;
  perform pg_temp.login(b);
  if not (public.set_unlock_all(true) ->> 'ok')::boolean or public.save_avatar('{"hat":"crown"}') -> 'avatar' ->> 'hat' <> 'crown' then
    raise exception 'yönetici kilidi açılmadı'; end if;

  -- istemci yetkileri ve otomatik ödül görevi
  foreach fn in array array['private.timed_clues', 'private.avatar_items', 'private.achievement_list'] loop
    if has_table_privilege('authenticated', fn, 'select') or has_table_privilege('anon', fn, 'select') then raise exception '% okunuyor', fn; end if;
  end loop;
  if exists (select 1 from pg_proc p where p.pronamespace = 'private'::regnamespace and p.proname <> 'in_challenge'
             and has_function_privilege('authenticated', p.oid, 'execute')) then raise exception 'private fonksiyon açık'; end if;
  if exists (select 1 from cron.job where command ilike '%settle_seasons%') then raise exception 'sezon ödülü zamanlanmış'; end if;
end $$;
select 'liderlik testi geçti' as sonuc;
rollback;
