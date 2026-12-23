<?php
// Aynı sözlük yanıtlarının PHP sonucu; tests/dictionary.test.mjs çağırır.
// Kullanım: php dictionary_parity.php <yanıtlar.json>   (referans repo yalnızca okunur)
require __DIR__ . '/../../WordNerd-referans/includes/dictionary.php';
$cases = json_decode(file_get_contents($argv[1]), true);
echo json_encode([
    'tr' => array_map(fn($d) => parse_tdk($d, 'çiğil'), $cases['tr']),
    'en' => array_map(fn($d) => parse_dictionaryapi($d, 'light'), $cases['en']),
], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
