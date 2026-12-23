-- WordNerd: sohbet, bildirimler, takip, arama ve kelime defteri (Aşama 6)
--
-- İlkeler
--   * İstemci yalnızca buradaki RPC'leri çağırır; tek istisna, sahibinin okuyabildiği notebook_entries tablosudur.
--   * Realtime kanalları yalnızca boş bir "change" yayını taşır; içerik RPC ile yeniden okunur.
--   * Kalıcı silmeler: odada son 300 mesaj, günlük odalarda son 14 gün, kişi başına son 50 bildirim kalır.

-- ---------------------------------------------------------------- yasaklı kelimeler

create function private.contains_banned(txt text)
returns boolean
language sql immutable
set search_path = ''
as $$
  select exists (
    select 1 from unnest(array['yarak', 'yarrak', 'sikik', 'sikiş', 'siktir', 'amına', 'amcık', 'orospu', 'oruspu',
      'kahpe', 'pezevenk', 'sakso', 'ibne', 'gavat', 'yavşak', 'puşt', 'sürtük', 'kaltak', 'taşak', 'götün',
      'fuck', 'shit', 'cunt', 'bitch', 'whore', 'slut', 'nigg', 'fagg', 'pussy', 'penis', 'porno',
      'dildo', 'twat', 'chink', 'squaw']) r
    where strpos(private.lower_word(txt, 'tr') || ' ' || private.lower_word(txt, 'en'), r) > 0)
$$;

-- Aynı liste kullanıcı adlarında da geçerli; tek kaynak contains_banned olsun.
create or replace function public.username_error(name text, current_id uuid default null)
returns text
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if name is null or name !~ '^[A-Za-z0-9_]{3,20}$' then
    return 'err_username_format';
  end if;
  if private.contains_banned(name) then
    return 'err_username_banned';
  end if;
  if name ~* '^guest' or lower(name) in ('encorist', 'goncahocam') then
    return 'err_username_reserved';
  end if;
  if exists (select 1 from public.profiles p
             where lower(p.username) = lower(name) and p.id is distinct from current_id) then
    return 'err_username_taken';
  end if;
  return null;
end $$;

-- ---------------------------------------------------------------- bildirimler

-- Bildirimi hangi fonksiyon yazarsa yazsın: kişi başına son 50 kalır ve açık sayfalara haber gider.
create function private.on_notifications_added()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  u uuid;
begin
  for u in select distinct a.user_id from added a loop
    delete from public.notifications n where n.id in (
      select x.id from public.notifications x where x.user_id = u order by x.created_at desc, x.id desc offset 50);
    perform realtime.send('{}'::jsonb, 'change', 'user:' || u, true);
  end loop;
  return null;
end $$;
create trigger wn_notifications_added after insert on public.notifications
  referencing new table as added for each statement execute function private.on_notifications_added();

create function public.notifications_list(max_rows integer default 50, mark_read boolean default false)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  res jsonb;
begin
  if not exists (select 1 from public.profiles p where p.id = uid) then
    return jsonb_build_object('ok', false, 'error', 'err_session');
  end if;
  res := jsonb_build_object('ok', true,
    'unread', (select count(*) from public.notifications n where n.user_id = uid and not n.read),
    'items', (select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'type', n.type, 'data', n.data, 'read', n.read,
          'at', n.created_at, 'actor', p.username, 'avatar', private.clean_avatar(p.avatar, p.season_titles))
          order by n.created_at desc, n.id desc), '[]')
      from (select * from public.notifications x where x.user_id = uid order by x.created_at desc, x.id desc
            limit greatest(1, least(notifications_list.max_rows, 50))) n
      left join public.profiles p on p.id = n.actor));
  if notifications_list.mark_read then
    update public.notifications n set read = true where n.user_id = uid and not n.read;
  end if;
  return res;
end $$;

-- Günlük puanıyla geçilen arkadaşlara (takip eden ya da edilen) haber verir; earned bu oyunun puanıdır.
create function private.notify_passed(uid uuid, earned integer)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  after_points integer;
begin
  if earned <= 0 then return; end if;
  select sum(private.game_points(s.won, s.attempts, s.hard, s.hard_bonus)) into after_points
    from public.scores s where s.user_id = uid and s.mode = 'daily';
  insert into public.notifications (user_id, type, actor, data)
  select p.id, 'passed', uid, jsonb_build_object('points', after_points)
  from public.profiles p
  cross join lateral (select coalesce(sum(private.game_points(s.won, s.attempts, s.hard, s.hard_bonus)), 0) as points
                      from public.scores s where s.user_id = p.id and s.mode = 'daily') d
  where p.role <> 'guest' and p.id <> uid
    and p.id in (select f.followee from public.follows f where f.follower = uid
                 union select f.follower from public.follows f where f.followee = uid)
    and d.points >= after_points - earned and d.points < after_points;
