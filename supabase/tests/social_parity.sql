-- tests/social_parity.php ile aynı uydurma veri; çıktı satır satır aynı olmalı. Sonda geri alınır.
begin;
create function pg_temp.pick(seed text, n integer) returns integer language sql as
  $$ select ('x' || substr(md5(seed), 1, 7))::bit(28)::int % n $$;
create function pg_temp.id(u integer) returns uuid language sql as $$ select ('00000000-0000-4000-8000-00000000f10' || u)::uuid $$;
create temp table names as select n, i from unnest(array['zzsAli', 'zzsali2', 'Xzzsali', 'zzsVeli', 'zzs_ALI', 'zzsAyse', 'zzsMehmet', 'yzzsAy']) with ordinality t(n, i);
insert into auth.users (id, email, raw_user_meta_data)
  select pg_temp.id(i::int), lower(n) || '@users.wordnerd.local', jsonb_build_object('username', n) from names;
update public.profiles p set created_at = now() + make_interval(secs => x.i) from names x where p.username = x.n;
insert into public.daily_words (date, lang, word) values (private.today(), 'tr', 'midye'), (private.today(), 'en', 'light')
  on conflict (date, lang) do update set word = excluded.word;
create temp table out (n serial, line text);

create function pg_temp.chat() returns text language plpgsql as $$
declare
  parts text[] := array['merhaba', 'MIDYE', 'midye', 'MİDYE', 'mıdye', 'Light', 'LIGHT', 'lıght', 'mid ye', 'SİKTİR', 'SIKTIR', 'Fuck', 'yavşak', 'YAVŞAK', 'shİt', 'günaydın',
    E'a\tb', E'x\r\ny', E'\n\n\n\n', '   ', E'\u007f', 'ığüşöç', '😀', repeat('uzun ', 45), repeat('ş', 199), ''];
  gifs text[] := array['', '', '', '', 'https://giphy.com/gifs/komik-kedi-AbCd1234efGH', 'http://www.giphy.com/stickers/XyZ12345678/', 'https://giphy.com/gifs/kisa-abc',
    'https://media2.giphy.com/media/a1/giphy.gif?cid=1&x=2', 'https://MEDIA.tenor.com/x/y.MP4', 'http://media.giphy.com/a.gif', 'https://kotu.example/a.gif', 'https://media5.giphy.com/a.gif',
    'https://media.giphy.com.kotu.example/a.gif', 'https://c.tenor.com/a.webp#x', 'https://i.giphy.com/a.png', ' https://i.giphy.com/b.gif ', 'https://giphy.com/gifs/AbCd1234efGH?x=1', 'gif'];
  uid uuid := pg_temp.id(1); s text; msg text; r jsonb; lines text[] := '{}'; kinds text[] := '{}';
begin
  insert into public.scores (user_id, lang, mode, hard, won, attempts, answer, date) select uid, l, 'daily', false, false, 6, 'kalem', private.today() from unnest(array['tr', 'en']) l;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', uid)::text, true);
  for i in 0..599 loop
    s := 'm' || i; msg := '';
    for k in 0..pg_temp.pick(s || '-n', 3) loop
      msg := msg || parts[1 + pg_temp.pick(s || '-' || k, array_length(parts, 1))] || case when pg_temp.pick(s || '-' || k || '-b', 2) = 1 then ' ' else '' end;
    end loop;
    delete from private.attempts where key = uid::text;
    r := public.chat_post((array['general', 'daily:tr', 'daily:en'])[1 + pg_temp.pick(s || '-r', 3)], msg, gifs[1 + pg_temp.pick(s || '-g', array_length(gifs, 1))], pg_temp.pick(s || '-s', 5) = 0);
    lines := lines || coalesce(r ->> 'error', (r -> 'message' ->> 't') || '|' || coalesce(r -> 'message' ->> 'gif', '') || '|' || (r -> 'message' ->> 'sp')::boolean::int);
    kinds := kinds || coalesce(r ->> 'error', case when (r -> 'message' ->> 'sp')::boolean then 'gizli' else 'acik' end);
  end loop;
  delete from public.scores where user_id = uid;
  return md5(array_to_string(lines, E'\n')) || ' ' || (select string_agg(k || ':' || c, ' ' order by k collate "C") from (select k, count(*) c from unnest(kinds) k group by k) q);
