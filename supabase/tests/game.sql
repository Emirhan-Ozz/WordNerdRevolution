-- Oyun RPC testi: sahiplik, gizli cevap, skor, misafir, zor mod bonusu, misafir temizliği. Sonda geri alınır.
begin;
insert into auth.users (id, email, encrypted_password, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000a1', 'zz_test_a@users.wordnerd.local', 'x', '{"username":"zz_test_a"}'),
  ('00000000-0000-4000-8000-0000000000a2', 'zz_test_b@users.wordnerd.local', 'x', '{"username":"zz_test_b"}'),
  ('00000000-0000-4000-8000-0000000000a3', 'guest0001@users.wordnerd.local', 'x', '{"username":"Guest0001"}'),
  ('00000000-0000-4000-8000-0000000000a4', 'guest0002@users.wordnerd.local', 'x', '{"username":"Guest0002"}');
do $$
declare
  a uuid := '00000000-0000-4000-8000-0000000000a1';
  b uuid := '00000000-0000-4000-8000-0000000000a2';
  g uuid := '00000000-0000-4000-8000-0000000000a3';
  r jsonb; gid uuid; ans text; bonus int[]; n int; members int;
begin
  -- oturumsuz
  perform set_config('request.jwt.claims', '{}', true);
  if public.start_game('tr', 'daily') ->> 'error' is distinct from 'err_session' then raise exception 'oturumsuz oyun açıldı'; end if;

  -- günlük: cevap gizli, herkese aynı, tek oyun
  perform set_config('request.jwt.claims', jsonb_build_object('sub', a)::text, true);
  r := public.start_game('tr', 'daily', true);
  gid := (r -> 'state' ->> 'id')::uuid;
  if r -> 'state' ? 'answer' or not (r -> 'state' ->> 'hard')::boolean then raise exception 'günlük durum yanlış: %', r; end if;
  r := public.start_game('tr', 'daily', false);
  if (r -> 'state' ->> 'id')::uuid <> gid or (r -> 'state' ->> 'hard')::boolean then raise exception 'zor mod ilk tahminden önce değişmeli'; end if;
  if public.start_game('de', 'daily') ->> 'error' is distinct from 'err_bad_request' then raise exception 'dil denetlenmedi'; end if;
  select answer into ans from public.games where id = gid;

  -- başkasının oyunu
  perform set_config('request.jwt.claims', jsonb_build_object('sub', b)::text, true);
  if public.submit_guess(gid, ans) ->> 'error' is distinct from 'err_no_game' then raise exception 'b, a adına oynadı'; end if;
  r := public.start_game('tr', 'daily');
  if (select answer from public.games where id = (r -> 'state' ->> 'id')::uuid) <> ans then raise exception 'günün kelimesi farklı'; end if;

  -- bitiş ve skor
  perform set_config('request.jwt.claims', jsonb_build_object('sub', a)::text, true);
  r := public.submit_guess(gid, private.upper_word(ans, 'tr'));
  if r -> 'state' ->> 'status' <> 'won' or r -> 'state' ->> 'answer' <> ans then raise exception 'kazanç yanlış: %', r; end if;
  if public.submit_guess(gid, ans) ->> 'error' is distinct from 'err_finished' then raise exception 'biten oyuna tahmin'; end if;
  if (select count(*) from public.scores where user_id = a and mode = 'daily' and won and attempts = 1
        and hard_bonus is null and words = jsonb_build_array(ans)) <> 1 then raise exception 'günlük skor yanlış'; end if;
  if public.start_game('tr', 'daily', false, true) -> 'state' ->> 'status' <> 'won' then raise exception 'günlük yeniden açıldı'; end if;

  -- sınırsız zor mod bonusu 1, 2, 3, 0 (created_at aynı işlemde eşit kalmasın diye elle kaydırılır)
  for i in 1..4 loop
    r := public.start_game('en', 'unlimited', true, true);
    if r -> 'state' ->> 'status' <> 'playing' then raise exception 'yeni oyun açılmadı'; end if;
    if i > 1 and r -> 'state' ->> 'previous' is null then raise exception 'önceki kelime yok'; end if;
    if (i = 4) is distinct from (r -> 'state' ? 'hard_capped') then raise exception 'hard_capped yanlış'; end if;
    gid := (r -> 'state' ->> 'id')::uuid;
    perform public.submit_guess(gid, (select answer from public.games where id = gid));
    bonus := bonus || (select hard_bonus::int from public.scores where user_id = a and mode = 'unlimited' and created_at = now());
    update public.scores set created_at = now() - make_interval(mins => 10 - i) where user_id = a and mode = 'unlimited' and created_at = now();
    update public.games set finished_at = now() - make_interval(mins => 10 - i) where id = gid;
  end loop;
  if bonus <> array[1, 2, 3, 0] then raise exception 'bonus yanlış: %', bonus; end if;
  if public.start_game('en', 'unlimited', true) -> 'state' ->> 'status' <> 'won' then raise exception 'biten oyun gösterilmedi'; end if;

  -- günü geçen oyun
  perform set_config('request.jwt.claims', jsonb_build_object('sub', b)::text, true);
  gid := (public.start_game('tr', 'daily') -> 'state' ->> 'id')::uuid;
  update public.games set date = date - 1 where id = gid;
  if public.submit_guess(gid, 'kalem') ->> 'error' is distinct from 'err_new_day' then raise exception 'dünün oyunu sürdü'; end if;

  -- misafir oynar, skoru kaydedilmez
  perform set_config('request.jwt.claims', jsonb_build_object('sub', g)::text, true);
  gid := (public.start_game('tr', 'unlimited', true) -> 'state' ->> 'id')::uuid;
  r := public.submit_guess(gid, (select answer from public.games where id = gid));
  if r -> 'state' ->> 'status' <> 'won' or exists (select 1 from public.scores where user_id = g) then raise exception 'misafir skoru yanlış'; end if;

  -- tahmin sınırı
  insert into private.attempts (kind, key) select 'guess', g::text from generate_series(1, 90);
  gid := (public.start_game('tr', 'unlimited', false, true) -> 'state' ->> 'id')::uuid;
  if public.submit_guess(gid, 'kalem') ->> 'error' is distinct from 'err_rate_limit' then raise exception 'tahmin sınırı yok'; end if;

  -- temizlik: yalnızca 7 gündür boşta kalan misafir
  select count(*) into members from public.profiles where role <> 'guest';
  update auth.users set created_at = now() - interval '30 days' where id in (a, g, '00000000-0000-4000-8000-0000000000a4');
  n := private.delete_idle_guests();
  if exists (select 1 from auth.users where id = '00000000-0000-4000-8000-0000000000a4')
     or not exists (select 1 from auth.users where id = g)
     or (select count(*) from public.profiles where role <> 'guest') <> members then raise exception 'temizlik yanlış (%)', n; end if;

  -- yetkiler
  if has_function_privilege('anon', 'public.start_game(text, text, boolean, boolean)', 'execute')
     or has_function_privilege('anon', 'public.submit_guess(uuid, text)', 'execute')
     or exists (select 1 from pg_proc p where p.pronamespace = 'private'::regnamespace and p.proname <> 'in_challenge'
                and has_function_privilege('authenticated', p.oid, 'execute')) then raise exception 'yetkiler yanlış'; end if;
end $$;
select 'oyun testi geçti' as sonuc;
rollback;
