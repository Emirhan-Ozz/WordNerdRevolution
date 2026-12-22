// Meydan okumanın uçtan uca testi: iki üye ve bir misafir, canlı kanal, gizlilik. DİKKAT: canlı projede zz_test_* ve Guest* hesapları açar.
// Çalıştırma: npm run test:challenge   (private.settings.registration_open = true iken)
// Açtığı hesapların ve serilerin hepsini kendisi siler.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';

const config = readFileSync(new URL('../web/assets/js/config.js', import.meta.url), 'utf8');
const url = config.match(/supabaseUrl: '([^']+)'/)[1];
const key = config.match(/supabaseKey: '([^']+)'/)[1];
const { answers } = JSON.parse(readFileSync(new URL('../supabase/words/words_tr_5.json', import.meta.url), 'utf8'));
const client = () => createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const call = async (sb, fn, body = {}) => {
  const { data, error } = await sb.functions.invoke(fn, { body });
  if (error) throw new Error(`${fn}: ${error.message}`);
  return data;
};
const users = [];
async function enter(username, password, leave) {
  const sb = client();
  const { error } = await sb.auth.signInWithPassword({ email: `${username.toLowerCase()}@users.wordnerd.local`, password });
  assert.equal(error, null);
  const u = { name: username, sb, leave, rpc: async (fn, args) => {
    const { data, error: e } = await sb.rpc(fn, args);
    if (e) throw new Error(`${fn}: ${e.code} ${e.message}`);
    return data;
  } };
  users.push(u);
  return u;
}
const run = Date.now().toString(36).slice(-6);
async function member(letter) {
  const username = `zz_test_${run}${letter}`, password = crypto.randomUUID();
  const res = await call(client(), 'register', { username, password, password2: password });
  assert.ok(res.code, JSON.stringify(res));
  return enter(username, password, { action: 'delete', current: password });
}
async function guest() {
  const g = await call(client(), 'guest');
  return enter(g.username, g.password, { action: 'leave' });
}
after(async () => {
  for (const u of users) {
    await u.sb.realtime.disconnect();
    assert.deepEqual(await call(u.sb, 'account', u.leave), { ok: true }, u.name);
  }
});

const listen = async (u, id) => {
  const got = [];
  await u.sb.realtime.setAuth();
  const ch = u.sb.channel('challenge:' + id, { config: { private: true } });
  for (const event of ['change', 'typing']) ch.on('broadcast', { event }, m => got.push({ event, payload: m.payload, at: Date.now() }));
  const status = await new Promise(resolve => {
    ch.subscribe(s => { if (s === 'SUBSCRIBED') resolve(s); }); // ilk bağlantı hata verebilir, istemci yeniden dener
    setTimeout(resolve, 15000, 'bağlanamadı');
  });
  return { ch, got, status };
};
const until = async (ok, ms = 5000) => {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise(r => setTimeout(r, 50))) if (ok()) return true;
  return false;
};

let a, b, g, id, first, la;

test('davet, kanal ve gizli tablolar', async () => {
  [a, b, g] = [await member('a'), await member('b'), await guest()]; // üyeler önce silinir, sonra misafir
  id = (await a.rpc('challenge_create', { kind: 'friend', lang: 'tr', format: 'bo1', hard: false, invites: ['@' + b.name] })).id;
  assert.match(id, /^[0-9a-f]{12}$/);
  assert.equal((await g.rpc('challenge_create', { kind: 'link', lang: 'tr', format: 'bo1' })).error, 'err_guest_challenge');
  assert.equal((await b.rpc('challenge_list')).invites[0].id, id);
  assert.equal((await g.rpc('challenge_action', { challenge_id: id, action: 'join' })).error, 'err_bad_request');
  assert.equal((await client().rpc('challenge_view', { challenge_id: id })).error?.code, '42501');
  assert.equal((await b.sb.from('challenge_rounds').select('answer')).error?.code, '42501');
  assert.equal((await b.sb.from('challenge_boards').select('words')).error?.code, '42501');
  assert.equal((await b.sb.from('challenges').update({ winner: null }).eq('id', id)).error?.code, '42501');
  assert.equal((await b.sb.rpc('retire_guest', { user_id: '00000000-0000-4000-8000-000000000000' })).error?.code, '42501');
});

