-- WordNerd: giriş sistemi (Aşama 2)
--
-- İlkeler
--   * Hesapları yalnızca Edge Function'lar ve aktarım betiği (admin API) açar; açık kayıt kapalıdır.
--   * Buradaki public fonksiyonları yalnızca service_role çağırabilir.
--   * auth.users tetikleyicileri, Auth API'sini doğrudan çağıran istemciye karşı son savunmadır.

-- Yeni fonksiyonlar API'ye kendiliğinden açılmasın.
alter default privileges for role postgres revoke execute on functions from public;
alter default privileges for role postgres in schema public
  revoke execute on functions from anon, authenticated;
revoke all on function public.rls_auto_enable() from public, anon, authenticated;

-- ---------------------------------------------------------------- iç tablolar

-- Tek satırlık ayarlar. Kayıt, kullanıcı aktarımı bitene kadar kapalı kalır: erken alınan bir ad,
-- aktarımda eski profili (rolüyle birlikte) devralırdı.
create table private.settings (
  id                boolean primary key default true check (id),
  registration_open boolean not null default false
);
insert into private.settings default values;

create table private.attempts (
  kind text not null,
  key  text not null,
  at   timestamptz not null default now()
);
create index attempts_idx on private.attempts (kind, key, at);

-- ---------------------------------------------------------------- yardımcılar

create function private.email_for(username text)
returns text
language sql immutable
set search_path = ''
as $$ select lower(username) || '@users.wordnerd.local' $$;

-- bcrypt karşılaştırması. pgcrypto PHP'nin $2y$ ve Go'nun $2b$ önekini tanımaz; algoritma $2a$ ile aynıdır.
create function private.bcrypt_ok(plain text, hash text)
returns boolean
language sql stable
set search_path = ''
as $$
  select coalesce(hash ~ '^\$2[aby]\$' and
    extensions.crypt(plain, '$2a$' || substr(hash, 5)) = '$2a$' || substr(hash, 5), false)
$$;

-- ---------------------------------------------------------------- auth.users tetikleyicileri

-- Her Auth kullanıcısına profil açar. import_users.mjs bu satırı upsert ile günceller.
-- Kullanıcı adı yalnızca burada, kayıt anında user_metadata'dan okunur; sonradan değiştirilmesi bir şeyi etkilemez.
create function private.on_user_created()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  uname text := coalesce(new.raw_user_meta_data ->> 'username', split_part(new.email, '@', 1));
begin
  if new.email is null or lower(new.email) <> private.email_for(uname) then
    raise exception 'kullanıcı adı ve e-posta uyuşmuyor' using errcode = 'check_violation';
  end if;
  insert into public.profiles (id, username, role)
  values (new.id, uname, case when uname ~* '^guest' then 'guest' else 'user' end);
  return new;
end $$;

create trigger wn_user_created
  after insert on auth.users
  for each row execute function private.on_user_created();

-- Oturum açmış herkes PUT /auth/v1/user ile e-postasını ve şifresini değiştirmeyi deneyebilir.
create function private.guard_user_update()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  p record;
begin
  select username, is_demo into p from public.profiles where id = new.id;
  if not found then
    return new;
  end if;
  if new.email is distinct from old.email and lower(new.email) is distinct from private.email_for(p.username) then
    raise exception 'e-posta değiştirilemez' using errcode = 'insufficient_privilege';
  end if;
  if coalesce(new.email_change, '') <> '' then
    raise exception 'e-posta değiştirilemez' using errcode = 'insufficient_privilege';
  end if;
  if p.is_demo and new.encrypted_password is distinct from old.encrypted_password then
    raise exception 'demo hesabın şifresi değiştirilemez' using errcode = 'insufficient_privilege';
  end if;
  return new;
end $$;

create trigger wn_guard_user_update
  before update of email, email_change, encrypted_password on auth.users
  for each row execute function private.guard_user_update();

-- ---------------------------------------------------------------- Edge Function'ların çağırdıkları

create function public.registration_open()
returns boolean
language sql stable security definer
set search_path = ''
as $$ select registration_open from private.settings $$;

-- Uygunsa null, değilse i18n anahtarı döner. current_id: adını değiştiren kullanıcı.
create function public.username_error(name text, current_id uuid default null)
returns text
language plpgsql stable security definer
set search_path = ''
as $$
declare
  forms text := lower(translate(name, 'I', 'ı')) || ' ' || lower(name); -- Türkçe ve İngilizce küçük harf
  roots text[] := array['yarak', 'yarrak', 'sikik', 'sikiş', 'siktir', 'amına', 'amcık', 'orospu', 'oruspu',
    'kahpe', 'pezevenk', 'sakso', 'ibne', 'gavat', 'yavşak', 'puşt', 'sürtük', 'kaltak', 'taşak', 'götün',
    'fuck', 'shit', 'cunt', 'bitch', 'whore', 'slut', 'nigg', 'fagg', 'pussy', 'penis', 'porno',
    'dildo', 'twat', 'chink', 'squaw'];
begin
  if name is null or name !~ '^[A-Za-z0-9_]{3,20}$' then
    return 'err_username_format';
  end if;
  if exists (select 1 from unnest(roots) r where strpos(forms, r) > 0) then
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

