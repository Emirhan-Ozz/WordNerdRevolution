-- Giriş sistemi testi: tetikleyiciler, kullanıcı adı kuralları, kurtarma kodu, ad değiştirme, yetkiler.
-- Tüm veri işlem içinde oluşturulur ve sonda geri alınır; hata varsa exception fırlatır.
begin;

insert into auth.users (id, email, encrypted_password, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000a1', 'zz_test_a@users.wordnerd.local',
   '$2y$12$QVGT/AP4tZxC20Woc.yLa.ALi5S4LUwJp9F7efFI6OzptP9IBMeH6', '{"username":"ZZ_test_A"}'),
  ('00000000-0000-4000-8000-0000000000a2', 'zz_test_demo@users.wordnerd.local', 'x', '{"username":"zz_test_demo"}'),
  ('00000000-0000-4000-8000-0000000000a3', 'guestzz1@users.wordnerd.local', 'x', '{"username":"Guestzz1"}');
insert into auth.identities (id, provider_id, user_id, provider, identity_data) values
  (gen_random_uuid(), '00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-0000000000a1', 'email',
   '{"sub":"00000000-0000-4000-8000-0000000000a1","email":"zz_test_a@users.wordnerd.local"}');
update public.profiles set is_demo = true where id = '00000000-0000-4000-8000-0000000000a2';

do $$
declare
  a    uuid := '00000000-0000-4000-8000-0000000000a1';
  demo uuid := '00000000-0000-4000-8000-0000000000a2';
  g    uuid := '00000000-0000-4000-8000-0000000000a3';
  r    record;
  code text;
