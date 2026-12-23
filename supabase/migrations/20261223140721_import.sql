-- WordNerd: eski siteden tek seferlik veri aktarımı (Aşama 8)
--
-- scripts/import_live.mjs, eski yedeği satırlara çevirip bu fonksiyona tek istekte gönderir. Her şey tek işlemdir:
-- bir satır bile hata verirse hiçbir şey yazılmaz. Yeni sitede oyun, mesaj ya da kayıt varsa çalışmaz.
-- Yayından sonra silinecek; yalnızca service_role çağırabilir.

create function public.import_live(data jsonb)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  t     text;
  n     bigint;
  c     jsonb;
  s     public.challenges;
  today date := private.today();
  res   jsonb := '{}';
begin
  foreach t in array array['games', 'scores', 'timed_runs', 'challenges', 'notifications', 'notebook_entries', 'chat_messages'] loop
    execute format('select count(*) from public.%I', t) into n;
    if n > 0 then raise exception 'Aktarım durdu: % tablosunda zaten % kayıt var', t, n; end if;
  end loop;

  -- Üyeler (hesapları betik açar). Demo hesabın şifresi sabittir.
  update auth.users u set encrypted_password = x.password_hash, updated_at = now()
  from jsonb_to_recordset(data -> 'users') x(id uuid, password_hash text, is_demo boolean)
  where u.id = x.id and not x.is_demo and u.encrypted_password is distinct from x.password_hash;
  get diagnostics n = row_count;
  res := res || jsonb_build_object('password', n);
  update public.profiles p set avatar = x.avatar, unlock_all = x.unlock_all, season_titles = x.season_titles,
    created_at = x.created_at, is_demo = x.is_demo, role = x.role
  from jsonb_to_recordset(data -> 'users')
    x(id uuid, avatar jsonb, unlock_all boolean, season_titles jsonb, created_at timestamptz, is_demo boolean, role text)
  where p.id = x.id;
  get diagnostics n = row_count;
  if n <> jsonb_array_length(data -> 'users') then raise exception 'Aktarım durdu: profili olmayan üye var'; end if;
  res := res || jsonb_build_object('users', n);
  insert into public.user_recovery (user_id, code_hash)
  select x.id, x.recovery_hash from jsonb_to_recordset(data -> 'users') x(id uuid, recovery_hash text)
  where x.recovery_hash is not null
  on conflict (user_id) do update set code_hash = excluded.code_hash;
  insert into public.follows (follower, followee)
  select x.follower, x.followee from jsonb_to_recordset(data -> 'follows') x(follower uuid, followee uuid)
  on conflict do nothing;
  select count(*) into n from public.follows;
  res := res || jsonb_build_object('follows', n);

  -- Aynı saniyedeki kayıtların eski sırası, sıra numarası kadar mikrosaniye eklenerek korunur.
  insert into public.scores (id, user_id, lang, mode, hard, hard_bonus, won, attempts, words, answer, date, created_at)
  select x.id, x.user_id, x.lang, x.mode, x.hard, x.hard_bonus, x.won, x.attempts, x.words, x.answer, x.date,
    x.created_at + x.ord * interval '1 microsecond'
  from jsonb_to_recordset(data -> 'scores') x(ord integer, id text, user_id uuid, lang text, mode text, hard boolean,
    hard_bonus smallint, won boolean, attempts smallint, words jsonb, answer text, date date, created_at timestamptz);
  get diagnostics n = row_count;
  res := res || jsonb_build_object('scores', n);

  -- Bugünün günlüğünü eski sitede oynayan burada yeniden oynayamaz; günün kelimesi de aynı kalır.
  insert into public.daily_words (date, lang, word)
  select distinct on (x.lang) x.date, x.lang, x.answer from public.scores x
  where x.mode = 'daily' and x.date = today order by x.lang, x.created_at
  on conflict (date, lang) do update set word = excluded.word;
  insert into public.games (user_id, lang, mode, hard, answer, rows, status, date, started_at, finished_at)
  select distinct on (x.user_id, x.lang) x.user_id, x.lang, 'daily', x.hard, x.answer,
    (select coalesce(jsonb_agg(jsonb_build_object('word', w.v, 'marks', private.evaluate_guess(w.v, x.answer)) order by w.i), '[]')
     from jsonb_array_elements_text(x.words) with ordinality w(v, i)),
    case when x.won then 'won' else 'lost' end, x.date, x.created_at, x.created_at
  from public.scores x where x.mode = 'daily' and x.date = today order by x.user_id, x.lang, x.created_at;

  insert into public.timed_runs (id, user_id, lang, minutes, status, score, solved, words, guesses, bonus, started_at, date, created_at)
  select x.id, x.user_id, x.lang, x.minutes, 'finished', x.score, x.solved, x.words, x.guesses, x.bonus, x.created_at, x.date,
    x.created_at + x.ord * interval '1 microsecond'
  from jsonb_to_recordset(data -> 'timed') x(ord integer, id text, user_id uuid, lang text, minutes smallint, score integer,
    solved integer, words integer, guesses integer, bonus integer, date date, created_at timestamptz);
  get diagnostics n = row_count;
  res := res || jsonb_build_object('timed', n);

  for c in select * from jsonb_array_elements(data -> 'challenges') loop
    insert into public.challenges (id, creator, lang, format, size, hard, ended_by, created_at)
    values (c ->> 'id', (c ->> 'creator')::uuid, c ->> 'lang', c ->> 'format', (c ->> 'size')::smallint, (c ->> 'hard')::boolean,
      (c ->> 'ended_by')::uuid, (c ->> 'created_at')::timestamptz);
    insert into public.challenge_players (challenge_id, user_id, invited, joined_at, forfeited_at)
    select c ->> 'id', x.user_id, x.invited,
      case when not x.invited then (c ->> 'created_at')::timestamptz + x.ord * interval '1 microsecond' end,
      case when x.forfeited then coalesce(c ->> 'finished_at', c ->> 'created_at')::timestamptz end
    from jsonb_to_recordset(c -> 'players') x(ord integer, user_id uuid, invited boolean, forfeited boolean);
    insert into public.challenge_rounds (challenge_id, round, answer, created_at)
    select c ->> 'id', x.round, x.answer, (c ->> 'created_at')::timestamptz
    from jsonb_to_recordset(c -> 'rounds') x(round integer, answer text);
    insert into public.challenge_boards (challenge_id, round, user_id, words, marks, status, attempts, finished_at)
    select c ->> 'id', x.round, x.user_id, x.words,
      (select coalesce(jsonb_agg(private.evaluate_guess(w.v, r.answer) order by w.i), '[]')
       from jsonb_array_elements_text(x.words) with ordinality w(v, i)),
      x.status, x.attempts, x.finished_at
    from jsonb_to_recordset(c -> 'boards') x(round integer, user_id uuid, words jsonb, status text, attempts smallint, finished_at timestamptz)
    join public.challenge_rounds r on r.challenge_id = c ->> 'id' and r.round = x.round;
    s := private.challenge_sync(c ->> 'id');
    if s.status = 'finished' then -- challenge_sync boş tarihi şimdiki zamanla doldurur
      update public.challenges x set finished_at = coalesce((c ->> 'finished_at')::timestamptz,
        (select max(b.finished_at) from public.challenge_boards b where b.challenge_id = x.id), x.created_at)
      where x.id = s.id;
    elsif c ->> 'finished_at' is not null then
      raise exception 'Aktarım durdu: % serisi eskide bitmiş, burada bitmemiş görünüyor', s.id;
    end if;
  end loop;
  select count(*) into n from public.challenges;
  res := res || jsonb_build_object('challenges', n);
  select count(*) into n from public.challenge_boards;
  if n <> (select coalesce(sum(jsonb_array_length(x -> 'boards')), 0) from jsonb_array_elements(data -> 'challenges') x) then
    raise exception 'Aktarım durdu: kelimesi olmayan tur var';
  end if;
  res := res || jsonb_build_object('boards', n);

  -- Eski listede en yeni bildirim başta durur.
  insert into public.notifications (id, user_id, type, actor, data, read, created_at)
  select x.id, x.user_id, x.type, x.actor, x.data, x.read, x.created_at - x.ord * interval '1 microsecond'
  from jsonb_to_recordset(data -> 'notifications') x(ord integer, id text, user_id uuid, type text, actor uuid, data jsonb,
    read boolean, created_at timestamptz);
  get diagnostics n = row_count;
  res := res || jsonb_build_object('notifications', n);

  insert into public.notebook_entries (id, user_id, lang, word, meaning, note, created_at, updated_at)
  select x.id, x.user_id, x.lang, x.word, x.meaning, x.note, x.created_at + x.ord * interval '1 microsecond', x.updated_at
  from jsonb_to_recordset(data -> 'notebook') x(ord integer, id text, user_id uuid, lang text, word text, meaning text, note text,
    created_at timestamptz, updated_at timestamptz);
  get diagnostics n = row_count;
  res := res || jsonb_build_object('notebook', n);

  insert into public.chat_messages (id, room, day, user_id, text, gif_url, spoiler, created_at)
  select x.id, x.room, x.day, x.user_id, x.text, x.gif_url, x.spoiler, x.created_at
  from jsonb_to_recordset(data -> 'chat') x(id bigint, room text, day date, user_id uuid, text text, gif_url text, spoiler boolean,
    created_at timestamptz);
  get diagnostics n = row_count;
  res := res || jsonb_build_object('chat', n);
  if n > 0 then
    perform setval(pg_get_serial_sequence('public.chat_messages', 'id'), (select max(m.id) from public.chat_messages m));
  end if;

  insert into public.definitions (lang, word, data, fetched_at, reviewed)
  select x.lang, x.word, x.data, x.fetched_at, x.reviewed
  from jsonb_to_recordset(data -> 'definitions') x(lang text, word text, data jsonb, fetched_at timestamptz, reviewed boolean)
  on conflict (lang, word) do nothing;
  get diagnostics n = row_count;
  return res || jsonb_build_object('definitions', n);
end $$;

revoke all on function public.import_live(jsonb) from public, anon, authenticated;
grant execute on function public.import_live(jsonb) to service_role;
