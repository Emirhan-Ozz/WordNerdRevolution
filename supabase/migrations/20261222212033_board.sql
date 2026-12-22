-- WordNerd: liderlik, istatistik, başarımlar, avatar kilitleri, sezonlar (Aşama 4)
--
-- Sıralama ve puanlama PHP sürümüyle (includes/rewards.php, seasons.php, timed.php) aynıdır.
-- Meydan okuma tablosu ve istatistikleri Aşama 5'te eklenecek: board_rows ve challenge_stats.
-- settle_seasons bilerek zamanlanmadı: skorlar aktarılmadan çalışırsa ödülleri yanlış kişilere verir.

-- ---------------------------------------------------------------- başarım ve avatar kataloğu

create table private.achievement_list (
  id     text primary key,
  target integer not null,
  level  text not null check (level in ('easy', 'medium', 'hard')),
  pos    integer generated always as identity
);
insert into private.achievement_list (id, target, level) values
  ('first_game', 1, 'easy'), ('first_win', 1, 'easy'), ('streak2', 2, 'easy'), ('quick3', 1, 'easy'),
  ('notebook1', 1, 'easy'), ('follow1', 1, 'easy'), ('challenge1', 1, 'easy'), ('wins5', 5, 'medium'),
  ('hard1', 1, 'easy'), ('play10', 10, 'medium'), ('challenge_win', 1, 'medium'), ('streak3', 3, 'medium'),
  ('streak7', 7, 'medium'), ('first_try', 1, 'medium'), ('bilingual', 2, 'medium'), ('streak14', 14, 'hard'),
  ('hard10', 10, 'hard'), ('wins25', 25, 'hard'), ('streak30', 30, 'hard'), ('streak60', 60, 'hard'),
  ('unlimited_win1', 1, 'easy'), ('unlimited_play10', 10, 'easy'), ('notebook5', 5, 'easy'), ('follow3', 3, 'easy'),
  ('two_try', 1, 'medium'), ('unlimited_wins25', 25, 'medium'), ('challenge_series3', 3, 'medium'),
  ('unlimited_streak10', 10, 'hard'), ('challenge_series10', 10, 'hard'), ('wins100', 100, 'hard'),
  ('season_bronze', 1, 'hard'), ('season_silver', 1, 'hard'), ('season_gold', 1, 'hard');

create table private.avatar_items (
  slot text not null,
  item text not null,
  need text references private.achievement_list (id), -- boş: herkese açık
  pos  integer generated always as identity,
  primary key (slot, item)
);
insert into private.avatar_items (slot, item, need)
select c.slot, split_part(i, ':', 1), nullif(split_part(i, ':', 2), '')
from (values
  (1, 'skin', 's1 s2 s3 s4 s5 s6 s7 s8'),
  (2, 'hair', 'short long curly spiky bob ponytail mohawk buzz none afro:unlimited_win1 bun:unlimited_play10 braids:unlimited_wins25 sidepart:challenge_series3 longcurly:unlimited_streak10'),
  (3, 'hairColor', 'h1 h2 h3 h4 h5 h6 h7 h8 h9 h10'),
  (4, 'face', 'smile surprised calm grin tongue sleepy shy wink:streak3 starry:first_try fire:hard10 cool:streak2'),
  (5, 'bg', 'b1 b2 b3 b4 b5 b6 b7 b8 sunset ocean aurora candy dots stripes stars confetti:wins5 bronze:season_bronze silver:season_silver gold:season_gold'),
  (6, 'outfit', 'tshirt sweater stripes jersey medal:challenge_win hoodie:streak7 leather:hard10 suit:wins25 cape:streak30'),
  (7, 'hat', 'none cap bow flower party:play10 headband:challenge1 beanie:first_win headphones:streak14 gradcap:wins25 crown:streak60 bandana:follow3 laurel:challenge_series10 wizard:wins100'),
  (8, 'glasses', 'none shades hearts:quick3 glasses:bilingual monocle:notebook5 stars:two_try'),
  (9, 'banner', 'none drift ripple dots grid shimmer bubbles stripes glow tiles aurora:streak7 starfield:challenge_series10 flames:hard10'),
  (10, 'title', 'none rookie:first_game brave:hard1 bookworm:notebook1 social:follow1 challenger:challenge1 warming:streak3 weekly:streak7 oneshot:first_try bilingual:bilingual star:streak30 legend:streak60')
) c(n, slot, items) cross join lateral unnest(string_to_array(c.items, ' ')) with ordinality t(i, k)
order by c.n, t.k;

