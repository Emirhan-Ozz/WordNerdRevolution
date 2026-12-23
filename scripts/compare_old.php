<?php
// Eski sitenin yedeğinden liderlik, profil ve seri sonuçlarını PHP koduyla hesaplar.
// supabase/tests/live_compare.sql aynı satırları yeni veritabanından üretir; aktarımdan sonra ikisi aynı olmalı.
// Çalıştırma: C:\xampp\php\php.exe scripts/compare_old.php <yedek.json ya da data klasörü> [-v]
// Çıktıda yalnızca sayı ve özet (md5) vardır; -v, özetin arkasındaki satırları da yazar (kullanıcı adı içerir).
error_reporting(E_ALL & ~E_WARNING);
date_default_timezone_set('Europe/Istanbul');
const WORD_LENGTH = 5; const MAX_GUESSES = 6; const HARD_DAILY_BONUS = 3; const SEASON_START = '2026-12-28'; const SEASON_DAYS = 14;
const LANGS = ['tr', 'en']; const CHALLENGE_FORMATS = ['bo1' => 1, 'bo3' => 3, 'bo5' => 5, 'endless' => 0]; const CHALLENGE_SIZES = [2, 3];
$path = $argv[1] ?? '';
$db = is_dir($path) ? [] : json_decode(str_replace('@bugun', date('Y-m-d'), (string)file_get_contents($path)), true)['files'];
function read_json(string $f, array $d = []): array
{
    global $db, $path;
    return $db[$f] ??= is_dir($path) && is_file("$path/$f") ? json_decode(file_get_contents("$path/$f"), true) : $d;
}
function find_user(string $n): ?array { foreach (read_json('users.json') as $u) { if ($u['username'] === $n) { return $u; } } return null; }
foreach (['helpers', 'game', 'scores', 'seasons', 'rewards', 'timed', 'challenges', 'notifications', 'notebook', 'social'] as $f) {
    require_once __DIR__ . "/../../WordNerd-referans/includes/$f.php";
}
$names = array_column(read_json('users.json'), 'username');
$db['scores.json'] = array_values(array_filter(read_json('scores.json'), fn($s) => in_array($s['username'], $names, true)));
foreach ($db['users.json'] as &$u) { $u['following'] = array_values(array_intersect($u['following'] ?? [], $names)); } // hesabı silinenler taşınmaz
unset($u);
sort($names, SORT_STRING);
$out = function (string $label, array $lines) use ($argv) {
    echo $label, ' ', count($lines), ' ', md5(implode("\n", $lines)), "\n", in_array('-v', $argv, true) ? '  ' . implode("\n  ", $lines) . "\n" : '';
};
foreach (['daily', 'unlimited', 'timed1', 'timed2', 'challenge'] as $board) {
    $lines = [];
    foreach (['', 'tr', 'en'] as $lang) {
        $f = ['lang' => $lang, 'from' => null, 'to' => null];
        if ($board === 'challenge') {
            foreach (challenge_leaderboard($f) as $r) { $lines[] = sprintf('%s %s:%d:%d:%d:%d:%d:%d', $lang, $r['username'], $r['won'], $r['draw'], $r['lost'], $r['played'], $r['win_rate'], $r['round_wins']); }
        } elseif (str_starts_with($board, 'timed')) {
            foreach (timed_leaderboard($f + ['minutes' => (int)substr($board, 5)]) as $r) { $lines[] = sprintf('%s %s:%d:%d:%.1f:%d', $lang, $r['username'], $r['best'], $r['best_solved'], $r['avg'], $r['runs']); }
        } else {
            foreach (score_leaderboard(filter_scores($f + ['mode' => $board]), $board) as $r) {
                $lines[] = sprintf('%s %s:%d:%d:%d:%d:%s:%d', $lang, $r['username'], $r['points'], $r['wins'], $r['played'], $r['win_rate'], $r['avg'] === null ? '-' : sprintf('%.2f', $r['avg']), $r['streak']);
            }
        }
    }
    $out($board, $lines);
}
$lines = [];
foreach ($names as $name) {
    if (!filter_scores(['username' => $name])) { continue; }
    $line = $name . ' ' . implode(',', array_map(fn($a) => $a['id'] . $a['progress'] . ($a['unlocked'] ? '+' : ''), achievements(daily_scores($name), achievement_extras($name))));
    foreach (['daily', 'unlimited'] as $mode) {
        $s = filter_scores(['username' => $name, 'mode' => $mode]); $st = user_stats($s);
        $k = $mode === 'daily' ? streaks($s) : ['current' => $st['streak'], 'best' => $st['best']];
        $line .= " {$st['played']}/{$st['wins']}/{$st['win_rate']}/" . implode('-', $st['dist']) . "/{$k['current']}/{$k['best']}";
    }
    $lines[] = $line;
}
$out('profil', $lines);
$all = all_challenges(); ksort($all, SORT_STRING); $lines = [];
foreach ($all as $c) {
    $s = challenge_series($c);
    $line = $c['id'] . ' ' . implode(',', array_map(fn($w) => $w ?? '-', $s['rounds'])) . '|' . series_score($s) . '|' . ($s['finished'] ? 'bitti' : 'acik') . '|' . ($s['winner'] ?? '-');
    foreach ($c['players'] as $p) { $line .= '|' . $p . ' ' . challenge_status($c, $s, $p)[0]; }
    $lines[] = $line;
}
$out('seri', $lines);
$lines = [];
foreach ($names as $name) {
    $n = [count(notes_of($name)), count(notifications_for($name)), unread_count($name), count(following_of($name))];
    if (array_sum($n)) { $lines[] = $name . ' ' . implode('/', $n); }
}
$out('kisi', $lines);
