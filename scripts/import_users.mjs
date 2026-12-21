// WordNerd: users_import.json -> Supabase Auth + profiles + user_recovery + follows
// Kullanım:
//   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node import_users.mjs users_import.json [--dry-run]
// service_role anahtarı yalnızca bu komutun ortamında durur; dosyaya ya da repoya yazılmaz.
// Tekrar çalıştırılabilir: var olan kullanıcıları atlar, eşlemeyi user_id_map.json'a yazar.

import { readFile, writeFile } from 'node:fs/promises';
import { createClient } from '@supabase/supabase-js';

const [file, flag] = process.argv.slice(2);
const dryRun = flag === '--dry-run';
if (!file) {
  console.error('Kullanım: node import_users.mjs users_import.json [--dry-run]');
  process.exit(1);
}

const { users } = JSON.parse(await readFile(file, 'utf8'));

if (dryRun) {
  for (const u of users) {
    console.log(`[dry-run] ${u.username} -> ${u.email} | rol=${u.role}${u.is_demo ? ' demo' : ''}` +
      ` | kurtarma=${u.recovery_hash ? 'var' : 'yok'} | takip=${u.following.length}`);
  }
  console.log(`[dry-run] ${users.length} kullanıcı, ${users.reduce((n, u) => n + u.following.length, 0)} takip`);
  process.exit(0);
}

const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env;
if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('SUPABASE_URL ve SUPABASE_SERVICE_ROLE_KEY ortam değişkenleri gerekli.');
  process.exit(1);
}
const sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

// Var olan Auth kullanıcılarını e-postaya göre topla (tekrar çalıştırma için).
const existing = new Map();
for (let page = 1; ; page++) {
  const { data, error } = await sb.auth.admin.listUsers({ page, perPage: 1000 });
  if (error) throw error;
  for (const u of data.users) existing.set(u.email, u.id);
  if (data.users.length < 1000) break;
}

const idMap = {};
let created = 0;
for (const u of users) {
  let id = existing.get(u.email);
  if (!id) {
    const { data, error } = await sb.auth.admin.createUser({
      email: u.email,
      password_hash: u.password_hash, // PHP $2y$ bcrypt; Supabase kabul ediyor
      email_confirm: true,
      user_metadata: { username: u.username },
      app_metadata: { role: u.role },
    });
    if (error) { console.error(`HATA ${u.username}: ${error.message}`); continue; }
    id = data.user.id;
    created++;
  }
  idMap[u.username] = id;

  const { error: pErr } = await sb.from('profiles').upsert({
    id,
    username: u.username,
    role: u.role,
    is_demo: u.is_demo,
    avatar: u.avatar,
    unlock_all: u.unlock_all,
    season_titles: u.season_titles,
    created_at: u.created_at,
  });
  if (pErr) console.error(`HATA profil ${u.username}: ${pErr.message}`);

  if (u.recovery_hash) {
    const { error: rErr } = await sb.from('user_recovery')
      .upsert({ user_id: id, code_hash: u.recovery_hash });
    if (rErr) console.error(`HATA kurtarma ${u.username}: ${rErr.message}`);
  }
}

const follows = users.flatMap(u => u.following
  .filter(f => idMap[u.username] && idMap[f])
  .map(f => ({ follower: idMap[u.username], followee: idMap[f] })));
if (follows.length) {
  const { error } = await sb.from('follows').upsert(follows, { onConflict: 'follower,followee' });
  if (error) console.error(`HATA takipler: ${error.message}`);
}

await writeFile('user_id_map.json', JSON.stringify(idMap, null, 2));
console.log(`${created} yeni, ${users.length - created} zaten vardı; ${follows.length} takip. Eşleme: user_id_map.json`);
