<?php
// Sohbet, GIF, defter doğrulaması, arama ve "seni geçti" bildiriminin PHP sonucu.
// supabase/tests/social_parity.sql aynı uydurma veriyi SQL'de üretir; çıktılar satır satır aynı olmalı.
// Çalıştırma: C:\xampp\php\php.exe tests/social_parity.php   (referans repo yalnızca okunur)
date_default_timezone_set('Europe/Istanbul');
const LANGS = ['tr', 'en'];
function pick(string $seed, int $n): int { return hexdec(substr(md5($seed), 0, 7)) % $n; }
$db = ['chat.json' => [], 'notifications.json' => [], 'users.json' => []];
function read_json(string $f, array $d = []): array { return $GLOBALS['db'][$f] ?? $d; }
function write_json(string $f, array $v): bool { $GLOBALS['db'][$f] = $v; return true; }
function find_user(string $n): ?array { foreach (read_json('users.json') as $u) { if ($u['username'] === $n) { return $u; } } return null; }
function is_guest(array $u): bool { return false; }
function daily_word(string $lang): string { return $lang === 'tr' ? 'midye' : 'light'; }
foreach (['helpers', 'banned', 'chat', 'notebook', 'social', 'notifications'] as $f) { require_once __DIR__ . "/../../WordNerd-referans/includes/$f.php"; }

$parts = ['merhaba', 'MIDYE', 'midye', 'MİDYE', 'mıdye', 'Light', 'LIGHT', 'lıght', 'mid ye', 'SİKTİR', 'SIKTIR', 'Fuck', 'yavşak', 'YAVŞAK', 'shİt', 'günaydın',
    "a\tb", "x\r\ny", "\n\n\n\n", '   ', "\u{7f}", 'ığüşöç', '😀', str_repeat('uzun ', 45), str_repeat('ş', 199), ''];
$gifs = ['', '', '', '', 'https://giphy.com/gifs/komik-kedi-AbCd1234efGH', 'http://www.giphy.com/stickers/XyZ12345678/', 'https://giphy.com/gifs/kisa-abc',
    'https://media2.giphy.com/media/a1/giphy.gif?cid=1&x=2', 'https://MEDIA.tenor.com/x/y.MP4', 'http://media.giphy.com/a.gif', 'https://kotu.example/a.gif', 'https://media5.giphy.com/a.gif',
    'https://media.giphy.com.kotu.example/a.gif', 'https://c.tenor.com/a.webp#x', 'https://i.giphy.com/a.png', ' https://i.giphy.com/b.gif ', 'https://giphy.com/gifs/AbCd1234efGH?x=1', 'gif'];
$out = [];
for ($i = 0; $i < 600; $i++) {
    $s = "m$i"; $text = '';
    for ($k = 0, $n = 1 + pick("$s-n", 3); $k < $n; $k++) { $text .= $parts[pick("$s-$k", count($parts))] . (pick("$s-$k-b", 2) ? ' ' : ''); }
    $room = ['general', 'daily:tr', 'daily:en'][pick("$s-r", 3)]; $lang = substr($room, 6) ?: '';
    $_SESSION['chat_last'] = 0;
    [$m, $e] = chat_post(['username' => 'zzs1', 'role' => 'user'], $room === 'general' ? 'general' : $room . ':' . date('Y-m-d'), $text, $gifs[pick("$s-g", count($gifs))], pick("$s-s", 5) === 0, $lang);
    $out[] = $e ?? $m['t'] . '|' . $m['gif'] . '|' . ($m['sp'] ? 1 : 0);
    @$count[$e ?? ($m['sp'] ? 'gizli' : 'acik')]++;
}
ksort($count);
echo 'sohbet ', md5(implode("\n", $out)), ' ', implode(' ', array_map(fn($k, $v) => "$k:$v", array_keys($count), $count)), "\n";

$words = ['kelime', 'çiğ köfte', "o'clock", 'well-known', '3lü', '-tire', ' boşluk ', '', 'İSTANBUL', 'ılık', "don’t", 'a_b', 'penis', str_repeat('a', 50), str_repeat('a', 51), "e\u{301}te", 'naïve', 'x.'];
$means = ['anlamı', '', '  ', str_repeat('ö', 200), str_repeat('ö', 201), 'orospu', ' iki yan ']; $notes = ['', 'not', str_repeat('n', 300), str_repeat('n', 301), 'FUCK']; $langs = ['tr', 'en', 'de', ''];
$out = [];
for ($i = 0; $i < 400; $i++) {
    $s = "n$i"; $f = note_input(['word' => $words[pick("$s-w", count($words))], 'meaning' => $means[pick("$s-m", count($means))], 'note' => $notes[pick("$s-n", count($notes))], 'lang' => $langs[pick("$s-l", 4)]]);
    $out[] = validate_note($f) ?? implode('|', [upper($f['word'], $f['lang']), $f['meaning'], $f['note'], $f['lang']]);
}
echo 'defter ', md5(implode("\n", $out)), ' ', count(array_filter($out, fn($l) => strpos($l, 'err_') !== 0)), "\n";

$names = ['zzsAli', 'zzsali2', 'Xzzsali', 'zzsVeli', 'zzs_ALI', 'zzsAyse', 'zzsMehmet', 'yzzsAy'];
foreach ($names as $i => $n) {
    $following = [];
    foreach ($names as $j => $m) { if ($i !== $j && pick("f$i-$j", 3) === 0) { $following[] = $m; } }
    $db['users.json'][] = ['username' => $n, 'following' => $following];
}
foreach (['zzsali', '@ZZSALI', 'ZZSA', 'zzs', '  zzsay ', '', '@', 'zzsyok'] as $q) { echo "ara $q: ", implode(',', array_column(search_users($q), 'username')), "\n"; }
$GLOBALS['points'] = array_fill_keys($names, 0);
$db['notifications.json'] = [];
// daily_points skorlardan hesaplar; burada her oyun 1-6 puanlık bir günlük galibiyettir.
function daily_scores(string $u): array { return $GLOBALS['games'][$u] ?? []; }
function game_points(int $p): int { return $p; }
for ($i = 0; $i < 120; $i++) {
    $n = $names[pick("g$i-u", 8)]; $before = daily_points($n);
    $games[$n][] = pick("g$i-p", 7);
    notify_passed($n, $before, daily_points($n));
}
$out = [];
foreach ($names as $n) { $out[] = $n . ' ' . implode(',', array_map(fn($x) => $x['actor'] . ':' . $x['data']['points'], notifications_for($n))); }
echo 'gecti ', md5(implode("\n", $out)), ' ', array_sum(array_map('count', $db['notifications.json'])), "\n", $out[0], "\n";
