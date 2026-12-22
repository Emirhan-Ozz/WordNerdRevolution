-- WordNerd: oyun çekirdeği (Aşama 3)
--
-- İlkeler
--   * Kurallar private şemasındaki saf fonksiyonlardadır; zamanlı mod ve meydan okuma da bunları kullanacak.
--   * İstemci yalnızca start_game ve submit_guess çağırır. Cevap, oyun bitmeden yanıta girmez.
--   * Kontrol sırası ve hata anahtarları PHP sürümüyle (includes/game.php) aynıdır.

-- ---------------------------------------------------------------- harfler

create function private.today()
returns date
language sql stable
set search_path = ''
as $$ select (now() at time zone 'Europe/Istanbul')::date $$;

-- Postgres'in lower/upper'ı Türkçe I/İ kuralını bilmez.
create function private.lower_word(word text, lang text)
returns text
language sql immutable
set search_path = ''
as $$ select lower(case when lang = 'tr' then translate(btrim(word, E' \t\n\r'), 'Iİ', 'ıi') else btrim(word, E' \t\n\r') end) $$;

create function private.upper_word(word text, lang text)
returns text
language sql immutable
set search_path = ''
as $$ select upper(case when lang = 'tr' then translate(word, 'iı', 'İI') else word end) $$;

-- ---------------------------------------------------------------- kurallar
-- rows / known: [{"word": "kalem", "marks": ["correct", "absent", ...]}]
-- Hata: {"error": "err_...", "params": {...}}; uygunsa null.

create function private.evaluate_guess(guess text, answer text)
returns jsonb
language plpgsql immutable
set search_path = ''
as $$
declare
  g text[] := string_to_array(guess, null);
  a text[] := string_to_array(answer, null);
  marks text[] := array_fill('absent'::text, array[cardinality(a)]);
  used boolean[] := array_fill(false, array[cardinality(a)]);
begin
  for i in 1..cardinality(a) loop
    if g[i] = a[i] then
      marks[i] := 'correct';
      used[i] := true;
    end if;
  end loop;
  for i in 1..cardinality(a) loop
    if marks[i] = 'correct' then continue; end if;
    for j in 1..cardinality(a) loop
      if not used[j] and a[j] = g[i] then
        marks[i] := 'present';
        used[j] := true;
        exit;
      end if;
    end loop;
  end loop;
  return to_jsonb(marks);
end $$;

-- Aynı kelime ya da daha önce hep gri çıkan bir harf kullanılamaz.
create function private.repeat_rule_error(word text, rows jsonb, known jsonb, lang text)
returns jsonb
language plpgsql immutable
set search_path = ''
as $$
declare
  bad text;
begin
  if exists (select 1 from jsonb_array_elements(rows) r where r ->> 'word' = repeat_rule_error.word) then
    return jsonb_build_object('error', 'err_repeat_word', 'params', '{}'::jsonb);
  end if;
  with cells as (
    select substr(r ->> 'word', m.i::int, 1) as ch, m.mark
    from jsonb_array_elements(known || rows) r
    cross join lateral jsonb_array_elements_text(r -> 'marks') with ordinality m(mark, i)
  ), absent as (
    select ch from cells group by ch having bool_and(mark = 'absent')
  )
  select l.ch into bad
  from unnest(string_to_array(repeat_rule_error.word, null)) with ordinality l(ch, i)
  join absent using (ch)
  order by l.i limit 1;
  if bad is not null then
    return jsonb_build_object('error', 'err_absent_letter', 'params',
      jsonb_build_object('l', private.upper_word(bad, lang)));
  end if;
  return null;
end $$;

-- Zor mod: yeşil harf yerinde kalır, bulunan harfler (adedince) kullanılır.
create function private.hard_mode_error(word text, rows jsonb, lang text)
returns jsonb
language plpgsql immutable
set search_path = ''
as $$
declare
  g text[] := string_to_array(word, null);
  r jsonb;
  prev text[];
  marks text[];
  found_letters text[];
  ch text;