revoke all on private.achievement_list, private.avatar_items from public, anon, authenticated;

-- ---------------------------------------------------------------- puan ve seriler

create function private.game_points(won boolean, attempts integer, hard boolean, hard_bonus integer)
returns integer
language sql immutable
set search_path = ''
as $$ select case when won then 7 - attempts + coalesce(hard_bonus, hard::int) else 0 end $$;

-- Günlük seri: üst üste kazanılan günler. Bugün oynanmadıysa seri dünden sayılır.
create function private.day_streaks(uid uuid, only_lang text default null)
returns table (cur integer, best integer)
language sql stable security definer
set search_path = ''
as $$
  with days as (
    select distinct s.date from public.scores s
    where s.user_id = uid and s.mode = 'daily' and s.won and (only_lang is null or s.lang = only_lang)
  ), runs as (
    select max(g.date) as last, count(*)::int as n
    from (select d.date, d.date - (row_number() over (order by d.date))::int as grp from days d) g group by g.grp
  )
  select coalesce(max(r.n) filter (where r.last between private.today() - 1 and private.today()), 0), coalesce(max(r.n), 0)
  from runs r
$$;

create function private.user_stats(uid uuid, game_mode text, only_lang text default null)
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  with s as (
    select x.won, x.attempts, count(*) filter (where not x.won) over (order by x.created_at, x.id) as grp
    from public.scores x
    where x.user_id = uid and x.mode = game_mode and (only_lang is null or x.lang = only_lang)
  ), t as (
    select count(*) as played, count(*) filter (where won) as wins, coalesce(max(grp), 0) as last_grp from s
  ), runs as (
    select grp, count(*) as n from s where won group by grp
  )
  select jsonb_build_object('played', t.played, 'wins', t.wins,
    'win_rate', case when t.played > 0 then round(t.wins * 100.0 / t.played) else 0 end,
    'dist', (select jsonb_agg((select count(*) from s where s.won and s.attempts = i) order by i) from generate_series(1, 6) i),
    'streak', case when game_mode = 'daily' then (select cur from private.day_streaks(uid, only_lang))
                   else coalesce((select n from runs where grp = t.last_grp), 0) end,
    'best', case when game_mode = 'daily' then (select best from private.day_streaks(uid, only_lang))
                 else coalesce((select max(n) from runs), 0) end)
  from t
$$;

-- ---------------------------------------------------------------- başarımlar ve avatar

-- Aşama 5'te gerçek hesabı yapılacak.
create function private.challenge_stats(uid uuid)
returns jsonb
language sql stable security definer
set search_path = ''
as $$ select '{"played":0,"won":0,"draw":0,"lost":0,"active":0,"rounds":0,"round_wins":0,"my_rounds":0}'::jsonb $$;

create function private.season_title_ids(titles jsonb)
returns text[]
language sql immutable
set search_path = ''
as $$
  select coalesce(array_agg('s' || (t ->> 'season') || '_' || (t ->> 'board') || '_' || (t ->> 'rank') order by i), '{}')
  from jsonb_array_elements(titles) with ordinality x(t, i)
$$;

create function private.achievements(uid uuid)
returns table (id text, target integer, progress integer, unlocked boolean, level text, pos integer)
language sql stable security definer
set search_path = ''
as $$
  with s as (select * from public.scores x where x.user_id = uid),
  a as (
    select count(*) as games, count(*) filter (where won) as wins,
      count(*) filter (where won and attempts <= 3) as quick, count(*) filter (where won and attempts <= 2) as two,
      count(*) filter (where won and hard) as hard_wins,
      count(*) filter (where won and mode = 'daily') as d_wins,
      count(*) filter (where won and mode = 'daily' and attempts = 1) as d_first,
      count(*) filter (where won and mode = 'daily' and hard) as d_hard,
      count(distinct lang) filter (where won and mode = 'daily') as d_langs,
      count(*) filter (where mode = 'unlimited') as u_games, count(*) filter (where mode = 'unlimited' and won) as u_wins
    from s
  ), o as (
    select (select best from private.day_streaks(uid)) as streak,
      (private.user_stats(uid, 'unlimited') ->> 'best')::int as u_best,
      (select count(*) from public.notebook_entries n where n.user_id = uid) as notes,
      (select count(*) from public.follows f where f.follower = uid) as follows,
      private.challenge_stats(uid) as ch,
      (select p.season_titles from public.profiles p where p.id = uid) as titles
  ), v as (
    select jsonb_build_object(
      'first_game', games, 'play10', games, 'wins5', wins, 'wins100', wins, 'quick3', quick, 'two_try', two, 'hard1', hard_wins,
      'first_win', d_wins, 'wins25', d_wins, 'first_try', d_first, 'hard10', d_hard, 'bilingual', d_langs,
      'streak2', streak, 'streak3', streak, 'streak7', streak, 'streak14', streak, 'streak30', streak, 'streak60', streak,
      'unlimited_win1', u_wins, 'unlimited_wins25', u_wins, 'unlimited_play10', u_games, 'unlimited_streak10', u_best,
      'notebook1', notes, 'notebook5', notes, 'follow1', follows, 'follow3', follows) || jsonb_build_object(
      'challenge1', ch -> 'my_rounds', 'challenge_win', ch -> 'round_wins',
      'challenge_series3', ch -> 'won', 'challenge_series10', ch -> 'won',
      'season_gold', (select count(*) from jsonb_array_elements(titles) t where t ->> 'rank' = '1'),
      'season_silver', (select count(*) from jsonb_array_elements(titles) t where t ->> 'rank' = '2'),
      'season_bronze', (select count(*) from jsonb_array_elements(titles) t where t ->> 'rank' = '3')) as m
    from a, o
  )
  select l.id, l.target, least((v.m ->> l.id)::int, l.target), (v.m ->> l.id)::int >= l.target, l.level, l.pos
  from private.achievement_list l, v order by l.pos
