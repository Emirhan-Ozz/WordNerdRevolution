// WordNerd: eski sitenin yedeği -> Supabase (tek seferlik aktarım).
// Kullanım:
//   node scripts/import_live.mjs <yedek.json ya da data klasörü> --dry-run   (hiçbir şey yazmaz, anahtar istemez)
//   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/import_live.mjs <yedek.json ya da data klasörü>
// service_role anahtarı yalnızca bu komutun ortamında durur; dosyaya ya da repoya yazılmaz.
// Üyelerden sonraki her şey tek işlemde yazılır: hata olursa hiçbiri yazılmaz ve komut yeniden çalıştırılabilir.

import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const FILES = ['users.json', 'scores.json', 'timed_v2.json', 'challenges.json', 'notifications.json', 'notebook.json', 'chat.json', 'definitions.json', 'seasons.json'];
const MAP_FILE = 'user_id_map.json';
const DEMO = 'goncahocam';
const readJson = path => JSON.parse(readFileSync(path, 'utf8'));
const emailFor = name => `${name.toLowerCase()}@users.wordnerd.local`;
// PHP, sırası bozulan diziyi {"0": ..., "2": ...} biçiminde yazar.
const entries = value => Object.entries(value ?? {}).map(([k, v]) => [Number(k), v]);

// Yönetim panelinden inen tek dosyayı da, data klasörünü de okur.
export function readBackup(path) {
  if (statSync(path).isDirectory()) return Object.fromEntries(FILES.filter(f => existsSync(join(path, f))).map(f => [f, readJson(join(path, f))]));
  const data = readJson(path);
  if (data.app !== 'WordNerd' || !data.files) throw new Error('Bu dosya WordNerd yedeği değil.');
  return data.files;
}

