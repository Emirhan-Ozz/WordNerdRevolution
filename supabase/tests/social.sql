-- Sohbet, bildirim, takip, arama ve defter kuralları. Sonda geri alınır.
begin;
insert into auth.users (id, email, encrypted_password, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000c1', 'zz_test_a@users.wordnerd.local', 'x', '{"username":"zz_test_a"}'),
  ('00000000-0000-4000-8000-0000000000c2', 'zz_test_b@users.wordnerd.local', 'x', '{"username":"zz_test_b"}'),
  ('00000000-0000-4000-8000-0000000000c3', 'guest0001@users.wordnerd.local', 'x', '{"username":"Guest0001"}');
create function pg_temp.login(id uuid) returns void language sql as
  $$ select set_config('request.jwt.claims', case when id is null then '{}' else jsonb_build_object('sub', id)::text end, true) $$;
create function pg_temp.err(r jsonb, want text) returns void language plpgsql as
  $$ begin if r ->> 'error' is distinct from want then raise exception 'beklenen %, gelen %', want, r; end if; end $$;
do $$
declare
  a uuid := '00000000-0000-4000-8000-0000000000c1';
  b uuid := '00000000-0000-4000-8000-0000000000c2';
  g uuid := '00000000-0000-4000-8000-0000000000c3';
  c uuid := '00000000-0000-4000-8000-0000000000c4';
  r jsonb; ans text; gid uuid; mid bigint; nid text; first_id bigint; w text;
begin
  -- oturumsuz
  perform pg_temp.login(null);
  foreach r in array array[public.chat_view('general'), public.chat_post('general', 'x'), public.notifications_list(), public.set_follow('zz_test_a', true),
    public.follow_list('zz_test_a', 'followers'), public.search_users('zz'), public.note_save('x', 'y')] loop
    perform pg_temp.err(r, 'err_session');
  end loop;

  -- misafir okur, yazamaz
  perform pg_temp.login(g);
  if (public.chat_view('general') ->> 'can_post')::boolean then raise exception 'misafir yazabiliyor'; end if;
  perform pg_temp.err(public.chat_post('general', 'selam'), 'err_chat_guest');
  perform pg_temp.err(public.set_follow('zz_test_a', true), 'msg_guest_only');
  perform pg_temp.err(public.note_save('x', 'y'), 'msg_guest_only');
  if public.search_users('@ZZ_TEST_a') -> 'items' -> 0 ->> 'username' is distinct from 'zz_test_a'
     or not (public.follow_list('zz_test_a', 'followers') ->> 'ok')::boolean then raise exception 'misafir arayamıyor'; end if;

  -- genel oda, bekleme süresi, oda adı
  perform pg_temp.login(a);
  perform pg_temp.err(public.chat_post('daily:de', 'x'), 'err_bad_request');
  r := public.chat_post('general', 'merhaba');
  first_id := (r -> 'message' ->> 'id')::bigint;
  if not (r -> 'message' ->> 'mine')::boolean or (r -> 'message' ->> 'sp')::boolean then raise exception 'mesaj yanlış: %', r; end if;
  perform pg_temp.err(public.chat_post('general', 'hemen'), 'err_chat_slow');

  -- yasaklı kelimeler: masum kelimeler geçer (denetimden sonraki bekleme süresine takılır), küfürler ve çekimleri geçmez
  perform pg_temp.err(public.chat_post('general', 'okuyarak anlamına vardım'), 'err_chat_slow');
  perform pg_temp.err(public.chat_post('general', 'hadi siktir git'), 'err_chat_banned');
  foreach w in array string_to_array('okuyarak başlayarak OKUYARAK anlamına tamamına TAMAMINA programına saksofon saksofoncu Saksonya '
    || 'anglosakson klasiktir eksiktir KLASİKTİR sıkışık SIKIŞTIM musikişinas adamcık kopuştu cunta penisilin PENISILIN shitake snigger '
    || 'niggle saltwater nightwatchman squawk', ' ') loop
    if private.text_banned(w) or private.text_banned('bu ' || w || ' oldu') then raise exception 'masum kelime engellendi: %', w; end if;
  end loop;
  foreach w in array string_to_array('yarak YARAK yaraklar _yarak_ yarrak sikik SIKIK sikişmek SİKİŞ siktir SIKTIR siktirgit hassiktir amına '
    || 'amınakoyim ananınamına amcıklar orospuçocuğu oruspu kahpe pezevenk sakso saksocu ibneler İBNE gavat yavşak puştlar sürtük kaltak taşak '
    || 'götünü motherfucker bullshit cunts bitch whore slut nigga niggers faggot pussy penisi porno dildo twat chink squaw', ' ') loop
    if not private.text_banned(w) or not private.text_banned('sen ' || w || ' x') then raise exception 'küfür geçti: %', w; end if;
  end loop;
  -- kullanıcı adında boşluk olmadığı için sıkı arama sürer
  if public.username_error('xxyarakxx') is distinct from 'err_username_banned' then raise exception 'kullanıcı adı koruması gevşedi'; end if;

  -- günlük oda: bitirmeden yazılmaz, okunmaz; cevap otomatik gizlenir
  perform pg_temp.err(public.chat_post('daily:tr', 'x'), 'err_chat_solve_first');
  gid := (public.start_game('tr', 'daily') -> 'state' ->> 'id')::uuid;
  select answer into ans from public.games where id = gid;
  perform public.submit_guess(gid, ans);
  delete from private.attempts where key = a::text;
  r := public.chat_post('daily:tr', 'bugün ' || upper(ans) || ' çıktı');
  if not (r -> 'message' ->> 'sp')::boolean then raise exception 'cevap gizlenmedi: %', r; end if;
  mid := (r -> 'message' ->> 'id')::bigint;
  perform pg_temp.err(public.chat_post('daily:en', 'x'), 'err_chat_solve_first');
  perform pg_temp.login(b);
  r := public.chat_view('daily:tr');
  if not (r ->> 'gated')::boolean or r -> 'messages' <> '[]' then raise exception 'cevap sızdı: %', r; end if;
  if jsonb_array_length(public.chat_view('daily:tr', 0, true) -> 'messages') <> 1 then raise exception 'yine de göster çalışmadı'; end if;

  -- silme: başkası silemez, sahibi ve yönetici siler, içerik kalmaz
  perform pg_temp.err(public.chat_delete(mid), 'err_bad_request');
  if (public.chat_view('general') -> 'messages' -> -1 ->> 'del')::boolean then raise exception 'silme düğmesi yanlış'; end if;
  update public.profiles set role = 'admin' where id = b;
  if not (public.chat_delete(mid) ->> 'ok')::boolean then raise exception 'yönetici silemedi'; end if;
  update public.profiles set role = 'user' where id = b;
  if (select text || coalesce(gif_url, '') from public.chat_messages where id = mid) <> '' then raise exception 'içerik kaldı'; end if;
  if not public.chat_view('daily:tr', 0, true) -> 'deleted' @> to_jsonb(mid) then raise exception 'silinen bildirilmedi'; end if;

  -- son 300 mesaj ve 14 gün
  insert into public.chat_messages (room, user_id, text) select 'general', b, 'zz' || i from generate_series(1, 299) i;
  insert into public.chat_messages (room, day, user_id, text) values ('daily:en', private.today() - 14, b, 'gun14'), ('daily:en', private.today() - 15, b, 'gun15');
  perform public.chat_post('general', 'son');
  if (select count(*) from public.chat_messages where room = 'general') <> 300 or exists (select 1 from public.chat_messages where id = first_id)
     or exists (select 1 from public.chat_messages where text = 'gun15') or not exists (select 1 from public.chat_messages where text = 'gun14') then raise exception 'eskiler yanlış silindi'; end if;
  r := public.chat_view('general');
  if jsonb_array_length(r -> 'messages') <> 80 or r -> 'messages' -> 79 ->> 't' <> 'son' then raise exception 'son 80 yanlış'; end if;
  if jsonb_array_length(public.chat_view('general', (r -> 'messages' -> 77 ->> 'id')::bigint) -> 'messages') <> 2 then raise exception 'after_id yanlış'; end if;

  -- takip ve bildirim
  perform pg_temp.err(public.set_follow('zz_yok', true), 'err_follow_user');
  perform pg_temp.err(public.set_follow('ZZ_test_b', true), 'err_follow_self');
  r := public.set_follow('ZZ_TEST_A', true);
  if not (r ->> 'followed')::boolean or (r ->> 'followers')::int <> 1 then raise exception 'takip yanlış: %', r; end if;
  perform public.set_follow('zz_test_a', true);
  if public.get_profile('zz_test_a') ->> 'followed' <> 'true' or public.get_profile('zz_test_a') -> 'people' -> 'followers' -> 0 ->> 'username' <> 'zz_test_b' then raise exception 'profilde takip yok'; end if;
  if public.follow_list(null, 'following') -> 'items' -> 0 ->> 'username' <> 'zz_test_a' then raise exception 'takip listesi yanlış'; end if;
  -- b günlüğü bitirince a'yı geçemez (eşit), a zaten geçmişti
  perform pg_temp.login(a);
  r := public.notifications_list(5);
  if (r ->> 'unread')::int <> 1 or r -> 'items' -> 0 ->> 'type' <> 'follow' or r -> 'items' -> 0 ->> 'actor' <> 'zz_test_b' then raise exception 'takip bildirimi yanlış: %', r; end if;
  perform public.notifications_list(50, true);
  if (public.notifications_list() ->> 'unread')::int <> 0 then raise exception 'okundu yazılmadı'; end if;
  gid := (public.start_game('en', 'daily') -> 'state' ->> 'id')::uuid;
  perform public.submit_guess(gid, (select answer from public.games where id = gid));
  perform pg_temp.login(b);
  if public.notifications_list() -> 'items' <> '[]' then raise exception 'geçilmeden bildirim gitti'; end if;
  gid := (public.start_game('tr', 'daily') -> 'state' ->> 'id')::uuid;
  perform public.submit_guess(gid, (select answer from public.games where id = gid));
  update public.scores set attempts = 6 where user_id = a; -- a: 2 puan, b: 6 puan
  gid := (public.start_game('en', 'daily') -> 'state' ->> 'id')::uuid;
  update public.scores set attempts = 6 where user_id = b; -- b: 1 puan
  perform public.submit_guess(gid, (select answer from public.games where id = gid));
  if not exists (select 1 from public.notifications where user_id = a and actor = b and type = 'passed' and data = '{"points":7}') then raise exception 'geçti bildirimi yok'; end if;
  perform public.set_follow('zz_test_a', false);
  if exists (select 1 from public.follows where follower = b) then raise exception 'takip bırakılmadı'; end if;
  insert into public.notifications (user_id, type, created_at) select b, 'follow', now() + make_interval(secs => i) from generate_series(1, 60) i;
  if (select count(*) from public.notifications where user_id = b) <> 50 or (select min(created_at) from public.notifications where user_id = b) <> now() + interval '11 seconds' then raise exception '50 sınırı yanlış'; end if;

  -- defter
  if not (public.note_save('ışık', 'light', '', 'tr') ->> 'ok')::boolean then raise exception 'kayıt eklenmedi'; end if;
  perform pg_temp.err(public.note_save('IŞIK', 'x', '', 'tr', null, true), 'note_exists');
  select id into nid from public.notebook_entries where user_id = b;
  perform pg_temp.login(a);
  perform pg_temp.err(public.note_save('x', 'y', '', 'tr', nid), 'err_not_found');
  perform pg_temp.err(public.note_delete(nid), 'err_not_found');
  perform pg_temp.err(public.note_save('saksofon', 'üflenerek çalınır', 'okuyarak öğrendim'), null);
  perform pg_temp.err(public.note_save('gece', 'orospular'), 'err_note_banned');
  perform pg_temp.login(b);
  perform pg_temp.err(public.note_save('gece', 'night', 'n', 'tr', nid), null);
  if (select word from public.notebook_entries where id = nid) <> 'GECE' then raise exception 'düzenlenmedi'; end if;
  perform pg_temp.err(public.note_delete(nid), null);
  if exists (select 1 from public.notebook_entries where id = nid) then raise exception 'silinmedi'; end if;

  -- fısıltı: yalnızca iki taraf görür, misafir yazamaz ve alamaz, okunmamış bildirim tek kalır
  delete from private.attempts;
  insert into auth.users (id, email, encrypted_password, raw_user_meta_data) values (c, 'zz_test_c@users.wordnerd.local', 'x', '{"username":"zz_test_c"}');
  delete from public.notifications;
  perform pg_temp.login(null);
  perform pg_temp.err(public.whisper_send('zz_test_a', 'x'), 'err_session');
  perform pg_temp.login(g);
  perform pg_temp.err(public.whisper_send('zz_test_a', 'x'), 'err_chat_guest');
  perform pg_temp.login(a);
  perform pg_temp.err(public.whisper_send('zz_yok', 'x'), 'err_whisper_user');
  perform pg_temp.err(public.whisper_send('ZZ_TEST_A', 'x'), 'err_whisper_self');
  perform pg_temp.err(public.whisper_send('Guest0001', 'x'), 'err_whisper_guest');
  perform pg_temp.err(public.whisper_send('zz_test_b', '  '), 'err_chat_empty');
  perform pg_temp.err(public.whisper_send('zz_test_b', 'hadi siktir git'), 'err_chat_banned');
  if public.whisper_send('@ZZ_test_b', 'gizli selam') ->> 'to' is distinct from 'zz_test_b' then raise exception 'fısıltı gitmedi'; end if;
  perform pg_temp.err(public.whisper_send('zz_test_b', 'hemen'), 'err_chat_slow');
  delete from private.attempts;
  perform public.whisper_send('zz_test_b', 'ikinci');
  if (select count(*) from public.notifications where user_id = b and type = 'whisper' and actor = a) <> 1 then raise exception 'bildirim çoğaldı'; end if;
  perform pg_temp.login(c);
  if public.chat_view('general')::text like '%gizli selam%' or jsonb_array_length(public.chat_view('general') -> 'whisper_ids') <> 0 then raise exception 'fısıltı sızdı'; end if;
  perform pg_temp.login(b);
  r := public.chat_view('general');
  if jsonb_array_length(r -> 'whispers') <> 2 or r -> 'whispers' -> 0 ->> 't' <> 'gizli selam' or (r -> 'whispers' -> 0 ->> 'mine')::boolean
     or r -> 'messages' @> '[{"t":"gizli selam"}]' then raise exception 'fısıltı görünmüyor: %', r -> 'whispers'; end if;
  mid := (r -> 'whispers' -> 0 ->> 'id')::bigint;
  if jsonb_array_length(public.chat_view('general', 0, false, mid) -> 'whispers') <> 1 then raise exception 'after_whisper yanlış'; end if;
  if (public.notifications_list() ->> 'unread')::int <> 1 then raise exception 'görülmeden okundu sayıldı'; end if;
  perform public.chat_view('general', 0, false, mid, true);
  if (public.notifications_list() ->> 'unread')::int <> 0 then raise exception 'bildirim okunmadı'; end if;
  perform pg_temp.login(c);
  perform pg_temp.err(public.whisper_delete(mid), 'err_bad_request');
  perform pg_temp.login(b);
  perform pg_temp.err(public.whisper_delete(mid), null);
  if public.chat_view('general') -> 'whisper_ids' @> to_jsonb(mid) then raise exception 'fısıltı silinmedi'; end if;
  -- bugünkü cevap, bitirmeyene kapalı gider; gönderen bitirmediyse işaret konmaz
  perform pg_temp.login(null);
  delete from public.scores where user_id in (a, b) and mode = 'daily';
  delete from private.attempts;
  perform pg_temp.login(a);
  perform public.whisper_send('zz_test_b', 'cevap ' || private.daily_word('tr'));
  if (select spoiler from public.whispers order by id desc limit 1) then raise exception 'cevap denenebiliyor'; end if;
  insert into public.scores (user_id, lang, mode, date, won, attempts, hard, answer) values (a, 'tr', 'daily', private.today(), true, 3, false, private.daily_word('tr'));
  delete from private.attempts;
  perform public.whisper_send('zz_test_b', 'cevap ' || upper(private.daily_word('tr')));
  if not (select spoiler from public.whispers order by id desc limit 1) then raise exception 'cevap açık gitti'; end if;

  -- yetkiler
  if has_table_privilege('authenticated', 'public.chat_messages', 'select') or has_table_privilege('authenticated', 'public.notifications', 'insert')
     or has_function_privilege('anon', 'public.chat_view(text, bigint, boolean, bigint, boolean)', 'execute')
     or has_table_privilege('authenticated', 'public.whispers', 'select') or has_function_privilege('anon', 'public.whisper_send(text, text, text, boolean)', 'execute')
     or exists (select 1 from pg_proc p where p.pronamespace = 'private'::regnamespace and p.proname <> 'in_challenge'
                and has_function_privilege('authenticated', p.oid, 'execute')) then raise exception 'yetkiler yanlış'; end if;
end $$;
select 'sosyal test geçti' as sonuc;
rollback;
