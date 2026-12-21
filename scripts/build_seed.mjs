// supabase/words/words_{tr,en}_5.json -> supabase/seed.sql
// Kullanım: node scripts/build_seed.mjs
// Her blok, kelimelerin eksiksiz geldiğini md5 ile denetler; tekrar çalıştırılabilir.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const CHUNK = 1000;
const root = new URL('../supabase/', import.meta.url);
const out = ['-- scripts/build_seed.mjs üretir; elle düzenleme.\n'];

for (const lang of ['tr', 'en']) {
  const { answers, valid } = JSON.parse(readFileSync(new URL(`words/words_${lang}_5.json`, root), 'utf8'));
  const isAnswer = new Set(answers);
  const others = valid.filter(w => !isAnswer.has(w)).sort();
  for (const [list, answer] of [[answers, true], [others, false]]) {
    for (let i = 0; i < list.length; i += CHUNK) {
      const words = list.slice(i, i + CHUNK).join(' ');
      if (!/^[\p{Ll} ]+$/u.test(words)) throw new Error(`Beklenmeyen karakter: ${lang} ${i}`);
      const md5 = createHash('md5').update(words).digest('hex');
      out.push(`do $$
declare w text := '${words}';
begin
  if md5(w) <> '${md5}' then raise exception 'seed bozuk: ${lang} ${answer ? 'cevap' : 'geçerli'} ${i} (%)', md5(w); end if;
  insert into public.words (lang, word, is_answer, rank)
  select '${lang}', t.word, ${answer}, ${answer ? `${i} + t.ord` : 'null'}
  from unnest(string_to_array(w, ' ')) with ordinality as t(word, ord)
  on conflict (lang, word) do nothing;
end $$;
`);
    }
  }
}
writeFileSync(new URL('seed.sql', root), out.join('\n'));
console.log(`${out.length - 1} blok yazıldı`);
