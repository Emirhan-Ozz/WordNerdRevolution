-- WordNerd: zamanlı mod (Aşama 4)
--
-- Süre, puan ve cevap sunucudadır. Hazır tahminler oyun sırasında hesaplanmasın diye önceden üretilir:
-- her tahmin, sık kullanılan 1.200 kelime içinde en fazla 3 olası cevap bırakır.

create table private.timed_clues (
  lang   text not null,
  answer text not null,
  clue   text not null,
  help   smallint not null, -- yeşil 2, sarı 1
  primary key (lang, answer, clue)
);

-- 4 yeşilli ipucu cevabı neredeyse verdiği için alınmaz; en az 2 ortak harf aranır.
create function private.build_timed_clues(target text)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  n integer;
begin
  delete from private.timed_clues t where t.lang = target;
  with w as materialized (
    select d.word, string_to_array(d.word, null) as l,
      (select count(distinct x) = 5 from unnest(string_to_array(d.word, null)) x) as plain
    from public.words d where d.lang = target and d.is_answer and d.rank <= 1200
  ), pairs as materialized (
    select c.word as clue, a.word as answer, c.l as cl, a.l as al,
      case when c.plain then -- harfleri farklı tahminde hızlı yol, sonucu evaluate_guess ile aynıdır
        case when c.l[1] = a.l[1] then 'c' when strpos(a.word, c.l[1]) > 0 then 'p' else 'a' end ||
        case when c.l[2] = a.l[2] then 'c' when strpos(a.word, c.l[2]) > 0 then 'p' else 'a' end ||
        case when c.l[3] = a.l[3] then 'c' when strpos(a.word, c.l[3]) > 0 then 'p' else 'a' end ||
        case when c.l[4] = a.l[4] then 'c' when strpos(a.word, c.l[4]) > 0 then 'p' else 'a' end ||
        case when c.l[5] = a.l[5] then 'c' when strpos(a.word, c.l[5]) > 0 then 'p' else 'a' end
      else translate(replace(replace(replace(private.evaluate_guess(c.word, a.word)::text,
        'correct', 'c'), 'present', 'p'), 'absent', 'a'), '[]", ', '') end as code
    from w c cross join w a
  ), counted as (
    select p.*, count(*) over (partition by p.clue, p.code) as candidates from pairs p
  ), good as (
    select c.answer, c.clue,
      2 * (5 - char_length(replace(c.code, 'c', ''))) + (5 - char_length(replace(c.code, 'p', ''))) as help
    from counted c
    where c.candidates <= 3 and c.clue <> c.answer
      and 5 - char_length(replace(c.code, 'c', '')) < 4
      and (select count(distinct x) from unnest(c.cl) x where x = any (c.al)) >= 2
  ), ranked as (
    select g.*, row_number() over (partition by g.answer order by g.help desc, md5(g.clue || g.answer)) as n from good g
  )
  insert into private.timed_clues (lang, answer, clue, help)
  select target, r.answer, r.clue, r.help from ranked r where r.n <= 40;
  get diagnostics n = row_count;
  return n;
end $$;

-- ---------------------------------------------------------------- koşu

-- Sıradaki kelimeyi ve hazır tahminini yazar; aynı koşuda kelime tekrarlanmaz.
create function private.timed_next_word(run_id text)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  r public.timed_runs;
  w text;
  c text;
begin
  select * into r from public.timed_runs t where t.id = run_id;
  select d.word into w from public.words d
  where d.lang = r.lang and d.is_answer and d.rank <= 1200
    and not exists (select 1 from jsonb_array_elements(r.done) x where x ->> 'answer' = d.word)
  order by gen_random_uuid() limit 1;
  select b.clue into c from (
    select t.clue from private.timed_clues t where t.lang = r.lang and t.answer = w
    order by t.help desc, gen_random_uuid() limit 10
  ) b order by gen_random_uuid() limit 1;
  update public.timed_runs t set answer = w, rows = '[]',
    clues = jsonb_build_array(jsonb_build_object('word', c, 'marks', private.evaluate_guess(c, w)))
  where t.id = run_id;
end $$;

create function private.timed_best(uid uuid)
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select jsonb_build_object(
    '1', coalesce(max(t.score) filter (where t.minutes = 1), 0),
    '2', coalesce(max(t.score) filter (where t.minutes = 2), 0))
  from public.timed_runs t
  where t.user_id = uid and t.status = 'finished'
    and exists (select 1 from public.profiles p where p.id = uid and p.role <> 'guest')
$$;

create function private.timed_view(r public.timed_runs, completed jsonb default null)
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select jsonb_build_object('lang', r.lang, 'minutes', r.minutes,
      'remaining', greatest(0, round(extract(epoch from r.ends_at - now()) * 1000)),
      'length', 5, 'tries', 3, 'clues', r.clues, 'rows', r.rows, 'score', r.score, 'solved', r.solved,
      'streak', r.streak, 'next', least(r.streak + 1, 5), 'words', r.words, 'status', r.status, 'completed', completed)
    || case when r.status = 'finished' then jsonb_build_object('done', r.done, 'bonus', r.bonus,
         'unfinished', case when r.rows <> '[]' then r.answer end,
         'best', (select (private.timed_best(r.user_id) ->> r.minutes::text)::int
                  from public.profiles p where p.id = r.user_id and p.role <> 'guest'))
       else '{}' end
$$;

create function private.timed_close(run_id text)
returns public.timed_runs
language sql security definer
set search_path = ''
as $$
  update public.timed_runs t set status = 'finished', date = private.today(), created_at = now()
  where t.id = run_id and t.status = 'playing' returning t.*
