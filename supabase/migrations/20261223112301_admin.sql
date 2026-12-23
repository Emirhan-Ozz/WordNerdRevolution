-- WordNerd: sözlük önbelleği, yönetim paneli ve yedek (Aşama 7)
--
-- İlkeler
--   * Her admin_* fonksiyonu yetkiyi kendisi denetler (private.admin_error).
--   * definitions istemciye kapalıdır: yeni eklenen satır, o gün oynanan kelimeyi ele verir.
--     Anlamı yalnızca define Edge Function'ı verir.
--   * Kelime satırı silinmez; listeden çıkan kelime geçerli tahmin olarak kalır (PHP'deki gibi).
--   * Yedekte şifre, kurtarma kodu ve deneme kayıtları yoktur.

drop policy "herkes okur" on public.definitions;
revoke all on public.definitions from anon, authenticated;
alter table public.definitions add column reviewed boolean not null default false; -- anlamı bulunamayan kelimeye yönetici baktı

create function private.admin_error()
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select case
    when auth.uid() is null then jsonb_build_object('ok', false, 'error', 'err_session')
    when not exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
      then jsonb_build_object('ok', false, 'error', 'err_forbidden')
  end
$$;

-- ---------------------------------------------------------------- kelimeler

create function public.admin_words(lang text, q text default '')
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  needle text := private.lower_word(coalesce(q, ''), admin_words.lang);
begin
  if private.admin_error() is not null then return private.admin_error(); end if;
  return (
    with found as (
      select w.word, w.rank from public.words w
      where w.lang = admin_words.lang and w.is_answer and (needle = '' or strpos(w.word, needle) > 0)
    )
    select jsonb_build_object('ok', true,
      'answers', (select count(*) from public.words w where w.lang = admin_words.lang and w.is_answer),
      'valid', (select count(*) from public.words w where w.lang = admin_words.lang),
      'found', (select count(*) from found),
      'items', coalesce((select jsonb_agg(f.word order by f.rank) from (select * from found order by rank limit 400) f), '[]')));
end $$;

-- old_word verilirse o kelimenin yerine geçer. Yeni kelime listenin sonuna eklenir:
-- ilk 1.200 sıra, hazır tahminleri önceden hesaplanmış zamanlı mod kelimeleridir.
create function public.admin_word_save(lang text, word text, old_word text default null)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  l text := admin_word_save.lang;
  w text;
  o text;
begin
  if private.admin_error() is not null then return private.admin_error(); end if;
  if l is null or l not in ('tr', 'en') then
    return jsonb_build_object('ok', false, 'error', 'err_bad_request');
  end if;
  w := private.lower_word(coalesce(admin_word_save.word, ''), l);
  o := private.lower_word(admin_word_save.old_word, l);
  perform pg_advisory_xact_lock(hashtext('wn_words_' || l));
  if o is not null and not exists (select 1 from public.words x where x.lang = l and x.word = o and x.is_answer) then
    return jsonb_build_object('ok', false, 'error', 'err_not_found');
  end if;
  if w !~ (case l when 'tr' then '^[abcçdefgğhıijklmnoöprsştuüvyz]{5}$' else '^[a-z]{5}$' end) then
    return jsonb_build_object('ok', false, 'error', 'err_word_format');
  end if;
  if private.is_banned_word(w, l) then
    return jsonb_build_object('ok', false, 'error', 'err_banned_word');
  end if;
  if exists (select 1 from public.words x where x.lang = l and x.word = w and x.is_answer) then
    return jsonb_build_object('ok', false, 'error', 'err_word_exists');
  end if;
  insert into public.words as x (lang, word, is_answer, rank)
  values (l, w, true, (select coalesce(max(m.rank), 0) + 1 from public.words m where m.lang = l))
  on conflict on constraint words_pkey do update set is_answer = true, rank = excluded.rank;
  if o is not null then
    update public.words x set is_answer = false, rank = null where x.lang = l and x.word = o;
  end if;
  return jsonb_build_object('ok', true);
end $$;

create function public.admin_word_remove(lang text, word text)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  l text := admin_word_remove.lang;
begin
  if private.admin_error() is not null then return private.admin_error(); end if;
  perform pg_advisory_xact_lock(hashtext('wn_words_' || l));
  if not exists (select 1 from public.words x where x.lang = l and x.word = admin_word_remove.word and x.is_answer) then
    return jsonb_build_object('ok', false, 'error', 'err_not_found');
  end if;
  if (select count(*) from public.words x where x.lang = l and x.is_answer) <= 1 then
    return jsonb_build_object('ok', false, 'error', 'err_last_word');
  end if;
  update public.words x set is_answer = false, rank = null where x.lang = l and x.word = admin_word_remove.word;
  update public.definitions d set reviewed = true where d.lang = l and d.word = admin_word_remove.word;
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------- sözlük kontrolü

create function public.admin_dictionary()
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if private.admin_error() is not null then return private.admin_error(); end if;
  return jsonb_build_object('ok', true, 'items', coalesce((
    select jsonb_agg(jsonb_build_object('lang', d.lang, 'word', d.word, 'at', d.fetched_at) order by d.fetched_at, d.word)
    from public.definitions d where not d.reviewed and not coalesce((d.data ->> 'found')::boolean, false)), '[]'));
end $$;

create function public.admin_dictionary_review(lang text, word text, keep boolean)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  r jsonb;
begin
  if private.admin_error() is not null then return private.admin_error(); end if;
  if not exists (select 1 from public.definitions d
                 where d.lang = admin_dictionary_review.lang and d.word = admin_dictionary_review.word) then
    return jsonb_build_object('ok', false, 'error', 'err_not_found');
  end if;
  if keep is not true then
    r := public.admin_word_remove(admin_dictionary_review.lang, admin_dictionary_review.word);
    if r ->> 'error' = 'err_last_word' then return r; end if; -- err_not_found: kelime listeden zaten çıkmış
  end if;
  update public.definitions d set reviewed = true
  where d.lang = admin_dictionary_review.lang and d.word = admin_dictionary_review.word;
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------- kullanıcılar ve skorlar

create function public.admin_users()
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if private.admin_error() is not null then return private.admin_error(); end if;
  return jsonb_build_object('ok', true, 'items', (
    select jsonb_agg(jsonb_build_object('username', p.username, 'role', p.role, 'at', p.created_at,
      'played', (select count(*) from public.scores s where s.user_id = p.id),
      'fixed', p.role = 'admin' or p.is_demo) order by p.created_at, p.username)
    from public.profiles p));
end $$;

create function public.admin_user_delete(username text)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  t public.profiles;
begin
  if private.admin_error() is not null then return private.admin_error(); end if;
  select * into t from public.profiles p where lower(p.username) = lower(admin_user_delete.username);
  if not found then return jsonb_build_object('ok', false, 'error', 'err_not_found'); end if;
  if t.id = auth.uid() then return jsonb_build_object('ok', false, 'error', 'err_self_delete'); end if;
  if t.role = 'admin' then return jsonb_build_object('ok', false, 'error', 'err_admin_fixed'); end if;
  if t.is_demo then return jsonb_build_object('ok', false, 'error', 'err_demo_fixed'); end if;
  delete from auth.users u where u.id = t.id; -- profil ve bağlı veriler cascade ile silinir
  return jsonb_build_object('ok', true);
end $$;

create function public.admin_scores()
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if private.admin_error() is not null then return private.admin_error(); end if;
  return jsonb_build_object('ok', true, 'items', coalesce((
    select jsonb_agg(jsonb_build_object('id', s.id, 'username', p.username, 'lang', s.lang, 'mode', s.mode,
      'words', s.words, 'won', s.won, 'attempts', s.attempts, 'at', s.created_at) order by s.created_at desc, s.id)
    from (select * from public.scores order by created_at desc, id limit 100) s
    join public.profiles p on p.id = s.user_id), '[]'));
end $$;

create function public.admin_score_delete(score_id text)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
begin
  if private.admin_error() is not null then return private.admin_error(); end if;
  delete from public.scores s where s.id = score_id;
  if not found then return jsonb_build_object('ok', false, 'error', 'err_not_found'); end if;
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------- yedek

create table private.backups (
  id         bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  size       integer not null,
  data       jsonb not null
);
revoke all on private.backups from public, anon, authenticated;

create function private.make_backup()
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  t text;
  rows jsonb;
  tables jsonb := '{}';
begin
  foreach t in array array['profiles', 'follows', 'words', 'daily_words', 'games', 'scores', 'timed_runs', 'challenges',
    'challenge_players', 'challenge_rounds', 'challenge_boards', 'chat_messages', 'notifications', 'notebook_entries',
    'seasons', 'season_awards', 'definitions'] loop
    execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]'') from public.%I x', t) into rows;
    tables := tables || jsonb_build_object(t, rows);
  end loop;
  return jsonb_build_object('app', 'WordNerd', 'version', 2, 'created_at', now(), 'tables', tables);
