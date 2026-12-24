-- Meydan okuma RPC testi: davet, katılma, gizlilik, çekilme, iptal, misafir ve hesap silme. Sonda geri alınır.
begin;
insert into auth.users (id, email, encrypted_password, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000a1', 'zz_test_a@users.wordnerd.local', 'x', '{"username":"zz_test_a"}'),
  ('00000000-0000-4000-8000-0000000000a2', 'zz_test_b@users.wordnerd.local', 'x', '{"username":"zz_test_b"}'),
  ('00000000-0000-4000-8000-0000000000a4', 'zz_test_c@users.wordnerd.local', 'x', '{"username":"zz_test_c"}'),
  ('00000000-0000-4000-8000-0000000000a3', 'guest0001@users.wordnerd.local', 'x', '{"username":"Guest0001"}'),
  ('00000000-0000-4000-8000-0000000000a5', 'guest0002@users.wordnerd.local', 'x', '{"username":"Guest0002"}');
create function pg_temp.login(id uuid) returns void language sql as
  $$ select set_config('request.jwt.claims', case when id is null then '{}' else jsonb_build_object('sub', id)::text end, true) $$;
create function pg_temp.err(r jsonb, want text) returns void language plpgsql as
  $$ begin if r ->> 'error' is distinct from want then raise exception 'beklenen %, gelen %', want, r; end if; end $$;
do $$
declare
  a uuid := '00000000-0000-4000-8000-0000000000a1';
  b uuid := '00000000-0000-4000-8000-0000000000a2';
  c uuid := '00000000-0000-4000-8000-0000000000a4';
  g uuid := '00000000-0000-4000-8000-0000000000a3';
  h uuid := '00000000-0000-4000-8000-0000000000a5';
  r jsonb; cid text; cid2 text; ans text; wrong text;
begin
  -- oturumsuz ve misafir
  perform pg_temp.login(null);
  perform pg_temp.err(public.challenge_create('link', 'tr', 'bo1'), 'err_session');
  perform pg_temp.err(public.challenge_list(), 'err_session');
  perform pg_temp.err(public.challenge_view('000000000000'), 'err_session');
  perform pg_temp.err(public.challenge_start('000000000000'), 'err_session');
  perform pg_temp.err(public.challenge_action('000000000000', 'join'), 'err_session');
  perform pg_temp.login(g);
  perform pg_temp.err(public.challenge_create('link', 'tr', 'bo1'), 'err_guest_challenge');

  -- oluşturma denetimleri
  perform pg_temp.login(a);
  perform pg_temp.err(public.challenge_create('friend', 'tr', 'bo7', false, '{zz_test_b}'), 'err_bad_request');
  perform pg_temp.err(public.challenge_create('friend', 'tr', 'bo3'), 'err_invite_required');
  perform pg_temp.err(public.challenge_create('friend', 'tr', 'bo3', false, '{zz_yok}'), 'err_user_not_found');
  perform pg_temp.err(public.challenge_create('friend', 'tr', 'bo3', false, '{Guest0001}'), 'err_user_not_found');
  perform pg_temp.err(public.challenge_create('friend', 'tr', 'bo3', false, '{ZZ_TEST_A}'), 'err_invite_self');
  perform pg_temp.err(public.challenge_create('group', 'tr', 'bo3', false, '{zz_test_b,zz_test_c,demo}'), case when exists
    (select 1 from public.profiles where username = 'demo') then 'err_too_many_invites' else 'err_user_not_found' end);

  -- arkadaş serisi: davetli yer tutar, başkası katılamaz
  cid := public.challenge_create('friend', 'tr', 'bo3', false, '{@ZZ_test_B}') ->> 'id';
  perform pg_temp.err(public.challenge_start(cid), 'err_challenge_wait');
  if not exists (select 1 from public.notifications where user_id = b and type = 'challenge_invite' and data ->> 'id' = cid) then
    raise exception 'davet bildirimi yok'; end if;
  perform pg_temp.login(c);
  perform pg_temp.err(public.challenge_action(cid, 'join'), 'err_bad_request');
  perform pg_temp.err(public.challenge_start(cid), 'err_challenge_join');
  perform pg_temp.err(public.challenge_action(cid, 'cancel'), 'err_bad_request');
  perform pg_temp.login(b);
  if jsonb_array_length(public.challenge_list() -> 'invites') <> 1 then raise exception 'davet listede yok'; end if;
  if not (public.challenge_action(cid, 'join') ->> 'ready')::boolean then raise exception 'seri dolmadı'; end if;
  perform pg_temp.err(public.challenge_action(cid, 'join'), 'err_bad_request');
  perform pg_temp.err(public.challenge_action(cid, 'end'), 'err_bad_request'); -- yalnızca sınırsız seri

  -- tur: aynı kelime, rakibin harfleri ve cevap bitirene kadar gizli
  r := public.challenge_start(cid);
  select answer into ans from public.challenge_rounds where challenge_id = cid and round = 0;
  select word into wrong from public.words where lang = 'tr' and is_answer and word <> ans limit 1;
  if r::text like '%"' || ans || '"%' then raise exception 'cevap başlangıçta sızdı'; end if;
  perform public.challenge_guess(cid, 1, wrong);
  perform pg_temp.err(public.challenge_guess(cid, 2, wrong), 'err_no_game');
  r := public.challenge_guess(cid, 1, ans);
  if r -> 'state' ->> 'status' <> 'won' or r -> 'state' ->> 'answer' <> ans or not (r -> 'state' ->> 'next')::boolean then
    raise exception 'tur sonucu yanlış: %', r; end if;
  perform pg_temp.err(public.challenge_guess(cid, 1, ans), 'err_finished');
  perform pg_temp.login(a);
  r := public.challenge_view(cid);
  if r::text like '%"' || ans || '"%' or r::text like '%"' || wrong || '"%' then raise exception 'rakibin harfleri sızdı: %', r; end if;
  if jsonb_array_length(r -> 'boards' -> 1 -> 'rows') <> 2 or r -> 'boards' -> 1 ->> 'status' <> 'won' then raise exception 'canlı tahta yanlış: %', r; end if;
  perform public.challenge_start(cid);
  perform public.challenge_guess(cid, 1, ans); -- a tek denemede bilir, turu alır
  r := public.challenge_view(cid);
  if r -> 'table' -> 0 ->> 'winner' <> 'zz_test_a' or r -> 'table' -> 0 ->> 'answer' <> ans or (r -> 'boards' -> 0 ->> 'wins')::int <> 1 then
    raise exception 'tur tablosu yanlış: %', r; end if;
  perform pg_temp.login(c);
  if public.challenge_view(cid)::text like '%"' || ans || '"%' then raise exception 'cevap izleyiciye sızdı'; end if;

  -- çekilen kaybeder; skor tablosuna yazılmaz
  perform pg_temp.login(b);
  perform public.challenge_action(cid, 'forfeit');
  r := public.challenge_view(cid);
  if not (r ->> 'finished')::boolean or r ->> 'winner' <> 'zz_test_a' then raise exception 'çekilme yanlış: %', r; end if;
  perform pg_temp.err(public.challenge_action(cid, 'forfeit'), 'err_bad_request');
  if exists (select 1 from public.scores where user_id in (a, b)) then raise exception 'meydan okuma skora yazıldı'; end if;
  if public.get_profile('zz_test_a') -> 'challenges' ->> 'won' <> '1' then raise exception 'profil istatistiği yanlış'; end if;
  if not exists (select 1 from jsonb_array_elements(public.leaderboard('challenge') -> 'rows') x where x ->> 'username' = 'zz_test_a') then
    raise exception 'liderlikte yok'; end if;

  -- reddetme ve iptal
  perform pg_temp.login(a);
  cid2 := public.challenge_create('friend', 'en', 'bo1', true, '{zz_test_b}') ->> 'id';
  perform pg_temp.login(b);
  perform public.challenge_action(cid2, 'decline');
  perform pg_temp.login(a);
  if (public.challenge_view(cid2) ->> 'open')::int <> 1 then raise exception 'reddedilen yer açılmadı'; end if;
  if not (public.challenge_action(cid2, 'cancel') ->> 'ok')::boolean then raise exception 'iptal edilmedi'; end if;
  if exists (select 1 from public.challenges where id = cid2) then raise exception 'iptal edilen seri kaldı'; end if;
  perform pg_temp.err(public.challenge_view(cid2), 'err_challenge_not_found');

  -- sınırsız seri, misafir linkle katılır; ayrılınca rakibi kazanır, misafirin adı kalır
  cid2 := public.challenge_create('link', 'tr', 'endless') ->> 'id';
  perform pg_temp.login(g);
  if not (public.challenge_action(cid2, 'join') ->> 'ready')::boolean then raise exception 'misafir katılamadı'; end if;
  perform public.challenge_start(cid2);
  if public.retire_guest(g) then raise exception 'serideki misafir silindi'; end if;
  if (select winner from public.challenges where id = cid2) is distinct from a
     or not exists (select 1 from public.profiles where id = g)
     or (select banned_until from auth.users where id = g) is null then raise exception 'misafir ayrılması yanlış'; end if;
  if exists (select 1 from public.notifications where user_id = g) then raise exception 'misafire bildirim gitti'; end if;
  -- dolmamış seriden ayrılan misafir silinir, yeri açılır
  perform pg_temp.login(a);
  cid2 := public.challenge_create('group', 'tr', 'bo1') ->> 'id';
  perform pg_temp.login(h);
  perform public.challenge_action(cid2, 'join');
  if not public.retire_guest(h) then raise exception 'boştaki misafir saklandı'; end if;
  if exists (select 1 from auth.users where id = h) then raise exception 'boştaki misafir kaldı'; end if;
  if (select count(*) from public.challenge_players where challenge_id = cid2) <> 1 then raise exception 'yer açılmadı'; end if;
  begin
    perform public.retire_guest(a);
    raise exception 'üye silindi';
  exception when others then if sqlerrm <> 'misafir değil' then raise; end if; end;

  -- sınırsız seriyi bitirme
  perform pg_temp.login(a);
  cid2 := public.challenge_create('friend', 'tr', 'endless', false, '{zz_test_c}') ->> 'id';
  perform pg_temp.login(c);
  perform public.challenge_action(cid2, 'join');
  perform public.challenge_action(cid2, 'end');
  if public.challenge_view(cid2) -> 'status' ->> 0 <> 'st_draw' then raise exception 'seri bitmedi'; end if;

  -- kurucu olmayan üye silinince oynadığı seri de gider, diğerleri kalır
  delete from auth.users where id = b;
  if exists (select 1 from public.challenges where id = cid) or not exists (select 1 from public.challenges where id = cid2) then
    raise exception 'hesap silme yanlış'; end if;

  -- yetkiler
  if has_table_privilege('authenticated', 'public.challenge_rounds', 'select')
     or has_column_privilege('authenticated', 'public.challenge_boards', 'words', 'select')
     or has_function_privilege('authenticated', 'public.retire_guest(uuid)', 'execute')
     or has_function_privilege('anon', 'public.challenge_view(text, integer)', 'execute')
     or exists (select 1 from pg_proc p where p.pronamespace = 'private'::regnamespace and p.proname <> 'in_challenge'
                and has_function_privilege('authenticated', p.oid, 'execute')) then raise exception 'yetki fazla'; end if;
end $$;
-- 3 kişilik zor mod serisi ve gece temizliği. Yukarıdaki blok b'yi ve misafirleri sildiği için kendi hesaplarını açar.
insert into auth.users (id, email, encrypted_password, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000b1', 'zz_test_k@users.wordnerd.local', 'x', '{"username":"zz_test_k"}'),
  ('00000000-0000-4000-8000-0000000000b2', 'zz_test_l@users.wordnerd.local', 'x', '{"username":"zz_test_l"}'),
  ('00000000-0000-4000-8000-0000000000b3', 'zz_test_m@users.wordnerd.local', 'x', '{"username":"zz_test_m"}'),
  ('00000000-0000-4000-8000-0000000000b4', 'guest0003@users.wordnerd.local', 'x', '{"username":"Guest0003"}'),
  ('00000000-0000-4000-8000-0000000000b5', 'guest0004@users.wordnerd.local', 'x', '{"username":"Guest0004"}');
do $$
declare
  k uuid := '00000000-0000-4000-8000-0000000000b1';
  l uuid := '00000000-0000-4000-8000-0000000000b2';
  m uuid := '00000000-0000-4000-8000-0000000000b3';
  g uuid := '00000000-0000-4000-8000-0000000000b4';
  h uuid := '00000000-0000-4000-8000-0000000000b5';
  r jsonb; cid text; ans text; w1 text; w2 text; want text;
begin
  perform pg_temp.login(k);
  cid := public.challenge_create('group', 'tr', 'bo1', true, '{zz_test_l}') ->> 'id';
  perform pg_temp.login(l);
  if (public.challenge_action(cid, 'join') ->> 'ready')::boolean then raise exception '3 kişilik seri erken doldu'; end if;
  perform pg_temp.login(m);
  if not (public.challenge_action(cid, 'join') ->> 'ready')::boolean then raise exception '3 kişilik seri dolmadı'; end if;

  -- zor mod kuralı sunucuda
  perform pg_temp.login(l);
  perform public.challenge_start(cid);
  select answer into ans from public.challenge_rounds where challenge_id = cid;
  select w.word into w1 from public.words w where w.lang = 'tr' and w.is_answer and w.word <> ans
    and private.evaluate_guess(w.word, ans)::text like '%correct%' limit 1;
  r := public.challenge_guess(cid, 1, w1) -> 'state' -> 'rows';
  select w.word, private.apply_guess(w.word, ans, r, '[]', true, 'tr') ->> 'error' into w2, want from public.words w
    where w.lang = 'tr' and w.is_answer and private.apply_guess(w.word, ans, r, '[]', true, 'tr') ? 'error'
      and not private.apply_guess(w.word, ans, r, '[]', false, 'tr') ? 'error' limit 1;
  if want is null then raise exception 'zor mod örneği bulunamadı'; end if;
  perform pg_temp.err(public.challenge_guess(cid, 1, w2), want);

  -- biri çekilir: seri sürer, kalan ikisi bitirir
  perform pg_temp.login(m);
  perform public.challenge_action(cid, 'forfeit');
  if (select status from public.challenges where id = cid) <> 'active'
     or (select count(*) from public.notifications where type = 'challenge_forfeit' and data ->> 'id' = cid and user_id in (k, l)) <> 2 then
    raise exception '3 kişilikte çekilme yanlış'; end if;
  perform pg_temp.err(public.challenge_start(cid), 'err_challenge_wait');
  perform pg_temp.login(l);
  perform public.challenge_guess(cid, 1, ans);
  if (select status from public.challenges where id = cid) <> 'active' then raise exception 'seri erken bitti'; end if;
  perform pg_temp.login(k);
  perform public.challenge_start(cid);
  perform public.challenge_guess(cid, 1, ans);
  if (select winner from public.challenges where id = cid) is distinct from k then raise exception '3 kişilik sonuç yanlış'; end if;

  -- gece temizliği: 7 gündür gelmeyen misafir süren seriden çekilir ve saklanır, serisi olmayan silinir
  cid := public.challenge_create('link', 'tr', 'bo3') ->> 'id';
  perform pg_temp.login(g);
  perform public.challenge_action(cid, 'join');
  update auth.users set created_at = now() - interval '8 days' where id in (g, h);
  if private.delete_idle_guests() <> 2 then raise exception 'temizlik sayısı yanlış'; end if;
  if (select winner from public.challenges where id = cid) is distinct from k or exists (select 1 from auth.users where id = h)
     or (select banned_until from auth.users where id = g) is null then raise exception 'temizlik yanlış'; end if;
  if private.delete_idle_guests() <> 0 then raise exception 'saklanan misafir yeniden işlendi'; end if;
end $$;
-- Sıralama ve sezon ödülleri: turu tamamlanmamış ve yalnızca misafire karşı oynanan seriler sayılmaz, serinin sonucu değişmez.
insert into auth.users (id, email, encrypted_password, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000d1', 'zz_test_p@users.wordnerd.local', 'x', '{"username":"zz_test_p"}'),
  ('00000000-0000-4000-8000-0000000000d2', 'zz_test_q@users.wordnerd.local', 'x', '{"username":"zz_test_q"}'),
  ('00000000-0000-4000-8000-0000000000d3', 'guest0005@users.wordnerd.local', 'x', '{"username":"Guest0005"}');
do $$
declare
  p uuid := '00000000-0000-4000-8000-0000000000d1';
  q uuid := '00000000-0000-4000-8000-0000000000d2';
  g uuid := '00000000-0000-4000-8000-0000000000d3';
  t record; u uuid; cid text; got jsonb;
begin
  for t in select * from (values
    ('hiç oynanmadan çekilme', 'link', array[q], false, null::int),
    ('yalnızca misafir rakip', 'link', array[g], true, null),
    ('tur bitince üye çekilir', 'link', array[q], true, 1),
    ('üye ve misafir rakip', 'group', array[q, g], true, 2)) v(name, kind, rivals, play, won) loop
    perform pg_temp.login(p);
    cid := public.challenge_create(t.kind, 'tr', 'bo1') ->> 'id';
    foreach u in array t.rivals loop
      perform pg_temp.login(u);
      perform public.challenge_action(cid, 'join');
    end loop;
    if t.play then
      perform pg_temp.login(p);
      perform public.challenge_start(cid);
      perform public.challenge_guess(cid, 1, (select answer from public.challenge_rounds where challenge_id = cid));
    end if;
    foreach u in array t.rivals loop
      perform pg_temp.login(u);
      perform public.challenge_action(cid, 'forfeit');
    end loop;
    if public.challenge_view(cid) ->> 'winner' is distinct from 'zz_test_p' then raise exception '%: seri sonucu değişti', t.name; end if;
    -- settle_seasons da board_rows'u okur
    select r.data into got from private.board_rows('challenge', null, private.today(), private.today()) r where r.user_id = p;
    if (got ->> 'won')::int is distinct from t.won or (got ->> 'played')::int is distinct from t.won then
      raise exception '%: sıralama yanlış: %', t.name, got; end if;
  end loop;
  -- süzgeç yalnızca kendisini içerse de rakip bulunur
  if not exists (select 1 from private.board_rows('challenge', null, null, null, array[p])) then raise exception 'takip süzgeci yanlış'; end if;
end $$;
-- "sıra sende" bildirimi. Kendi hesaplarını kullanır: n, o ve r üye, g misafir.
insert into auth.users (id, email, encrypted_password, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000c1', 'zz_test_n@users.wordnerd.local', 'x', '{"username":"zz_test_n"}'),
  ('00000000-0000-4000-8000-0000000000c2', 'zz_test_o@users.wordnerd.local', 'x', '{"username":"zz_test_o"}'),
  ('00000000-0000-4000-8000-0000000000c3', 'zz_test_r@users.wordnerd.local', 'x', '{"username":"zz_test_r"}'),
  ('00000000-0000-4000-8000-0000000000c4', 'guest0006@users.wordnerd.local', 'x', '{"username":"Guest0006"}');
-- Oyuncunun sıradaki turunu tek denemede bitirir; finish false ise yalnızca bir yanlış tahmin yapar.
create function pg_temp.play(cid text, who uuid, finish boolean default true) returns void language plpgsql as $$
declare r integer; w text;
begin
  perform pg_temp.login(who);
  r := (public.challenge_start(cid) -> 'state' ->> 'round')::int;
  select answer into w from public.challenge_rounds where challenge_id = cid and round = r - 1;
  if not finish then select word into w from public.words where lang = 'tr' and is_answer and word <> w limit 1; end if;
  if not (public.challenge_guess(cid, r, w) ->> 'ok')::boolean then raise exception 'tahmin kabul edilmedi'; end if;
end $$;
-- Beklenen: toplam ve okunmamış "sıra sende" sayısı
create function pg_temp.turns(cid text, who uuid, total integer, unread integer, step text) returns void language plpgsql as $$
declare t integer; u integer;
begin
  select count(*), count(*) filter (where not read) into t, u from public.notifications
  where user_id = who and type = 'challenge_turn' and data ->> 'id' = cid;
  if t <> total or u <> unread then raise exception '% : beklenen %/%, gelen %/%', step, total, unread, t, u; end if;
end $$;
do $$
declare
  n uuid := '00000000-0000-4000-8000-0000000000c1';
  o uuid := '00000000-0000-4000-8000-0000000000c2';
  p uuid := '00000000-0000-4000-8000-0000000000c3';
  g uuid := '00000000-0000-4000-8000-0000000000c4';
  cid text; other text;
begin
  perform pg_temp.login(n);
  cid := public.challenge_create('friend', 'tr', 'endless', false, '{zz_test_o}') ->> 'id';
  other := public.challenge_create('friend', 'tr', 'endless', false, '{zz_test_o}') ->> 'id';
  perform pg_temp.login(o);
  perform public.challenge_action(cid, 'join');
  perform public.challenge_action(other, 'join');

  perform pg_temp.play(cid, n, false);
  perform pg_temp.turns(cid, o, 0, 0, 'tur bitmeden');
  perform pg_temp.play(cid, n);
  perform pg_temp.turns(cid, o, 1, 1, 'ilk tur');
  perform pg_temp.turns(cid, n, 0, 0, 'kendine');
  if (select actor from public.notifications where user_id = o and type = 'challenge_turn') is distinct from n then raise exception 'gönderen yanlış'; end if;
  perform pg_temp.play(cid, n);
  perform pg_temp.turns(cid, o, 1, 1, 'okunmamış varken');
  perform pg_temp.play(other, n);
  perform pg_temp.turns(other, o, 1, 1, 'başka seri');
  perform pg_temp.login(o);
  perform public.notifications_list(50, true);
  perform pg_temp.play(cid, n);
  perform pg_temp.turns(cid, o, 2, 1, 'okunduktan sonra');
  perform pg_temp.play(cid, o); -- o geride: n öndedir, ona haber gitmez; o'nun bildirimi okundu olur
  perform pg_temp.turns(cid, o, 2, 0, 'oynayınca okundu');
  perform pg_temp.turns(cid, n, 0, 0, 'önde olana');
  perform pg_temp.play(cid, o, false); -- o ikinci turun ortasında
  perform pg_temp.play(cid, n);
  perform pg_temp.turns(cid, o, 2, 0, 'oynamakta olana');

  -- 3 kişilik: başlamayan iki rakibe gider, çekilene ve misafire gitmez; seri bitince "bitti" gider
  perform pg_temp.login(n);
  cid := public.challenge_create('group', 'tr', 'bo3', false, '{zz_test_o,zz_test_r}') ->> 'id';
  perform pg_temp.login(o);
  perform public.challenge_action(cid, 'join');
  perform pg_temp.login(p);
  perform public.challenge_action(cid, 'join');
  perform pg_temp.play(cid, n);
  perform pg_temp.turns(cid, o, 1, 1, '3 kişilik o');
  perform pg_temp.turns(cid, p, 1, 1, '3 kişilik p');
  perform pg_temp.login(p);
  perform public.notifications_list(50, true);
  perform public.challenge_action(cid, 'forfeit');
  perform pg_temp.play(cid, n);
  perform pg_temp.turns(cid, p, 1, 0, 'çekilene');

  perform pg_temp.login(n);
  cid := public.challenge_create('link', 'tr', 'bo1') ->> 'id';
  perform pg_temp.login(g);
  perform public.challenge_action(cid, 'join');
  perform pg_temp.play(cid, n);
  perform pg_temp.turns(cid, g, 0, 0, 'misafire');
  perform pg_temp.play(cid, g);
  perform pg_temp.turns(cid, n, 0, 0, 'biten seride');
  if not exists (select 1 from public.notifications where user_id = n and type = 'challenge_finished' and data ->> 'id' = cid) then
    raise exception 'bitiş bildirimi yok'; end if;

  if has_function_privilege('authenticated', 'private.challenge_notify_turn(public.challenges, integer, uuid)', 'execute')
     or not has_function_privilege('authenticated', 'public.challenge_guess(text, integer, text)', 'execute')
     or has_function_privilege('anon', 'public.challenge_guess(text, integer, text)', 'execute') then raise exception 'yetki yanlış'; end if;
end $$;
select 'meydan okuma testi geçti' as sonuc;
rollback;
