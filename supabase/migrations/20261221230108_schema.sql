-- WordNerd: temel şema, RLS ve yetkiler (Aşama 1)
--
-- İlkeler
--   * İstemci (anon, authenticated) hiçbir tabloya yazamaz; yazmalar RPC / Edge Function ile yapılır.
--   * Gizli tablolarda (words, daily_words, user_recovery, challenge_rounds) istemciye ne GRANT ne policy vardır.
--   * Bir tabloda yalnızca bazı kolonlar gizliyse (cevap, harfler) GRANT kolon bazında verilir.
--     Bu tablolarda istemci select('*') değil, kolon adlarını yazarak sorgular.
--   * service_role'e de açıkça GRANT verilir; proje ayarı bunu kendiliğinden yapmaz.

-- Yeni tablolarda anon/authenticated'a kendiliğinden kalan TRUNCATE, TRIGGER vb. yetkileri kapat.
alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated;

-- API'ye açılmayan yardımcı fonksiyonlar bu şemada durur.
create schema if not exists private;
revoke all on schema private from public;

-- ---------------------------------------------------------------- kullanıcılar

create table public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  username      text not null check (username ~ '^[A-Za-z0-9_]{3,20}$'),
  role          text not null default 'user' check (role in ('user', 'admin', 'guest')),
  is_demo       boolean not null default false,
  avatar        jsonb check (avatar is null or jsonb_typeof(avatar) = 'object'),
  unlock_all    boolean not null default false,
  season_titles jsonb not null default '[]' check (jsonb_typeof(season_titles) = 'array'),
  created_at    timestamptz not null default now()
);
create unique index profiles_username_lower_key on public.profiles (lower(username));

create table public.user_recovery (
  user_id   uuid primary key references public.profiles (id) on delete cascade,
  code_hash text not null
);

create table public.follows (
  follower   uuid not null references public.profiles (id) on delete cascade,
  followee   uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower, followee),
  check (follower <> followee)
);
create index follows_followee_idx on public.follows (followee);

-- ---------------------------------------------------------------- kelimeler (gizli)

create table public.words (
  lang      text not null check (lang in ('tr', 'en')),
  word      text not null check (char_length(word) = 5),
  is_answer boolean not null default false,
  rank      integer, -- cevap listesindeki sıra (1 = en yaygın); zamanlı mod ilk 1200 kelimeyi kullanır
  primary key (lang, word),
  check (is_answer = (rank is not null))
);
create unique index words_rank_key on public.words (lang, rank) where rank is not null;

create table public.daily_words (
  date date not null,
  lang text not null check (lang in ('tr', 'en')),
  word text not null,
  primary key (date, lang),
  foreign key (lang, word) references public.words (lang, word)
);
create index daily_words_word_idx on public.daily_words (lang, word);

-- ---------------------------------------------------------------- oyunlar ve skorlar

create table public.games (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  lang        text not null check (lang in ('tr', 'en')),
  mode        text not null check (mode in ('daily', 'unlimited')),
  hard        boolean not null default false,
  answer      text not null, -- gizli kolon; oyun bitince RPC döndürür
  rows        jsonb not null default '[]' check (jsonb_typeof(rows) = 'array'), -- [{word, marks}]
  status      text not null default 'playing' check (status in ('playing', 'won', 'lost')),
  date        date not null default (now() at time zone 'Europe/Istanbul')::date,
  started_at  timestamptz not null default now(),
  finished_at timestamptz
);
create unique index games_daily_key on public.games (user_id, lang, date) where mode = 'daily';
create unique index games_unlimited_open_key on public.games (user_id, lang)
  where mode = 'unlimited' and status = 'playing';
create index games_user_idx on public.games (user_id, started_at desc);

-- Eski kimlikler (12 haneli hex) aktarımda korunabilsin diye bu tablolarda id metindir.
create table public.scores (
  id         text primary key default encode(extensions.gen_random_bytes(6), 'hex'),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  lang       text not null check (lang in ('tr', 'en')),
  mode       text not null check (mode in ('daily', 'unlimited')),
  hard       boolean not null default false,
  hard_bonus smallint,
  won        boolean not null,
  attempts   smallint not null check (attempts between 0 and 6),
  words      jsonb not null default '[]' check (jsonb_typeof(words) = 'array'), -- gizli kolon
  answer     text not null, -- gizli kolon: günlüğü çözmeyenler bugünün cevabını görmemeli
  date       date not null,
  created_at timestamptz not null default now()
);
create index scores_board_idx on public.scores (mode, lang, date);
create index scores_user_idx on public.scores (user_id, mode, lang, date);

