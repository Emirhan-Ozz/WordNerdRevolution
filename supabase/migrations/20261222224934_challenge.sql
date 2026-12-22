-- WordNerd: meydan okuma (Aşama 5)
--
-- Kurallar PHP sürümüyle (includes/challenges.php) aynıdır. Seri sonucu her değişiklikte yeniden hesaplanıp
-- challenges (rounds, winner, status) ve challenge_players (wins) üzerinde saklanır.
-- Canlı tahta: sunucu 'challenge:<id>' kanalına boş bir "change" yayını yapar, istemci challenge_view'ı yeniden okur.
-- Yayında kelime ya da renk yoktur. "Yazıyor" bilgisi istemciler arasında gider, veritabanına yazılmaz.

alter table public.challenges
  add column rounds jsonb not null default '[]' check (jsonb_typeof(rounds) = 'array'), -- tur başına kazanan, berabere null
  add column winner uuid references public.profiles (id) on delete set null;
create index challenges_winner_idx on public.challenges (winner);
alter table public.challenge_players add column wins integer not null default 0;

-- ---------------------------------------------------------------- seri hesabı

create function private.challenge_length(format text)
returns integer
language sql immutable
set search_path = ''
as $$ select case format when 'bo1' then 1 when 'bo3' then 3 when 'bo5' then 5 else 0 end $$;

create function private.challenge_sync(cid text)
returns public.challenges
language plpgsql security definer
set search_path = ''
as $$
declare
  c       public.challenges;
  ps      uuid[];
  gone    boolean[];
  tally   integer[];
  turns   jsonb := '[]';
  len     integer;
  n       integer;
  best    integer;
  who     integer;
  played  boolean;
  b       record;
  tops    integer[];
  leader  uuid;
  decided boolean := false;
  win     uuid;
begin
  select * into c from public.challenges x where x.id = cid for update;
  select array_agg(p.user_id order by p.joined_at, p.user_id), array_agg(p.forfeited_at is not null order by p.joined_at, p.user_id), count(*)
    into ps, gone, n from public.challenge_players p where p.challenge_id = cid and p.joined_at is not null;
  tally := array_fill(0, array[n]);
  len := private.challenge_length(c.format);

  <<series>>
  while n >= c.size loop
    best := null; who := null; played := false;
    for k in 1..n loop
      select x.status, x.attempts into b from public.challenge_boards x
      where x.challenge_id = cid and x.round = jsonb_array_length(turns) and x.user_id = ps[k] and x.status <> 'playing';
      if not found then
        continue when gone[k]; -- çekilen, oynamadığı turu kaybeder
        exit series;
      end if;
      played := true;
      if b.status = 'won' then
        if best is null or b.attempts < best then best := b.attempts; who := k;
        elsif b.attempts = best then who := null; end if;
      end if;
    end loop;
    exit when not played;
    turns := turns || jsonb_build_array(ps[who]);
    if who is not null then tally[who] := tally[who] + 1; end if;
    continue when len = 0;
    select array_agg(u.w order by u.w desc), (array_agg(ps[u.k] order by u.w desc, u.k))[1] into tops, leader
    from unnest(tally) with ordinality u(w, k) where not gone[u.k];
    if tops[1] - coalesce(tops[2], 0) > len - jsonb_array_length(turns) then
      decided := true; win := leader; exit;
    elsif jsonb_array_length(turns) >= len then
      decided := true; exit;
    end if;
  end loop;

  if not decided then
    select array_agg(u.w order by u.w desc), (array_agg(ps[u.k] order by u.w desc, u.k))[1] into tops, leader
    from unnest(tally) with ordinality u(w, k) where not gone[u.k];
    if true = any (gone) and coalesce(cardinality(tops), 0) <= 1 then
      decided := true; win := leader; -- son kalan kazanır
    elsif len = 0 and c.ended_by is not null then
      decided := true;
      if tops[1] > coalesce(tops[2], 0) then win := leader; end if;
    end if;
  end if;

  update public.challenge_players p set wins = u.w
  from unnest(ps, tally) u(id, w) where p.challenge_id = cid and p.user_id = u.id and p.wins <> u.w;
  update public.challenges x set rounds = turns, winner = win,
    status = case when decided then 'finished' when n >= x.size then 'active' else 'waiting' end,
    finished_at = case when decided then coalesce(x.finished_at, now()) end
  where x.id = cid returning * into c;
  return c;
