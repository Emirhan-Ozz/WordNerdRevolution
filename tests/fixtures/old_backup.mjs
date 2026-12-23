// Eski yönetim panelinin yedek biçiminde uydurma veri. "@bugun" testin çalıştığı güne çevrilir.
// Çalıştırınca (node tests/fixtures/old_backup.mjs) PHP karşılaştırması için JSON olarak yazdırılır.
import { pathToFileURL } from 'node:url';
const at = (d, t) => `${d}T${t}+03:00`;
const id = n => n.toString(16).padStart(12, '0');
const user = (username, more = {}) => ({ username, password: `$2y$10$zzsahte${username}`, role: 'user', created_at: at('2026-12-01', '10:00:00'), ...more });
const score = (n, username, lang, mode, won, attempts, date, words, answer, more = {}) =>
  ({ id: id(n), username, lang, mode, hard: false, won, attempts, words, answer, date, created_at: at(date, `12:00:${String(n >> 1).padStart(2, '0')}`), ...more });
const win = (attempts, words, when) => ({ won: true, attempts, words, at: when });
const lose = (words, when) => ({ won: false, attempts: 6, words, at: when });
const six = ['kadar', 'tamam', 'neden', 'zaman', 'sonra', 'biraz'];
const [a, b, c, d] = ['zz_test_a', 'zz_test_b', 'zz_test_c', 'zz_test_d'];