create table public.timed_runs (
  id         text primary key default encode(extensions.gen_random_bytes(6), 'hex'),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  lang       text not null check (lang in ('tr', 'en')),
  minutes    smallint not null check (minutes in (1, 2)),
  status     text not null default 'playing' check (status in ('playing', 'finished')),
  answer     text, -- gizli kolon: sıradaki kelime
  clues      jsonb not null default '[]', -- [{word, marks}]
  rows       jsonb not null default '[]', -- sıradaki kelimenin tahminleri
  done       jsonb not null default '[]', -- biten kelimeler [{answer, won, attempts, points}]
  score      integer not null default 0,
  solved     integer not null default 0,
  words      integer not null default 0,
  guesses    integer not null default 0,
  streak     integer not null default 0,
  bonus      integer not null default 0,
  started_at timestamptz not null default now(),
  ends_at    timestamptz, -- aktarılan eski koşularda boş
  date       date not null default (now() at time zone 'Europe/Istanbul')::date,
  created_at timestamptz not null default now(),
  check (status = 'finished' or (answer is not null and ends_at is not null))
);
create unique index timed_runs_open_key on public.timed_runs (user_id) where status = 'playing';
create index timed_runs_board_idx on public.timed_runs (minutes, lang, date) where status = 'finished';
create index timed_runs_user_idx on public.timed_runs (user_id, date);

-- ---------------------------------------------------------------- meydan okumalar

create table public.challenges (
  id          text primary key default encode(extensions.gen_random_bytes(6), 'hex'),
  creator     uuid not null references public.profiles (id) on delete cascade,
  lang        text not null check (lang in ('tr', 'en')),
  format      text not null check (format in ('bo1', 'bo3', 'bo5', 'endless')),
  size        smallint not null check (size in (2, 3)),
  hard        boolean not null default false,
  status      text not null default 'waiting' check (status in ('waiting', 'active', 'finished')),
  ended_by    uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  finished_at timestamptz,
  check ((status = 'finished') = (finished_at is not null))
);
create index challenges_creator_idx on public.challenges (creator);
create index challenges_ended_by_idx on public.challenges (ended_by);

-- Davetli: invited ve joined_at boş. Oyuncu: joined_at dolu.
create table public.challenge_players (
  challenge_id text not null references public.challenges (id) on delete cascade,
  user_id      uuid not null references public.profiles (id) on delete cascade,
  invited      boolean not null default false,
  joined_at    timestamptz,
  forfeited_at timestamptz,
  primary key (challenge_id, user_id),
  check (invited or joined_at is not null),
  check (forfeited_at is null or joined_at is not null)
);
create index challenge_players_user_idx on public.challenge_players (user_id);

-- Tur cevapları (gizli).
create table public.challenge_rounds (
  challenge_id text not null references public.challenges (id) on delete cascade,
  round        integer not null check (round >= 0),
  answer       text not null,
  created_at   timestamptz not null default now(),
  primary key (challenge_id, round)
);

-- Oyuncu başına tur tahtası (eski results + live). Rakip renkleri görür, harfleri göremez.
create table public.challenge_boards (
  challenge_id text not null,
  round        integer not null,
  user_id      uuid not null references public.profiles (id) on delete cascade,
  marks        jsonb not null default '[]' check (jsonb_typeof(marks) = 'array'),
  words        jsonb not null default '[]' check (jsonb_typeof(words) = 'array'), -- gizli kolon
  status       text not null default 'playing' check (status in ('playing', 'won', 'lost')),
  attempts     smallint not null default 0 check (attempts between 0 and 6),
  finished_at  timestamptz,
  primary key (challenge_id, round, user_id),
  foreign key (challenge_id, round) references public.challenge_rounds (challenge_id, round) on delete cascade
);
create index challenge_boards_user_idx on public.challenge_boards (user_id);

-- ---------------------------------------------------------------- sohbet, bildirim, defter

create table public.chat_messages (
  id         bigint generated by default as identity primary key,
  room       text not null check (room in ('general', 'daily:tr', 'daily:en')),
  day        date, -- günlük odalarda hangi günün kelimesi; genel odada boş
  user_id    uuid not null references public.profiles (id) on delete cascade,
  text       text not null default '' check (char_length(text) <= 400),
  gif_url    text,
  spoiler    boolean not null default false,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  check ((room = 'general') = (day is null))
);
create index chat_messages_room_idx on public.chat_messages (room, day, id desc);
create index chat_messages_user_idx on public.chat_messages (user_id, created_at desc);