end $$;

create function private.challenge_done(cid text, uid uuid)
returns integer
language sql stable security definer
set search_path = ''
as $$
  select count(*)::int from public.challenge_boards b where b.challenge_id = cid and b.user_id = uid and b.status <> 'playing'
$$;

-- Oyuncunun sıradaki turu (0'dan başlar); oynayamıyorsa null.
create function private.challenge_next(c public.challenges, uid uuid)
returns integer
language sql stable security definer
set search_path = ''
as $$
  select d.n from (select private.challenge_done(c.id, uid) as n) d
  where c.status = 'active' and (private.challenge_length(c.format) = 0 or d.n < private.challenge_length(c.format))
    and exists (select 1 from public.challenge_players p
                where p.challenge_id = c.id and p.user_id = uid and p.joined_at is not null and p.forfeited_at is null)
$$;

create function private.challenge_status(c public.challenges, uid uuid)
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select case
    when c.status = 'finished' and c.winner is null then '["st_draw", {}]'::jsonb
    when c.status = 'finished' and c.winner = uid then '["st_won", {}]'
    when c.status = 'finished' then jsonb_build_array('st_winner', jsonb_build_object('u',
      '@' || (select p.username from public.profiles p where p.id = c.winner)))
    when me.user_id is not null and me.joined_at is null then jsonb_build_array('st_invited', jsonb_build_object('u',
      '@' || (select p.username from public.profiles p where p.id = c.creator)))
    when me.forfeited_at is not null then '["st_forfeited", {}]'
    when nx.r is not null then jsonb_build_array('st_your_turn', jsonb_build_object('r', nx.r + 1))
    when c.status = 'waiting' then jsonb_build_array('st_waiting_players', jsonb_build_object('n',
      (select count(*) from public.challenge_players p where p.challenge_id = c.id and p.joined_at is not null), 'm', c.size))
    else '["st_waiting_others", {}]' end
  from (select private.challenge_next(c, uid) as r) nx
  left join public.challenge_players me on me.challenge_id = c.id and me.user_id = uid
$$;

create function private.challenge_ping(cid text)
returns void
language sql security definer
set search_path = ''
as $$ select realtime.send('{}'::jsonb, 'change', 'challenge:' || cid, true) $$;

-- Misafire ve kendine bildirim gitmez.
create function private.challenge_notify(cid text, to_user uuid, kind text, from_user uuid, extra jsonb default '{}')
returns void
language sql security definer
set search_path = ''
as $$
  insert into public.notifications (user_id, type, actor, data)
  select p.id, kind, from_user, jsonb_build_object('id', cid) || extra
  from public.profiles p where p.id = to_user and p.id <> from_user and p.role <> 'guest'
$$;

create function private.challenge_notify_all(cid text, kind text, from_user uuid)
returns void
language sql security definer
set search_path = ''
as $$
  insert into public.notifications (user_id, type, actor, data)
  select u.id, kind, from_user, jsonb_build_object('id', cid)
  from public.challenge_players p join public.profiles u on u.id = p.user_id
  where p.challenge_id = cid and p.joined_at is not null and u.id <> from_user and u.role <> 'guest'
$$;

create function private.challenge_forfeit(cid text, uid uuid)
returns boolean
language plpgsql security definer
set search_path = ''
as $$
declare
  c public.challenges;
begin
  select * into c from public.challenges x where x.id = cid for update;
  if c.status is distinct from 'active' then return false; end if;
  update public.challenge_players p set forfeited_at = now()
  where p.challenge_id = cid and p.user_id = uid and p.joined_at is not null and p.forfeited_at is null;
  if not found then return false; end if;
  c := private.challenge_sync(cid);
  perform private.challenge_notify_all(cid, case when c.status = 'finished' then 'challenge_finished' else 'challenge_forfeit' end, uid);
  return true;
end $$;

-- ---------------------------------------------------------------- istemcinin gördüğü oyun durumu

create function private.challenge_state(c public.challenges, b public.challenge_boards)
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select jsonb_build_object('mode', 'challenge', 'lang', c.lang, 'length', 5, 'max', 6, 'hard', c.hard, 'date', private.today(),
      'rows', (select coalesce(jsonb_agg(jsonb_build_object('word', w, 'marks', b.marks -> (i - 1)::int) order by i), '[]')
               from jsonb_array_elements(b.words) with ordinality t(w, i)),
      'status', b.status, 'challenge', c.id, 'creator', (select p.username from public.profiles p where p.id = c.creator),
      'round', b.round + 1, 'format', c.format, 'rounds', nullif(private.challenge_length(c.format), 0),
      'next', private.challenge_next(c, b.user_id) is not null, 'seriesOver', c.status = 'finished')
    || case when b.status <> 'playing' then jsonb_build_object('answer',
         (select r.answer from public.challenge_rounds r where r.challenge_id = c.id and r.round = b.round)) else '{}' end
$$;

-- ---------------------------------------------------------------- RPC

create function public.challenge_create(kind text, lang text, format text, hard boolean default false, invites text[] default '{}')
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  me    public.profiles;
  seats integer := case when kind = 'group' then 3 else 2 end;
  names text[];
  nm    text;
  uid   uuid;
  ids   uuid[] := '{}';
  cid   text;
begin
  select * into me from public.profiles p where p.id = auth.uid();
  if not found then
    return jsonb_build_object('ok', false, 'error', 'err_session');
  end if;
  if me.role = 'guest' then
    return jsonb_build_object('ok', false, 'error', 'err_guest_challenge');
  end if;
  names := array(select ltrim(btrim(x), '@') from unnest(invites) x where ltrim(btrim(x), '@') <> '');
  if challenge_create.kind is null or challenge_create.kind not in ('friend', 'link', 'group')
     or challenge_create.lang is null or challenge_create.lang not in ('tr', 'en')
     or challenge_create.format is null or challenge_create.format not in ('bo1', 'bo3', 'bo5', 'endless') or cardinality(names) > 10 then
    return jsonb_build_object('ok', false, 'error', 'err_bad_request');
  end if;
  if challenge_create.kind = 'friend' and cardinality(names) <> 1 then
    return jsonb_build_object('ok', false, 'error', 'err_invite_required');
  end if;
  if challenge_create.kind = 'link' then names := '{}'; end if;
  if not public.take_attempt('challenge', me.id::text, 20, 60) then
    return jsonb_build_object('ok', false, 'error', 'err_rate_limit');
  end if;

  foreach nm in array names loop
    select p.id into uid from public.profiles p where lower(p.username) = lower(nm) and p.role <> 'guest';
    if not found then
      return jsonb_build_object('ok', false, 'error', 'err_user_not_found', 'params', jsonb_build_object('u', '@' || nm));
    end if;
    if uid = me.id then
      return jsonb_build_object('ok', false, 'error', 'err_invite_self');
    end if;
    if not uid = any (ids) then ids := ids || uid; end if;
  end loop;
  if cardinality(ids) > seats - 1 then
    return jsonb_build_object('ok', false, 'error', 'err_too_many_invites', 'params', jsonb_build_object('n', seats - 1));
  end if;

  insert into public.challenges (creator, lang, format, size, hard)
  values (me.id, challenge_create.lang, challenge_create.format, seats, coalesce(challenge_create.hard, false)) returning id into cid;
  insert into public.challenge_players (challenge_id, user_id, joined_at) values (cid, me.id, now());
  insert into public.challenge_players (challenge_id, user_id, invited) select cid, x, true from unnest(ids) x;
  perform private.challenge_notify(cid, x, 'challenge_invite', me.id,
    jsonb_build_object('format', challenge_create.format, 'size', seats)) from unnest(ids) x;
  return jsonb_build_object('ok', true, 'id', cid);
end $$;

-- action: join, decline, cancel, end, forfeit
create function public.challenge_action(challenge_id text, action text)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  uid  uuid := auth.uid();
  c    public.challenges;
  p    public.challenge_players;
  done boolean := false;
  cid  text;
begin
  if uid is null or not exists (select 1 from public.profiles x where x.id = uid) then
    return jsonb_build_object('ok', false, 'error', 'err_session');
  end if;
  if not public.take_attempt('challenge', uid::text, 20, 60) then
    return jsonb_build_object('ok', false, 'error', 'err_rate_limit');
  end if;
  select * into c from public.challenges x where x.id = challenge_action.challenge_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'err_challenge_not_found');
  end if;
  cid := c.id;
  select * into p from public.challenge_players x where x.challenge_id = cid and x.user_id = uid;

  if action = 'join' and c.status = 'waiting' and p.joined_at is null
     and (p.user_id is not null or (select count(*) from public.challenge_players x where x.challenge_id = cid) < c.size) then
    insert into public.challenge_players as x (challenge_id, user_id, joined_at) values (cid, uid, clock_timestamp())
    on conflict on constraint challenge_players_pkey do update set joined_at = excluded.joined_at;
    c := private.challenge_sync(cid);
    perform private.challenge_notify(cid, c.creator, 'challenge_joined', uid);
    done := true;
  elsif action = 'decline' and p.user_id is not null and p.joined_at is null then
    delete from public.challenge_players x where x.challenge_id = cid and x.user_id = uid;
    perform private.challenge_notify(cid, c.creator, 'challenge_declined', uid);
    done := true;
  elsif action = 'cancel' and c.creator = uid
     and (select count(*) from public.challenge_players x where x.challenge_id = cid and x.joined_at is not null) < c.size then
    delete from public.challenges x where x.id = cid;
    done := true;
  elsif action = 'end' and c.format = 'endless' and p.joined_at is not null and c.status <> 'finished' then
    update public.challenges x set ended_by = uid where x.id = cid;
    c := private.challenge_sync(cid);
    perform private.challenge_notify_all(cid, 'challenge_finished', uid);
    done := true;
  elsif action = 'forfeit' then
    done := private.challenge_forfeit(cid, uid);
  end if;
  if not done then
    return jsonb_build_object('ok', false, 'error', 'err_bad_request');
  end if;
  perform private.challenge_ping(cid);
  return jsonb_build_object('ok', true, 'ready', action = 'join' and c.status = 'active');