export const backup = { app: 'WordNerd', version: 1, created_at: at('2026-12-20', '20:00:00'), files: {
  'users.json': [
    user(a, { following: [b, c, 'zz_silinmis'], avatar: { bg: 'mint' }, recovery: '$2y$10$zzkod', season_titles: [{ season: 0, board: 'daily', rank: 1 }] }),
    user(b, { following: [a], unlock_all: true }), user(c, { avatar: [] }), user(d),
  ],
  'scores.json': [
    score(1, a, 'tr', 'daily', true, 2, '2026-12-18', ['kadar', 'tamam'], 'tamam', { hard_bonus: null }),
    score(2, a, 'tr', 'daily', true, 1, '2026-12-19', ['neden'], 'neden'),
    score(3, a, 'tr', 'daily', true, 3, '2026-12-19', ['kadar', 'tamam', 'neden'], 'neden'), // canlıda da bir çift var
    score(4, b, 'tr', 'unlimited', true, 4, '2026-12-19', ['kadar', 'tamam', 'neden', 'zaman'], 'zaman', { hard: true }), // eski kayıt: zor mod +1
    score(5, b, 'tr', 'unlimited', true, 2, '2026-12-19', ['kadar', 'zaman'], 'zaman', { hard: true, hard_bonus: 3 }),
    score(6, b, 'en', 'unlimited', false, 6, '2026-12-19', ['light', 'house', 'world', 'water', 'money', 'night'], 'right', { hard: true, hard_bonus: 0 }),
    score(7, c, 'tr', 'daily', true, 2, '@bugun', ['kadar', 'zaman'], 'zaman', { hard_bonus: null }),
    score(8, d, 'tr', 'daily', false, 6, '@bugun', six, 'zaman'),
    score(9, 'zz_silinmis', 'tr', 'daily', true, 2, '2026-12-19', ['kadar', 'neden'], 'neden'),
    score(10, c, 'tr', 'unlimited', true, 2, '2026-12-19', ['kadar', 'zaman'], 'zaman'),
    score(11, d, 'tr', 'unlimited', true, 2, '2026-12-19', ['kadar', 'zaman'], 'zaman'), // c ile eşit; sıra korunmalı
  ],
  'timed_v2.json': [
    { id: id(20), username: a, lang: 'tr', minutes: 1, score: 7, solved: 3, words: 4, guesses: 9, bonus: 2, date: '2026-12-19', created_at: at('2026-12-19', '13:00:00') },
    { id: id(21), username: b, lang: 'en', minutes: 2, score: 5, solved: 2, words: 3, guesses: 6, bonus: 0, date: '2026-12-19', created_at: at('2026-12-19', '13:00:00') },
  ],
  'challenges.json': Object.fromEntries([
    // bitti; tarihsiz eski kayıt
    { id: id(30), creator: a, lang: 'tr', format: 'bo1', size: 2, hard: false, players: [b, a], invited: [], answers: ['zaman'],
      results: { [a]: [win(2, ['kadar', 'zaman'], at('2026-12-18', '15:00:00'))], [b]: [lose(six, at('2026-12-18', '16:00:00'))] },
      ended_by: null, created_at: at('2026-12-18', '14:00:00'), finished_at: null },
    // sürüyor; b ikinci turda yarım
    { id: id(31), creator: a, lang: 'tr', format: 'bo3', size: 2, hard: true, players: [a, b], invited: [], answers: { 0: 'zaman', 1: 'tamam' },
      results: { [a]: { 0: win(3, ['kadar', 'tamam', 'zaman'], at('2026-12-19', '15:00:00')) }, [b]: [win(1, ['zaman'], at('2026-12-19', '15:01:00'))] },
      live: { [a]: [['kadar', 'tamam', 'zaman'], []], [b]: { 0: ['zaman'], 1: ['kadar'] } },
      ended_by: null, created_at: at('2026-12-19', '14:00:00'), finished_at: null },
    // üç kişilik, iki kişi çekildi
    { id: id(32), creator: c, lang: 'en', format: 'bo5', size: 3, hard: false, players: [c, a, d], invited: [], answers: ['right'],
      results: { [c]: [win(2, ['light', 'right'], at('2026-12-19', '17:00:00'))] }, live: {}, forfeits: [a, d],
      ended_by: null, created_at: at('2026-12-19', '16:00:00'), finished_at: at('2026-12-19', '18:00:00') },
    // sınırsız, bitirildi, berabere
    { id: id(33), creator: b, lang: 'tr', format: 'endless', size: 2, hard: false, players: [b, d], invited: [], answers: [], results: [],
      ended_by: b, created_at: at('2026-12-19', '19:00:00'), finished_at: at('2026-12-19', '19:30:00') },
    // davet bekliyor
    { id: id(34), creator: d, lang: 'tr', format: 'bo1', size: 2, hard: false, players: [d], invited: [a], answers: [], results: [],
      ended_by: null, created_at: at('2026-12-19', '20:00:00'), finished_at: null },
  ].map(x => [x.id, x])),
  'notifications.json': {
    [a]: [
      { id: id(40), type: 'season_award', actor: 'WordNerd', data: { title: 's0_daily_1' }, at: at('2026-12-19', '21:00:00'), read: false },
      { id: id(41), type: 'follow', actor: b, data: [], at: at('2026-12-19', '21:00:00'), read: true },
    ],
    [b]: [{ id: id(42), type: 'passed', actor: a, data: { points: 9 }, at: at('2026-12-19', '20:00:00'), read: false }],
  },
  'notebook.json': [
    { id: id(50), username: a, lang: 'tr', word: 'İĞNE', meaning: 'Dikiş aracı', note: '', created_at: at('2026-12-19', '10:00:00'), updated_at: null },
    { id: id(51), username: a, word: 'ZAMAN', meaning: "Süre, 'vakit'", note: 'not', created_at: at('2026-12-19', '10:00:00'), updated_at: at('2026-12-19', '11:00:00') },
  ],
  'chat.json': { next: 9, deleted: { general: [3] }, threads: {
    general: [{ id: 2, u: a, t: 'selam', gif: null, sp: false, at: at('2026-12-19', '10:00:00') }],
    'daily:tr:2026-12-19': [{ id: 8, u: b, t: '', gif: 'https://media.giphy.com/media/zz/giphy.gif', sp: true, at: at('2026-12-19', '10:05:00') }],
    'daily:en:2026-12-19': [],
  } },
  'definitions.json': {
    'tr:zaman': { found: true, meanings: [{ pos: 'isim', text: 'Vakit', example: '' }], phonetic: '', audio: '', source: 'TDK', url: 'https://sozluk.gov.tr', checked_at: at('2026-12-19', '09:00:00') },
    'en:zzzzz': { found: false, checked_at: at('2026-12-19', '09:00:00'), reviewed: true },
  },
} };

if (import.meta.url === pathToFileURL(process.argv[1]).href) console.log(JSON.stringify(backup));
