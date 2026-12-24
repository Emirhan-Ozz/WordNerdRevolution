-- Sohbet ve defter metinleri için ayrı yasaklı kelime denetimi. contains_banned parçayı kelimenin ortasında da
-- arıyor ve "okuyarak", "anlamına", "saksofon" gibi kelimeleri reddediyordu. Kullanıcı adında boşluk olmadığı için
-- orada contains_banned aynen kalır.
--
-- "<" : kök yalnızca kelimenin başında aranır; masum kelimelerin içinde ya da sonunda geçen kökler böyledir.
-- Kökün arkası serbesttir, çekimli hâller de yakalanır. (?!...) ve (?<!...) masum benzerleri ayırır:
--   yarak: okuyarak · amına: anlamına · amcık: adamcık · siktir: klasiktir, eksiktir · sikiş: musikişinas · puşt: kopuştu
--   sakso: saksofon, Saksonya · cunt: cunta · penis: penisilin · shit: shitake · nigg: snigger, niggle · twat: saltwater
--   squaw: squawk
create function private.text_banned(txt text)
returns boolean
language sql immutable
set search_path = ''
as $$
  select exists (
    select 1 from unnest(array['<yarak', 'yarrak', '(?<!p)sikik', '(?<!mu)sikiş', '<(has?)?siktir', '<amına', 'n[ıiuü]namına', '<amcık',
      'orospu', 'oruspu', 'kahpe', 'pezevenk', '<sakso(?!fon|n[yc]|nl[ıa]|n(?![a-zçğıöşü]))', 'ibne', 'gavat', 'yavşak', '<puşt',
      'sürtük', 'kaltak', 'taşak', 'götün', 'fuck', '(?<!mi)shit(?!ak|a(?![a-zçğıöşü]))', 'cunt(?!a|horpe)', 'bitch', 'whore', 'slut',
      '(?<!s)nigg(?!l|ard)', 'fagg', 'pussy', 'penis(?!ilin)', 'porno', 'dildo', 'twat(?!er|ch)', 'chink', 'squaw(?!k)']) p
    cross join lateral (select regexp_replace(p, '^<', '(?<![a-zçğıöşüâîû])') as re) r
    -- Türkçe harf içeren "SIKIŞTIM" yalnızca Türkçe kuralla küçültülür: "sıkıştım".
    where private.lower_word(txt, 'tr') ~ r.re or (p !~ 'sikiş' and private.lower_word(txt, 'en') ~ r.re))
$$;
revoke all on function private.text_banned(text) from public, anon, authenticated;

do $$
declare
  fn  text;
  d   text;
  old text := 'private.contains_banned(';
begin
  foreach fn in array array['public.chat_post(text, text, text, boolean)', 'public.note_save(text, text, text, text, text, boolean)'] loop
    d := pg_get_functiondef(fn::regprocedure);
    if length(replace(d, old, '')) <> length(d) - length(old) then raise exception 'beklenen metin yok: %', fn; end if;
    execute replace(d, old, 'private.text_banned(');
  end loop;
end $$;
