-- Gri çıkan harfler artık yazılabilir. İsteyen oyuncu Ayarlar > "Gri harfleri kilitle" ile kendi tarayıcısında kilitler;
-- sunucuda yalnızca aynı kelimenin ikinci kez denenmesi engellenir. İmza değişmediği için apply_guess ve izinler aynen kalır.
create or replace function private.repeat_rule_error(word text, rows jsonb, known jsonb, lang text)
returns jsonb
language plpgsql immutable
set search_path = ''
as $$
begin
  if exists (select 1 from jsonb_array_elements(rows) r where r ->> 'word' = repeat_rule_error.word) then
    return jsonb_build_object('error', 'err_repeat_word', 'params', '{}'::jsonb);
  end if;
  return null;
end $$;