// Eski kayıtları import_live fonksiyonunun beklediği satırlara çevirir. ids: kullanıcı adı -> uuid.
export function convert(files, ids) {
  const skipped = {};
  const skip = what => { skipped[what] = (skipped[what] ?? 0) + 1; };
  const own = (list, what, name, row) => list.flatMap((x, ord) => {
    const id = ids[name(x)];
    if (!id) { skip(what); return []; }
    return [{ ord, user_id: id, ...row(x) }];
  });
  const users = files['users.json'];

  const follows = users.flatMap(u => (u.following ?? []).filter(f => ids[f] || skip('takip')).map(f => ({ follower: ids[u.username], followee: ids[f] })));
  const scores = own(files['scores.json'] ?? [], 'skor', x => x.username, x => ({
    id: x.id, lang: x.lang, mode: x.mode, hard: x.hard, hard_bonus: x.hard_bonus ?? null, won: x.won, attempts: x.attempts,
    words: x.words, answer: x.answer, date: x.date, created_at: x.created_at,
  }));
  const timed = own(files['timed_v2.json'] ?? [], 'zamanlı oyun', x => x.username, x => ({
    id: x.id, lang: x.lang, minutes: x.minutes, score: x.score, solved: x.solved, words: x.words, guesses: x.guesses, bonus: x.bonus ?? 0,
    date: x.date, created_at: x.created_at,
  }));

  const challenges = Object.values(files['challenges.json'] ?? {}).flatMap(c => {
    if (![c.creator, ...c.players].every(p => ids[p])) { skip('seri'); return []; }
    const forfeits = c.forfeits ?? [];
    const boards = c.players.flatMap(p => {
      const done = entries(c.results?.[p]).map(([round, r]) => ({
        round, user_id: ids[p], words: r.words ?? entries(c.live?.[p]).find(([i]) => i === round)?.[1] ?? [],
        status: r.won ? 'won' : 'lost', attempts: r.attempts, finished_at: r.at ?? null,
      }));
      const open = entries(c.live?.[p]).filter(([i, words]) => words.length && !done.some(d => d.round === i)).map(([round, words]) => ({
        round, user_id: ids[p], words, status: 'playing', attempts: words.length, finished_at: null,
      }));
      return [...done, ...open];
    });
    return [{
      id: c.id, creator: ids[c.creator], lang: c.lang, format: c.format, size: c.size, hard: c.hard,
      ended_by: c.ended_by ? ids[c.ended_by] ?? null : null, created_at: c.created_at, finished_at: c.finished_at,
      players: [...c.players.map(p => ({ p, invited: false })), ...c.invited.filter(p => ids[p]).map(p => ({ p, invited: true }))]
        .map(({ p, invited }, ord) => ({ ord, user_id: ids[p], invited, forfeited: forfeits.includes(p) })),
      rounds: entries(c.answers).map(([round, answer]) => ({ round, answer })),
      boards,
    }];
  });

  const notifications = Object.entries(files['notifications.json'] ?? {}).flatMap(([name, list]) => list.flatMap((x, ord) => {
    const system = x.type === 'season_award';
    if (!ids[name] || (!system && !ids[x.actor])) { skip('bildirim'); return []; }
    return [{ ord, id: x.id, user_id: ids[name], type: x.type, actor: system ? null : ids[x.actor],
      data: Array.isArray(x.data) ? {} : x.data ?? {}, read: x.read, created_at: x.at }]; // PHP boş nesneyi [] yazar
  }));
  const notebook = own(files['notebook.json'] ?? [], 'defter kaydı', x => x.username, x => ({
    id: x.id, lang: x.lang ?? 'tr', word: x.word, meaning: x.meaning, note: x.note ?? '', created_at: x.created_at, updated_at: x.updated_at ?? null,
  }));
  const chat = Object.entries(files['chat.json']?.threads ?? {}).flatMap(([key, list]) => {
    const [, room, day] = key === 'general' ? [null, key, null] : key.match(/^(daily:(?:tr|en)):(\d{4}-\d\d-\d\d)$/);
    return own(Object.values(list), 'mesaj', x => x.u, x => ({
      id: x.id, room, day, text: x.t, gif_url: x.gif || null, spoiler: x.sp, created_at: x.at,
    }));
  });
  const definitions = Object.entries(files['definitions.json'] ?? {}).map(([key, { checked_at, reviewed, ...data }]) => ({
    lang: key.slice(0, 2), word: key.slice(3), data, fetched_at: checked_at ?? new Date().toISOString(), reviewed: reviewed ?? false,
  }));

  return {
    skipped,
    data: {
      users: users.map(u => ({
        id: ids[u.username], password_hash: u.password, recovery_hash: u.recovery || null, role: u.role, is_demo: u.username.toLowerCase() === DEMO,
        avatar: u.avatar && !Array.isArray(u.avatar) ? u.avatar : null, unlock_all: u.unlock_all ?? false,
        season_titles: u.season_titles ?? [], created_at: u.created_at,
      })),
      follows, scores, timed, challenges, notifications, notebook, chat, definitions,
    },
  };
}

// Aktarımın dayandığı varsayımlar. Biri tutmazsa sonuçlar eskisinden farklı çıkar; aktarım başlamadan durulur.
export function problems(files) {
  const found = [];
  const ordered = (name, list, time, dir = 1) => {
    if (list.some((x, i) => i && (Date.parse(time(x)) - Date.parse(time(list[i - 1]))) * dir < 0)) found.push(`${name} zaman sırasında değil`);
  };
  for (const f of ['scores.json', 'timed_v2.json', 'notebook.json']) ordered(f, files[f] ?? [], x => x.created_at);
  for (const list of Object.values(files['notifications.json'] ?? {})) ordered('notifications.json', list, x => x.at, -1); // en yeni başta
  // Eski site bir sezonu kapattıysa ödülleri vermiştir; settle_seasons aynı sezonu ikinci kez ödüllendirirdi.
  if ((files['seasons.json']?.settled ?? -1) >= 0) found.push('eski sitede kapanmış sezon var (seasons.json)');
  return [...new Set(found)];
}