$$;

-- Avatarı katalogla temizler: bilinmeyen parça varsayılana döner. unlocked verilirse kilitliler de döner.
create function private.clean_avatar(avatar jsonb, titles jsonb, unlocked text[] default null)
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select jsonb_object_agg(d.slot, case
      when d.slot = 'title' and v.val = any (private.season_title_ids(titles)) then v.val
      when exists (select 1 from private.avatar_items i where i.slot = d.slot and i.item = v.val
                   and (i.need is null or unlocked is null or i.need = any (unlocked))) then v.val
      else d.def end)
  from (values ('skin', 's2'), ('hair', 'short'), ('hairColor', 'h1'), ('face', 'smile'), ('bg', 'b1'), ('outfit', 'tshirt'),
    ('hat', 'none'), ('glasses', 'none'), ('title', 'none'), ('banner', 'none')) d(slot, def)
  cross join lateral (select coalesce(avatar ->> d.slot, d.def) as val) v
$$;

-- ---------------------------------------------------------------- liderlik

-- board: daily, unlimited, timed1, timed2. users boşsa herkes.
create function private.board_rows(board text, only_lang text, from_day date, to_day date, users uuid[] default null)
returns table (pos bigint, user_id uuid, data jsonb)
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if board in ('daily', 'unlimited') then
    return query
    with s as (
      select x.*, count(*) filter (where not x.won) over (partition by x.user_id order by x.created_at, x.id) as grp
      from public.scores x
      where x.mode = board and (only_lang is null or x.lang = only_lang)
        and (from_day is null or x.date >= from_day) and (to_day is null or x.date <= to_day)
        and (users is null or x.user_id = any (users))
    ), t as (
      select s.user_id as u, sum(private.game_points(s.won, s.attempts, s.hard, s.hard_bonus)) as points,
        count(*) as played, count(*) filter (where s.won) as wins,
        round(avg(s.attempts) filter (where s.won), 2) as average, min(s.created_at) as first_at
      from s group by s.user_id
    )
    select row_number() over (order by t.points desc, t.wins desc, coalesce(t.average, 99), t.first_at), t.u,
      jsonb_build_object('points', t.points, 'wins', t.wins, 'played', t.played,
        'win_rate', round(t.wins * 100.0 / t.played), 'avg', t.average,
        'streak', case when board = 'daily' then (select d.cur from private.day_streaks(t.u) d)
          else coalesce((select max(r.n) from (select count(*) as n from s where s.user_id = t.u and s.won group by s.grp) r), 0) end)
    from t order by 1;
  elsif board in ('timed1', 'timed2') then
    return query
    with s as (
      select x.* from public.timed_runs x join public.profiles p on p.id = x.user_id and p.role <> 'guest'
      where x.status = 'finished' and x.minutes = right(board, 1)::int and (only_lang is null or x.lang = only_lang)
        and (from_day is null or x.date >= from_day) and (to_day is null or x.date <= to_day)
        and (users is null or x.user_id = any (users))
    ), t as (
      select s.user_id as u, count(*) as runs, sum(s.score) as total, round(avg(s.score), 1) as average, min(s.created_at) as first_at
      from s group by s.user_id
    ), b as (
      select distinct on (s.user_id) s.user_id as u, s.score, s.solved, s.guesses
      from s order by s.user_id, s.score desc, s.guesses, s.created_at
    )
    select row_number() over (order by b.score desc, b.guesses, t.total desc, t.first_at), t.u,
      jsonb_build_object('best', b.score, 'best_solved', b.solved, 'avg', t.average, 'runs', t.runs)
    from t join b using (u) order by 1;
  end if;
