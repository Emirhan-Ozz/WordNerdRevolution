-- Fısıltı: sohbette /msg ile tek kişiye giden mesaj. Yalnızca gönderen ve alan görür; tablo istemciye tamamen kapalıdır,
-- yönetici yedeğine de girmez. 30 günden eskiler silinir.

create table public.whispers (
  id         bigint generated always as identity primary key,
  sender     uuid not null references public.profiles (id) on delete cascade,
  recipient  uuid not null references public.profiles (id) on delete cascade,
  text       text not null default '' check (char_length(text) <= 400),
  gif_url    text,
  spoiler    boolean not null default false,
  created_at timestamptz not null default now(),
  check (sender <> recipient)
);
create index whispers_sender_idx on public.whispers (sender, id desc);
create index whispers_recipient_idx on public.whispers (recipient, id desc);
alter table public.whispers enable row level security;
revoke all on public.whispers from public, anon, authenticated;

create function public.whisper_send(to_name text, message text, gif text default '', spoiler boolean default false)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  me     public.profiles;
  target public.profiles;
  txt    text;
  link   text := btrim(coalesce(whisper_send.gif, ''), E' \t\n\r\v');
  url    text;
  hide   boolean := coalesce(whisper_send.spoiler, false);
  l      text;
begin
  select * into me from public.profiles p where p.id = auth.uid();
  if not found then
    return jsonb_build_object('ok', false, 'error', 'err_session');
  end if;
  if me.role = 'guest' then
    return jsonb_build_object('ok', false, 'error', 'err_chat_guest');
  end if;
  select * into target from public.profiles p where lower(p.username) = lower(ltrim(btrim(coalesce(whisper_send.to_name, '')), '@'));
  if not found then
    return jsonb_build_object('ok', false, 'error', 'err_whisper_user');
  end if;
  if target.id = me.id then
    return jsonb_build_object('ok', false, 'error', 'err_whisper_self');
  end if;
  if target.role = 'guest' then
    return jsonb_build_object('ok', false, 'error', 'err_whisper_guest');
  end if;
  -- Metin kuralları chat_post ile aynıdır.
  txt := btrim(regexp_replace(coalesce(whisper_send.message, ''), '[\u0001-\u0009\u000b-\u001f\u007f]', '', 'g'), E' \n');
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
  if private.text_banned(txt) then
    return jsonb_build_object('ok', false, 'error', 'err_chat_banned');
  end if;
  if not public.take_attempt('chat', me.id::text, 1, 2) then
    return jsonb_build_object('ok', false, 'error', 'err_chat_slow');
  end if;
  -- Bugünkü cevap, onu henüz bitirmemiş alıcıya kapalı gider. Gönderen bitirmediyse bakılmaz: cevabı böyle deneyemesin.
  foreach l in array array['tr', 'en'] loop
    if private.chat_solved(me.id, 'daily:' || l) and not private.chat_solved(target.id, 'daily:' || l)
       and strpos(replace(private.lower_word(txt, 'tr'), 'ı', 'i'), replace(private.lower_word(private.daily_word(l), 'tr'), 'ı', 'i')) > 0 then
      hide := true;
    end if;
  end loop;

  perform pg_advisory_xact_lock(hashtextextended('whispers', 0)); -- kimlikler kayıt sırasıyla görünsün (chat_post gibi)
  insert into public.whispers (sender, recipient, text, gif_url, spoiler, created_at)
    values (me.id, target.id, txt, url, hide, clock_timestamp());
  delete from public.whispers w where w.created_at < now() - interval '30 days';

  -- Aynı kişiden okunmamış bildirim varsa yenisi eklenmez, zamanı güncellenir.
  update public.notifications n set created_at = clock_timestamp()
    where n.user_id = target.id and n.type = 'whisper' and n.actor = me.id and not n.read;
  if found then
    perform realtime.send('{}'::jsonb, 'change', 'user:' || target.id, true);
  else
    insert into public.notifications (user_id, type, actor) values (target.id, 'whisper', me.id);
  end if;
  return jsonb_build_object('ok', true, 'to', target.username);