begin
  for r in select e from jsonb_array_elements(rows) with ordinality t(e, i) order by i loop
    prev := string_to_array(r ->> 'word', null);
    marks := array(select m from jsonb_array_elements_text(r -> 'marks') with ordinality t(m, i) order by i);
    found_letters := '{}';
    for i in 1..cardinality(marks) loop
      if marks[i] = 'correct' and g[i] is distinct from prev[i] then
        return jsonb_build_object('error', 'err_hard_green', 'params',
          jsonb_build_object('n', i, 'l', private.upper_word(prev[i], lang)));
      end if;
      if marks[i] <> 'absent' then
        found_letters := found_letters || prev[i];
      end if;
    end loop;
    foreach ch in array found_letters loop
      if cardinality(array_positions(g, ch)) < cardinality(array_positions(found_letters, ch)) then
        return jsonb_build_object('error', 'err_hard_yellow', 'params',
          jsonb_build_object('l', private.upper_word(ch, lang)));
      end if;
    end loop;
  end loop;
  return null;
end $$;

create function private.is_banned_word(word text, lang text)
returns boolean
language sql immutable
set search_path = ''
as $$
  select word = any (case lang
    when 'tr' then array['yarak', 'sikik', 'amına', 'amcık', 'götün', 'piçin', 'taşak', 'kıçın', 'kıçım', 'bokun', 'boklu',
      'porno', 'penis', 'sperm', 'semen', 'seksi', 'azgın', 'kahpe', 'zenci', 'gavur', 'nonoş', 'fuhuş',
      'seviş', 'vulva', 'büzük', 'godoş', 'avrat', 'haspa', 'yosma', 'oynaş', 'zenne', 'denyo', 'lavuk', 'angut', 'sakso']
    else array['bitch', 'boobs', 'cocks', 'coons', 'cunts', 'dicks', 'dildo', 'dyked', 'dykes', 'dykey', 'faggy',
      'fagot', 'fucks', 'gooks', 'gooky', 'homos', 'horny', 'kikes', 'kinky', 'nudes', 'nudie', 'penis',
      'porno', 'porns', 'porny', 'pussy', 'raped', 'raper', 'rapes', 'semen', 'sperm', 'shits', 'sluts',
      'spick', 'spics', 'twats', 'whore', 'pimps', 'arses', 'chink', 'squaw', 'honky', 'kraut', 'gypsy',
      'nance', 'massa', 'queer', 'bimbo', 'booby', 'prick', 'pubic', 'hussy', 'wench', 'fatso', 'dicky',
      'fanny', 'randy', 'willy', 'spank', 'ganja', 'narco'] end)
$$;

-- Tahmini uygular. Dönen: hata ya da {"rows": [...], "status": "playing|won|lost"}.
create function private.apply_guess(word text, answer text, rows jsonb, known jsonb, hard boolean, lang text, max_rows integer default 6)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  w   text := private.lower_word(coalesce(word, ''), lang);
  err jsonb;
  res jsonb;
begin
  if char_length(w) <> 5 then
    return jsonb_build_object('error', 'err_length', 'params', jsonb_build_object('n', 5));
  end if;
  err := private.repeat_rule_error(w, rows, known, lang);
  if err is not null then return err; end if;
  if private.is_banned_word(w, lang) then
    return jsonb_build_object('error', 'err_banned_word', 'params', '{}'::jsonb);
  end if;
  if not exists (select 1 from public.words d where d.lang = apply_guess.lang and d.word = w) then
    return jsonb_build_object('error', 'err_not_in_list', 'params', '{}'::jsonb);
  end if;
  if hard then
    err := private.hard_mode_error(w, rows, lang);
    if err is not null then return err; end if;
  end if;
  res := rows || jsonb_build_array(jsonb_build_object('word', w, 'marks', private.evaluate_guess(w, answer)));
  return jsonb_build_object('rows', res, 'status',
    case when w = answer then 'won' when jsonb_array_length(res) >= max_rows then 'lost' else 'playing' end);
end $$;

-- ---------------------------------------------------------------- günün kelimesi ve bonus

-- Günün kelimesini o gün ilk isteyen çağrı seçer; aynı anda gelenler tek satırda buluşur.
-- Son bir yılda çıkan kelimeler tekrar seçilmez.
create function private.daily_word(lang text)
returns text
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  d date := private.today();
  w text;
