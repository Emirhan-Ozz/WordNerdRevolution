-- tests/challenge_parity.php ile aynı uydurma veri; çıktı satır satır aynı olmalı. Sonda geri alınır.
-- 20261224130100_challenge_board.sql'den sonra 3. ve 4. satırlar (liderlik) PHP'den bilerek farklıdır: turu tamamlanmamış
-- seriler sayılmaz. 6. satır (sezon) da farklı çıkabilir. Kalan satırlar aynı olmalı.
begin;
create function pg_temp.pick(seed text, n integer) returns integer language sql as
  $$ select ('x' || substr(md5(seed), 1, 7))::bit(28)::int % n $$;
create function pg_temp.id(u integer) returns uuid language sql as $$ select ('00000000-0000-4000-8000-00000000f10' || u)::uuid $$;
insert into auth.users (id, email, raw_user_meta_data)
  select pg_temp.id(u), 'zzq' || u || '@users.wordnerd.local', jsonb_build_object('username', 'zzq' || u) from generate_series(1, 9) u;
create temp table g as
  select i, 'c' || i as s, lpad(to_hex(i), 12, '0') as cid, (array['bo1', 'bo3', 'bo5', 'endless'])[1 + pg_temp.pick('c' || i || '-f', 4)] as format,
    2 + pg_temp.pick('c' || i || '-s', 2) as size, private.today() - pg_temp.pick('c' || i || '-d', 40) as day from generate_series(0, 299) i;
alter table g add n integer, add rounds integer;
update g set n = size - (pg_temp.pick(s || '-n', 8) = 0)::int, rounds = coalesce(nullif(private.challenge_length(format), 0), 6);
create temp table pl as
  select g.*, k, pg_temp.id(1 + (pg_temp.pick(s || '-u', 9) + k * (1 + pg_temp.pick(s || '-t', 3))) % 9) as uid from g, generate_series(0, 2) k where k < n;
insert into public.challenges (id, creator, lang, format, size, created_at, ended_by)
  select cid, uid, (array['tr', 'en'])[1 + pg_temp.pick(s || '-l', 2)], format, size, now() + make_interval(secs => i),
    case when format = 'endless' and pg_temp.pick(s || '-e', 3) = 0 then uid end from pl where k = 0;
insert into public.challenge_players (challenge_id, user_id, joined_at, forfeited_at)
  select cid, uid, now() + make_interval(secs => k), case when n = size and pg_temp.pick(s || '-' || k || '-g', 6) = 0 then now() end from pl;
insert into public.challenge_rounds (challenge_id, round, answer) select cid, r, 'kalem' from g, generate_series(0, 5) r;
insert into public.challenge_boards (challenge_id, round, user_id, status, attempts)
  select cid, r, uid, case when w then 'won' else 'lost' end, case when w then 2 + pg_temp.pick(q || '-a', 3) else 6 end
  from pl, generate_series(0, 5) r cross join lateral (select s || '-' || k || '-' || r as q) a cross join lateral (select pg_temp.pick(q || '-w', 5) > 0 as w) b
  where n = size and r < pg_temp.pick(s || '-' || k || '-r', rounds + 1);
select count(private.challenge_sync(cid)) from g;
update public.challenges c set finished_at = (g.day + time '12:00') at time zone 'Europe/Istanbul' from g where g.cid = c.id and c.status = 'finished';

create function pg_temp.nm(u uuid) returns text language sql as $$ select username from public.profiles where id = u $$;
create temp table lines as
  select g.i, c.status, c.winner, (select coalesce(string_agg(coalesce(pg_temp.nm(x::uuid), '-'), ',' order by o), '') from jsonb_array_elements_text(c.rounds) with ordinality t(x, o))
    || '|' || (select string_agg(p.wins::text, ' - ' order by p.joined_at) from public.challenge_players p where p.challenge_id = c.id)
    || '|' || case when c.status = 'finished' then 'bitti' else 'acik' end || '|' || coalesce(pg_temp.nm(c.winner), '-') || '|'
    || (select string_agg(coalesce(private.challenge_next(c, p.user_id)::text, '-') || ' ' || (st ->> 0) || ' '
          || case when st -> 1 ? 'm' then (st -> 1 ->> 'n') || '/' || (st -> 1 ->> 'm') else coalesce(st -> 1 ->> 'u', st -> 1 ->> 'r', '') end, '|' order by p.joined_at)
        from public.challenge_players p cross join lateral (select private.challenge_status(c, p.user_id) as st) x where p.challenge_id = c.id) as line
  from g join public.challenges c on c.id = g.cid;
create function pg_temp.rows(l text, f date, t date, o uuid[]) returns text language sql as $$
  select coalesce(string_agg(concat_ws(':', pg_temp.nm(r.user_id), data ->> 'won', data ->> 'draw', data ->> 'lost', data ->> 'played', data ->> 'win_rate', data ->> 'round_wins'), ' ' order by r.pos), '')
  from private.board_rows('challenge', nullif(l, ''), f, t, o) r $$;
create temp table boards as
  select li, ri, o, l || ' ' || r || ' ' || case when o = 2 then 'takip ' else '' end || pg_temp.rows(l, f, t, case when o = 2 then array(select pg_temp.id(u) from generate_series(1, 4) u) end) as line
  from unnest(array['', 'tr', 'en']) with ordinality y(l, li), (values ('hepsi', null, null, 1), ('hafta', private.today() - 6, null, 2),
    ('aralik', private.today() - 25, private.today() - 12, 3)) z(r, f, t, ri), generate_series(1, 2) o;
select 1 as n, 'seri ' || md5(string_agg(line, E'\n' order by i)) || ' ' || count(winner) || ' ' || count(*) filter (where status = 'finished' and winner is null) || ' ' || count(*) filter (where status <> 'finished') as line from lines
union all select 2, 'ornek ' || line from lines where i = 7
union all select 3, 'liderlik ' || count(*) || ' ' || md5(string_agg(line, E'\n' order by li, ri, o)) from boards
union all select 4, line from boards where li = 1 and ri = 1 and o = 1
union all select 5, string_agg('zzq' || u || ' ' || concat_ws('/', s ->> 'played', s ->> 'won', s ->> 'draw', s ->> 'lost', s ->> 'active', s ->> 'rounds', s ->> 'round_wins', s ->> 'my_rounds'), ' ' order by u)
  from generate_series(1, 9) u, private.challenge_stats(pg_temp.id(u)) s
union all select 6, 'sezon ' || string_agg(pg_temp.nm(user_id), ',' order by pos) from private.board_rows('challenge', null, private.today() - 13, private.today()) where pos <= 3 and (data ->> 'won')::int > 0
order by n;
rollback;
