<?php
// Liderlik, seri, istatistik, başarım, sezon ve zamanlı puanlamanın PHP sonucu.
// supabase/tests/board_parity.sql aynı uydurma veriyi SQL'de üretir; çıktılar satır satır aynı olmalı (aynı gün çalıştırılmalı).
// Çalıştırma: C:\xampp\php\php.exe tests/board_parity.php   (referans repo yalnızca okunur)
date_default_timezone_set('Europe/Istanbul');
const WORD_LENGTH = 5; const MAX_GUESSES = 6; const HARD_DAILY_BONUS = 3; const SEASON_START = '2026-12-28'; const SEASON_DAYS = 14;
const LANGS = ['tr', 'en'];
function pick(string $seed, int $n): int { return hexdec(substr(md5($seed), 0, 7)) % $n; }
function ago(int $n): string { return date('Y-m-d', strtotime("-$n days")); }
$db = ['users.json' => [], 'scores.json' => [], 'timed_v2.json' => []];
for ($u = 1; $u <= 9; $u++) {
    $db['users.json'][] = ['username' => "zzp$u", 'season_titles' => $u <= 3 ? [['season' => 0, 'board' => 'daily', 'rank' => $u], ['season' => 1, 'board' => 'timed1', 'rank' => 3]] : []];
}
for ($i = 0; $i < 600; $i++) {
    $mode = pick("s$i-m", 2) ? 'daily' : 'unlimited'; $won = pick("s$i-w", 5) > 0; $hard = pick("s$i-h", 3) === 0;
    $db['scores.json'][] = ['username' => 'zzp' . (1 + pick("s$i-u", 9)), 'lang' => LANGS[pick("s$i-l", 2)], 'mode' => $mode, 'hard' => $hard, 'won' => $won,
        'hard_bonus' => $mode === 'unlimited' && $hard ? ($won ? pick("s$i-b", 4) : 0) : null,
        'attempts' => $won ? 1 + pick("s$i-a", 6) : 6, 'date' => ago(pick("s$i-d", 40))];
}
for ($i = 0; $i < 120; $i++) {
    $db['timed_v2.json'][] = ['username' => 'zzp' . (1 + pick("t$i-u", 9)), 'lang' => LANGS[pick("t$i-l", 2)], 'minutes' => 1 + pick("t$i-m", 2),
        'score' => pick("t$i-s", 12), 'solved' => pick("t$i-c", 8), 'guesses' => pick("t$i-g", 15), 'date' => ago(pick("t$i-d", 40))];
}
function read_json(string $f, array $d = []): array
{
    return $GLOBALS['db'][$f] ??= json_decode(file_get_contents(__DIR__ . '/../supabase/' . $f), true);
}
function find_user(string $n): ?array { foreach (read_json('users.json') as $u) { if ($u['username'] === $n) { return $u; } } return null; }
function notes_of(string $n): array { return array_fill(0, (int)substr($n, 3) % 6, 0); }
function following_of(string $n): array { return array_fill(0, (int)substr($n, 3) % 4, 0); }
function challenge_stats(string $n): array { return ['round_wins' => 0, 'won' => 0]; }
function challenges_of(string $n): array { return []; }
function all_challenges(): array { return []; }
foreach (['helpers', 'banned', 'words', 'game', 'scores', 'seasons', 'rewards', 'timed'] as $f) {
    require __DIR__ . "/../../WordNerd-referans/includes/$f.php";
}

$rows = fn(string $board, array $f) => implode(' ', str_starts_with($board, 'timed')
    ? array_map(fn($r) => sprintf('%s:%d:%d:%.1f:%d', $r['username'], $r['best'], $r['best_solved'], $r['avg'], $r['runs']), timed_leaderboard($f + ['minutes' => (int)substr($board, 5)]))
    : array_map(fn($r) => sprintf('%s:%d:%d:%d:%d:%s:%d', $r['username'], $r['points'], $r['wins'], $r['played'], $r['win_rate'], $r['avg'] === null ? '-' : sprintf('%.2f', $r['avg']), $r['streak']),
        score_leaderboard(filter_scores($f + ['mode' => $board]), $board)));
foreach (['daily', 'unlimited', 'timed1', 'timed2'] as $board) {
    foreach (['', 'tr', 'en'] as $lang) {
        foreach (['hepsi' => [null, null], 'bugun' => [ago(0), null], 'hafta' => [ago(6), null], 'aralik' => [ago(25), ago(12)]] as $name => [$from, $to]) {
            foreach ([null, ['zzp1', 'zzp2', 'zzp3', 'zzp4']] as $only) {
                $f = ['lang' => $lang, 'from' => $from, 'to' => $to] + ($only ? ['usernames' => $only] : []);
                $all[$board][] = "$lang $name " . ($only ? 'takip ' : '') . $rows($board, $f);
            }
        }
    }
    echo $board, ' ', count($all[$board]), ' ', md5(implode("\n", $all[$board])), "\n";
}
echo 'ornek ', $rows('daily', ['from' => ago(6)]), "\n";
$users = [];
for ($u = 1; $u <= 9; $u++) {
    $name = "zzp$u";
    $line = $name . ' ' . implode(',', array_map(fn($a) => $a['id'] . $a['progress'] . ($a['unlocked'] ? '+' : ''), achievements(daily_scores($name), achievement_extras($name))));
    foreach (['daily', 'unlimited'] as $mode) {
        foreach (['', 'tr', 'en'] as $lang) {
            $s = filter_scores(['username' => $name, 'mode' => $mode, 'lang' => $lang]); $st = user_stats($s);
            $k = $mode === 'daily' ? streaks($s) : ['current' => $st['streak'], 'best' => $st['best']];
            $line .= " {$st['played']}/{$st['wins']}/{$st['win_rate']}/" . implode('-', $st['dist']) . "/{$k['current']}/{$k['best']}";
        }
    }
    $users[] = $line;
}
echo 'profil ', md5(implode("\n", $users)), "\n";
$top = [];
foreach (['daily', 'unlimited', 'timed1', 'timed2'] as $b) {
    $top[] = $b . ':' . implode(',', array_column(array_slice(season_board_rows($b, ago(13), ago(0)), 0, 3), 'username'));
}
echo 'sezon ', implode(' ', $top), "\n";

// Zamanlı puanlama: 0 = bilemedi, 1-3 = kaçıncı hakta bildi.
$valid = load_words('tr')['valid'];
$run = timed_start('tr', 2);
for ($i = 0; $i < 25; $i++) {
    $run['clues'] = []; $run['ends'] = microtime(true) + 60; $hit = pick("z$i", 4); $answer = $run['answer'];
    for ($k = 1; $k <= 3; $k++) {
        if ($k === $hit) { timed_guess($run, $answer); break; }
        foreach ($valid as $w) { if ($w !== $answer && timed_guess($run, $w) === null) { break; } }
    }
}
echo 'zamanli ', implode(',', array_map(fn($d) => ($d['won'] ? '+' : '-') . $d['attempts'] . ':' . $d['points'], $run['done'])),
    " {$run['score']} {$run['streak']} {$run['bonus']} {$run['guesses']} ", timed_solved($run), "\n";