end $$;

-- Sıradaki turu açar ya da son oynanan turu gösterir.
create function public.challenge_start(challenge_id text)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  c   public.challenges;
  b   public.challenge_boards;
  r   integer;
begin
  if uid is null or not exists (select 1 from public.profiles x where x.id = uid) then
    return jsonb_build_object('ok', false, 'error', 'err_session');
  end if;
  if not public.take_attempt('start', uid::text, 60, 60) then
    return jsonb_build_object('ok', false, 'error', 'err_rate_limit');
  end if;
  select * into c from public.challenges x where x.id = challenge_start.challenge_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'err_challenge_not_found');
  end if;
  if not exists (select 1 from public.challenge_players p where p.challenge_id = c.id and p.user_id = uid and p.joined_at is not null) then
    return jsonb_build_object('ok', false, 'error', 'err_challenge_join');
  end if;
  r := private.challenge_next(c, uid);
  if r is null then
    r := private.challenge_done(c.id, uid) - 1;
    if r < 0 then
      return jsonb_build_object('ok', false, 'error', 'err_challenge_wait');
    end if;
  else
    if not exists (select 1 from public.challenge_rounds x where x.challenge_id = c.id and x.round = r) then
      insert into public.challenge_rounds (challenge_id, round, answer)
      select c.id, r, w.word from public.words w
      where w.lang = c.lang and w.is_answer
        and not exists (select 1 from public.challenge_rounds x where x.challenge_id = c.id and x.answer = w.word)
      order by gen_random_uuid() limit 1;
    end if;
    insert into public.challenge_boards (challenge_id, round, user_id) values (c.id, r, uid) on conflict do nothing;
  end if;
  select * into b from public.challenge_boards x where x.challenge_id = c.id and x.round = r and x.user_id = uid;
  return jsonb_build_object('ok', true, 'state', private.challenge_state(c, b));