begin
  select dw.word into w from public.daily_words dw where dw.date = d and dw.lang = daily_word.lang;
  if w is null then
    insert into public.daily_words (date, lang, word)
    select d, a.lang, a.word from public.words a
    where a.lang = daily_word.lang and a.is_answer
      and not exists (select 1 from public.daily_words o
                      where o.lang = a.lang and o.word = a.word and o.date > d - 365)
    order by gen_random_uuid() limit 1
    on conflict do nothing;
    select dw.word into w from public.daily_words dw where dw.date = d and dw.lang = daily_word.lang;
  end if;
  return w;
end $$;

-- Bugün bu dilde zor moddan bonus alınan oyun sayısı (günde en çok 3).
create function private.hard_bonus_used(uid uuid, lang text)
returns integer
language sql stable security definer
set search_path = ''
as $$
  select count(*)::int from public.scores s
  where s.user_id = uid and s.mode = 'unlimited' and s.lang = hard_bonus_used.lang
    and s.date = private.today() and s.hard and s.hard_bonus > 0
$$;

-- Kazanılan zor oyunun bonusu: üst üste kazanılan zor oyunlarla 1, 2, 3 diye artar.
create function private.hard_bonus(uid uuid, lang text)
returns integer
language sql stable security definer
set search_path = ''
as $$
  with g as (
    select s.won, row_number() over (order by s.created_at desc) as n
    from public.scores s
    where s.user_id = uid and s.mode = 'unlimited' and s.lang = hard_bonus.lang
      and s.date = private.today() and s.hard
  )
  select case when private.hard_bonus_used(uid, lang) >= 3 then 0
    else least(coalesce((select min(n) from g where not won), (select count(*) + 1 from g)), 3)::int end
$$;

-- ---------------------------------------------------------------- istemcinin gördüğü durum

create function private.game_state(g public.games, previous text)
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select jsonb_build_object('id', g.id, 'lang', g.lang, 'length', 5, 'mode', g.mode, 'hard', g.hard,
      'date', g.date, 'max', 6, 'rows', g.rows, 'status', g.status, 'previous', previous)
    || case when g.status <> 'playing' then jsonb_build_object('answer', g.answer) else '{}' end
    || case when g.mode = 'unlimited' and private.hard_bonus_used(g.user_id, g.lang) >= 3
         then jsonb_build_object('hard_capped', true) else '{}' end
$$;

-- Dünün kelimesi ya da bu dilde bundan önce biten sınırsız oyunun cevabı.
create function private.previous_word(g public.games)
returns text
language sql stable security definer
set search_path = ''
as $$
  select case when g.mode = 'daily'
    then (select d.word from public.daily_words d where d.lang = g.lang and d.date = g.date - 1)
    else nullif(coalesce(
      (select o.answer from public.games o
       where o.user_id = g.user_id and o.lang = g.lang and o.mode = 'unlimited' and o.status <> 'playing' and o.id <> g.id
       order by o.finished_at desc limit 1),
      (select s.answer from public.scores s
       where s.user_id = g.user_id and s.lang = g.lang and s.mode = 'unlimited' and s.created_at < g.started_at
       order by s.created_at desc limit 1)), g.answer) end
$$;

-- ---------------------------------------------------------------- RPC

