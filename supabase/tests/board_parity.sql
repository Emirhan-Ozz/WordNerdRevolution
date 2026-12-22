-- tests/board_parity.php ile aynı uydurma veri; çıktı satır satır aynı olmalı. Sonda geri alınır.
begin;
create function pg_temp.pick(seed text, n integer) returns integer language sql as
  $$ select ('x' || substr(md5(seed), 1, 7))::bit(28)::int % n $$;
create function pg_temp.id(u integer) returns uuid language sql as $$ select ('00000000-0000-4000-8000-00000000f00' || u)::uuid $$;
insert into auth.users (id, email, raw_user_meta_data)
  select pg_temp.id(u), 'zzp' || u || '@users.wordnerd.local', jsonb_build_object('username', 'zzp' || u) from generate_series(1, 9) u;
update public.profiles p set season_titles = jsonb_build_array(jsonb_build_object('season', 0, 'board', 'daily', 'rank', u), '{"season":1,"board":"timed1","rank":3}'::jsonb)
  from generate_series(1, 3) u where p.id = pg_temp.id(u);
insert into public.follows (follower, followee)
  select pg_temp.id(u), pg_temp.id((u + k - 1) % 9 + 1) from generate_series(1, 9) u, generate_series(1, 3) k where k <= u % 4;
insert into public.notebook_entries (user_id, word, meaning)
  select pg_temp.id(u), 'kelime' || k, 'x' from generate_series(1, 9) u, generate_series(1, 5) k where k <= u % 6;
insert into public.scores (user_id, lang, mode, hard, won, hard_bonus, attempts, answer, date, created_at)
  select pg_temp.id(1 + pg_temp.pick(s || '-u', 9)), (array['tr', 'en'])[1 + pg_temp.pick(s || '-l', 2)], m, h, w,
    case when m = 'unlimited' and h then case when w then pg_temp.pick(s || '-b', 4) else 0 end end,
    case when w then 1 + pg_temp.pick(s || '-a', 6) else 6 end, 'kalem', private.today() - pg_temp.pick(s || '-d', 40), now() + make_interval(secs => i)
  from generate_series(0, 599) i cross join lateral (select 's' || i as s) a
  cross join lateral (select case when pg_temp.pick(s || '-m', 2) = 1 then 'daily' else 'unlimited' end m, pg_temp.pick(s || '-w', 5) > 0 w, pg_temp.pick(s || '-h', 3) = 0 h) b;
insert into public.timed_runs (user_id, lang, minutes, status, score, solved, guesses, date, created_at)
  select pg_temp.id(1 + pg_temp.pick(s || '-u', 9)), (array['tr', 'en'])[1 + pg_temp.pick(s || '-l', 2)], 1 + pg_temp.pick(s || '-m', 2), 'finished',
    pg_temp.pick(s || '-s', 12), pg_temp.pick(s || '-c', 8), pg_temp.pick(s || '-g', 15), private.today() - pg_temp.pick(s || '-d', 40), now() + make_interval(secs => i)
  from generate_series(0, 119) i cross join lateral (select 't' || i as s) a;
create function pg_temp.rows(b text, l text, f date, t date, o uuid[]) returns text language sql as $$
  select coalesce(string_agg(p.username || ':' || case when b like 'timed%'
      then concat_ws(':', data ->> 'best', data ->> 'best_solved', to_char((data ->> 'avg')::numeric, 'FM990.0'), data ->> 'runs')
      else concat_ws(':', data ->> 'points', data ->> 'wins', data ->> 'played', data ->> 'win_rate',
        coalesce(to_char((data ->> 'avg')::numeric, 'FM990.00'), '-'), data ->> 'streak') end, ' ' order by r.pos), '')
  from private.board_rows(b, nullif(l, ''), f, t, o) r join public.profiles p on p.id = r.user_id $$;
create temp table out (n serial, line text);
insert into out (line) select b || ' ' || count(*) || ' ' || md5(string_agg(l || ' ' || r || ' ' || case when o = 2 then 'takip ' else '' end ||
    pg_temp.rows(b, l, f, t, case when o = 2 then array(select pg_temp.id(u) from generate_series(1, 4) u) end), E'\n' order by li, ri, o))
  from unnest(array['daily', 'unlimited', 'timed1', 'timed2']) with ordinality x(b, bi), unnest(array['', 'tr', 'en']) with ordinality y(l, li),
    (values ('hepsi', null, null, 1), ('bugun', private.today(), null, 2), ('hafta', private.today() - 6, null, 3),
            ('aralik', private.today() - 25, private.today() - 12, 4)) z(r, f, t, ri), generate_series(1, 2) o
  group by b, bi order by bi;