end $$;

-- ---------------------------------------------------------------- sezonlar

-- S0 (test) 2026-12-28 pazartesi başlar, her sezon 14 gündür. Öncesinde sonuç negatiftir.
create function private.season_index(day date)
returns integer
language sql immutable
set search_path = ''
as $$ select floor((day - date '2026-12-28') / 14.0)::int $$;

create function private.season_start(season integer)
returns date
language sql immutable
set search_path = ''
as $$ select date '2026-12-28' + season * 14 $$;

-- Biten ve kapanmamış sezonların ilk 3'üne unvan, başarım ve bildirim verir. Yeniden çalıştırmak zararsızdır.
create function private.settle_seasons(as_of date default null)
returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  b text;
  n integer := 0;
begin
  perform pg_advisory_xact_lock(hashtextextended('settle_seasons', 0));
  for i in 0..private.season_index(coalesce(as_of, private.today())) - 1 loop
    continue when exists (select 1 from public.seasons s where s.id = i and s.settled_at is not null);
    insert into public.seasons (id, starts_on, ends_on, settled_at)
    values (i, private.season_start(i), private.season_start(i) + 13, now())
    on conflict (id) do update set settled_at = excluded.settled_at;
    foreach b in array array['daily', 'unlimited', 'challenge', 'timed1', 'timed2'] loop
      insert into public.season_awards (season, board, rank, user_id)
      select i, b, row_number() over (order by r.pos), r.user_id
      from private.board_rows(b, null, private.season_start(i), private.season_start(i) + 13) r
      where coalesce(r.data ->> 'points', r.data ->> 'best', r.data ->> 'won')::int > 0
      order by r.pos limit 3;
    end loop;
    update public.profiles p set season_titles = p.season_titles || w.titles
    from (select a.user_id, jsonb_agg(jsonb_build_object('season', a.season, 'board', a.board, 'rank', a.rank)
                 order by array_position(array['daily', 'unlimited', 'challenge', 'timed1', 'timed2'], a.board)) as titles
          from public.season_awards a where a.season = i group by a.user_id) w
    where p.id = w.user_id;
    insert into public.notifications (user_id, type, data)
    select a.user_id, 'season_award', jsonb_build_object('title', a.title) from public.season_awards a where a.season = i;
    n := n + 1;
  end loop;
  return n;
end $$;

-- ---------------------------------------------------------------- RPC

create function public.leaderboard(board text, lang text default null, period text default null, scope text default null)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  uid   uuid := auth.uid();
  idx   integer := private.season_index(private.today());
  s0    date := private.season_start(greatest(idx, 0));
  users uuid[];
begin
  if uid is null then
    return jsonb_build_object('ok', false, 'error', 'err_session');
  end if;
  if leaderboard.board is null or leaderboard.board not in ('daily', 'unlimited', 'timed1', 'timed2') then
    return jsonb_build_object('ok', false, 'error', 'err_bad_request');
  end if;
  if leaderboard.scope = 'following' then
    users := array(select f.followee from public.follows f where f.follower = uid) || uid;
  end if;
  return jsonb_build_object('ok', true,
    'rows', (select coalesce(jsonb_agg(r.data || jsonb_build_object('username', p.username, 'me', p.id = uid,
                'avatar', private.clean_avatar(p.avatar, p.season_titles)) order by r.pos), '[]')
      from private.board_rows(leaderboard.board, nullif(leaderboard.lang, ''),
        case leaderboard.period when 'today' then private.today() when 'week' then private.today() - 6 when 'season' then s0 end,
        case leaderboard.period when 'season' then s0 + 13 end, users) r
      join public.profiles p on p.id = r.user_id),
    'season', jsonb_build_object('id', idx, 'from', s0, 'to', s0 + 13, 'days_left', s0 + 14 - private.today(),
      'last', (select jsonb_agg(jsonb_build_object('board', a.board, 'rank', a.rank, 'username', p.username)
                 order by array_position(array['daily', 'unlimited', 'challenge', 'timed1', 'timed2'], a.board), a.rank)
               from public.season_awards a join public.profiles p on p.id = a.user_id where a.season = idx - 1)));
