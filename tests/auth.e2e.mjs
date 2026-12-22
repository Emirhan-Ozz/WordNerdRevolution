// Giriş sisteminin uçtan uca testi. DİKKAT: canlı projede zz_test_* ve Guest* hesapları açar.
// Çalıştırma: npm run test:auth   (private.settings.registration_open = true iken)
// Açtığı hesapların hepsini kendisi siler.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';

const config = readFileSync(new URL('../web/assets/js/config.js', import.meta.url), 'utf8');
const url = config.match(/supabaseUrl: '([^']+)'/)[1];
const key = config.match(/supabaseKey: '([^']+)'/)[1];
const client = () => createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const email = name => `${name.toLowerCase()}@users.wordnerd.local`;
const call = async (sb, fn, body = {}) => {
  const { data, error } = await sb.functions.invoke(fn, { body });
  if (error) throw new Error(`${fn}: ${error.message} ${await error.context?.text?.()}`);
  return data;
};
const signIn = async (name, password, sb = client()) => {
  const { data, error } = await sb.auth.signInWithPassword({ email: email(name), password });
  return { sb, data, error };
};

const run = Date.now().toString(36).slice(-6);
const name = `zz_test_${run}`;
const renamed = `zz_test_${run}b`;
const pass = { first: crypto.randomUUID(), second: crypto.randomUUID(), third: crypto.randomUUID() };
let code, me;

test('kayıt kuralları', async () => {
  const reg = (username, password = pass.first, password2 = password) => call(client(), 'register', { username, password, password2 });
  assert.equal((await reg('ab')).error, 'err_username_format');
  assert.equal((await reg('Guest_x')).error, 'err_username_reserved');
  assert.equal((await reg('goncahocam')).error, 'err_username_reserved');
  assert.equal((await reg('xfuckx')).error, 'err_username_banned');
  assert.equal((await reg(name, '12345')).error, 'err_password_short');
  assert.equal((await reg(name, 'x'.repeat(73))).error, 'err_password_long');
  assert.equal((await reg(name, pass.first, pass.second)).error, 'err_password_match');
});

test('kayıt, giriş ve oturum yenileme', async () => {
  const res = await call(client(), 'register', { username: name, password: pass.first, password2: pass.first });
  assert.match(res.code ?? JSON.stringify(res), /^[0-9A-F]{4}(-[0-9A-F]{4}){2}$/);
  code = res.code;
  assert.equal((await call(client(), 'register', { username: name.toUpperCase(), password: pass.first, password2: pass.first })).error, 'err_username_taken');

  assert.equal((await signIn(name, 'yanlış-şifre')).error?.code, 'invalid_credentials');
  me = await signIn(name.toUpperCase(), pass.first); // büyük-küçük harf duyarsız
  assert.equal(me.error, null);
  assert.equal(me.data.user.app_metadata.role, 'user');
  const { data: profile } = await me.sb.from('profiles').select('username,role,is_demo').eq('id', me.data.user.id).single();
  assert.deepEqual(profile, { username: name, role: 'user', is_demo: false });

  const { data, error } = await me.sb.auth.refreshSession();
  assert.equal(error, null);
  assert.notEqual(data.session.refresh_token, me.data.session.refresh_token);
});

test('açık kayıt, anonim giriş ve doğrudan e-posta değişikliği kapalı', async () => {
  assert.ok((await client().auth.signUp({ email: email(`zz_test_x${run}`), password: pass.first })).error);
  assert.ok((await client().auth.signInAnonymously()).error);
  assert.ok((await me.sb.auth.updateUser({ email: `zz_${run}@example.com` })).error);
  const { data } = await me.sb.auth.getUser();
  assert.equal(data.user.email, email(name));
});

test('istemci sunucu fonksiyonlarını doğrudan çağıramıyor', async () => {
  for (const [fn, args] of [['new_recovery_code', { user_id: me.data.user.id }], ['password_ok', { user_id: me.data.user.id, plain: 'x' }],
    ['rename_user', { user_id: me.data.user.id, new_name: 'zz_test_q' }], ['check_recovery', { name, code: 'x' }]]) {
    assert.equal((await me.sb.rpc(fn, args)).error?.code, '42501', fn);
  }
});

test('kurtarma kodu şifreyi yeniler, oturumları kapatır', async () => {
  const rec = (c, p) => call(client(), 'recover', { username: name, code: c, password: p, password2: p });
  assert.equal((await rec('0000-0000-0000', pass.second)).error, 'err_reset_invalid');
  const res = await rec(code.toLowerCase(), pass.second);
  assert.ok(res.code && res.code !== code, JSON.stringify(res));
  assert.equal((await rec(code, pass.third)).error, 'err_reset_invalid'); // eski kod tek kullanımlık
  assert.ok((await me.sb.auth.refreshSession()).error); // eski oturum kapandı
  assert.ok((await signIn(name, pass.first)).error);
  me = await signIn(name, pass.second);
  assert.equal(me.error, null);
});