end $$;
insert into out (line) select 'sohbet ' || pg_temp.chat();

create function pg_temp.notes() returns text language plpgsql as $$
declare
  words text[] := array['kelime', 'çiğ köfte', 'o''clock', 'well-known', '3lü', '-tire', ' boşluk ', '', 'İSTANBUL', 'ılık', 'don’t', 'a_b', 'penis', repeat('a', 50), repeat('a', 51), E'e\u0301te', 'naïve', 'x.'];
  means text[] := array['anlamı', '', '  ', repeat('ö', 200), repeat('ö', 201), 'orospu', ' iki yan '];
  notes text[] := array['', 'not', repeat('n', 300), repeat('n', 301), 'FUCK'];
  uid uuid := pg_temp.id(1); s text; r jsonb; lines text[] := '{}'; good int := 0; e public.notebook_entries;
begin
  for i in 0..399 loop
    s := 'n' || i;
    delete from private.attempts where key = uid::text;
    delete from public.notebook_entries where user_id = uid;
    r := public.note_save(words[1 + pg_temp.pick(s || '-w', 18)], means[1 + pg_temp.pick(s || '-m', 7)], notes[1 + pg_temp.pick(s || '-n', 5)], (array['tr', 'en', 'de', ''])[1 + pg_temp.pick(s || '-l', 4)]);
    if (r ->> 'ok')::boolean then
      select * into e from public.notebook_entries where user_id = uid;
      lines := lines || concat_ws('|', e.word, e.meaning, e.note, e.lang); good := good + 1;
    else lines := lines || (r ->> 'error'); end if;
  end loop;
  return md5(array_to_string(lines, E'\n')) || ' ' || good;
end $$;
insert into out (line) select 'defter ' || pg_temp.notes();

insert into public.follows (follower, followee)
  select pg_temp.id(a.i::int), pg_temp.id(b.i::int) from names a, names b where a.i <> b.i and pg_temp.pick('f' || (a.i - 1) || '-' || (b.i - 1), 3) = 0;
insert into out (line) select 'ara ' || q || ': ' || coalesce((select string_agg(x ->> 'username', ',' order by o) from jsonb_array_elements(public.search_users(q) -> 'items') with ordinality t(x, o)), '')
  from unnest(array['zzsali', '@ZZSALI', 'ZZSA', 'zzs', '  zzsay ', '', '@', 'zzsyok']) with ordinality t(q, i) order by i;

do $$
declare u int; p int;
begin
  for i in 0..119 loop
    u := 1 + pg_temp.pick('g' || i || '-u', 8); p := pg_temp.pick('g' || i || '-p', 7);
    insert into public.scores (user_id, lang, mode, hard, won, attempts, answer, date) values (pg_temp.id(u), 'tr', 'daily', false, p > 0, case when p > 0 then 7 - p else 6 end, 'kalem', private.today() - 1);
    perform private.notify_passed(pg_temp.id(u), p);
    update public.notifications set created_at = now() + make_interval(secs => i + 1) where created_at = now();
  end loop;
end $$;
create temp table passed as select x.i, x.n || ' ' || coalesce(string_agg(a.username || ':' || (t.data ->> 'points'), ',' order by t.created_at desc), '') as line, count(t.id) as c
  from names x left join public.notifications t on t.user_id = pg_temp.id(x.i::int) left join public.profiles a on a.id = t.actor group by x.i, x.n;
insert into out (line) select 'gecti ' || md5(string_agg(line, E'\n' order by i)) || ' ' || sum(c) from passed;
insert into out (line) select line from passed where i = 1;
select line from out order by n;
rollback;