test('hamle rakibe anında ulaşır, harfler gitmez', async () => {
  la = await listen(a, id);
  assert.equal(la.status, 'SUBSCRIBED');
  assert.equal((await b.rpc('challenge_action', { challenge_id: id, action: 'join' })).ready, true);
  assert.ok(await until(() => la.got.some(m => m.event === 'change')), 'katılma yayını gelmedi');
  const lb = await listen(b, id);
  await lb.ch.send({ type: 'broadcast', event: 'typing', payload: { name: b.name, round: 0, row: 0, n: 3 } });
  assert.ok(await until(() => la.got.some(m => m.event === 'typing' && m.payload.n === 3)), 'yazıyor bilgisi gelmedi');

  assert.ok(!('answer' in (await b.rpc('challenge_start', { challenge_id: id })).state));
  la.got.length = 0;
  const sent = Date.now();
  first = (await b.rpc('challenge_guess', { challenge_id: id, round: 1, word: answers[0] })).state;
  assert.ok(await until(() => la.got.length), 'hamle yayını gelmedi');
  console.log(`  hamle ${la.got[0].at - sent} ms içinde ulaştı`);
  assert.ok(!JSON.stringify(la.got).includes(answers[0]));
  const seen = await a.rpc('challenge_view', { challenge_id: id, round: 0 });
  assert.deepEqual(seen.boards[1].rows, [first.rows[0].marks]);
  assert.ok(!JSON.stringify(seen).includes(`"${answers[0]}"`));
});

test('seride olmayan kanala yazamaz', async () => {
  const lg = await listen(g, id);
  assert.equal(lg.status, 'SUBSCRIBED');
  la.got.length = 0;
  await lg.ch.send({ type: 'broadcast', event: 'typing', payload: { name: b.name, round: 0, row: 1, n: 5 } });
  assert.equal(await until(() => la.got.length, 1500), false);
});

test('aynı kelime iki oyuncuya da gider, seri biter', async () => {
  const play = async (u, known) => {
    let { state } = await u.rpc('challenge_start', { challenge_id: id });
    let pool = answers;
    for (let word = known; state.status === 'playing';) {
      pool = pool.filter(w => state.rows.every(r => same(mark(r.word, w), r.marks)));
      word ??= pool[0];
      const res = await u.rpc('challenge_guess', { challenge_id: id, round: 1, word });
      assert.ok(res.ok, JSON.stringify(res));
      state = res.state;
      word = null;
    }
    return state;
  };
  const sb = await play(b);
  const sa = await play(a, sb.answer);
  assert.equal(sa.answer, sb.answer);
  assert.equal(sa.status, 'won');
  assert.equal(sa.seriesOver, true);
  const v = await b.rpc('challenge_view', { challenge_id: id });
  assert.equal(v.winner, a.name);
  assert.equal(v.table[0].answer, sa.answer);
  assert.equal((await a.rpc('get_profile', {})).challenges.won, 1);
  assert.ok((await a.rpc('leaderboard', { board: 'challenge' })).rows.some(r => r.username === a.name && r.won === 1));
});

const same = (x, y) => x.every((m, i) => m === y[i]);
function mark(guess, answer) {
  const G = [...guess], A = [...answer], out = G.map((c, i) => (c === A[i] ? 'correct' : 'absent'));
  const left = A.filter((c, i) => c !== G[i]);
  G.forEach((c, i) => { const k = left.indexOf(c); if (out[i] !== 'correct' && k >= 0) { out[i] = 'present'; left.splice(k, 1); } });
  return out;
}

test('misafir linkle katılır, ayrılınca seriden çıkar', async () => {
  const link = (await a.rpc('challenge_create', { kind: 'group', lang: 'en', format: 'endless' })).id;
  assert.equal((await g.rpc('challenge_action', { challenge_id: link, action: 'join' })).ready, false);
  assert.equal((await g.rpc('challenge_start', { challenge_id: link })).error, 'err_challenge_wait');
  assert.equal((await a.rpc('challenge_view', { challenge_id: link })).boards.length, 2);
});