-- Denemeyi sayar; pencere içinde sınır aşıldıysa false döner.
create function public.take_attempt(kind text, key text, max_count integer, window_seconds integer)
returns boolean
language plpgsql security definer
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(take_attempt.kind || ':' || take_attempt.key, 0));
  delete from private.attempts a where a.at < now() - interval '1 day';
  if (select count(*) from private.attempts a
      where a.kind = take_attempt.kind and a.key = take_attempt.key
        and a.at > now() - make_interval(secs => window_seconds)) >= max_count then
    return false;
  end if;
  insert into private.attempts (kind, key) values (take_attempt.kind, take_attempt.key);
  return true;
end $$;

create function public.password_ok(user_id uuid, plain text)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select coalesce((select private.bcrypt_ok(plain, u.encrypted_password)
                   from auth.users u where u.id = password_ok.user_id), false)
$$;

-- Yeni kod üretir, eskisini geçersiz kılar. Kodun kendisi saklanmaz.
create function public.new_recovery_code(user_id uuid)
returns text
language plpgsql security definer
set search_path = ''
as $$
declare
  hex  text := upper(encode(extensions.gen_random_bytes(6), 'hex'));
  code text := substr(hex, 1, 4) || '-' || substr(hex, 5, 4) || '-' || substr(hex, 9, 4);
begin
  if exists (select 1 from public.profiles p
             where p.id = new_recovery_code.user_id and (p.is_demo or p.role = 'guest')) then
    raise exception 'bu hesaba kurtarma kodu verilmez' using errcode = 'insufficient_privilege';
  end if;
  insert into public.user_recovery as r (user_id, code_hash)
  values (new_recovery_code.user_id, extensions.crypt(code, extensions.gen_salt('bf', 10)))
  on conflict on constraint user_recovery_pkey do update set code_hash = excluded.code_hash;
  return code;
end $$;

-- Kurtarma kodunu denetler. 15 dakikada 5 hatalı denemeden sonra kullanıcı adı için kilitlenir.
create function public.check_recovery(name text, code text)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  k   text := lower(trim(name));
  uid uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('recover:' || k, 0));
  if (select count(*) from private.attempts a
      where a.kind = 'recover' and a.key = k and a.at > now() - interval '15 minutes') >= 5 then
    return jsonb_build_object('error', 'err_reset_limit');
  end if;
  select p.id into uid
  from public.profiles p join public.user_recovery r on r.user_id = p.id
  where lower(p.username) = k and not p.is_demo and private.bcrypt_ok(upper(trim(code)), r.code_hash);
  if uid is null then
    insert into private.attempts (kind, key) values ('recover', k);
    return jsonb_build_object('error', 'err_reset_invalid');
  end if;
  return jsonb_build_object('user_id', uid);
end $$;

create function public.free_guest_name()
returns text
language sql volatile security definer
set search_path = ''
as $$
  select g.name
  from (select 'Guest' || lpad(n::text, 4, '0') as name from generate_series(0, 9999) n) g
  where not exists (select 1 from public.profiles p where lower(p.username) = lower(g.name))
  order by random() limit 1
$$;

-- Kullanıcı adını ve ona bağlı sahte e-postayı tek işlemde değiştirir.
create function public.rename_user(user_id uuid, new_name text)
returns text
language plpgsql security definer
set search_path = ''
as $$
declare
  p   record;
  err text;
begin
  select username, role, is_demo into p from public.profiles where id = rename_user.user_id for update;
  if not found or p.role <> 'user' or p.is_demo then
    return 'err_fixed_rename';
  end if;
  if new_name = p.username then
    return 'err_username_same';
  end if;
  err := public.username_error(new_name, rename_user.user_id);
  if err is not null then
    return err;
  end if;
  update public.profiles set username = new_name where id = rename_user.user_id;
  update auth.users u
    set email = private.email_for(new_name),
        raw_user_meta_data = coalesce(u.raw_user_meta_data, '{}') || jsonb_build_object('username', new_name)
    where u.id = rename_user.user_id;
  update auth.identities i
    set identity_data = i.identity_data || jsonb_build_object('email', private.email_for(new_name))
    where i.user_id = rename_user.user_id and i.provider = 'email';
  return null;
exception when unique_violation then
  return 'err_username_taken';
end $$;

-- ---------------------------------------------------------------- yetkiler

revoke all on all functions in schema private from public, anon, authenticated;
grant execute on function private.in_challenge(text) to authenticated;

revoke all on function
  public.registration_open(), public.username_error(text, uuid),
  public.take_attempt(text, text, integer, integer), public.password_ok(uuid, text),
  public.new_recovery_code(uuid), public.check_recovery(text, text),
  public.free_guest_name(), public.rename_user(uuid, text)
  from public, anon, authenticated;
grant execute on function
  public.registration_open(), public.username_error(text, uuid),
  public.take_attempt(text, text, integer, integer), public.password_ok(uuid, text),
  public.new_recovery_code(uuid), public.check_recovery(text, text),
  public.free_guest_name(), public.rename_user(uuid, text)
  to service_role;