begin
  -- profil tetikleyicisi
  if (select username || role from public.profiles where id = a) is distinct from 'ZZ_test_Auser' then
    raise exception 'profil açılmadı'; end if;
  if (select role from public.profiles where id = g) is distinct from 'guest' then
    raise exception 'misafir rolü yanlış'; end if;
  begin
    insert into auth.users (id, email, raw_user_meta_data)
      values (gen_random_uuid(), 'baska@example.com', '{"username":"zz_test_b"}');
    raise exception 'uyuşmayan e-posta kabul edildi';
  exception when check_violation then null; end;

  -- doğrudan Auth değişiklikleri
  begin
    update auth.users set email = 'baska@example.com' where id = a;
    raise exception 'e-posta değişti';
  exception when insufficient_privilege then null; end;
  begin
    update auth.users set email_change = 'baska@example.com' where id = a;
    raise exception 'email_change yazıldı';
  exception when insufficient_privilege then null; end;
  begin
    update auth.users set encrypted_password = 'y' where id = demo;
    raise exception 'demo şifresi değişti';
  exception when insufficient_privilege then null; end;
  update auth.users set last_sign_in_at = now() where id = demo; -- giriş engellenmemeli

  -- kullanıcı adı kuralları
  for r in select * from (values
    ('ab', 'err_username_format'), ('boşluk var', 'err_username_format'), ('çiçek', 'err_username_format'),
    ('xxFuckxx', 'err_username_banned'), ('SIKIK_1', 'err_username_banned'), ('guest_ali', 'err_username_reserved'),
    ('GONCAHOCAM', 'err_username_reserved'), ('zz_TEST_a', 'err_username_taken'), ('zz_test_new', null)) v(n, e)
  loop
    if public.username_error(r.n) is distinct from r.e then
      raise exception 'kural yanlış: % -> %', r.n, public.username_error(r.n); end if;
  end loop;

  -- PHP hash'i ile şifre ve kurtarma kodu
  if not public.password_ok(a, 'ABCD-1234-EF56') or public.password_ok(a, 'yanlış') then
    raise exception 'PHP hash karşılaştırması yanlış'; end if;
  insert into public.user_recovery values (a, '$2y$12$QVGT/AP4tZxC20Woc.yLa.ALi5S4LUwJp9F7efFI6OzptP9IBMeH6');
  if (public.check_recovery(' zz_test_a ', 'abcd-1234-ef56') ->> 'user_id')::uuid is distinct from a then
    raise exception 'eski kurtarma kodu kabul edilmedi'; end if;
  code := public.new_recovery_code(a);
  if code !~ '^[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$' then raise exception 'kod biçimi yanlış'; end if;
  if public.check_recovery('zz_test_a', 'ABCD-1234-EF56') ->> 'error' <> 'err_reset_invalid' then
    raise exception 'eski kod hâlâ geçerli'; end if;
  if (public.check_recovery('zz_test_a', code) ->> 'user_id')::uuid is distinct from a then
    raise exception 'yeni kod geçersiz'; end if;
  for i in 1..4 loop perform public.check_recovery('zz_test_a', 'YANLIS'); end loop;
  if public.check_recovery('zz_test_a', code) ->> 'error' is distinct from 'err_reset_limit' then
    raise exception 'deneme sınırı çalışmadı'; end if;
  begin
    perform public.new_recovery_code(demo);
    raise exception 'demo hesaba kod verildi';
  exception when insufficient_privilege then null; end;

  -- deneme sayacı
  if not public.take_attempt('zz', 'k', 2, 60) or not public.take_attempt('zz', 'k', 2, 60)
     or public.take_attempt('zz', 'k', 2, 60) then raise exception 'take_attempt yanlış'; end if;

  -- ad değiştirme
  if public.rename_user(demo, 'zz_test_x') is distinct from 'err_fixed_rename'
     or public.rename_user(g, 'zz_test_x') is distinct from 'err_fixed_rename' then
    raise exception 'sabit hesabın adı değişti'; end if;
  if public.rename_user(a, 'zz_test_demo') is distinct from 'err_username_taken' then
    raise exception 'alınmış ad verildi'; end if;
  if public.rename_user(a, 'zz_test_new') is not null then raise exception 'ad değişmedi'; end if;
  if (select email from auth.users where id = a) <> 'zz_test_new@users.wordnerd.local'
     or (select identity_data ->> 'email' from auth.identities where user_id = a) <> 'zz_test_new@users.wordnerd.local' then
    raise exception 'e-posta ada uymuyor'; end if;

  -- yetkiler
  for r in
    select p.oid, p.proname, role from pg_proc p cross join unnest(array['anon', 'authenticated']) role
    where p.pronamespace = 'public'::regnamespace
      and p.proname <> 'site_stats' -- Hakkında sayfası, girişsiz de açık
      and not (role = 'authenticated' and (p.proname like 'admin\_%' or p.proname in ('start_game', 'submit_guess', 'timed_start', 'timed_state', 'timed_guess',
        'timed_finish', 'leaderboard', 'get_profile', 'save_avatar', 'set_unlock_all',
        'challenge_create', 'challenge_action', 'challenge_start', 'challenge_guess', 'challenge_view', 'challenge_list',
        'notifications_list', 'set_follow', 'follow_list', 'search_users', 'note_save', 'note_delete', 'chat_view', 'chat_post', 'chat_delete',
        'whisper_send', 'whisper_delete'))) -- istemci RPC'leri; admin_* yetkiyi kendisi denetler (admin.sql)
  loop
    if has_function_privilege(r.role, r.oid, 'execute') then
      raise exception '% çağırabiliyor: %', r.role, r.proname; end if;
  end loop;
  if has_function_privilege('authenticated', 'private.bcrypt_ok(text, text)', 'execute')
     or not has_function_privilege('authenticated', 'private.in_challenge(text)', 'execute') then
    raise exception 'private yetkileri yanlış'; end if;
end $$;

-- service_role, Edge Function'ların çağırdığı fonksiyonları kullanabilmeli.
set local role service_role;
do $$
begin
  if public.registration_open() is null then raise exception 'ayar yok'; end if;
  if public.free_guest_name() !~ '^Guest[0-9]{4}$' then raise exception 'misafir adı yanlış'; end if;
  perform public.username_error('zz_test_y');
end $$;
reset role;

select 'giriş testi geçti' as sonuc;
rollback;