end $$;

-- username boşsa kendi profili. Bugünün günlük cevabını yalnızca o günlüğü bitirenler görür.
create function public.get_profile(username text default null, tab text default 'daily', lang text default null)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  me  public.profiles;
  p   public.profiles;
  l   text := nullif(get_profile.lang, '');
  m   text := case when get_profile.tab = 'unlimited' then 'unlimited' else 'daily' end;
begin
  select * into me from public.profiles x where x.id = uid;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'err_session');
  end if;
  if get_profile.username is null then
    if me.role = 'guest' then
      return jsonb_build_object('ok', false, 'error', 'msg_guest_only');
    end if;
    p := me;
  else
    select * into p from public.profiles x where lower(x.username) = lower(get_profile.username);
    if not found then
      return jsonb_build_object('ok', false, 'error', 'err_user_not_found');
    end if;
  end if;
  return jsonb_build_object('ok', true, 'username', p.username, 'me', p.id = uid,
    'admin', p.id = uid and p.role = 'admin', 'unlock_all', p.id = uid and p.role = 'admin' and p.unlock_all,
    'avatar', private.clean_avatar(p.avatar, p.season_titles),
    'season_titles', to_jsonb(private.season_title_ids(p.season_titles)),
    'streak', (select jsonb_build_object('current', d.cur, 'best', d.best) from private.day_streaks(p.id) d),
    'points', (select coalesce(sum(private.game_points(s.won, s.attempts, s.hard, s.hard_bonus)), 0)
               from public.scores s where s.user_id = p.id and s.mode = 'daily'),
    'followers', (select count(*) from public.follows f where f.followee = p.id),
    'following', (select count(*) from public.follows f where f.follower = p.id),
    'achievements', (select jsonb_agg(to_jsonb(a) - 'pos' order by a.pos) from private.achievements(p.id) a),
    'items', (select jsonb_agg(jsonb_build_array(i.slot, i.item, i.need) order by i.pos) from private.avatar_items i),
    'stats', private.user_stats(p.id, m, l),
    'recent', (select coalesce(jsonb_agg(jsonb_build_object('date', s.date, 'lang', s.lang, 'hard', s.hard, 'won', s.won,
          'attempts', s.attempts, 'points', private.game_points(s.won, s.attempts, s.hard, s.hard_bonus),
          'answer', case when s.mode <> 'daily' or s.date <> private.today() or exists (select 1 from public.scores v
              where v.user_id = uid and v.mode = 'daily' and v.lang = s.lang and v.date = s.date) then s.answer end)
          order by s.created_at desc, s.id desc), '[]')
      from (select * from public.scores x where x.user_id = p.id and x.mode = m and (l is null or x.lang = l)
            order by x.created_at desc, x.id desc limit 10) s));
end $$;

create function public.save_avatar(avatar jsonb)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  uid  uuid := auth.uid();
  p    public.profiles;
  mine text[];
  res  jsonb;
begin
  select * into p from public.profiles x where x.id = uid;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'err_session');
  end if;
  if p.role = 'guest' then
    return jsonb_build_object('ok', false, 'error', 'msg_guest_only');
  end if;
  if jsonb_typeof(save_avatar.avatar) is distinct from 'object' then
    return jsonb_build_object('ok', false, 'error', 'err_bad_request');
  end if;
  if not public.take_attempt('avatar', uid::text, 30, 60) then
    return jsonb_build_object('ok', false, 'error', 'err_rate_limit');
  end if;
  if not (p.role = 'admin' and p.unlock_all) then
    mine := array(select a.id from private.achievements(uid) a where a.unlocked);
  end if;
  res := private.clean_avatar(save_avatar.avatar, p.season_titles, mine);
  update public.profiles x set avatar = res where x.id = uid;
  return jsonb_build_object('ok', true, 'avatar', res);
end $$;

-- Yönetici tüm avatar parçalarını kendine açar ya da geri kapatır.
create function public.set_unlock_all(enabled boolean)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
begin
  update public.profiles x set unlock_all = coalesce(enabled, false) where x.id = auth.uid() and x.role = 'admin';
  if not found then
    return jsonb_build_object('ok', false, 'error', 'err_bad_request');
  end if;
  return jsonb_build_object('ok', true);
end $$;

grant execute on function public.leaderboard(text, text, text, text), public.get_profile(text, text, text),
  public.save_avatar(jsonb), public.set_unlock_all(boolean) to authenticated;

revoke all on all functions in schema private from public, anon, authenticated;
grant execute on function private.in_challenge(text) to authenticated;
