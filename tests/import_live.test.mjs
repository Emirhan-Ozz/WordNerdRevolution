// Aktarım betiği: çeviri, supabase/tests/import.sql ile aynı satırlar ve komutun uçtan uca akışı (sahte sunucuyla).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { execFile } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { convert, problems } from '../scripts/import_live.mjs';
import { backup } from './fixtures/old_backup.mjs';

const uuid = n => `00000000-0000-4000-8000-0000000000e${n}`;
const ids = { zz_test_a: uuid(1), zz_test_b: uuid(2), zz_test_c: uuid(3), zz_test_d: uuid(4) };
const script = fileURLToPath(new URL('../scripts/import_live.mjs', import.meta.url));

test('çeviri, SQL testindeki veriyle aynı', () => {
  const { data, skipped } = convert(backup.files, ids);
  assert.deepEqual(skipped, { takip: 1, skor: 1 });
  const sql = readFileSync(new URL('../supabase/tests/import.sql', import.meta.url), 'utf8');
  assert.equal(sql.match(/\$veri\$(.*)\$veri\$/)[1], JSON.stringify(data));
});

const run = (cwd, args, env = {}) => new Promise(resolve => {
  execFile(process.execPath, [script, ...args], { cwd, env: { ...process.env, SUPABASE_URL: '', SUPABASE_SERVICE_ROLE_KEY: '', ...env } },
    (err, stdout, stderr) => resolve({ code: err?.code ?? 0, stdout, stderr }));
});
const folder = map => {
  const dir = mkdtempSync(join(tmpdir(), 'wn-'));
  writeFileSync(join(dir, 'yedek.json'), JSON.stringify(backup));
  writeFileSync(join(dir, 'user_id_map.json'), JSON.stringify(map));
  return dir;
};

test('komut: yeni üyeyi açar, eşlemeyi yazar, tek istekte gönderir', async t => {
  const { zz_test_d, ...known } = ids;
  const dir = folder(known);
  const calls = [];
  let fail = true;
  const server = createServer(async (req, res) => {
    let body = '';
    for await (const part of req) body += part;
    calls.push({ method: req.method, path: req.url.split('?')[0], body: body && JSON.parse(body) });
    const reply = (status, json) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(json)); };
    if (req.url.startsWith('/auth/v1/admin/users')) {
      return req.method === 'GET' ? reply(200, { users: [], aud: '' }) : reply(200, { id: zz_test_d, email: calls.at(-1).body.email });
    }
    return fail ? reply(400, { message: 'Aktarım durdu: deneme' }) : reply(200, { scores: 10 });
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const env = { SUPABASE_URL: `http://127.0.0.1:${server.address().port}`, SUPABASE_SERVICE_ROLE_KEY: 'sahte' };

  const dry = await run(dir, ['yedek.json', '--dry-run'], env);
  assert.equal(dry.code, 0);
  assert.match(dry.stdout, /1 yeni \(zz_test_d\)[\s\S]*Hiçbir şey yazılmadı/);
  assert.equal(calls.length, 0);
  assert.match((await run(dir, ['yedek.json'])).stderr, /ortam değişkenleri gerekli/);

  const failed = await run(dir, ['yedek.json'], env);
  assert.equal(failed.code, 1);
  assert.match(failed.stderr, /Aktarım durdu: deneme/);
  const created = calls.find(c => c.method === 'POST' && c.path.endsWith('/admin/users')).body;
  assert.deepEqual([created.email, created.password_hash, created.email_confirm], ['zz_test_d@users.wordnerd.local', '$2y$10$zzsahtezz_test_d', true]);
  assert.deepEqual(JSON.parse(readFileSync(join(dir, 'user_id_map.json'), 'utf8')), ids);

  // yeniden çalıştırınca üye ikinci kez açılmaz
  fail = false;
  calls.length = 0;
  const done = await run(dir, ['yedek.json'], env);
  assert.match(done.stdout, /AKTARIM TAMAM: \{"scores":10\}/);
  assert.deepEqual(calls.map(c => c.path), ['/rest/v1/rpc/import_live']);
  assert.deepEqual(calls[0].body.data, JSON.parse(JSON.stringify(convert(backup.files, ids).data)));
});

test('sırası bozuk ya da sezonu kapanmış yedekte durur', async () => {
  assert.deepEqual(problems(backup.files), []);
  const swap = f => ({ ...backup.files, [f]: [...backup.files[f]].reverse() });
  assert.deepEqual(problems(swap('scores.json')), ['scores.json zaman sırasında değil']);
  const list = [{ at: '2026-12-19T20:00:00+03:00' }, { at: '2026-12-19T21:00:00+03:00' }];
  assert.deepEqual(problems({ 'notifications.json': { a: list } }), ['notifications.json zaman sırasında değil']);
  assert.deepEqual(problems({ 'seasons.json': { settled: -1 } }), []);
  const dir = folder(ids);
  writeFileSync(join(dir, 'yedek.json'), JSON.stringify({ ...backup, files: { ...backup.files, 'seasons.json': { settled: 0 } } }));
  const res = await run(dir, ['yedek.json', '--dry-run']);
  assert.equal(res.code, 1);
  assert.match(res.stderr, /kapanmış sezon/);
});

test('aktarılmış üye yedekte yoksa durur', async () => {
  const res = await run(folder({ ...ids, zz_eski: uuid(5) }), ['yedek.json', '--dry-run']);
  assert.equal(res.code, 1);
  assert.match(res.stderr, /zz_eski/);
});
