// Herkese açık anahtarla (anon) gizli verinin okunamadığını ve hiçbir tabloya yazılamadığını doğrular.
// Çalıştırma: npm test   (web/assets/js/config.js içindeki projeye bağlanır, veri değiştirmez)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const config = readFileSync(new URL('../web/assets/js/config.js', import.meta.url), 'utf8');
const url = process.env.SUPABASE_URL ?? config.match(/supabaseUrl: '([^']+)'/)[1];
const key = process.env.SUPABASE_ANON_KEY ?? config.match(/supabaseKey: '([^']+)'/)[1];

async function rest(path, init = {}) {
  const res = await fetch(`${url}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: key, 'Content-Type': 'application/json', ...init.headers },
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

// 42501 = Postgres "permission denied". Boş liste yeterli sayılmaz: tablo boş olduğu için de dönebilir.
function assertDenied({ status, body }) {
  assert.ok(status === 401 || status === 403, `beklenen 401/403, gelen ${status}: ${JSON.stringify(body)}`);
  assert.equal(body.code, '42501');
}

const HIDDEN = ['words', 'daily_words', 'user_recovery', 'challenge_rounds'];
const SIGNED_IN_ONLY = ['games', 'timed_runs', 'challenges', 'challenge_players', 'challenge_boards',
  'chat_messages', 'notifications', 'notebook_entries'];
const PUBLIC = {
  profiles: 'id,username,role,avatar',
  follows: 'follower,followee',
  scores: 'id,user_id,lang,mode,won,attempts,date',
  seasons: 'id,starts_on,ends_on',
  season_awards: 'season,board,rank,title',
  definitions: 'lang,word,data',
};

for (const table of HIDDEN) {
  test(`gizli tablo okunamıyor: ${table}`, async () => assertDenied(await rest(`${table}?select=*&limit=1`)));
}
for (const table of SIGNED_IN_ONLY) {
  test(`girişsiz okunamıyor: ${table}`, async () => assertDenied(await rest(`${table}?select=*&limit=1`)));
}
for (const column of ['answer', 'words']) {
  test(`gizli kolon okunamıyor: scores.${column}`, async () => assertDenied(await rest(`scores?select=${column}&limit=1`)));
}
test('gizli kolonla süzme yapılamıyor: scores.answer', async () =>
  assertDenied(await rest('scores?select=id&answer=eq.kalem&limit=1')));
test('gizli kolon okunamıyor: definitions.fetched_at', async () =>
  assertDenied(await rest('definitions?select=word&order=fetched_at.desc&limit=1')));

for (const [table, columns] of Object.entries(PUBLIC)) {
  test(`herkese açık tablo okunuyor: ${table}`, async () => {
    const { status, body } = await rest(`${table}?select=${columns}&limit=1`);
    assert.equal(status, 200, JSON.stringify(body));
    assert.ok(Array.isArray(body));
  });
}

for (const table of [...HIDDEN, ...SIGNED_IN_ONLY, ...Object.keys(PUBLIC)]) {
  test(`yazılamıyor: ${table}`, async () =>
    assertDenied(await rest(table, { method: 'POST', body: '{}', headers: { Prefer: 'return=minimal' } })));
}