end $$;

-- ---------------------------------------------------------------- takip ve arama

create function private.person(p public.profiles, viewer uuid)
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select jsonb_build_object('username', p.username, 'avatar', private.clean_avatar(p.avatar, p.season_titles), 'me', p.id = viewer,
    'followers', (select count(*) from public.follows f where f.followee = p.id),
    'followed', exists (select 1 from public.follows f where f.follower = viewer and f.followee = p.id))
$$;

create function public.set_follow(username text, follow boolean)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  uid    uuid := auth.uid();
  target uuid;
begin
  if not exists (select 1 from public.profiles p where p.id = uid) then
    return jsonb_build_object('ok', false, 'error', 'err_session');
  end if;
  if exists (select 1 from public.profiles p where p.id = uid and p.role = 'guest') then
    return jsonb_build_object('ok', false, 'error', 'msg_guest_only');
  end if;
  select p.id into target from public.profiles p where lower(p.username) = lower(set_follow.username);
  if target is null then
    return jsonb_build_object('ok', false, 'error', 'err_follow_user');
  end if;
  if target = uid then
    return jsonb_build_object('ok', false, 'error', 'err_follow_self');
  end if;
  if not public.take_attempt('follow', uid::text, 30, 60) then
    return jsonb_build_object('ok', false, 'error', 'err_rate_limit');
  end if;
  if set_follow.follow then
    insert into public.follows (follower, followee) values (uid, target) on conflict do nothing;
    if found then
      insert into public.notifications (user_id, type, actor)
      select p.id, 'follow', uid from public.profiles p where p.id = target and p.role <> 'guest';
    end if;
  else
    delete from public.follows f where f.follower = uid and f.followee = target;
  end if;
  return jsonb_build_object('ok', true, 'followed', coalesce(set_follow.follow, false),
    'followers', (select count(*) from public.follows f where f.followee = target));
end $$;

create function private.follow_people(owner uuid, kind text, viewer uuid, max_rows integer)
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(private.person(x.p, viewer) order by x.at, x.joined, x.name), '[]')
  from (select p, f.created_at as at, p.created_at as joined, p.username as name
        from public.follows f
        join public.profiles p on p.id = case when kind = 'following' then f.followee else f.follower end
        where case when kind = 'following' then f.follower else f.followee end = owner
        order by f.created_at, p.created_at, p.username limit max_rows) x
$$;

create function public.follow_list(username text, kind text)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  uid   uuid := auth.uid();
  owner public.profiles;
begin
  if not exists (select 1 from public.profiles p where p.id = uid) then
    return jsonb_build_object('ok', false, 'error', 'err_session');
  end if;
  select * into owner from public.profiles p
    where case when follow_list.username is null then p.id = uid else lower(p.username) = lower(follow_list.username) end;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'err_user_not_found');
  end if;
  return jsonb_build_object('ok', true, 'username', owner.username,
    'items', private.follow_people(owner.id, follow_list.kind, uid, null));
end $$;

-- Önce aynısı, sonra bununla başlayanlar, sonra içinde geçenler.
create function public.search_users(q text, max_rows integer default 50)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  s   text := lower(ltrim(btrim(coalesce(search_users.q, '')), '@'));
begin
  if not exists (select 1 from public.profiles p where p.id = uid) then
    return jsonb_build_object('ok', false, 'error', 'err_session');
  end if;
  return jsonb_build_object('ok', true, 'items', (
    select coalesce(jsonb_agg(private.person(x.p, uid) order by x.pos, x.joined, x.name), '[]')
    from (select p, p.created_at as joined, p.username as name,
                 case when lower(p.username) = s then 0 when starts_with(lower(p.username), s) then 1 else 2 end as pos
          from public.profiles p where s <> '' and strpos(lower(p.username), s) > 0
          order by 4, 2, 3 limit greatest(1, least(search_users.max_rows, 50))) x));
end $$;

-- ---------------------------------------------------------------- kelime defteri