end $$;

create function public.challenge_guess(challenge_id text, round integer, word text)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  c   public.challenges;
  b   public.challenge_boards;
  res jsonb;
begin
  select * into c from public.challenges x where x.id = challenge_guess.challenge_id for update;
  select * into b from public.challenge_boards x
  where x.challenge_id = c.id and x.user_id = uid and x.round = challenge_guess.round - 1;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'err_no_game');
  end if;
  if b.status <> 'playing' or b.round is distinct from private.challenge_next(c, uid) then
    return jsonb_build_object('ok', false, 'error', 'err_finished', 'params', '{}'::jsonb);
  end if;
  if not public.take_attempt('guess', uid::text, 90, 60) then
    return jsonb_build_object('ok', false, 'error', 'err_rate_limit');
  end if;
  res := private.apply_guess(challenge_guess.word,
    (select r.answer from public.challenge_rounds r where r.challenge_id = c.id and r.round = b.round),
    private.challenge_state(c, b) -> 'rows', '[]', c.hard, c.lang);
  if res ? 'error' then
    return jsonb_build_object('ok', false) || res;
  end if;
  update public.challenge_boards x set words = jsonb_path_query_array(res -> 'rows', '$[*].word'),
    marks = jsonb_path_query_array(res -> 'rows', '$[*].marks'), status = res ->> 'status',
    attempts = jsonb_array_length(res -> 'rows'), finished_at = case when res ->> 'status' <> 'playing' then now() end
  where x.challenge_id = c.id and x.round = b.round and x.user_id = uid returning * into b;
  if b.status <> 'playing' then
    c := private.challenge_sync(c.id);
    if c.status = 'finished' then perform private.challenge_notify_all(c.id, 'challenge_finished', uid); end if;
  end if;
  perform private.challenge_ping(c.id);
  return jsonb_build_object('ok', true, 'state', private.challenge_state(c, b));