// Yedekteki kelime listesi, eski panelden değiştirildiyse repodakinden farklı olabilir.
export function wordDiff(files, lang) {
  const old = files[`words/words_${lang}_5.json`];
  if (!old) return null;
  const now = readJson(new URL(`../supabase/words/words_${lang}_5.json`, import.meta.url));
  return ['answers', 'valid'].map(k => {
    const a = new Set(old[k]), b = new Set(now[k]);
    return `${k} +${[...a].filter(w => !b.has(w)).length} -${[...b].filter(w => !a.has(w)).length}`;
  }).join(', ');
}

async function main() {
  const [path, flag] = process.argv.slice(2);
  const dryRun = flag === '--dry-run';
  if (!path || (flag && !dryRun)) throw new Error('Kullanım: node scripts/import_live.mjs <yedek.json ya da data klasörü> [--dry-run]');
  const files = readBackup(path);
  const known = existsSync(MAP_FILE) ? readJson(MAP_FILE) : {};
  const names = files['users.json'].map(u => u.username);
  const fresh = names.filter(n => !known[n]);
  const gone = Object.keys(known).filter(n => !names.includes(n));

  console.log(`Yedekte ${names.length} üye var: ${names.length - fresh.length} tanesi zaten aktarılmış, ${fresh.length} yeni${fresh.length ? ` (${fresh.join(', ')})` : ''}.`);
  for (const lang of ['tr', 'en']) {
    const d = wordDiff(files, lang);
    if (d) console.log(`Kelime listesi ${lang}: ${d}`);
  }
  if (gone.length) {
    // Ad değiştirmiş ya da hesabını silmiş olabilir; ikisinde de önce karar gerekir.
    throw new Error(`Aktarılmış olup yedekte bulunmayan üye var: ${gone.join(', ')}. Hiçbir şey yazılmadı.`);
  }
  const wrong = problems(files);
  if (wrong.length) throw new Error(`${wrong.join('; ')}. Hiçbir şey yazılmadı.`);
  const summary = ({ data, skipped }) => {
    console.log(Object.entries(data).map(([k, v]) => `${k}: ${v.length}`).join(' | '));
    console.log(`Sahibi bulunamadığı için atlanan: ${JSON.stringify(skipped)}`);
  };

  if (dryRun) {
    summary(convert(files, { ...Object.fromEntries(fresh.map(n => [n, crypto.randomUUID()])), ...known }));
    console.log('[dry-run] Hiçbir şey yazılmadı.');
    return;
  }

  const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env;
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) throw new Error('SUPABASE_URL ve SUPABASE_SERVICE_ROLE_KEY ortam değişkenleri gerekli.');
  const sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { autoRefreshToken: false, persistSession: false } });

  const ids = { ...known };
  if (fresh.length) {
    const { data, error } = await sb.auth.admin.listUsers({ page: 1, perPage: 1000 });
    if (error) throw error;
    const byEmail = new Map(data.users.map(u => [u.email, u.id]));
    for (const u of files['users.json'].filter(x => fresh.includes(x.username))) {
      let id = byEmail.get(emailFor(u.username)); // önceki yarım denemede açılmış olabilir
      if (!id) {
        const res = await sb.auth.admin.createUser({
          email: emailFor(u.username), password_hash: u.password, email_confirm: true,
          user_metadata: { username: u.username }, app_metadata: { role: u.role },
        });
        if (res.error) throw new Error(`${u.username} açılamadı: ${res.error.message}`);
        id = res.data.user.id;
      }
      ids[u.username] = id;
    }
    writeFileSync(MAP_FILE, JSON.stringify(ids, null, 2));
  }

  const result = convert(files, ids);
  summary(result);
  const { data, error } = await sb.rpc('import_live', { data: result.data });
  if (error) throw new Error(`${error.message} (üyelerden sonrası yazılmadı)`);
  console.log(`AKTARIM TAMAM: ${JSON.stringify(data)}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch(err => { console.error(`HATA: ${err.message}`); process.exitCode = 1; });
}
