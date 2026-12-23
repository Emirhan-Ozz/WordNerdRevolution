// Sözlük function'ının uçtan uca testi: misafir girişi, dış sözlük, önbellek ve yetkiler.
// DİKKAT: canlı projede bir Guest* hesabı açar ve siler; definitions tablosuna iki gerçek kelimenin anlamını yazar.
// Çalıştırma: npm run test:define
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';

const config = readFileSync(new URL('../web/assets/js/config.js', import.meta.url), 'utf8');
const client = () => createClient(config.match(/supabaseUrl: '([^']+)'/)[1], config.match(/supabaseKey: '([^']+)'/)[1],
  { auth: { persistSession: false, autoRefreshToken: false } });
const call = async (sb, fn, body = {}) => {
  const { data, error } = await sb.functions.invoke(fn, { body });
  if (error) throw new Error(`${fn}: ${error.message}`);
  return data;
};
let guest;
after(async () => { if (guest) assert.deepEqual(await call(guest, 'account', { action: 'leave' }), { ok: true }); });

test('girişsiz anlam verilmez', async () =>
  assert.deepEqual(await call(client(), 'define', { lang: 'tr', word: 'kalem' }), { error: 'err_session' }));

test('misafir anlamı görür, ikinci soruş önbellekten gelir', async () => {
  guest = client();
  const { username, password } = await call(client(), 'guest');
  const { error } = await guest.auth.signInWithPassword({ email: `${username.toLowerCase()}@users.wordnerd.local`, password });
  assert.equal(error, null);
  for (const [lang, word, source] of [['tr', 'KALEM', 'TDK'], ['en', 'light', 'Free Dictionary']]) {
    const ms = [], got = [];
    for (let i = 0; i < 2; i++) {
      const t = Date.now();
      got.push(await call(guest, 'define', { lang, word }));
      ms.push(Date.now() - t);
    }
    console.log(`  ${lang}: ilk ${ms[0]} ms, önbellek ${ms[1]} ms`);
    const d = got[0].definition;
    assert.ok(d?.found && d.meanings.length >= 1 && d.meanings.length <= 3 && d.meanings[0].text, JSON.stringify(got[0]));
    assert.ok(d.source.startsWith(source));
    assert.deepEqual(got[1], got[0]);
  }
});

test('cevap listesinde olmayan kelime sorulamaz', async () => {
  for (const body of [{ lang: 'tr', word: 'zzzzz' }, { lang: 'de', word: 'kalem' }, { lang: 'tr' }, {}]) {
    assert.deepEqual(await call(guest, 'define', body), { error: 'err_bad_request' });
  }
});

test('misafir önbelleği ve yönetim verisini okuyamaz', async () => {
  assert.equal((await guest.from('definitions').select('word').limit(1)).error?.code, '42501');
  assert.equal((await guest.rpc('admin_users')).data.error, 'err_forbidden');
  assert.equal((await client().rpc('admin_users')).error?.code, '42501');
});