create table public.notifications (
  id         text primary key default encode(extensions.gen_random_bytes(6), 'hex'),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  type       text not null,
  actor      uuid references public.profiles (id) on delete cascade, -- boş: sistem (sezon ödülü)
  data       jsonb not null default '{}' check (jsonb_typeof(data) = 'object'),
  read       boolean not null default false,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_actor_idx on public.notifications (actor);

create table public.notebook_entries (
  id         text primary key default encode(extensions.gen_random_bytes(6), 'hex'),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  lang       text not null default 'tr' check (lang in ('tr', 'en')),
  word       text not null check (char_length(word) between 1 and 50),
  meaning    text not null check (char_length(meaning) between 1 and 200),
  note       text not null default '' check (char_length(note) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz
);
create index notebook_entries_user_idx on public.notebook_entries (user_id, created_at desc);

-- ---------------------------------------------------------------- sezonlar, sözlük

create table public.seasons (
  id         smallint primary key check (id >= 0), -- 0 = test sezonu
  starts_on  date not null,
  ends_on    date not null,
  settled_at timestamptz,
  check (ends_on >= starts_on)
);

create table public.season_awards (
  season  smallint not null references public.seasons (id) on delete cascade,
  board   text not null check (board in ('daily', 'unlimited', 'challenge', 'timed1', 'timed2')),
  rank    smallint not null check (rank between 1 and 3),
  user_id uuid not null references public.profiles (id) on delete cascade,
  title   text generated always as ('s' || season::text || '_' || board || '_' || rank::text) stored,
  primary key (season, board, rank)
);
create index season_awards_user_idx on public.season_awards (user_id);

create table public.definitions (
  lang       text not null check (lang in ('tr', 'en')),
  word       text not null,
  data       jsonb not null,
  fetched_at timestamptz not null default now(), -- gizli kolon: sıralama son oynanan kelimeyi ele verebilir
  primary key (lang, word)
);

-- ---------------------------------------------------------------- RLS

alter table public.profiles          enable row level security;
alter table public.user_recovery     enable row level security;
alter table public.follows           enable row level security;
alter table public.words             enable row level security;
alter table public.daily_words       enable row level security;
alter table public.games             enable row level security;
alter table public.scores            enable row level security;
alter table public.timed_runs        enable row level security;
alter table public.challenges        enable row level security;
alter table public.challenge_players enable row level security;
alter table public.challenge_rounds  enable row level security;
alter table public.challenge_boards  enable row level security;
alter table public.chat_messages     enable row level security;
alter table public.notifications     enable row level security;
alter table public.notebook_entries  enable row level security;
alter table public.seasons           enable row level security;
alter table public.season_awards     enable row level security;
alter table public.definitions       enable row level security;

-- challenge_players kendi policy'sinde kendini sorgulayamaz (sonsuz döngü); bu yüzden security definer.
create function private.in_challenge(cid text)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.challenge_players p
    where p.challenge_id = cid and p.user_id = (select auth.uid())
  );
$$;
revoke all on function private.in_challenge(text) from public;
grant usage on schema private to authenticated;
grant execute on function private.in_challenge(text) to authenticated;

create policy "herkes okur" on public.profiles      for select to anon, authenticated using (true);
create policy "herkes okur" on public.follows       for select to anon, authenticated using (true);
create policy "herkes okur" on public.scores        for select to anon, authenticated using (true);
create policy "herkes okur" on public.seasons       for select to anon, authenticated using (true);
create policy "herkes okur" on public.season_awards for select to anon, authenticated using (true);
create policy "herkes okur" on public.definitions   for select to anon, authenticated using (true);

create policy "sahibi okur" on public.games            for select to authenticated using (user_id = (select auth.uid()));
create policy "sahibi okur" on public.timed_runs       for select to authenticated using (user_id = (select auth.uid()));
create policy "sahibi okur" on public.notifications    for select to authenticated using (user_id = (select auth.uid()));
create policy "sahibi okur" on public.notebook_entries for select to authenticated using (user_id = (select auth.uid()));

create policy "oyuncular ve davetliler okur" on public.challenges
  for select to authenticated using (private.in_challenge(id));
create policy "oyuncular ve davetliler okur" on public.challenge_players
  for select to authenticated using (private.in_challenge(challenge_id));
create policy "oyuncular ve davetliler okur" on public.challenge_boards
  for select to authenticated using (private.in_challenge(challenge_id));

create policy "girenler okur" on public.chat_messages
  for select to authenticated using (deleted_at is null);

-- ---------------------------------------------------------------- yetkiler

revoke all on all tables in schema public from anon, authenticated;

grant select on public.profiles, public.follows, public.seasons, public.season_awards
  to anon, authenticated;
grant select (id, user_id, lang, mode, hard, hard_bonus, won, attempts, date, created_at)
  on public.scores to anon, authenticated;
grant select (lang, word, data)
  on public.definitions to anon, authenticated;

grant select on public.challenges, public.challenge_players, public.chat_messages,
  public.notifications, public.notebook_entries
  to authenticated;
grant select (id, user_id, lang, mode, hard, rows, status, date, started_at, finished_at)
  on public.games to authenticated;
grant select (id, user_id, lang, minutes, status, clues, rows, done, score, solved, words, guesses,
              streak, bonus, started_at, ends_at, date, created_at)
  on public.timed_runs to authenticated;
grant select (challenge_id, round, user_id, marks, status, attempts, finished_at)
  on public.challenge_boards to authenticated;

-- Edge Function'lar ve aktarım betikleri.
grant select, insert, update, delete on all tables in schema public to service_role;
