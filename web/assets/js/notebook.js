// Kelime defteri. Okuma doğrudan tablodan (yalnızca kendi kayıtları), yazma note_save / note_delete ile.
(function () {
  if (!WN.requireMember()) return;
  const esc = WN.esc;
  const $ = id => document.getElementById(id);
  const form = $('noteForm');
  const messages = $('messages');
  const query = new URLSearchParams(location.search);
  const up = (text, lang) => text.toLocaleUpperCase(lang === 'tr' ? 'tr-TR' : 'en-US');
  let notes = [];
  let editing = null;

  function draw() {
    const q = $('noteSearch').elements.q.value.trim();
    const found = notes.filter(n => up(`${n.word} ${n.meaning} ${n.note}`, n.lang).includes(up(q, n.lang)));
    $('notes').innerHTML = !notes.length ? WN.emptyNote('notes_empty', ['index.html', 'nav_play', 'play']) : !found.length ? WN.emptyNote('notes_no_match')
      : `<div class="table-wrap"><table class="table notes-table"><thead><tr>${['word', 'lang', 'meaning', 'note', 'date'].map(k => `<th data-i18n="${k}"></th>`).join('')}<th></th></tr></thead><tbody>
        ${found.map(n => `<tr><td><b>${esc(up(n.word, n.lang))}</b></td><td>${n.lang.toUpperCase()}</td><td>${esc(n.meaning)}</td><td>${esc(n.note) || '–'}</td><td>${WN.day(n.created_at)}</td>
          <td class="row-actions"><button type="button" class="btn small" data-edit="${n.id}" data-i18n="edit"></button> <button type="button" class="btn small danger" data-delete="${n.id}" data-i18n="delete"></button></td></tr>`).join('')}
        </tbody></table></div>`;
    WN.paint($('notes'));
  }

  function edit(note) {
    editing = note ? note.id : null;
    form.reset();
    if (note) ['word', 'meaning', 'note', 'lang'].forEach(k => { form.elements[k].value = note[k]; });
    $('noteTitle').dataset.i18n = note ? 'note_edit_title' : 'note_add_title';
    $('noteSubmit').dataset.i18n = note ? 'save' : 'add';
    $('noteCancel').hidden = !note;
    WN.applyI18n(form.closest('.card'));
    WN.guardForm(form);
  }

  async function load() {
    await WN.ready;
    const { data, error } = await WN.sb.from('notebook_entries').select('id,lang,word,meaning,note,created_at').order('created_at', { ascending: false });
    if (error) throw error;
    notes = data;
    draw();
    study.refresh();
  }

  // Sonuç başarılıysa listeyi yeniler ve true döner.
  async function write(fn, args, message) {
    try {
      const res = await WN.rpc(fn, args);
      if (!res) return false;
      WN.show(messages, res.ok ? message : res.error, res.ok ? 'success' : 'error');
      if (res.ok) await load();
      return res.ok;
    } catch (e) {
      WN.show(messages, 'err_network');
      return false;
    }
  }

  WN.onSubmit(form, async f => {
    const ok = await write('note_save', { word: f.word, meaning: f.meaning, note: f.note, lang: f.lang, note_id: editing }, editing ? 'msg_note_updated' : 'msg_note_added');
    if (ok) edit(null);
  });
  const mayDrop = async () => !WN.isDirty(form) || WN.askDiscard();
  $('noteCancel').addEventListener('click', async () => { if (await mayDrop()) edit(null); });
  $('noteSearch').addEventListener('submit', e => e.preventDefault());
  $('noteSearch').addEventListener('input', draw);
  $('notes').addEventListener('click', async e => {
    const { edit: editId, delete: deleteId } = e.target.dataset;
    if (editId) {
      if (!await mayDrop()) return;
      edit(notes.find(n => n.id === editId));
      form.scrollIntoView({ behavior: 'smooth', block: 'center' });
      form.elements.word.focus({ preventScroll: true });
    } else if (deleteId) {
      const note = notes.find(n => n.id === deleteId), w = up(note.word, note.lang);
      if (!await WN.confirm({ title: WN.t('confirm_note_title', { w }), text: WN.t('confirm_note_text', { w }), ok: WN.t('delete'), danger: true })) return;
      if (await write('note_delete', { note_id: deleteId }, 'msg_note_deleted') && editing === deleteId) edit(null);
    }
  });

  // ---------------------------------------------------------------- çalışma

  // Anlam gösterilir, kelime yazılır. İlerleme yalnızca bu tarayıcıda, kullanıcıya özel durur: { kayıt kimliği: basamak }.
  const study = (function () {
    const LEAST = 3, NEW = 1, TOP = 4; // en az kelime; basamak 0 (bilemedi) … 4 (iyi biliyor)
    const KEY = 'wn_study_' + WN.me.id;
    const box = $('studyForm'), input = box.elements.answer, result = $('studyResult'), next = $('studyNext');
    const letters = text => [...text].filter(ch => /\p{L}/u.test(ch)).length;
    let pool = [];
    let steps = {};
    let now = null;      // sorulan kayıt; cevaplanınca done true olur
    let done = false;
    let right = 0, wrong = 0;

    const say = (el, key, params) => {
      el.dataset.i18n = key;
      if (params) el.dataset.i18nParams = JSON.stringify(params); else delete el.dataset.i18nParams;
      el.textContent = WN.t(key, params);
    };

    // Kelimenin kendisi anlamın içindeyse yerine çizgi konur. Bir ya da iki harfliler yalnızca tek başınaysa gizlenir.
    function clue(note) {
      const word = up(note.word.normalize('NFC').trim(), note.lang), short = letters(word) < 3;
      const chars = [...note.meaning.normalize('NFC')], caps = chars.map(ch => up(ch, note.lang));
      const isLetter = ch => !!ch && /\p{L}/u.test(ch);
      let out = '';
      for (let i = 0; i < chars.length;) {
        let end = i, seen = '';
        while (end < chars.length && seen.length < word.length) seen += caps[end++];
        if (seen === word && !(short && (isLetter(chars[i - 1]) || isLetter(chars[end])))) { out += '___'; i = end; }
        else out += chars[i++];
      }
      return out.trim();
    }

    const step = note => (Number.isInteger(steps[note.id]) ? Math.max(0, Math.min(TOP, steps[note.id])) : NEW);

    // Zorlanılan kelime daha sık gelir: her basamak ağırlığı yarıya indirir. Az önce sorulan hemen tekrar sorulmaz.
    function pick() {
      const list = pool.filter(p => !now || p.note.id !== now.note.id);
      let at = Math.random() * list.reduce((sum, p) => sum + 2 ** (TOP - step(p.note)), 0);
      return list.find(p => (at -= 2 ** (TOP - step(p.note))) < 0) || list[list.length - 1];
    }

    function ask() {
      now = pick();
      done = false;
      say($('studyLang'), 'study_letters', { l: '@t:lang_' + now.note.lang, n: letters(now.note.word) });
      $('studyMeaning').textContent = now.clue;
      say($('studyScore'), 'study_score', { r: right, w: wrong });
      result.replaceChildren();
      input.value = '';
      input.readOnly = false;
      $('studySkip').hidden = false;
      say(next, 'study_check');
      input.focus({ preventScroll: true });
    }

    // İngilizce kelimede Türkçe klavyenin İ harfi I sayılır.
    const clean = (text, lang) => {
      const word = up(text.normalize('NFC').trim().replace(/\s+/g, ' ').replace(/[’‘]/g, "'"), lang);
      return lang === 'en' ? word.replace(/İ/g, 'I') : word;
    };

    function answer(text) {
      const { note } = now, ok = clean(text, note.lang) === clean(note.word, note.lang);
      done = true;
      if (ok) right++; else wrong++;
      steps[note.id] = ok ? Math.min(TOP, step(note) + 1) : 0;
      WN.store.set(KEY, steps);
      result.innerHTML = `<div class="alert ${ok ? 'success' : 'error'}">${WN.text(ok ? 'study_right' : 'study_wrong', { w: up(note.word, note.lang) })}</div>`;
      say($('studyScore'), 'study_score', { r: right, w: wrong });
      input.readOnly = true;
      $('studySkip').hidden = true;
      say(next, 'study_next');
      next.focus({ preventScroll: true });
    }

    function show(on) {
      $('studyIntro').hidden = on;
      box.hidden = $('studyEnd').hidden = !on;
      document.querySelectorAll('[data-not-study]').forEach(el => { el.hidden = on; });
    }

    box.addEventListener('submit', e => {
      e.preventDefault();
      if (done) ask();
      else if (input.value.trim()) answer(input.value);
      else input.focus();
    });
    $('studySkip').addEventListener('click', () => answer(''));
    $('studyStart').addEventListener('click', () => {
      right = wrong = 0;
      now = null;
      show(true);
      ask();
      $('studyCard').scrollIntoView({ block: 'nearest' });
    });
    $('studyEnd').addEventListener('click', () => { show(false); $('studyStart').focus(); });

    return {
      refresh() {
        // Anlamı boş olan ya da kelimenin kendisinden başka ipucu vermeyen kayıt sorulmaz.
        pool = notes.filter(n => (n.meaning || '').trim()).map(n => ({ note: n, clue: clue(n) })).filter(p => letters(p.clue));
        const saved = WN.store.get(KEY, {});
        steps = Object.fromEntries(notes.filter(n => n.id in saved).map(n => [n.id, saved[n.id]])); // silinen kayıtlar düşer
        const enough = pool.length >= LEAST;
        say($('studyHint'), enough ? 'study_hint' : 'study_few', { n: enough ? pool.length : LEAST, m: pool.length });
        $('studyStart').hidden = !enough;
        $('studyCard').hidden = false;
      },
    };
  })();

  edit(null);
  // Oyun sonundaki "Deftere ekle" kelimeyi buraya taşır.
  if (query.get('word')) {
    form.elements.word.value = query.get('word');
    if (query.get('lang') === 'en') form.elements.lang.value = 'en';
    form.elements.meaning.focus();
  }
  load().catch(() => WN.show(messages, 'err_network'));
})();
