-- "Sıra sende" bildirimi: bir oyuncu turunu bitirince, o tura henüz başlamamış rakiplerine haber gider.
-- Aynı seri için okunmamış bir bildirim dururken yenisi eklenmez; oyuncu turunu oynayınca o bildirim okundu sayılır.

-- played: from_user'ın az önce bitirdiği tur. Sırası bu turda ya da daha geride olan ve sıradaki turunda tahmini
-- bulunmayanlara gider; aynı anda oynayan, önde giden, çekilen ve misafir oyunculara gitmez.
create function private.challenge_notify_turn(c public.challenges, played integer, from_user uuid)
returns void
language sql security definer
set search_path = ''
as $$
  insert into public.notifications (user_id, type, actor, data)
  select u.id, 'challenge_turn', from_user, jsonb_build_object('id', c.id)
  from public.challenge_players p join public.profiles u on u.id = p.user_id
  cross join lateral (select private.challenge_next(c, u.id) as r) nx
  where p.challenge_id = c.id and u.id <> from_user and u.role <> 'guest' and nx.r <= played
    and not exists (select 1 from public.challenge_boards b
                    where b.challenge_id = c.id and b.round = nx.r and b.user_id = u.id and b.attempts > 0)
    and not exists (select 1 from public.notifications n
                    where n.user_id = u.id and n.type = 'challenge_turn' and n.data ->> 'id' = c.id and not n.read)
$$;
revoke all on function private.challenge_notify_turn(public.challenges, integer, uuid) from public, anon, authenticated;

-- Gövde 20261222224934_challenge.sql ile aynıdır; yalnızca tur bitince yapılanlar değişti.
create or replace function public.challenge_guess(challenge_id text, round integer, word text)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  c   public.challenges;
  b   public.challenge_boards;
  res jsonb;
begin
  select * into c from public.challenges x where x.id = challenge_guess.challenge_id for update;
  select * into b from public.challenge_boards x
  where x.challenge_id = c.id and x.user_id = uid and x.round = challenge_guess.round - 1;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'err_no_game');
  end if;
  if b.status <> 'playing' or b.round is distinct from private.challenge_next(c, uid) then
    return jsonb_build_object('ok', false, 'error', 'err_finished', 'params', '{}'::jsonb);
  end if;
  if not public.take_attempt('guess', uid::text, 90, 60) then
    return jsonb_build_object('ok', false, 'error', 'err_rate_limit');
  end if;
  res := private.apply_guess(challenge_guess.word,
    (select r.answer from public.challenge_rounds r where r.challenge_id = c.id and r.round = b.round),
    private.challenge_state(c, b) -> 'rows', '[]', c.hard, c.lang);
  if res ? 'error' then
    return jsonb_build_object('ok', false) || res;
  end if;
  update public.challenge_boards x set words = jsonb_path_query_array(res -> 'rows', '$[*].word'),
    marks = jsonb_path_query_array(res -> 'rows', '$[*].marks'), status = res ->> 'status',
    attempts = jsonb_array_length(res -> 'rows'), finished_at = case when res ->> 'status' <> 'playing' then now() end
  where x.challenge_id = c.id and x.round = b.round and x.user_id = uid returning * into b;
  if b.status <> 'playing' then
    c := private.challenge_sync(c.id);
    update public.notifications n set read = true
    where n.user_id = uid and n.type = 'challenge_turn' and n.data ->> 'id' = c.id and not n.read;
    if c.status = 'finished' then
      perform private.challenge_notify_all(c.id, 'challenge_finished', uid);
    else
      perform private.challenge_notify_turn(c, b.round, uid);
    end if;
  end if;
  perform private.challenge_ping(c.id);
  return jsonb_build_object('ok', true, 'state', private.challenge_state(c, b));
end $$;
