<?php
// Meydan okuma: seri, sıra, durum, liderlik, istatistik ve sezon sıralamasının PHP sonucu.
// supabase/tests/challenge_parity.sql aynı uydurma veriyi SQL'de üretir; çıktılar satır satır aynı olmalı (aynı gün çalıştırılmalı).
// Çalıştırma: C:\xampp\php\php.exe tests/challenge_parity.php   (referans repo yalnızca okunur)
error_reporting(E_ALL & ~E_WARNING); // herkes çekilince eski kod olmayan kaydı okuyup uyarı verir
date_default_timezone_set('Europe/Istanbul');
const WORD_LENGTH = 5; const MAX_GUESSES = 6; const HARD_DAILY_BONUS = 3; const SEASON_START = '2026-12-28'; const SEASON_DAYS = 14;
const LANGS = ['tr', 'en']; const CHALLENGE_FORMATS = ['bo1' => 1, 'bo3' => 3, 'bo5' => 5, 'endless' => 0]; const CHALLENGE_SIZES = [2, 3];
function pick(string $seed, int $n): int { return hexdec(substr(md5($seed), 0, 7)) % $n; }
function ago(int $n): string { return date('Y-m-d', strtotime("-$n days")); }
$db = ['users.json' => array_map(fn($u) => ['username' => "zzq$u"], range(1, 9)), 'challenges.json' => [], 'scores.json' => [], 'timed_v2.json' => []];
for ($i = 0; $i < 300; $i++) {
    $s = "c$i"; $format = array_keys(CHALLENGE_FORMATS)[pick("$s-f", 4)]; $size = 2 + pick("$s-s", 2);
    $n = $size - (pick("$s-n", 8) === 0 ? 1 : 0); $max = CHALLENGE_FORMATS[$format] ?: 6;
    $c = ['id' => sprintf('%012x', $i), 'lang' => LANGS[pick("$s-l", 2)], 'format' => $format, 'size' => $size, 'players' => [], 'invited' => [], 'results' => [],
        'ended_by' => null, 'forfeits' => [], 'created_at' => sprintf('%s-%04d', ago(pick("$s-d", 40)), $i)];
    for ($k = 0; $k < $n; $k++) {
        $p = 'zzq' . (1 + (pick("$s-u", 9) + $k * (1 + pick("$s-t", 3))) % 9);
        $c['players'][] = $p;
        if ($n < $size) { continue; }
        for ($r = 0, $last = pick("$s-$k-r", $max + 1); $r < $last; $r++) {
            $won = pick("$s-$k-$r-w", 5) > 0;
            $c['results'][$p][$r] = ['won' => $won, 'attempts' => $won ? 2 + pick("$s-$k-$r-a", 3) : 6];
        }
        if (pick("$s-$k-g", 6) === 0) { $c['forfeits'][] = $p; }
    }
    $c['creator'] = $c['players'][0];
    if ($format === 'endless' && pick("$s-e", 3) === 0) { $c['ended_by'] = $c['creator']; }
    $c['finished_at'] = null;
    $db['challenges.json'][$c['id']] = $c;
}
function read_json(string $f, array $d = []): array { return $GLOBALS['db'][$f] ?? $d; }
function find_user(string $n): ?array { return ['username' => $n]; }
foreach (['helpers', 'game', 'scores', 'seasons', 'rewards', 'challenges'] as $f) { require __DIR__ . "/../../WordNerd-referans/includes/$f.php"; }

$lines = [];
foreach (all_challenges() as $c) {
    $s = challenge_series($c);
    $line = implode(',', array_map(fn($w) => $w ?? '-', $s['rounds'])) . '|' . series_score($s) . '|' . ($s['finished'] ? 'bitti' : 'acik') . '|' . ($s['winner'] ?? '-');
    foreach ($c['players'] as $p) {
        [$key, $params] = challenge_status($c, $s, $p);
        $line .= '|' . (next_round($c, $s, $p) ?? '-') . ' ' . $key . ' ' . implode('/', $params);
    }
    $lines[] = $line;
    @$count[$s['finished'] ? ($s['winner'] ? 'kazanan' : 'berabere') : 'acik']++;
}
echo 'seri ', md5(implode("\n", $lines)), ' ', $count['kazanan'], ' ', $count['berabere'], ' ', $count['acik'], "\n";
echo 'ornek ', $lines[7], "\n";
$rows = fn($f) => implode(' ', array_map(fn($r) => sprintf('%s:%d:%d:%d:%d:%d:%d', $r['username'], $r['won'], $r['draw'], $r['lost'], $r['played'], $r['win_rate'], $r['round_wins']), challenge_leaderboard($f)));
$all = [];
foreach (['', 'tr', 'en'] as $lang) {
    foreach (['hepsi' => [null, null], 'hafta' => [ago(6), null], 'aralik' => [ago(25), ago(12)]] as $name => [$from, $to]) {
        foreach ([null, ['zzq1', 'zzq2', 'zzq3', 'zzq4']] as $only) {
            $all[] = "$lang $name " . ($only ? 'takip ' : '') . $rows(['lang' => $lang, 'from' => $from, 'to' => $to] + ($only ? ['usernames' => $only] : []));
        }
    }
}
echo 'liderlik ', count($all), ' ', md5(implode("\n", $all)), "\n", $all[0], "\n";
foreach (range(1, 9) as $u) {
    $s = challenge_stats("zzq$u"); $mine = 0;
    foreach (challenges_of("zzq$u") as $c) { $mine += count($c['results']["zzq$u"] ?? []); }
    echo "zzq$u ", implode('/', [$s['played'], $s['won'], $s['draw'], $s['lost'], $s['active'], $s['rounds'], $s['round_wins'], $mine]), $u < 9 ? ' ' : "\n";
}
echo 'sezon ', implode(',', array_column(array_slice(season_board_rows('challenge', ago(13), ago(0)), 0, 3), 'username')), "\n";
