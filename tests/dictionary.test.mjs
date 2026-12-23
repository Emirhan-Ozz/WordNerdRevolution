// Sözlük yanıtlarının çevrimi: eski PHP koduyla birebir aynı sonuç ve ulaşılamayan sözlük.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { lookUp, parseEnglish, parseTdk } from '../supabase/functions/_shared/dictionary.ts';

const path = p => fileURLToPath(new URL(p, import.meta.url));
const PHP = 'C:/xampp/php/php.exe';
const file = process.env.DICTIONARY_CASES ?? path('./fixtures/dictionary.json');
const ready = existsSync(PHP) && existsSync(path('../../WordNerd-referans/includes/dictionary.php'));

test('PHP ile aynı sonuç', { skip: !ready && 'PHP ya da referans repo yok' }, () => {
  const cases = JSON.parse(readFileSync(file, 'utf8'));
  const php = JSON.parse(execFileSync(PHP, [path('./dictionary_parity.php'), file], { encoding: 'utf8' }));
  assert.deepEqual({ tr: cases.tr.map(d => parseTdk(d, 'çiğil')), en: cases.en.map(d => parseEnglish(d, 'light')) }, php);
});

test('kesin olmayan yanıt null döner', async t => {
  const reply = (status, body) => t.mock.method(globalThis, 'fetch', async () => new Response(body, { status }));
  reply(500, ''); assert.equal(await lookUp('tr', 'kalem'), null);
  reply(200, '<html>'); assert.equal(await lookUp('tr', 'kalem'), null);
  reply(429, '{}'); assert.equal(await lookUp('en', 'light'), null);
  reply(200, '{"title":"x"}'); assert.equal(await lookUp('en', 'light'), null);
  t.mock.method(globalThis, 'fetch', async () => { throw new Error('ağ'); }); assert.equal(await lookUp('tr', 'kalem'), null);
  reply(404, '{}'); assert.deepEqual(await lookUp('en', 'light'), { found: false });
  reply(200, '{"error":"Sonuç bulunamadı"}'); assert.deepEqual(await lookUp('tr', 'kalem'), { found: false });
});