end $$;

-- Son 10 yedek kalır.
create function private.save_backup()
returns bigint
language plpgsql security definer
set search_path = ''
as $$
declare
  d jsonb := private.make_backup();
  n bigint;
begin
  insert into private.backups (size, data) values (octet_length(d::text), d) returning id into n;
  delete from private.backups b where b.id not in (select k.id from private.backups k order by k.id desc limit 10);
  return n;
end $$;

create function public.admin_backups()
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if private.admin_error() is not null then return private.admin_error(); end if;
  return jsonb_build_object('ok', true, 'items', coalesce((
    select jsonb_agg(jsonb_build_object('id', b.id, 'at', b.created_at, 'size', b.size) order by b.id desc)
    from private.backups b), '[]'));
end $$;

create function public.admin_backup_now()
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
begin
  if private.admin_error() is not null then return private.admin_error(); end if;
  perform private.save_backup();
  return jsonb_build_object('ok', true);
end $$;

-- backup_id verilmezse o anki veriler döner.
create function public.admin_backup_get(backup_id bigint default null)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  d jsonb;
begin
  if private.admin_error() is not null then return private.admin_error(); end if;
  if backup_id is null then
    d := private.make_backup();
  else
    select b.data into d from private.backups b where b.id = backup_id;
    if not found then return jsonb_build_object('ok', false, 'error', 'err_not_found'); end if;
  end if;
  return jsonb_build_object('ok', true, 'backup', d);
end $$;

select cron.schedule('wn_weekly_backup', '0 2 * * 0', 'select private.save_backup()'); -- pazar 05.00 (İstanbul)

-- ---------------------------------------------------------------- Hakkında sayfası (girişsiz)

create function public.site_stats()
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'words_tr', (select count(*) from public.words w where w.lang = 'tr' and w.is_answer),
    'words_en', (select count(*) from public.words w where w.lang = 'en' and w.is_answer),
    'players', (select count(*) from public.profiles p where p.role <> 'guest'),
    'games', (select count(*) from public.scores))
$$;

-- ---------------------------------------------------------------- yetkiler

grant execute on function public.site_stats() to anon, authenticated;
grant execute on function public.admin_words(text, text), public.admin_word_save(text, text, text), public.admin_word_remove(text, text),
  public.admin_dictionary(), public.admin_dictionary_review(text, text, boolean), public.admin_users(), public.admin_user_delete(text),
  public.admin_scores(), public.admin_score_delete(text), public.admin_backups(), public.admin_backup_now(), public.admin_backup_get(bigint)
  to authenticated;
revoke all on all functions in schema private from public, anon, authenticated;
grant execute on function private.in_challenge(text) to authenticated;
