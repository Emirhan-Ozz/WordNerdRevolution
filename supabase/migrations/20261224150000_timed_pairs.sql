-- Zamanlı mod: ipucu en fazla 2 olası cevap bırakır, kelime başına 2 hak vardır.
-- İlk hakta bilmek +3 puan ve +5 sn. Eski +10 sn, 2 adaylı havuzda süreyi hiç bitirmeyebilirdi.
do $$
declare
  r record;
  d text;
begin
  for r in select * from (values
    ('private.build_timed_clues(text)', 'c.candidates <= 3', 'c.candidates <= 2'),
    ('private.timed_view(public.timed_runs, jsonb)', '''tries'', 3', '''tries'', 2'),
    ('public.timed_guess(text)', 'tries >= 3', 'tries >= 2'),
    ('public.timed_guess(text)', '+ (3 - tries)', '+ case when tries = 1 then 3 else 0 end'),
    ('public.timed_guess(text)', 'then 10 else 0', 'then 5 else 0')) v(fn, old, new)
  loop
    d := pg_get_functiondef(r.fn::regprocedure);
    if length(replace(d, r.old, '')) <> length(d) - length(r.old) then raise exception 'beklenen metin yok: %', r.fn; end if;
    execute replace(d, r.old, r.new);
  end loop;
end $$;

select private.build_timed_clues('tr');
select private.build_timed_clues('en');