insert into out (line) select 'ornek ' || pg_temp.rows('daily', '', private.today() - 6, null, null);
insert into out (line) select 'profil ' || md5(string_agg('zzp' || u || ' ' ||
    (select string_agg(id || progress || case when unlocked then '+' else '' end, ',' order by pos) from private.achievements(pg_temp.id(u))) || ' ' ||
    (select string_agg(concat_ws('/', j ->> 'played', j ->> 'wins', j ->> 'win_rate',
        (select string_agg(v, '-' order by i) from jsonb_array_elements_text(j -> 'dist') with ordinality q(v, i)), j ->> 'streak', j ->> 'best'), ' ' order by mi, li)
      from unnest(array['daily', 'unlimited']) with ordinality x(m, mi), unnest(array['', 'tr', 'en']) with ordinality y(l, li),
        lateral private.user_stats(pg_temp.id(u), m, nullif(l, '')) j), E'\n' order by u)) from generate_series(1, 9) u;

-- zamanlı puanlama, gerçek RPC üzerinden
create function pg_temp.play() returns text language plpgsql as $$
declare r public.timed_runs; hit int; w text; res jsonb; uid uuid := pg_temp.id(1);
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', uid)::text, true);
  perform public.timed_start('tr', 2);
  for i in 0..24 loop
    delete from private.attempts where key = uid::text;
    update public.timed_runs set clues = '[]', ends_at = now() + interval '1 minute' where user_id = uid and status = 'playing' returning * into r;
    hit := pg_temp.pick('z' || i, 4);
    for k in 1..3 loop
      if k = hit then perform public.timed_guess(r.answer); exit; end if;
      select * into r from public.timed_runs where id = r.id;
      select d.word into w from public.words d where d.lang = 'tr' and d.word <> r.answer
        and not private.apply_guess(d.word, r.answer, r.rows, '[]', false, 'tr') ? 'error' order by d.rank limit 1;
      res := public.timed_guess(w);
      if not (res ->> 'ok')::boolean then raise exception 'tahmin reddedildi: %', res; end if;
    end loop;
  end loop;
  select * into r from public.timed_runs where id = r.id;
  return (select string_agg(case when (d ->> 'won')::boolean then '+' else '-' end || (d ->> 'attempts') || ':' || (d ->> 'points'), ',' order by i)
    from jsonb_array_elements(r.done) with ordinality t(d, i)) || ' ' || concat_ws(' ', r.score, r.streak, r.bonus, r.guesses, r.solved);
end $$;

-- sezon: tarihler S0'ın son gününe kaydırılır; ikinci çalıştırma bir şey yapmamalı
update public.scores set date = date + (private.season_start(0) + 13 - private.today()) where user_id in (select pg_temp.id(u) from generate_series(1, 9) u);
update public.timed_runs set date = date + (private.season_start(0) + 13 - private.today()) where user_id in (select pg_temp.id(u) from generate_series(1, 9) u);
do $$ begin
  if private.settle_seasons(private.season_start(0) + 13) <> 0 then raise exception 'sezon erken kapandı'; end if;
  if private.settle_seasons(private.season_start(1)) <> 1 or private.settle_seasons(private.season_start(1)) <> 0 then raise exception 'sezon kapanışı yanlış'; end if;
  if (select count(*) from public.notifications where type = 'season_award') <> 12
     or (select sum(jsonb_array_length(season_titles)) from public.profiles where username like 'zzp%') <> 18 then raise exception 'ödüller yanlış'; end if;
end $$;
insert into out (line) select 'sezon ' || string_agg(board || ':' || names, ' ' order by array_position(array['daily', 'unlimited', 'timed1', 'timed2'], board))
  from (select a.board, string_agg(p.username, ',' order by a.rank) as names from public.season_awards a join public.profiles p on p.id = a.user_id group by a.board) q;
insert into out (line) select 'zamanli ' || pg_temp.play();
select line from out order by n;
rollback;