-- note_id boşsa ekler. only_new: aynı kelime defterde varsa eklemez (oyun sonundaki düğme için).
create function public.note_save(word text, meaning text, note text default '', lang text default 'tr', note_id text default null, only_new boolean default false)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  sp  text := E' \t\n\r\v';
  w   text := btrim(coalesce(note_save.word, ''), sp);
  m   text := btrim(coalesce(note_save.meaning, ''), sp);
  n   text := btrim(coalesce(note_save.note, ''), sp);
  l   text := coalesce(nullif(btrim(note_save.lang, sp), ''), 'tr');
  err text;
begin
  if not exists (select 1 from public.profiles p where p.id = uid) then
    return jsonb_build_object('ok', false, 'error', 'err_session');
  end if;
  if exists (select 1 from public.profiles p where p.id = uid and p.role = 'guest') then
    return jsonb_build_object('ok', false, 'error', 'msg_guest_only');
  end if;
  err := case
    when w = '' then 'err_note_word_empty'
    when char_length(w) > 50 then 'err_note_word_long'
    when w !~ '^[[:alpha:]\u0300-\u036f][[:alpha:]\u0300-\u036f ''’-]*$' then 'err_note_word_format'
    when private.contains_banned(w || ' ' || m || ' ' || n) then 'err_note_banned'
    when l not in ('tr', 'en') then 'err_note_lang'
    when m = '' then 'err_note_meaning_empty'
    when char_length(m) > 200 then 'err_note_meaning_long'
    when char_length(n) > 300 then 'err_note_text_long' end;
  if err is not null then
    return jsonb_build_object('ok', false, 'error', err);
  end if;
  w := private.upper_word(w, l);
  if note_save.note_id is not null then
    update public.notebook_entries e set lang = l, word = w, meaning = m, note = n, updated_at = now()
      where e.id = note_save.note_id and e.user_id = uid;
    return case when found then jsonb_build_object('ok', true) else jsonb_build_object('ok', false, 'error', 'err_not_found') end;
  end if;
  if note_save.only_new and exists (select 1 from public.notebook_entries e
      where e.user_id = uid and e.lang = l and private.upper_word(e.word, l) = w) then
    return jsonb_build_object('ok', false, 'error', 'note_exists');
  end if;
  if not public.take_attempt('note', uid::text, 30, 60) then
    return jsonb_build_object('ok', false, 'error', 'err_rate_limit');
  end if;
  insert into public.notebook_entries (user_id, lang, word, meaning, note) values (uid, l, w, m, n);
  return jsonb_build_object('ok', true);
end $$;

create function public.note_delete(note_id text)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
begin
  delete from public.notebook_entries e where e.id = note_delete.note_id and e.user_id = auth.uid();
  return case when found then jsonb_build_object('ok', true) else jsonb_build_object('ok', false, 'error', 'err_not_found') end;
end $$;

-- ---------------------------------------------------------------- sohbet

-- Giphy/Tenor linkini doğrudan GIF adresine çevirir; kabul edilmeyen link için null döner.
create function private.chat_gif_url(url text)
returns text
language plpgsql immutable
set search_path = ''
as $$
declare
  m text[];
begin
  m := regexp_match(url, '^https?://(?:www\.)?giphy\.com/(?:gifs|stickers)/(?:[A-Za-z0-9_-]*-)?([A-Za-z0-9]{8,})/?(?:[?#].*)?$');
  if m is not null then
    return 'https://media.giphy.com/media/' || m[1] || '/giphy.gif';
  end if;
  m := regexp_match(url, '^https://([A-Za-z0-9.-]+)(/[^?#[:space:]"''<>\\]*\.(?:[gG][iI][fF]|[wW][eE][bB][pP]|[mM][pP]4))(?:[?#].*)?$');
  if m is null or lower(m[1]) !~ '^(media[0-4]?\.giphy\.com|i\.giphy\.com|(media|c)\.tenor\.com)$' then
    return null;
  end if;
  return 'https://' || lower(m[1]) || regexp_replace(m[2], '\.mp4$', '.gif', 'i');
end $$;

create function private.chat_solved(uid uuid, room text)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select room = 'general' or exists (select 1 from public.scores s where s.user_id = uid and s.mode = 'daily'
    and s.lang = split_part(room, ':', 2) and s.date = private.today())
$$;