test('hesap işlemleri', async () => {
  assert.equal((await call(client(), 'account', { action: 'recovery', current: 'x' })).error, 'err_session');
  assert.equal((await call(me.sb, 'account', { action: 'recovery', current: 'yanlış' })).error, 'err_current_password');
  assert.ok((await call(me.sb, 'account', { action: 'recovery', current: pass.second })).code);
  assert.equal((await call(me.sb, 'account', { action: 'username', current: pass.second, username: 'Encorist' })).error, 'err_username_reserved');
  assert.deepEqual(await call(me.sb, 'account', { action: 'username', current: pass.second, username: renamed }), { ok: true });
  assert.ok((await signIn(name, pass.second)).error);
  assert.equal((await signIn(renamed, pass.second)).error, null);

  assert.deepEqual(await call(me.sb, 'account', { action: 'password', current: pass.second, password: pass.third, password2: pass.third }), { ok: true });
  assert.ok((await signIn(renamed, pass.second)).error);
  me = await signIn(renamed, pass.third);
  assert.equal(me.error, null);

  const other = await signIn(renamed, pass.third);
  await me.sb.auth.signOut({ scope: 'others' });
  assert.ok((await other.sb.auth.refreshSession()).error);
  assert.equal((await me.sb.auth.refreshSession()).error, null);
});

test('hesap silme', async () => {
  assert.deepEqual(await call(me.sb, 'account', { action: 'delete', current: pass.third }), { ok: true });
  assert.ok((await signIn(renamed, pass.third)).error);
  const { data } = await client().from('profiles').select('id').ilike('username', `zz_test_${run}%`);
  assert.deepEqual(data, []);
});

test('misafir', async () => {
  const g = await call(client(), 'guest');
  assert.match(g.username ?? JSON.stringify(g), /^Guest\d{4}$/);
  const { sb, data, error } = await signIn(g.username, g.password);
  assert.equal(error, null);
  assert.equal(data.user.app_metadata.role, 'guest');
  const { data: p } = await sb.from('profiles').select('role').eq('id', data.user.id).single();
  assert.equal(p.role, 'guest');
  assert.equal((await call(sb, 'account', { action: 'recovery', current: g.password })).error, 'msg_guest_only');

  const { data: game } = await sb.rpc('start_game', { lang: 'tr', mode: 'unlimited' });
  assert.equal(game.state.status, 'playing');
  assert.deepEqual(await call(sb, 'account', { action: 'leave' }), { ok: true });
  assert.ok((await signIn(g.username, g.password)).error);
});

test('oyun: cevap gizli, kurallar sunucuda', async () => {
  const g = await call(client(), 'guest');
  const { sb } = await signIn(g.username, g.password);
  try {
    assert.ok((await client().rpc('start_game', { lang: 'tr', mode: 'daily' })).error, 'oturumsuz oynanamaz');
    const { data: { state } } = await sb.rpc('start_game', { lang: 'tr', mode: 'daily', hard: false });
    assert.ok(!('answer' in state));
    assert.equal((await sb.from('games').select('answer')).error?.code, '42501');
    assert.equal((await sb.from('games').insert({ lang: 'tr', mode: 'unlimited', answer: 'kalem' })).error?.code, '42501');
    const guess = async word => (await sb.rpc('submit_guess', { game_id: state.id, word })).data;
    assert.equal((await guess('kale')).error, 'err_length');
    assert.equal((await guess('qqqqq')).error, 'err_not_in_list');
    const ok = await guess('KALEM');
    assert.equal(ok.state.rows.length, 1);
    assert.equal(ok.state.rows[0].word, 'kalem');
    assert.equal((await guess('kalem')).error, ok.state.status === 'playing' ? 'err_repeat_word' : 'err_finished');
    const again = (await sb.rpc('start_game', { lang: 'tr', mode: 'daily' })).data.state; // başka cihazdan devam
    assert.deepEqual(again.rows, ok.state.rows);
  } finally {
    await call(sb, 'account', { action: 'leave' });
  }
});

test('zamanlı mod, liderlik ve profil API üzerinden', async () => {
  assert.equal((await client().rpc('leaderboard', { board: 'daily' })).error?.code, '42501');
  const g = await call(client(), 'guest');
  const { sb } = await signIn(g.username, g.password);
  try {
    const { data: { state } } = await sb.rpc('timed_start', { lang: 'tr', minutes: 1 });
    assert.equal(state.clues.length, 1);
    assert.ok(!('answer' in state));
    assert.equal((await sb.from('timed_runs').select('answer')).error?.code, '42501');
    assert.equal((await sb.rpc('timed_finish')).data.error, 'err_timed_running');
    assert.equal((await sb.rpc('timed_guess', { word: 'qqqqq' })).data.ok, false);
    assert.equal((await sb.rpc('leaderboard', { board: 'timed1', lang: '', period: 'season', scope: '' })).data.ok, true);
    assert.equal((await sb.rpc('get_profile', { username: null, tab: 'daily', lang: '' })).data.error, 'msg_guest_only');
    assert.equal((await sb.rpc('settle_seasons')).error?.code, 'PGRST202'); // API'de yok
  } finally {
    await call(sb, 'account', { action: 'leave' });
  }
});