end $$;

-- Seri sayfası ve canlı tahtalar. Linki bilen her kullanıcı görebilir.
-- Harfler ve cevap yalnızca turu bitirene ya da seri bitince gösterilir.
create function public.challenge_view(challenge_id text, round integer default null)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  uid  uuid := auth.uid();
  c    public.challenges;
  me   public.challenge_players;
  mine integer;
  nxt  integer;
  seen integer; -- en az bir tahmin yapılan tur sayısı
  done integer; -- en az bir oyuncunun bitirdiği tur sayısı
  r    integer;
  took integer;
begin
  if uid is null then
    return jsonb_build_object('ok', false, 'error', 'err_session');
  end if;
  select * into c from public.challenges x where x.id = challenge_view.challenge_id;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'err_challenge_not_found');
  end if;
  select * into me from public.challenge_players p where p.challenge_id = c.id and p.user_id = uid;
  mine := private.challenge_done(c.id, uid);
  nxt := private.challenge_next(c, uid);
  select coalesce(max(b.round) filter (where b.attempts > 0), -1) + 1, coalesce(max(b.round) filter (where b.status <> 'playing'), -1) + 1
    into seen, done from public.challenge_boards b where b.challenge_id = c.id;
  select count(*) into took from public.challenge_players p where p.challenge_id = c.id;
  r := greatest(0, coalesce(challenge_view.round, nxt, case when mine > 0 then mine - 1 else seen - 1 end));

  return jsonb_build_object('ok', true, 'id', c.id, 'lang', c.lang, 'format', c.format, 'size', c.size, 'hard', c.hard,
    'created', (c.created_at at time zone 'Europe/Istanbul')::date,
    'creator', (select p.username from public.profiles p where p.id = c.creator), 'mine', c.creator = uid,
    'state', c.status, 'status', private.challenge_status(c, uid),
    'player', me.joined_at is not null, 'forfeited', me.forfeited_at is not null,
    'invited_me', me.user_id is not null and me.joined_at is null,
    'can_join', c.status = 'waiting' and me.joined_at is null and (me.user_id is not null or took < c.size),
    'open', c.size - took,
    'invited', (select coalesce(jsonb_agg(jsonb_build_object('name', u.username, 'avatar', private.clean_avatar(u.avatar, u.season_titles))
                  order by u.username), '[]')
                from public.challenge_players p join public.profiles u on u.id = p.user_id where p.challenge_id = c.id and p.joined_at is null),
    'ready', c.status = 'active', 'next', nxt, 'round', r, 'rounds', nullif(private.challenge_length(c.format), 0),
    'finished', c.status = 'finished', 'winner', (select p.username from public.profiles p where p.id = c.winner),
    'max', 6, 'length', 5,
    'boards', (select jsonb_agg(jsonb_build_object('name', u.username, 'guest', u.role = 'guest', 'me', p.user_id = uid,
        'avatar', private.clean_avatar(u.avatar, u.season_titles), 'wins', p.wins, 'played', private.challenge_done(c.id, p.user_id),
        'forfeited', p.forfeited_at is not null, 'rows', coalesce(b.marks, '[]'), 'attempts', coalesce(b.attempts, 0),
        'status', case when b.status <> 'playing' then b.status when p.forfeited_at is not null then 'forfeit'
                       when b.attempts > 0 then 'playing' else 'waiting' end) order by p.joined_at, p.user_id)
      from public.challenge_players p join public.profiles u on u.id = p.user_id
      left join public.challenge_boards b on b.challenge_id = c.id and b.round = r and b.user_id = p.user_id
      where p.challenge_id = c.id and p.joined_at is not null),
    'table', case when challenge_view.round is null then (select coalesce(jsonb_agg(jsonb_build_object(
        'complete', i < jsonb_array_length(c.rounds), 'winner', (select p.username from public.profiles p where p.id::text = c.rounds ->> i),
        'answer', case when c.status = 'finished' or i < mine then
          (select x.answer from public.challenge_rounds x where x.challenge_id = c.id and x.round = i) end,
        'cells', (select jsonb_agg(case when b.status <> 'playing' then jsonb_build_object('won', b.status = 'won', 'attempts', b.attempts,
              'marks', b.marks, 'words', case when c.status = 'finished' or i < mine then b.words end) end order by p.joined_at, p.user_id)
            from public.challenge_players p
            left join public.challenge_boards b on b.challenge_id = c.id and b.round = i and b.user_id = p.user_id
            where p.challenge_id = c.id and p.joined_at is not null)) order by i), '[]')
      from generate_series(0, done - 1) i) end);
