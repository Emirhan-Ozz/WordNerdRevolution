-- Meydan okuma sıralaması ve sezon ödülleri: hiç turu tamamlanmamış seriler ile misafirden başka rakibi olmayan seriler
-- sayılmaz. Yoksa rakip hemen çekilerek ya da misafir hesaplarla galibiyet biriktirilebilir.
-- challenge_sync değişmez: seri sayfasında sonuç eskisi gibi görünür.
create or replace function private.challenge_board_rows(only_lang text, from_day date, to_day date, users uuid[])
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
    where c.status = 'finished' and jsonb_array_length(c.rounds) > 0
      and exists (select 1 from public.challenge_players o join public.profiles ou on ou.id = o.user_id
                  where o.challenge_id = c.id and o.user_id <> p.user_id and o.joined_at is not null and ou.role <> 'guest')
      and (only_lang is null or c.lang = only_lang)
      and (from_day is null or (c.finished_at at time zone 'Europe/Istanbul')::date >= from_day)
      and (to_day is null or (c.finished_at at time zone 'Europe/Istanbul')::date <= to_day)
      and (users is null or p.user_id = any (users))
    group by p.user_id
  )
  select row_number() over (order by won desc, win_rate desc, round_wins desc, lost, first_at, joined), u,
    jsonb_build_object('won', won, 'draw', draw, 'lost', lost, 'played', played, 'win_rate', win_rate, 'round_wins', round_wins)
  from t
$$;