$$;

-- ---------------------------------------------------------------- RPC

create function public.timed_start(lang text, minutes integer)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  r   public.timed_runs;
begin
  if uid is null or not exists (select 1 from public.profiles p where p.id = uid) then
    return jsonb_build_object('ok', false, 'error', 'err_session');
  end if;
  if timed_start.lang is null or timed_start.lang not in ('tr', 'en')
     or timed_start.minutes is null or timed_start.minutes not in (1, 2) then
    return jsonb_build_object('ok', false, 'error', 'err_bad_request');
  end if;
  if not public.take_attempt('timed_start', uid::text, 20, 60) then
    return jsonb_build_object('ok', false, 'error', 'err_rate_limit');
  end if;

  select * into r from public.timed_runs t where t.user_id = uid and t.status = 'playing' for update;
  if found and now() > r.ends_at then
    perform private.timed_close(r.id); -- süresi dolmuş koşu kaybolmasın
    r := null;
  end if;
  if r.id is not null then -- yarıda bırakılan koşu sayılmaz, baştan başlar
    update public.timed_runs t set lang = timed_start.lang, minutes = timed_start.minutes, done = '[]', score = 0,
      solved = 0, words = 0, guesses = 0, streak = 0, bonus = 0, started_at = now(),
      ends_at = now() + make_interval(mins => timed_start.minutes), date = private.today()
    where t.id = r.id;
  else
    insert into public.timed_runs (user_id, lang, minutes, answer, ends_at)
    values (uid, timed_start.lang, timed_start.minutes, '', now() + make_interval(mins => timed_start.minutes))
    returning * into r;
  end if;
  perform private.timed_next_word(r.id);
  select * into r from public.timed_runs t where t.id = r.id;
  return jsonb_build_object('ok', true, 'state', private.timed_view(r));
end $$;

-- Süren koşu (sayfa yenilenince) ve en iyi skorlar.
create function public.timed_state()
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  r   public.timed_runs;
begin
  select * into r from public.timed_runs t where t.user_id = uid and t.status = 'playing' for update;
  if found and now() > r.ends_at + interval '2 seconds' then
    r := private.timed_close(r.id);
  end if;
  return jsonb_build_object('ok', true, 'state', case when r.status = 'playing' then private.timed_view(r) end,
    'best', private.timed_best(uid));
end $$;

create function public.timed_guess(word text)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  uid       uuid := auth.uid();
  r         public.timed_runs;
  res       jsonb;
  won       boolean;
  tries     integer;
  points    integer := 0;
  extra     integer := 0;
  completed jsonb;
begin
  select * into r from public.timed_runs t where t.user_id = uid and t.status = 'playing' for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'err_no_game');
  end if;
  if now() > r.ends_at + interval '2 seconds' then
    return jsonb_build_object('ok', true, 'state', private.timed_view(private.timed_close(r.id)));
  end if;
  if not public.take_attempt('guess', uid::text, 90, 60) then
    return jsonb_build_object('ok', false, 'error', 'err_rate_limit');
  end if;

  res := private.apply_guess(timed_guess.word, r.answer, r.rows, r.clues, false, r.lang);
  if res ? 'error' then
    return jsonb_build_object('ok', false) || res;
  end if;
  won := res ->> 'status' = 'won';
  tries := jsonb_array_length(res -> 'rows');
  update public.timed_runs t set guesses = t.guesses + 1, rows = res -> 'rows' where t.id = r.id;

  if won or tries >= 3 then
    if won then
      points := least(r.streak + 1, 5) + (3 - tries);
      extra := case when tries = 1 then 10 else 0 end;
    end if;
    completed := jsonb_build_object('answer', r.answer, 'won', won, 'clues', r.clues, 'rows', res -> 'rows',
      'points', points, 'bonus', extra);
    update public.timed_runs t set
      score = t.score + points, bonus = t.bonus + extra, ends_at = t.ends_at + make_interval(secs => extra),
      streak = case when won then t.streak + 1 else 0 end, solved = t.solved + won::int, words = t.words + 1,
      done = t.done || jsonb_build_array(jsonb_build_object('answer', r.answer, 'won', won, 'attempts', tries, 'points', points))
    where t.id = r.id;
    perform private.timed_next_word(r.id);
  end if;

  select * into r from public.timed_runs t where t.id = r.id;
  if now() > r.ends_at then
    r := private.timed_close(r.id);
  end if;
  return jsonb_build_object('ok', true, 'state', private.timed_view(r, completed));
end $$;

-- İstemcinin saati biraz ileri olabilir: son 1 saniyede bitirmeye izin verilir.
create function public.timed_finish()
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  r   public.timed_runs;
begin
  select * into r from public.timed_runs t where t.user_id = uid
  order by t.status = 'playing' desc, t.created_at desc limit 1 for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'err_no_game');
  end if;
  if r.status = 'playing' then
    if now() <= r.ends_at - interval '1 second' then
      return jsonb_build_object('ok', false, 'error', 'err_timed_running');
    end if;
    r := private.timed_close(r.id);
  end if;
  return jsonb_build_object('ok', true, 'state', private.timed_view(r));
end $$;

grant execute on function public.timed_start(text, integer), public.timed_state(), public.timed_guess(text), public.timed_finish()
  to authenticated;

revoke all on private.timed_clues from public, anon, authenticated;
revoke all on all functions in schema private from public, anon, authenticated;
grant execute on function private.in_challenge(text) to authenticated;

select private.build_timed_clues('tr');
select private.build_timed_clues('en');