end $$;

create function public.challenge_list()
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null or not exists (select 1 from public.profiles p where p.id = uid) then
    return jsonb_build_object('ok', false, 'error', 'err_session');
  end if;
  return (
    with l as (
      select case when me.joined_at is null then 'invites' when c.status = 'finished' then 'done' else 'active' end as box, c.created_at,
        row_number() over (partition by me.joined_at is null, c.status = 'finished' order by c.created_at desc) as n,
        jsonb_build_object('id', c.id, 'lang', c.lang, 'format', c.format, 'size', c.size, 'hard', c.hard, 'status', private.challenge_status(c, uid),
          'score', (select string_agg(p.wins::text, ' - ' order by p.joined_at, p.user_id)
                    from public.challenge_players p where p.challenge_id = c.id and p.joined_at is not null),
          'others', (select coalesce(jsonb_agg(jsonb_build_object('name', u.username, 'avatar', private.clean_avatar(u.avatar, u.season_titles))
                       order by p.joined_at, u.username), '[]')
                     from public.challenge_players p join public.profiles u on u.id = p.user_id
                     where p.challenge_id = c.id and p.user_id <> uid)) as data
      from public.challenge_players me join public.challenges c on c.id = me.challenge_id where me.user_id = uid
    )
    select jsonb_build_object('ok', true,
      'invites', coalesce(jsonb_agg(l.data order by l.created_at desc) filter (where l.box = 'invites'), '[]'),
      'active', coalesce(jsonb_agg(l.data order by l.created_at desc) filter (where l.box = 'active'), '[]'),
      'done', coalesce(jsonb_agg(l.data order by l.created_at desc) filter (where l.box = 'done' and l.n <= 15), '[]'),
      'friends', (select coalesce(jsonb_agg(distinct u.username), '[]') from public.follows f
                  join public.profiles u on u.id = case when f.follower = uid then f.followee else f.follower end
                  where uid in (f.follower, f.followee) and u.role <> 'guest'))
    from l);