create function private.chat_message(m public.chat_messages, viewer public.profiles)
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select jsonb_build_object('id', m.id, 'u', p.username, 'avatar', private.clean_avatar(p.avatar, p.season_titles), 't', m.text,
    'gif', m.gif_url, 'sp', m.spoiler, 'at', m.created_at, 'mine', p.id = viewer.id, 'del', p.id = viewer.id or viewer.role = 'admin')
  from public.profiles p where p.id = m.user_id
$$;

create function private.chat_ping(room text)
returns void
language sql security definer
set search_path = ''
as $$ select realtime.send('{}'::jsonb, 'change', 'chat:' || room, true) $$;

-- Günlüğü bitirmeyene mesajlar ancak kendisi isterse (reveal) gönderilir; cevap ağ trafiğinde görünmez.
create function public.chat_view(room text, after_id bigint default 0, reveal boolean default false)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  me     public.profiles;
  d      date;
  solved boolean;
  gated  boolean;
begin
  select * into me from public.profiles p where p.id = auth.uid();
  if not found then
    return jsonb_build_object('ok', false, 'error', 'err_session');
  end if;
  if chat_view.room is null or chat_view.room not in ('general', 'daily:tr', 'daily:en') then
    return jsonb_build_object('ok', false, 'error', 'err_bad_request');
  end if;
  d := case when chat_view.room <> 'general' then private.today() end;
  solved := private.chat_solved(me.id, chat_view.room);
  gated := not solved and not coalesce(chat_view.reveal, false);
  return jsonb_build_object('ok', true, 'date', d, 'solved', solved, 'gated', gated, 'can_post', me.role <> 'guest',
    'messages', case when gated then '[]'::jsonb else (select coalesce(jsonb_agg(private.chat_message(x.m, me) order by x.id), '[]')
      from (select m, m.id from public.chat_messages m
            where m.room = chat_view.room and m.day is not distinct from d and m.deleted_at is null and m.id > coalesce(chat_view.after_id, 0)
            order by m.id desc limit case when coalesce(chat_view.after_id, 0) = 0 then 80 else 300 end) x) end,
    'deleted', (select coalesce(jsonb_agg(x.id), '[]') from (select m.id from public.chat_messages m
        where m.room = chat_view.room and m.day is not distinct from d and m.deleted_at is not null
        order by m.deleted_at desc limit 100) x));
end $$;

create function public.chat_post(room text, message text, gif text default '', spoiler boolean default false)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  me   public.profiles;
  txt  text;
  link text := btrim(coalesce(chat_post.gif, ''), E' \t\n\r\v');
  url  text;
  hide boolean := coalesce(chat_post.spoiler, false);
  d    date;
  msg  public.chat_messages;
begin
  select * into me from public.profiles p where p.id = auth.uid();
  if not found then
    return jsonb_build_object('ok', false, 'error', 'err_session');
  end if;
  if chat_post.room is null or chat_post.room not in ('general', 'daily:tr', 'daily:en') then
    return jsonb_build_object('ok', false, 'error', 'err_bad_request');
  end if;
  if me.role = 'guest' then
    return jsonb_build_object('ok', false, 'error', 'err_chat_guest');
  end if;
  if not private.chat_solved(me.id, chat_post.room) then
    return jsonb_build_object('ok', false, 'error', 'err_chat_solve_first');
  end if;
  txt := btrim(regexp_replace(coalesce(chat_post.message, ''), '[\u0001-\u0009\u000b-\u001f\u007f]', '', 'g'), E' \n');
  txt := regexp_replace(txt, '\n{3,}', E'\n\n', 'g');
  url := private.chat_gif_url(link);
  if link <> '' and url is null then
    return jsonb_build_object('ok', false, 'error', 'err_chat_gif');
  end if;
  if txt = '' and url is null then
    return jsonb_build_object('ok', false, 'error', 'err_chat_empty');
  end if;
  if char_length(txt) > 400 then
    return jsonb_build_object('ok', false, 'error', 'err_chat_long');
  end if;
  if private.contains_banned(txt) then
    return jsonb_build_object('ok', false, 'error', 'err_chat_banned');
  end if;
  if not public.take_attempt('chat', me.id::text, 1, 2) then
    return jsonb_build_object('ok', false, 'error', 'err_chat_slow');
  end if;
  if chat_post.room <> 'general' then
    d := private.today();
    -- ı/i farkı yok sayılır: İngilizce klavyeyle yazılan "MIDYE" de "midye" sayılır.
    if strpos(replace(private.lower_word(txt, 'tr'), 'ı', 'i'),
              replace(private.lower_word(private.daily_word(split_part(chat_post.room, ':', 2)), 'tr'), 'ı', 'i')) > 0 then
      hide := true;
    end if;
  end if;

  -- Kimlikler oda içinde kayıt sırasıyla görünsün; yoksa after_id ile okuyan bir mesajı atlayabilir.
  perform pg_advisory_xact_lock(hashtextextended('chat:' || chat_post.room, 0));
  insert into public.chat_messages (room, day, user_id, text, gif_url, spoiler, created_at)
    values (chat_post.room, d, me.id, txt, url, hide, clock_timestamp()) returning * into msg;
  delete from public.chat_messages m where m.room = chat_post.room and m.day is not distinct from d
    and m.id < (select x.id from public.chat_messages x where x.room = chat_post.room and x.day is not distinct from d
                and x.deleted_at is null order by x.id desc offset 299 limit 1);
  delete from public.chat_messages m where m.day < private.today() - 14;
  perform private.chat_ping(chat_post.room);
  return jsonb_build_object('ok', true, 'message', private.chat_message(msg, me));