-- Açık oyunu döner, yoksa yenisini açar. Bugün biten sınırsız oyun, new_game istenene kadar gösterilir.
create function public.start_game(lang text, mode text, hard boolean default false, new_game boolean default false)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  g   public.games;
begin
  if uid is null or not exists (select 1 from public.profiles p where p.id = uid) then
    return jsonb_build_object('ok', false, 'error', 'err_session');
  end if;
  if start_game.lang is null or start_game.lang not in ('tr', 'en')
     or start_game.mode is null or start_game.mode not in ('daily', 'unlimited') then
    return jsonb_build_object('ok', false, 'error', 'err_bad_request');
  end if;
  if not public.take_attempt('start', uid::text, 60, 60) then
    return jsonb_build_object('ok', false, 'error', 'err_rate_limit');
  end if;

  if start_game.mode = 'daily' then
    insert into public.games (user_id, lang, mode, hard, answer, date)
    values (uid, start_game.lang, 'daily', coalesce(start_game.hard, false), private.daily_word(start_game.lang), private.today())
    on conflict do nothing;
    select * into g from public.games x
    where x.user_id = uid and x.lang = start_game.lang and x.mode = 'daily' and x.date = private.today() for update;
  else
    select * into g from public.games x
    where x.user_id = uid and x.lang = start_game.lang and x.mode = 'unlimited'
      and (x.status = 'playing' or (not coalesce(new_game, false)
           and (x.finished_at at time zone 'Europe/Istanbul')::date = private.today()))
    order by x.status = 'playing' desc, x.finished_at desc limit 1 for update;
    if not found then
      insert into public.games (user_id, lang, mode, hard, answer, date)
      select uid, start_game.lang, 'unlimited', coalesce(start_game.hard, false), w.word, private.today()
      from public.words w where w.lang = start_game.lang and w.is_answer
      order by gen_random_uuid() limit 1
      on conflict do nothing;
      select * into g from public.games x
      where x.user_id = uid and x.lang = start_game.lang and x.mode = 'unlimited' and x.status = 'playing' for update;
    end if;
  end if;

  -- Zor mod yalnızca ilk tahminden önce değişir.
  if g.status = 'playing' and g.rows = '[]' and g.hard is distinct from coalesce(start_game.hard, false) then
    update public.games x set hard = coalesce(start_game.hard, false) where x.id = g.id returning * into g;
  end if;
  return jsonb_build_object('ok', true, 'state', private.game_state(g,
    case when g.mode = 'daily' or g.status = 'playing' then private.previous_word(g) end));
end $$;

create function public.submit_guess(game_id uuid, word text)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  g   public.games;
  res jsonb;
begin
  select * into g from public.games x where x.id = submit_guess.game_id and x.user_id = uid for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'err_no_game');
  end if;
  if g.mode = 'daily' and g.date <> private.today() then
    return jsonb_build_object('ok', false, 'error', 'err_new_day');
  end if;
  if g.status <> 'playing' then
    return jsonb_build_object('ok', false, 'error', 'err_finished', 'params', '{}'::jsonb);
  end if;
  if not public.take_attempt('guess', uid::text, 90, 60) then
    return jsonb_build_object('ok', false, 'error', 'err_rate_limit');
  end if;

  res := private.apply_guess(submit_guess.word, g.answer, g.rows, '[]', g.hard, g.lang);
  if res ? 'error' then
    return jsonb_build_object('ok', false) || res;
  end if;

  update public.games x
    set rows = res -> 'rows', status = res ->> 'status',
        finished_at = case when res ->> 'status' <> 'playing' then now() end
    where x.id = g.id returning * into g;

  -- Misafirin skoru kaydedilmez.
  if g.status <> 'playing' and exists (select 1 from public.profiles p where p.id = uid and p.role <> 'guest') then
    insert into public.scores (user_id, lang, mode, hard, hard_bonus, won, attempts, words, answer, date)
    values (uid, g.lang, g.mode, g.hard,
      case when g.mode = 'unlimited' and g.hard then
        case when g.status = 'won' then private.hard_bonus(uid, g.lang) else 0 end end,
      g.status = 'won', jsonb_array_length(g.rows),
      (select jsonb_agg(r -> 'word' order by i) from jsonb_array_elements(g.rows) with ordinality t(r, i)),
      g.answer, g.date);
  end if;
  return jsonb_build_object('ok', true, 'state', private.game_state(g, private.previous_word(g)));
end $$;

grant execute on function public.start_game(text, text, boolean, boolean), public.submit_guess(uuid, text)
  to authenticated;

-- ---------------------------------------------------------------- misafir temizliği

-- 7 gündür kullanılmayan misafirleri oyunlarıyla birlikte siler. Üyelere dokunmaz.
create function private.delete_idle_guests()
returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  n integer;
begin
  delete from auth.users u
  using public.profiles p
  where p.id = u.id and p.role = 'guest' and p.username ~ '^Guest[0-9]{4}$'
    and greatest(u.created_at, u.last_sign_in_at,
          (select max(s.updated_at) from auth.sessions s where s.user_id = u.id),
          (select max(greatest(g.started_at, g.finished_at)) from public.games g where g.user_id = u.id))
        < now() - interval '7 days';
  get diagnostics n = row_count;
  return n;
end $$;

create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('wn_guest_cleanup', '30 1 * * *', 'select private.delete_idle_guests()');

revoke all on all functions in schema private from public, anon, authenticated;
grant execute on function private.in_challenge(text) to authenticated;