end $$;

grant execute on function public.challenge_create(text, text, text, boolean, text[]), public.challenge_action(text, text),
  public.challenge_start(text), public.challenge_guess(text, integer, text), public.challenge_view(text, integer), public.challenge_list()
  to authenticated;

-- ---------------------------------------------------------------- Realtime

-- Kanal adındaki kimliği bilen dinler; "yazıyor" bilgisini yalnızca serideki kullanıcılar gönderir.
create policy "meydan okuma kanalını dinler" on realtime.messages for select to authenticated
  using (extension = 'broadcast' and (select realtime.topic()) ~ '^challenge:[0-9a-f]{12}$');
create policy "meydan okuma kanalına yazar" on realtime.messages for insert to authenticated
  with check (extension = 'broadcast' and (select realtime.topic()) ~ '^challenge:[0-9a-f]{12}$'
              and private.in_challenge(substr((select realtime.topic()), 11)));

-- ---------------------------------------------------------------- istatistik, liderlik, sezon

create or replace function private.challenge_stats(uid uuid)
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'played', count(*) filter (where c.status = 'finished'), 'won', count(*) filter (where c.winner = uid),
    'draw', count(*) filter (where c.status = 'finished' and c.winner is null),
    'lost', count(*) filter (where c.status = 'finished' and c.winner <> uid),
    'active', count(*) filter (where c.status <> 'finished'),
    'rounds', coalesce(sum(jsonb_array_length(c.rounds)), 0), 'round_wins', coalesce(sum(p.wins), 0),
    'my_rounds', (select count(*) from public.challenge_boards b where b.user_id = uid and b.status <> 'playing'))
  from public.challenge_players p join public.challenges c on c.id = p.challenge_id
  where p.user_id = uid and p.joined_at is not null
$$;

create function private.challenge_board_rows(only_lang text, from_day date, to_day date, users uuid[])
returns table (pos bigint, user_id uuid, data jsonb)
language sql stable security definer
set search_path = ''
as $$
  with t as (
    select p.user_id as u, count(*) as played, count(*) filter (where c.winner = p.user_id) as won,
      count(*) filter (where c.winner is null) as draw, count(*) filter (where c.winner <> p.user_id) as lost, sum(p.wins) as round_wins,
      round(count(*) filter (where c.winner = p.user_id) * 100.0 / count(*)) as win_rate,
      min(c.created_at) as first_at, (array_agg(p.joined_at order by c.created_at))[1] as joined
    from public.challenges c
    join public.challenge_players p on p.challenge_id = c.id and p.joined_at is not null
    join public.profiles u on u.id = p.user_id and u.role <> 'guest'
    where c.status = 'finished' and (only_lang is null or c.lang = only_lang)
      and (from_day is null or (c.finished_at at time zone 'Europe/Istanbul')::date >= from_day)
      and (to_day is null or (c.finished_at at time zone 'Europe/Istanbul')::date <= to_day)
      and (users is null or p.user_id = any (users))
    group by p.user_id
  )
  select row_number() over (order by won desc, win_rate desc, round_wins desc, lost, first_at, joined), u,
    jsonb_build_object('won', won, 'draw', draw, 'lost', lost, 'played', played, 'win_rate', win_rate, 'round_wins', round_wins)
  from t
$$;

-- board_rows artık meydan okuma tablosunu da verir; settle_seasons ve leaderboard bunu çağırır.
alter function private.board_rows(text, text, date, date, uuid[]) rename to score_board_rows;
create function private.board_rows(board text, only_lang text, from_day date, to_day date, users uuid[] default null)
returns table (pos bigint, user_id uuid, data jsonb)
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if board = 'challenge' then
    return query select * from private.challenge_board_rows(only_lang, from_day, to_day, users);
  else
    return query select * from private.score_board_rows(board, only_lang, from_day, to_day, users);
  end if;
