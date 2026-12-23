-- Giriş yapmış kullanıcı açısından RLS ve yetki testi.
-- Tüm veri işlem içinde oluşturulur ve sonda geri alınır; hata varsa exception fırlatır.
begin;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-00000000000a', 'rls_test_a@users.wordnerd.local'),
  ('00000000-0000-4000-8000-00000000000b', 'rls_test_b@users.wordnerd.local'),
  ('00000000-0000-4000-8000-00000000000c', 'rls_test_c@users.wordnerd.local');
insert into public.profiles (id, username) values
  ('00000000-0000-4000-8000-00000000000a', 'rls_test_a'),
  ('00000000-0000-4000-8000-00000000000b', 'rls_test_b'),
  ('00000000-0000-4000-8000-00000000000c', 'rls_test_c')
  on conflict (id) do nothing;
insert into public.games (user_id, lang, mode, answer) values
  ('00000000-0000-4000-8000-00000000000a', 'tr', 'daily', 'kalem'),
  ('00000000-0000-4000-8000-00000000000b', 'tr', 'daily', 'kalem');
insert into public.notebook_entries (user_id, word, meaning) values
  ('00000000-0000-4000-8000-00000000000b', 'KALEM', 'yazı aracı');
insert into public.challenges (id, creator, lang, format, size) values
  ('rlstest00001', '00000000-0000-4000-8000-00000000000a', 'tr', 'bo3', 2);
insert into public.challenge_players (challenge_id, user_id, invited, joined_at) values
  ('rlstest00001', '00000000-0000-4000-8000-00000000000a', false, now()),
  ('rlstest00001', '00000000-0000-4000-8000-00000000000b', true, null);
insert into public.challenge_rounds (challenge_id, round, answer) values ('rlstest00001', 0, 'kalem');
insert into public.challenge_boards (challenge_id, round, user_id, words) values
  ('rlstest00001', 0, '00000000-0000-4000-8000-00000000000a', '["kitap"]');
insert into public.chat_messages (room, user_id, text, deleted_at) values
  ('general', '00000000-0000-4000-8000-00000000000a', 'rls_test görünür', null),
  ('general', '00000000-0000-4000-8000-00000000000a', 'rls_test silinmiş', now());

-- Yetki tablosu: istemci rolleri hiçbir yere yazamaz, gizli olanları okuyamaz.
do $$
declare r record;
begin
  for r in
    select c.oid, c.relname, c.relrowsecurity, role
    from pg_class c cross join unnest(array['anon', 'authenticated']) as role
    where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm')
  loop
    if not r.relrowsecurity then raise exception 'RLS kapalı: %', r.relname; end if;
    if has_table_privilege(r.role, r.oid, 'insert, update, delete, truncate, references, trigger')
       or has_any_column_privilege(r.role, r.oid, 'insert, update, references') then
      raise exception '% yazabiliyor: %', r.role, r.relname;
    end if;
    if r.relname in ('words', 'daily_words', 'user_recovery', 'challenge_rounds')
       and has_any_column_privilege(r.role, r.oid, 'select') then
      raise exception '% gizli tabloyu okuyabiliyor: %', r.role, r.relname;
    end if;
  end loop;
  for r in
    select * from (values ('games', 'answer'), ('scores', 'answer'), ('scores', 'words'),
      ('timed_runs', 'answer'), ('challenge_boards', 'words'), ('definitions', 'fetched_at')) as v(tbl, col)
  loop
    if has_column_privilege('authenticated', 'public.' || r.tbl, r.col, 'select') then
      raise exception 'gizli kolon okunabiliyor: %.%', r.tbl, r.col;
    end if;
  end loop;
end $$;

set local role authenticated;

-- b: davetli. Kendi oyununu ve meydan okumayı görür, başkasının oyununu görmez.
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-00000000000b","role":"authenticated"}';
do $$
begin
  if (select count(id) from public.games) <> 1 then raise exception 'b yalnızca kendi oyununu görmeli'; end if;
  if (select count(*) from public.notebook_entries) <> 1 then raise exception 'b kendi defterini görmeli'; end if;
  if (select count(*) from public.challenges where id = 'rlstest00001') <> 1 then raise exception 'davetli meydan okumayı görmeli'; end if;
  if (select count(*) from public.challenge_players where challenge_id = 'rlstest00001') <> 2 then raise exception 'davetli oyuncuları görmeli'; end if;
  if (select count(marks) from public.challenge_boards where challenge_id = 'rlstest00001') <> 1 then raise exception 'davetli tahtayı görmeli'; end if;
  begin
    perform id from public.chat_messages;
    raise exception 'chat_messages okundu'; -- sohbet yalnızca chat_view ile okunur
  exception when insufficient_privilege then null; end;
  begin
    perform answer from public.games;
    raise exception 'games.answer okundu';
  exception when insufficient_privilege then null; end;
  begin
    perform word from public.words limit 1;
    raise exception 'words okundu';
  exception when insufficient_privilege then null; end;
end $$;

-- c: ilgisiz kullanıcı. Meydan okumayı ve başkalarının verisini görmez.
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-00000000000c","role":"authenticated"}';
do $$
begin
  if (select count(id) from public.games) <> 0 then raise exception 'c oyun görmemeli'; end if;
  if (select count(*) from public.notebook_entries) <> 0 then raise exception 'c defter görmemeli'; end if;
  if (select count(*) from public.challenges) <> 0 then raise exception 'c meydan okuma görmemeli'; end if;
  if (select count(*) from public.challenge_players) <> 0 then raise exception 'c oyuncu görmemeli'; end if;
  if (select count(marks) from public.challenge_boards) <> 0 then raise exception 'c tahta görmemeli'; end if;
end $$;

-- service_role: aktarım betiğinin yaptığı upsert'ler çalışmalı.
reset role;
set local role service_role;
insert into public.profiles (id, username, role, is_demo, avatar, unlock_all, season_titles, created_at)
  values ('00000000-0000-4000-8000-00000000000a', 'rls_test_a', 'user', false, null, false, '[]', now())
  on conflict (id) do update set username = excluded.username, avatar = excluded.avatar;
insert into public.user_recovery (user_id, code_hash)
  values ('00000000-0000-4000-8000-00000000000a', 'x')
  on conflict (user_id) do update set code_hash = excluded.code_hash;
insert into public.follows (follower, followee)
  values ('00000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-00000000000b')
  on conflict (follower, followee) do update set follower = excluded.follower;
reset role;

select 'RLS testi geçti' as sonuc;
rollback;
