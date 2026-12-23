-- Aktarılan verinin yeni kurallarla sonucu. scripts/compare_old.php ile aynı satırları üretir; sonunda geri alınır, veri değiştirmez.
begin;
create function pg_temp.nm(u uuid) returns text language sql as $$ select username from public.profiles where id = u $$;
create temp table l (label text, pos serial, line text);
insert into l (label, line)
select b, concat(g, ' ', pg_temp.nm(r.user_id), ':', case
    when b = 'challenge' then concat_ws(':', d ->> 'won', d ->> 'draw', d ->> 'lost', d ->> 'played', d ->> 'win_rate', d ->> 'round_wins')
    when b like 'timed%' then concat_ws(':', d ->> 'best', d ->> 'best_solved', to_char((d ->> 'avg')::numeric, 'FM990.0'), d ->> 'runs')
    else concat_ws(':', d ->> 'points', d ->> 'wins', d ->> 'played', d ->> 'win_rate', coalesce(to_char((d ->> 'avg')::numeric, 'FM990.00'), '-'), d ->> 'streak') end)
from unnest(array['daily', 'unlimited', 'timed1', 'timed2', 'challenge']) with ordinality x(b, bi), unnest(array['', 'tr', 'en']) with ordinality y(g, gi),
  lateral (select q.pos, q.user_id, q.data as d from private.board_rows(b, nullif(g, ''), null, null) q) r
order by bi, gi, r.pos;
insert into l (label, line)
select 'profil', p.username || ' ' ||
  (select string_agg(id || progress || case when unlocked then '+' else '' end, ',' order by pos) from private.achievements(p.id)) || ' ' ||
  (select string_agg(concat_ws('/', j ->> 'played', j ->> 'wins', j ->> 'win_rate',
      (select string_agg(v, '-' order by i) from jsonb_array_elements_text(j -> 'dist') with ordinality q(v, i)), j ->> 'streak', j ->> 'best'), ' ' order by mi)
    from unnest(array['daily', 'unlimited']) with ordinality x(m, mi), lateral private.user_stats(p.id, m) j)
from public.profiles p where exists (select 1 from public.scores s where s.user_id = p.id) order by p.username collate "C";
insert into l (label, line)
select 'seri', c.id || ' ' || (select coalesce(string_agg(coalesce(pg_temp.nm(x::uuid), '-'), ',' order by o), '') from jsonb_array_elements_text(c.rounds) with ordinality t(x, o))
  || '|' || string_agg(p.wins::text, ' - ' order by p.joined_at) || '|' || case when c.status = 'finished' then 'bitti' else 'acik' end
  || '|' || coalesce(pg_temp.nm(c.winner), '-') || '|' || string_agg(pg_temp.nm(p.user_id) || ' ' || (private.challenge_status(c, p.user_id) ->> 0), '|' order by p.joined_at)
from public.challenges c join public.challenge_players p on p.challenge_id = c.id and p.joined_at is not null group by c.id order by c.id collate "C";
insert into l (label, line)
select 'kisi', p.username || ' ' || concat_ws('/', a, b, u, f) from public.profiles p,
  lateral (select (select count(*) from public.notebook_entries n where n.user_id = p.id) a, (select count(*) from public.notifications n where n.user_id = p.id) b,
    (select count(*) from public.notifications n where n.user_id = p.id and not n.read) u, (select count(*) from public.follows n where n.follower = p.id) f) q
where a + b + f > 0 order by p.username collate "C";
select x || ' ' || count(l.line) || ' ' || md5(coalesce(string_agg(l.line, E'\n' order by l.pos), '')) as satir
from unnest(array['daily', 'unlimited', 'timed1', 'timed2', 'challenge', 'profil', 'seri', 'kisi']) with ordinality t(x, i) left join l on l.label = x group by x, i order by i;
rollback;
