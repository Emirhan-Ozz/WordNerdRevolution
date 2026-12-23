// Sohbet, bildirim, takip ve defterin uçtan uca testi: iki üye ve bir misafir, canlı kanallar, gizlilik.
// DİKKAT: canlı projede zz_test_* ve Guest* hesapları açar; açtığı hesapların hepsini kendisi siler (mesajları da gider).
// Çalıştırma: npm run test:social   (private.settings.registration_open = true iken)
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
const users = [];
async function enter(username, password, leave) {
  const sb = client();
  const { data, error } = await sb.auth.signInWithPassword({ email: `${username.toLowerCase()}@users.wordnerd.local`, password });
  assert.equal(error, null);
  const u = { name: username, id: data.user.id, sb, leave, rpc: async (fn, args) => {
    const { data: d, error: e } = await sb.rpc(fn, args);
    if (e) throw new Error(`${fn}: ${e.code} ${e.message}`);
    return d;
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
after(async () => {
  for (const u of users) {
    await u.sb.realtime.disconnect();
    assert.deepEqual(await call(u.sb, 'account', u.leave), { ok: true }, u.name);
  }
});
// ms içinde bağlanamazsa null döner (ilk bağlantı hata verebilir, istemci yeniden dener).
async function listen(u, topic, ms = 15000) {
  const got = [];
  await u.sb.realtime.setAuth();
  const ch = u.sb.channel(topic, { config: { private: true } });
  ch.on('broadcast', { event: 'change' }, m => got.push({ at: Date.now(), payload: m.payload }));
  const ok = await new Promise(resolve => {
    ch.subscribe(s => { if (s === 'SUBSCRIBED') resolve(true); });
    setTimeout(resolve, ms, false);
  });
  if (!ok) await u.sb.removeChannel(ch);
  return ok ? { ch, got } : null;
}
const until = async (ok, ms = 5000) => {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise(r => setTimeout(r, 50))) if (ok()) return true;
  return false;
};

let a, b, g;

test('takip bildirimi yalnızca sahibine ulaşır', async () => {
  [a, b] = [await member('a'), await member('b')];
  const { username, password } = await call(client(), 'guest');
  g = await enter(username, password, { action: 'leave' });
  const mine = await listen(a, 'user:' + a.id);
  assert.ok(mine, 'kendi kanalına bağlanamadı');
  assert.equal(await listen(b, 'user:' + a.id, 5000), null, 'başkasının bildirim kanalı dinlenebiliyor');
  assert.equal((await b.rpc('set_follow', { username: a.name, follow: true })).followers, 1);
  assert.ok(await until(() => mine.got.length), 'bildirim yayını gelmedi');
  const list = await a.rpc('notifications_list', { max_rows: 5 });
  assert.equal(list.unread, 1);
  assert.equal(list.items[0].actor, b.name);
  assert.equal((await b.rpc('notifications_list')).items.length, 0);
  assert.equal((await a.rpc('search_users', { q: '@' + b.name })).items[0].username, b.name);
});

test('mesaj anında düşer, içerik yayında gitmez', async () => {
  const room = await listen(a, 'chat:general');
  assert.ok(room, 'sohbet kanalına bağlanamadı');
  const sent = Date.now();
  const text = 'zz deneme ' + run;
  const post = await b.rpc('chat_post', { room: 'general', message: text });
  assert.ok(post.ok, JSON.stringify(post));
  assert.ok(await until(() => room.got.length), 'mesaj yayını gelmedi');
  console.log(`  mesaj ${room.got[0].at - sent} ms içinde ulaştı`);
  assert.ok(!JSON.stringify(room.got).includes(text));
  const seen = (await a.rpc('chat_view', { room: 'general' })).messages.at(-1);
  assert.deepEqual([seen.u, seen.t, seen.mine, seen.del], [b.name, text, false, false]);
  assert.equal((await g.rpc('chat_post', { room: 'general', message: 'x' })).error, 'err_chat_guest');
  assert.equal((await a.rpc('chat_delete', { message_id: post.message.id })).error, 'err_bad_request');
  room.got.length = 0;
  assert.ok((await b.rpc('chat_delete', { message_id: post.message.id })).ok);
  assert.ok(await until(() => room.got.length), 'silme yayını gelmedi');
  assert.ok((await a.rpc('chat_view', { room: 'general' })).deleted.includes(post.message.id));

  // istemci kanala kendisi yayın yapamaz
  room.got.length = 0;
  const fake = await listen(b, 'chat:general');
  await fake.ch.send({ type: 'broadcast', event: 'change', payload: {} });
  assert.equal(await until(() => room.got.length, 1500), false, 'istemci sahte yayın yapabildi');
});

test('tablolar ve başkasının defteri kapalı', async () => {
  assert.equal((await a.sb.from('chat_messages').select('id')).error?.code, '42501');
  assert.equal((await a.sb.from('notifications').insert({ user_id: b.id, type: 'follow' })).error?.code, '42501');
  assert.equal((await client().rpc('chat_view', { room: 'general' })).error?.code, '42501');
  assert.ok((await a.rpc('note_save', { word: 'ışık', meaning: 'light', lang: 'tr' })).ok);
  assert.equal((await a.sb.from('notebook_entries').select('id,word')).data[0].word, 'IŞIK');
  assert.deepEqual((await b.sb.from('notebook_entries').select('id,word')).data, []);
});