end $$;

-- leaderboard ve get_profile'a birer ekleme; gövdelerinin kalanı 20261222212033_board.sql içindedir.
do $$
declare
  r record;
  d text;
begin
  for r in select * from (values
    ('public.leaderboard(text, text, text, text)', '(''daily'', ''unlimited'', ''timed1'', ''timed2'')', '(''daily'', ''unlimited'', ''challenge'', ''timed1'', ''timed2'')'),
    ('public.get_profile(text, text, text)', '    ''items'', (select', '    ''challenges'', private.challenge_stats(p.id),' || E'\n' || '    ''items'', (select')) v(fn, old, new)
  loop
    d := pg_get_functiondef(r.fn::regprocedure);
    if length(replace(d, r.old, '')) <> length(d) - length(r.old) then raise exception 'beklenen metin yok: %', r.fn; end if;
    execute replace(d, r.old, r.new);
  end loop;
end $$;

-- ---------------------------------------------------------------- hesap silme ve misafirler

-- Üye silinince oynadığı seriler de silinir; yalnızca davetliyse daveti düşer (cascade).
create function private.drop_challenges()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  delete from public.challenges c using public.challenge_players p
  where p.challenge_id = c.id and p.user_id = old.id and p.joined_at is not null;
  return old;
end $$;
create trigger profiles_drop_challenges before delete on public.profiles
  for each row execute function private.drop_challenges();

-- Ayrılan misafir: süren seriden çekilir, dolmamış seriden çıkar. Adı bir seride kalıyorsa hesabı silinmez,
-- giriş yapılamaz hâle getirilir; böylece rakibinin sonucu kaybolmaz. Kalmıyorsa hesap silinir.
create function public.retire_guest(user_id uuid)
returns boolean
language plpgsql security definer
set search_path = ''
as $$
declare
  uid uuid := retire_guest.user_id;
  c   record;
begin
  if not exists (select 1 from public.profiles p where p.id = uid and p.role = 'guest') then
    raise exception 'misafir değil';
  end if;
  for c in select x.id, x.status from public.challenges x join public.challenge_players p on p.challenge_id = x.id
           where p.user_id = uid and p.joined_at is not null and x.status <> 'finished' order by x.id for update of x
  loop
    if c.status = 'waiting' then
      delete from public.challenge_players p where p.challenge_id = c.id and p.user_id = uid;
    else
      perform private.challenge_forfeit(c.id, uid);
    end if;
    perform private.challenge_ping(c.id);
  end loop;
  if not exists (select 1 from public.challenge_players p where p.user_id = uid) then
    delete from auth.users u where u.id = uid;
    return true;
  end if;
  delete from public.games g where g.user_id = uid;
  delete from public.timed_runs t where t.user_id = uid;
  delete from auth.sessions s where s.user_id = uid;
  update auth.users u set banned_until = now() + interval '100 years', encrypted_password = '' where u.id = uid;
  return false;
end $$;
grant execute on function public.retire_guest(uuid) to service_role;

create or replace function private.delete_idle_guests()
returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  g record;
  n integer := 0;
begin
  for g in
    select u.id from auth.users u join public.profiles p on p.id = u.id
    where p.role = 'guest' and p.username ~ '^Guest[0-9]{4}$'
      and greatest(u.created_at, u.last_sign_in_at,
            (select max(s.updated_at) from auth.sessions s where s.user_id = u.id),
            (select max(greatest(x.started_at, x.finished_at)) from public.games x where x.user_id = u.id))
          < now() - interval '7 days'
      and (u.banned_until is null or not exists (select 1 from public.challenge_players x where x.user_id = u.id))
  loop
    perform public.retire_guest(g.id);
    n := n + 1;
  end loop;
  return n;
end $$;

revoke all on all functions in schema private from public, anon, authenticated;
grant execute on function private.in_challenge(text) to authenticated;