end $$;

-- İki taraf da silebilir; mesaj ikisinden de kalkar.
create function public.whisper_delete(whisper_id bigint)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
begin
  delete from public.whispers w where w.id = whisper_delete.whisper_id and auth.uid() in (w.sender, w.recipient);
  return case when found then jsonb_build_object('ok', true) else jsonb_build_object('ok', false, 'error', 'err_bad_request') end;
end $$;

-- chat_view artık fısıltıları da verir: whispers yeniler, whisper_ids silinenleri ayırmak için eldekilerin tamamı.
-- seen: sohbet ekranda açık; fısıltı bildirimleri okundu sayılır. Eski sayfalar ilk üç parametreyle çalışmaya devam eder.
drop function public.chat_view(text, bigint, boolean);
create function public.chat_view(room text, after_id bigint default 0, reveal boolean default false, after_whisper bigint default 0, seen boolean default false)
returns jsonb
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  me     public.profiles;
  d      date;
  solved boolean;
  gated  boolean;
  mine   jsonb;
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
  if coalesce(chat_view.seen, false) then
    update public.notifications n set read = true where n.user_id = me.id and n.type = 'whisper' and not n.read;
  end if;
  -- Günlük odada yalnızca son bir günün fısıltıları durur.
  with last as (
    select w.* from public.whispers w
    where me.id in (w.sender, w.recipient) and w.created_at > now() - case when d is null then interval '30 days' else interval '1 day' end
    order by w.id desc limit 60)
  select jsonb_build_object('whisper_ids', coalesce(jsonb_agg(w.id order by w.id), '[]'),
      'whispers', coalesce(jsonb_agg(jsonb_build_object('id', w.id, 'u', s.username, 'to', r.username,
          'avatar', private.clean_avatar(s.avatar, s.season_titles), 't', w.text, 'gif', w.gif_url, 'sp', w.spoiler,
          'at', w.created_at, 'mine', w.sender = me.id, 'del', true) order by w.id) filter (where w.id > coalesce(chat_view.after_whisper, 0)), '[]'))
    into mine
    from last w join public.profiles s on s.id = w.sender join public.profiles r on r.id = w.recipient;
  return mine || jsonb_build_object('ok', true, 'date', d, 'solved', solved, 'gated', gated, 'can_post', me.role <> 'guest',
    'messages', case when gated then '[]'::jsonb else (select coalesce(jsonb_agg(private.chat_message(x.m, me) order by x.id), '[]')
      from (select m, m.id from public.chat_messages m
            where m.room = chat_view.room and m.day is not distinct from d and m.deleted_at is null and m.id > coalesce(chat_view.after_id, 0)
            order by m.id desc limit case when coalesce(chat_view.after_id, 0) = 0 then 80 else 300 end) x) end,
    'deleted', (select coalesce(jsonb_agg(x.id), '[]') from (select m.id from public.chat_messages m
        where m.room = chat_view.room and m.day is not distinct from d and m.deleted_at is not null
        order by m.deleted_at desc limit 100) x));
end $$;

revoke all on function public.whisper_send(text, text, text, boolean), public.whisper_delete(bigint),
  public.chat_view(text, bigint, boolean, bigint, boolean) from public, anon, authenticated;
grant execute on function public.whisper_send(text, text, text, boolean), public.whisper_delete(bigint),
  public.chat_view(text, bigint, boolean, bigint, boolean) to authenticated;

-- Fısıltılar da yedeğe girer.
create or replace function private.make_backup()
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
    'challenge_players', 'challenge_rounds', 'challenge_boards', 'chat_messages', 'whispers', 'notifications', 'notebook_entries',
    'seasons', 'season_awards', 'definitions'] loop
    execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]'') from public.%I x', t) into rows;
    tables := tables || jsonb_build_object(t, rows);
  end loop;
  return jsonb_build_object('app', 'WordNerd', 'version', 2, 'created_at', now(), 'tables', tables);
end $$;
