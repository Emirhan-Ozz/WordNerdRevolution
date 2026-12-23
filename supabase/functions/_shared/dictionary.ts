// Sözlük yanıtlarını ortak biçime çevirir. PHP karşılığı: includes/dictionary.php.
// Bağımlılığı yoktur; tests/dictionary_parity.test.mjs doğrudan Node ile çalıştırır.
export type Definition = { found: false } | {
  found: true;
  meanings: { pos: string; text: string; example: string }[];
  phonetic: string;
  audio: string;
  source: string;
  url: string;
};

// deno-lint-ignore no-explicit-any
type Json = any;

const MAX_MEANINGS = 3;
const plain = (s: string) => s.replace(/<[^\s>][^>]*(>|$)/g, '').replace(/^[ \t\n\r\0\x0B]+|[ \t\n\r\0\x0B]+$/g, '');

export function parseTdk(data: Json, word: string): Definition {
  if (data.error !== undefined || !data[0]) return { found: false };
  const meanings = data.flatMap((entry: Json) => entry.anlamlarListe ?? []).slice(0, MAX_MEANINGS).map((a: Json) => ({
    pos: a.ozelliklerListe?.[0]?.tam_adi ?? '',
    text: plain(a.anlam ?? ''),
    example: plain(a.orneklerListe?.[0]?.ornek ?? ''),
  }));
  if (!meanings.length) return { found: false };
  return {
    found: true, meanings, phonetic: '', audio: '',
    source: 'TDK Güncel Türkçe Sözlük', url: 'https://sozluk.gov.tr/?kelime=' + encodeURIComponent(word),
  };
}

// Her sözcük türünden yalnızca ilk tanım alınır.
export function parseEnglish(data: Json, word: string): Definition {
  const meanings = [];
  let phonetic = '', audio = '';
  for (const entry of data) {
    phonetic ||= entry.phonetic ?? '';
    for (const p of entry.phonetics ?? []) {
      phonetic ||= p.text ?? '';
      if (!audio && p.audio) audio = (p.audio.startsWith('//') ? 'https:' : '') + p.audio;
    }
    for (const m of entry.meanings ?? []) {
      const d = m.definitions?.[0];
      if (d) meanings.push({ pos: m.partOfSpeech ?? '', text: d.definition ?? '', example: d.example ?? '' });
      if (meanings.length >= MAX_MEANINGS) break;
    }
    if (meanings.length >= MAX_MEANINGS) break;
  }
  if (!meanings.length) return { found: false };
  return {
    found: true, meanings, phonetic, audio,
    source: 'Free Dictionary API', url: 'https://en.wiktionary.org/wiki/' + encodeURIComponent(word),
  };
}

// Sözlük kesin yanıt vermediyse null döner; null önbelleğe yazılmaz.
export async function lookUp(lang: string, word: string): Promise<Definition | null> {
  const url = lang === 'tr' ? 'https://sozluk.gov.tr/gts?ara=' : 'https://api.dictionaryapi.dev/api/v2/entries/en/';
  try {
    const res = await fetch(url + encodeURIComponent(word), {
      headers: { 'User-Agent': 'WordNerd/1.0 (student project)', Accept: 'application/json' },
      signal: AbortSignal.timeout(8000),
    });
    if (lang === 'en' && res.status === 404) return { found: false };
    if (res.status !== 200) return null;
    const data = await res.json();
    if (typeof data !== 'object' || !data || (lang === 'en' && !data[0])) return null;
    return lang === 'tr' ? parseTdk(data, word) : parseEnglish(data, word);
  } catch {
    return null;
  }
}
