-- tests/game_parity.php ile aynı tahmin dizilerini SQL kurallarıyla oynatır. Çıktı satır satır aynı olmalı.
begin;
create function pg_temp.pick(seed text, n integer) returns integer language sql as
  $$ select ('x' || substr(md5(seed), 1, 7))::bit(28)::int % n $$;
create function pg_temp.parity() returns setof text language plpgsql as $$
declare
  l text; h boolean; answers text[]; valid text[]; same text[]; log text; seen jsonb;
  seed text; answer text; g jsonb; r jsonb; w text; kind int; k text; last jsonb;
begin
  foreach l in array array['tr', 'en'] loop
    answers := array(select word from public.words where lang = l and is_answer order by rank);
    valid := array(select word from public.words where lang = l order by word collate "C");
    foreach h in array array[false, true] loop
      log := ''; seen := '{}';
      for c in 0..299 loop
        seed := l || '-' || case when h then 'h' else 'n' end || '-' || c;
        answer := answers[pg_temp.pick(seed || '-a', cardinality(answers)) + 1];
        same := array(select x from unnest(valid) with ordinality t(x, i) where left(x, 1) = left(answer, 1) order by i);
        g := '{"rows": [], "status": "playing"}';
        for s in 0..13 loop
          exit when g ->> 'status' <> 'playing';
          kind := pg_temp.pick(seed || '-' || s || '-k', 12);
          w := case when kind < 3 then valid[pg_temp.pick(seed || '-' || s || '-w', cardinality(valid)) + 1]
                    else same[pg_temp.pick(seed || '-' || s || '-w', cardinality(same)) + 1] end;
          if kind = 8 and g -> 'rows' <> '[]' then w := g -> 'rows' -> 0 ->> 'word'; end if;
          if kind = 9 then w := ' ' || private.upper_word(w, l) || ' '; end if;
          if kind = 10 then w := left(w, 4) || case when s % 2 = 1 then '' else 'q' end; end if;
          if kind = 11 then w := case when s > 4 then answer when l = 'tr' then 'kahpe' else 'queer' end; end if;
          r := private.apply_guess(w, answer, g -> 'rows', '[]', h, l);
          if r ? 'error' then
            k := r ->> 'error';
            log := log || k || ':' || coalesce(r -> 'params' ->> 'n', '') || coalesce(r -> 'params' ->> 'l', '') || ';';
          else
            g := r; k := r ->> 'status'; last := g -> 'rows' -> -1;
            log := log || k || ':' || (last ->> 'word')
              || (select string_agg(left(m, 1), '' order by i) from jsonb_array_elements_text(last -> 'marks') with ordinality t(m, i)) || ';';
          end if;
          seen := seen || jsonb_build_object(k, coalesce((seen ->> k)::int, 0) + 1);
        end loop;
        log := log || E'\n';
      end loop;
      return next l || case when h then ' zor ' else ' normal ' end || md5(log) || ' '
        || (select string_agg(key || '=' || value, ' ' order by key collate "C") from jsonb_each_text(seen));
    end loop;
  end loop;
end $$;
select * from pg_temp.parity() as sonuc;
rollback;
