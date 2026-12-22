-- Süre dolduktan sonra gelen tahminde en iyi skor biten koşuyu da saymalı.
create or replace function public.timed_guess(word text)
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
    r := private.timed_close(r.id); -- ayrı ifade: timed_view en iyi skoru kapanmış koşuyla okusun
    return jsonb_build_object('ok', true, 'state', private.timed_view(r));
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
