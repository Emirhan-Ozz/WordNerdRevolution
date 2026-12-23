// Oyun sonunda kelimenin anlamını döner. İlk soruşta dış sözlükten alır, sonra definitions tablosundan verir.
import { admin, Fail, limit, serve } from '../_shared/wn.ts';
import { lookUp } from '../_shared/dictionary.ts';

serve(async (body, req) => {
  const token = req.headers.get('authorization')?.replace(/^Bearer /i, '') ?? '';
  const { data: { user } } = await admin.auth.getUser(token);
  if (!user) throw new Fail('err_session');
  await limit('define', user.id, 60, 600);

  const lang = body.lang ?? '';
  const word = (body.word ?? '').trim().toLocaleLowerCase(lang === 'tr' ? 'tr' : 'en');
  const { data: known, error } = await admin.from('words').select('is_answer').eq('lang', lang).eq('word', word).maybeSingle();
  if (error) throw error;
  if (!known?.is_answer) throw new Fail('err_bad_request');

  const { data: cached, error: readError } = await admin.from('definitions').select('data').eq('lang', lang).eq('word', word).maybeSingle();
  if (readError) throw readError;
  if (cached) return { definition: cached.data };

  const definition = await lookUp(lang, word);
  if (!definition) throw new Fail('err_dict_unavailable');
  const { error: saveError } = await admin.from('definitions')
    .upsert({ lang, word, data: definition }, { onConflict: 'lang,word', ignoreDuplicates: true });
  if (saveError) throw saveError;
  return { definition };
});