end $$;

-- İçerik kalıcı silinir; açık sayfalar mesajı kaldırabilsin diye yalnızca kimliği kalır.
create function public.chat_delete(message_id bigint)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  r text;
begin
  update public.chat_messages m set text = '', gif_url = null, deleted_at = clock_timestamp()
    where m.id = chat_delete.message_id and m.deleted_at is null
      and (m.user_id = auth.uid() or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'))
    returning m.room into r;
  if r is null then
    return jsonb_build_object('ok', false, 'error', 'err_bad_request');
  end if;
  perform private.chat_ping(r);
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------- önceki RPC'lere eklemeler

-- submit_guess: günlük skor yazılınca geçilenlere bildirim. get_profile: takip durumu ve ilk beş kişi.
do $$
declare
  r record;
  d text;
begin
  for r in select * from (values
    ('public.submit_guess(uuid, text)', '      g.answer, g.date);', '      g.answer, g.date);
    if g.mode = ''daily'' then
      perform private.notify_passed(uid, private.game_points(g.status = ''won'', jsonb_array_length(g.rows), g.hard, null));
    end if;'),
    ('public.get_profile(text, text, text)', '    ''items'', (select', '    ''followed'', exists (select 1 from public.follows f where f.follower = uid and f.followee = p.id),
    ''people'', jsonb_build_object(''followers'', private.follow_people(p.id, ''followers'', uid, 5), ''following'', private.follow_people(p.id, ''following'', uid, 5)),
    ''items'', (select')) v(fn, old, new)
  loop
    d := pg_get_functiondef(r.fn::regprocedure);
    if length(replace(d, r.old, '')) <> length(d) - length(r.old) then raise exception 'beklenen metin yok: %', r.fn; end if;
    execute replace(d, r.old, r.new);
  end loop;
end $$;

-- ---------------------------------------------------------------- yetkiler

-- Sohbet yalnızca chat_view ile okunur; ham tablo günün cevabını ele verebilir.
revoke select on public.chat_messages from authenticated;

create policy "sohbet kanalını dinler" on realtime.messages for select to authenticated
  using (extension = 'broadcast' and (select realtime.topic()) in ('chat:general', 'chat:daily:tr', 'chat:daily:en'));
create policy "kendi bildirim kanalını dinler" on realtime.messages for select to authenticated
  using (extension = 'broadcast' and (select realtime.topic()) = 'user:' || (select auth.uid())::text);

revoke all on function public.notifications_list(integer, boolean), public.set_follow(text, boolean), public.follow_list(text, text),
  public.search_users(text, integer), public.note_save(text, text, text, text, text, boolean), public.note_delete(text),
  public.chat_view(text, bigint, boolean), public.chat_post(text, text, text, boolean), public.chat_delete(bigint)
  from public, anon, authenticated;
grant execute on function public.notifications_list(integer, boolean), public.set_follow(text, boolean), public.follow_list(text, text),
  public.search_users(text, integer), public.note_save(text, text, text, text, text, boolean), public.note_delete(text),
  public.chat_view(text, bigint, boolean), public.chat_post(text, text, text, boolean), public.chat_delete(bigint)
  to authenticated;
revoke all on all functions in schema private from public, anon, authenticated;
grant execute on function private.in_challenge(text) to authenticated;
