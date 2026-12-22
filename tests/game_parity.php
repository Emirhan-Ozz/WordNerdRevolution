<?php
// Oyun kurallarının PHP sürümündeki sonucunu üretir; supabase/tests/game_parity.sql aynı diziyi SQL'de oynatır.
// Çalıştırma: C:\xampp\php\php.exe tests/game_parity.php   (iki çıktı satır satır aynı olmalı)
// Referans repo yalnızca okunur: read_json burada yeniden tanımlandığı için hiçbir dosya yazılmaz.
const WORD_LENGTH = 5;
const MAX_GUESSES = 6;
const CASES = 300;
function read_json(string $file, array $default = []): array
{
    return json_decode(file_get_contents(__DIR__ . '/../supabase/' . $file), true);
}
foreach (['helpers', 'banned', 'words', 'game'] as $f) {
    require __DIR__ . "/../../WordNerd-referans/includes/$f.php";
}
function pick(string $seed, int $n): int
{
    return hexdec(substr(md5($seed), 0, 7)) % $n;
}

foreach (["tr", "en"] as $lang) {
    $answers = load_words($lang)['answers'];
    $valid = load_words($lang)['valid'];
    sort($valid, SORT_STRING);
    $byPrefix = [];
    foreach ($valid as $w) {
        $byPrefix[mb_substr($w, 0, 1)][] = $w;
    }
    foreach ([false, true] as $hard) {
        $log = '';
        $seen = [];
        for ($c = 0; $c < CASES; $c++) {
            $seed = "$lang-" . ($hard ? 'h' : 'n') . "-$c";
            $answer = $answers[pick("$seed-a", count($answers))];
            $game = ['lang' => $lang, 'mode' => 'unlimited', 'hard' => $hard, 'answer' => $answer, 'rows' => [], 'status' => 'playing'];
            for ($s = 0; $s < 14 && $game['status'] === 'playing'; $s++) {
                $kind = pick("$seed-$s-k", 12);
                $same = $byPrefix[mb_substr($answer, 0, 1)];
                $w = $kind < 3 ? $valid[pick("$seed-$s-w", count($valid))] : $same[pick("$seed-$s-w", count($same))];
                if ($kind === 8 && $game['rows']) { $w = $game['rows'][0]['word']; }
                if ($kind === 9) { $w = ' ' . upper($w, $lang) . ' '; }
                if ($kind === 10) { $w = mb_substr($w, 0, 4) . ($s % 2 ? '' : 'q'); }
                if ($kind === 11) { $w = $s > 4 ? $answer : ($lang === 'tr' ? 'kahpe' : 'queer'); }
                $err = apply_guess($game, $w);
                $key = $err ? $err[0] : $game['status'];
                $seen[$key] = ($seen[$key] ?? 0) + 1;
                $last = end($game['rows']);
                $log .= $err ? $key . ':' . ($err[1]['n'] ?? '') . ($err[1]['l'] ?? '') . ';'
                    : $key . ':' . $last['word'] . implode('', array_map(fn($m) => $m[0], $last['marks'])) . ';';
            }
            $log .= "\n";
        }
        ksort($seen, SORT_STRING);
        echo $lang, ' ', $hard ? 'zor' : 'normal', ' ', md5($log), ' ', implode(' ', array_map(fn($k, $v) => "$k=$v", array_keys($seen), $seen)), "\n";
    }
}
