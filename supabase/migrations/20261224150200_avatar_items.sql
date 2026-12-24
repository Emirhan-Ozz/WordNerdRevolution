-- Avatar ve profil arka planı: yeni parçalar ve yeni "çerçeve" türü. Kilit, iki nokta üst üsteden sonraki başarımdır.
insert into private.avatar_items (slot, item, need)
select c.slot, split_part(i, ':', 1), nullif(split_part(i, ':', 2), '')
from (values
  (1, 'skin', 's9 s10 s11'),
  (2, 'hair', 'wavy pixie topknot pigtails spacebuns:quick3 dreads:wins5 mullet:unlimited_play10'),
  (3, 'hairColor', 'h11 h12 h13 h14:first_game h15:first_win h16:challenge1 h17:streak14'),
  (4, 'face', 'love laugh smirk angry dizzy:two_try'),
  (5, 'bg', 'sakura city forest snow desert library:notebook1 neon:streak3 galaxy:play10'),
  (6, 'outfit', 'overalls varsity turtleneck kimono labcoat:notebook5 armor:challenge_series3 astronaut:streak14 robe:unlimited_wins25'),
  (7, 'hat', 'catears bunny santa chef cowboy pirate:wins5 tophat:challenge_win viking:hard1 halo:streak7'),
  (8, 'glasses', 'round 3d eyepatch:challenge1 mask:streak3 vr:unlimited_streak10'),
  (9, 'frame', 'none simple rainbow candy flowers ice:play10 pixel:unlimited_play10 stars:first_try neon:streak3 laurel:wins25 flame:hard10 gold:streak30 diamond:wins100'),
  (10, 'banner', 'istanbul sakura city sunset snow forest desert:follow1 rain:notebook1 fireworks:first_win balloons:quick3 arcade:unlimited_win1 library:notebook5 rocket:challenge_win')
) c(n, slot, items) cross join lateral unnest(string_to_array(c.items, ' ')) with ordinality t(i, k)
order by c.n, t.k;

-- Yeni tür de temizlenen alanlara girer; gerisi aynı.
create or replace function private.clean_avatar(avatar jsonb, titles jsonb, unlocked text[] default null)
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select jsonb_object_agg(d.slot, case
      when d.slot = 'title' and v.val = any (private.season_title_ids(titles)) then v.val
      when exists (select 1 from private.avatar_items i where i.slot = d.slot and i.item = v.val
                   and (i.need is null or unlocked is null or i.need = any (unlocked))) then v.val
      else d.def end)
  from (values ('skin', 's2'), ('hair', 'short'), ('hairColor', 'h1'), ('face', 'smile'), ('bg', 'b1'), ('outfit', 'tshirt'),
    ('hat', 'none'), ('glasses', 'none'), ('title', 'none'), ('banner', 'none'), ('frame', 'none')) d(slot, def)
  cross join lateral (select coalesce(avatar ->> d.slot, d.def) as val) v
$$;
