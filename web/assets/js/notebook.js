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

  const view = Object.assign({ mode: 'cards', sort: 'new', filter: 'all' }, WN.store.get('wn_notes', {}));
  view.filter = 'all';
  const canSpeak = 'speechSynthesis' in window;
  const isLearned = n => study.level(n) === 4;
  const isHard = n => study.level(n) === 0 || study.level(n) === 1;
  const FILTERS = { all: () => true, tr: n => n.lang === 'tr', en: n => n.lang === 'en', hard: isHard, done: isLearned };
  const LABELS = { all: 'nb_all', tr: 'lang_tr', en: 'lang_en', hard: 'nb_hard', done: 'nb_learned' };
  const time = n => new Date(n.created_at).getTime();
  const SORTS = {
    new: (a, b) => time(b) - time(a), old: (a, b) => time(a) - time(b), az: (a, b) => a.word.localeCompare(b.word, a.lang),
    hard: (a, b) => (study.level(a) ?? 1.5) - (study.level(b) ?? 1.5) || time(b) - time(a),
  };

  // Kısa kelime oyundaki gibi harf karelerine, uzun kelime düz yazıya dökülür.
  function wordTag(n) {
    const w = up(n.word, n.lang), chars = [...w];
    return chars.length <= 7 && !/\s/.test(w)
      ? `<h3 class="nb-word tiles" style="--n:${chars.length}"><span class="sr-only">${esc(w)}</span>${chars.map(c => `<span aria-hidden="true">${esc(c)}</span>`).join('')}</h3>` : `<h3 class="nb-word">${esc(w)}</h3>`;
  }
  const LEVELS = ['nb_lvl_0', 'nb_lvl_1', 'nb_lvl_2', 'nb_lvl_3', 'nb_lvl_4'];
  const levelTag = n => { const l = study.level(n); return `<span class="nb-level" data-level="${l ?? 'new'}"><i></i><i></i><i></i><i></i><small data-i18n="${LEVELS[l] || 'nb_lvl_new'}"></small></span>`; };
  const act = (name, id, ic, key, cls = '') => `<button type="button" class="nb-act ${cls}" data-${name}="${id}" aria-label="" data-i18n-title="${key}">${WN.icon(ic, 18)}</button>`;
  const card = (n, i) => `<li class="nb-card" data-lang="${n.lang}" style="--i:${Math.min(i, 14)}">
    <div class="nb-top"><span class="nb-lang">${n.lang.toUpperCase()}</span>${levelTag(n)}</div>
    ${wordTag(n)}
    <div class="nb-text"><p class="nb-meaning">${esc(n.meaning)}</p>${n.note ? `<p class="nb-note">${esc(n.note)}</p>` : ''}</div>
    <div class="nb-foot"><time datetime="${esc(n.created_at)}">${WN.day(n.created_at)}</time>
      <span class="nb-acts">${canSpeak ? act('speak', n.id, 'sound', 'nb_speak') : ''}${act('edit', n.id, 'pen', 'edit')}${act('delete', n.id, 'trash', 'delete', 'danger')}</span></div></li>`;

  function drawSum() {
    const done = notes.filter(isLearned).length, fresh = notes.filter(n => study.level(n) === undefined).length, mid = notes.length - done - fresh;
    const stat = (v, key) => `<div class="nb-stat"><b>${v}</b><small data-i18n="${key}"></small></div>`;
    const part = (v, key) => (v ? `<span class="nb-part ${key}" style="flex-grow:${v}"></span>` : '');
    $('nbSum').hidden = !notes.length;
    $('nbSum').innerHTML = `<div class="nb-stats">${stat(notes.length, 'nb_total')}${stat(notes.filter(FILTERS.tr).length, 'lang_tr')}${stat(notes.filter(FILTERS.en).length, 'lang_en')}${stat(done, 'nb_learned')}</div>
      <div class="nb-bar" aria-hidden="true">${part(done, 'done')}${part(mid, 'mid')}${part(fresh, 'fresh')}</div>
      <p class="nb-legend small"><span class="done"><b>${done}</b> <span data-i18n="nb_part_done"></span></span><span class="mid"><b>${mid}</b> <span data-i18n="nb_part_mid"></span></span><span class="fresh"><b>${fresh}</b> <span data-i18n="nb_part_new"></span></span></p>`;
    WN.paint($('nbSum'));
  }

  function draw() {
    const q = $('noteSearch').elements.q.value.trim(), box = $('notes');
    const found = notes.filter(FILTERS[view.filter]).filter(n => up(`${n.word} ${n.meaning} ${n.note}`, n.lang).includes(up(q, n.lang))).sort(SORTS[view.sort] || SORTS.new);
    $('nbTools').hidden = !notes.length;
    $('nbFilters').innerHTML = Object.keys(FILTERS).map(k => `<button type="button" class="nb-chip" data-filter="${k}" aria-pressed="${view.filter === k}"><span data-i18n="${LABELS[k]}"></span><b>${notes.filter(FILTERS[k]).length}</b></button>`).join('');
    WN.applyI18n($('nbFilters'));
    $('nbSort').value = view.sort;
    document.querySelectorAll('.nb-views button').forEach(el => { const on = el.dataset.view === view.mode; el.classList.toggle('active', on); el.setAttribute('aria-pressed', on); });
    box.className = found.length ? '' : 'card';
    box.innerHTML = !notes.length ? WN.emptyNote('notes_empty', ['index.html', 'nav_play', 'play']) : !found.length ? WN.emptyNote('notes_no_match')
      : `<ul class="nb-grid ${view.mode === 'list' ? 'as-list' : ''}">${found.map(card).join('')}</ul>`;
    WN.paint(box);
  }
  function setView(change) {
    Object.assign(view, change);
    WN.store.set('wn_notes', { mode: view.mode, sort: view.sort });
    draw();
  }

  function speak(note) {
    const say = new SpeechSynthesisUtterance(note.word);
    say.lang = note.lang === 'tr' ? 'tr-TR' : 'en-US';
    say.rate = .9;
    speechSynthesis.cancel();
    speechSynthesis.speak(say);
  }

  // Ekleme ve düzenleme aynı formdur; açık/kapalı durumu düğmede de yazar.
  function open(on) {
    $('noteCard').hidden = !on;
    $('noteOpen').setAttribute('aria-expanded', on);
  }
  function edit(note) {
    editing = note ? note.id : null;
    form.reset();
    if (note) ['word', 'meaning', 'note', 'lang'].forEach(k => { form.elements[k].value = note[k]; });
    $('noteTitle').dataset.i18n = note ? 'note_edit_title' : 'note_add_title';
    $('noteSubmit').dataset.i18n = note ? 'save' : 'add';
    WN.applyI18n($('noteCard'));
    WN.guardForm(form);
  }
  function openForm(note) {
    edit(note);
    open(true);
    $('noteCard').scrollIntoView({ behavior: 'smooth', block: 'center' });
    form.elements.word.focus({ preventScroll: true });
  }

  async function load() {
    await WN.ready;
    const { data, error } = await WN.sb.from('notebook_entries').select('id,lang,word,meaning,note,created_at').order('created_at', { ascending: false });
    if (error) throw error;
    notes = data;
    study.refresh();
    drawSum();
    draw();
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
    if (!ok) return;
    const wasEdit = editing, lang = form.elements.lang.value;
    edit(null);
    form.elements.lang.value = lang; // arka arkaya eklerken dil aynı kalır
    WN.guardForm(form);
    if (wasEdit) open(false); else form.elements.word.focus({ preventScroll: true });
  });
  const mayDrop = async () => !WN.isDirty(form) || WN.askDiscard();
  $('noteCancel').addEventListener('click', async () => { if (await mayDrop()) { edit(null); open(false); $('noteOpen').focus(); } });
  $('noteOpen').addEventListener('click', async () => {
    if (!$('noteCard').hidden && !editing) { if (await mayDrop()) { edit(null); open(false); } return; }
    if (await mayDrop()) openForm(null);
  });
  $('noteSearch').addEventListener('submit', e => e.preventDefault());
  $('noteSearch').addEventListener('input', draw);
  $('nbSort').addEventListener('change', e => setView({ sort: e.target.value }));
  $('nbTools').addEventListener('click', e => {
    const btn = e.target.closest('[data-filter], [data-view]');
    if (!btn) return;
    const { filter, view: mode } = btn.dataset;
    setView(filter ? { filter } : { mode });
    if (filter) $('nbFilters').querySelector(`[data-filter="${filter}"]`).focus();
  });
  $('notes').addEventListener('click', async e => {
    const btn = e.target.closest('.nb-act');
    if (!btn) return;
    const { speak: speakId, edit: editId, delete: deleteId } = btn.dataset;
    const note = notes.find(n => n.id === (speakId || editId || deleteId));
    if (speakId) speak(note);
    else if (editId) { if (await mayDrop()) openForm(note); }
    else {
      const w = up(note.word, note.lang);
      if (!await WN.confirm({ title: WN.t('confirm_note_title', { w }), text: WN.t('confirm_note_text', { w }), ok: WN.t('delete'), danger: true })) return;
      if (await write('note_delete', { note_id: deleteId }, 'msg_note_deleted') && editing === deleteId) { edit(null); open(false); }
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
    let round = [];      // bu turun cevapları: { note, ok }
    const ROUND = 10;    // bir turdaki soru sayısı
    const tiles = $('studyTiles');
    let tiled = false;   // kısa kelime harf karelerine yazılır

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

    // Zorlanılan kelime daha sık gelir: her basamak ağırlığı yarıya indirir. Bir kelime, hepsi sorulmadan aynı turda tekrar gelmez.
    function pick() {
      const count = id => round.filter(r => r.note.id === id).length, least = Math.min(...pool.map(p => count(p.note.id)));
      const fresh = pool.filter(p => count(p.note.id) === least), rest = fresh.filter(p => !now || p.note.id !== now.note.id);
      const list = rest.length ? rest : fresh;
      let at = Math.random() * list.reduce((sum, p) => sum + 2 ** (TOP - step(p.note)), 0);
      return list.find(p => (at -= 2 ** (TOP - step(p.note))) < 0) || list[list.length - 1];
    }

    function drawTiles(checked) {
      const chars = [...up(input.value.normalize('NFC'), now.note.lang)], goal = [...up(now.note.word, now.note.lang)];
      tiles.innerHTML = tiled ? goal.map((c, i) => `<span class="${checked ? (clean(chars[i] || '', now.note.lang) === clean(c, now.note.lang) ? 'good' : 'bad') : i === chars.length ? 'now' : ''}${chars[i] ? ' full' : ''}" style="--i:${i}">${esc(chars[i] || '')}</span>`).join('') : '';
    }
    function progress() {
      $('studyDots').innerHTML = Array.from({ length: ROUND }, (_, i) => `<i class="${round[i] ? (round[i].ok ? 'good' : 'bad') : i === round.length ? 'now' : ''}"></i>`).join('');
      const right = round.filter(r => r.ok).length;
      say($('studyScore'), 'study_score', { r: right, w: round.length - right });
    }

    function ask() {
      now = pick();
      done = false;
      progress();
      const len = [...now.note.word].length;
      tiled = len <= 10 && letters(now.note.word) === len;
      box.classList.toggle('tiled', tiled);
      input.maxLength = tiled ? len : 50;
      tiles.style.setProperty('--n', len);
      say($('studyLang'), 'study_letters', { l: '@t:lang_' + now.note.lang, n: letters(now.note.word) });
      $('studyMeaning').textContent = now.clue;
      result.replaceChildren();
      input.value = '';
      input.readOnly = false;
      drawTiles();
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
      round.push({ note, ok });
      steps[note.id] = ok ? Math.min(TOP, step(note) + 1) : 0;
      WN.store.set(KEY, steps);
      const key = ok ? (steps[note.id] === TOP ? 'study_learned' : 'study_right') : 'study_wrong';
      result.innerHTML = `<div class="alert ${ok ? 'success' : 'error'}">${WN.text(key, { w: up(note.word, note.lang) })}${levelTag(note)}</div>`;
      WN.applyI18n(result);
      drawTiles(true);
      progress();
      input.readOnly = true;
      $('studySkip').hidden = true;
      say(next, round.length < ROUND ? 'study_next' : 'study_finish');
      next.focus({ preventScroll: true });
    }

    function summary() {
      const right = round.filter(r => r.ok).length, missed = [...new Map(round.filter(r => !r.ok).map(r => [r.note.id, r.note])).values()];
      const sum = $('studySum');
      sum.innerHTML = `${WN.nerdyTag(right >= ROUND / 2 ? 'cheer' : 'wave')}<h3 data-i18n="${right === ROUND ? 'study_sum_all' : right >= ROUND / 2 ? 'study_sum_good' : 'study_sum_low'}"></h3>
        <p class="st-score"><b>${right}</b>/${ROUND}</p>
        ${missed.length ? `<p class="muted" data-i18n="study_missed"></p><ul class="st-missed">${missed.map(n => `<li><b>${esc(up(n.word, n.lang))}</b><span>${esc(n.meaning)}</span></li>`).join('')}</ul>` : ''}
        <div class="nb-hero-actions"><button type="button" class="btn primary" id="studyAgain">${WN.icon('refresh', 18)}<span class="bl" data-i18n="study_again"></span></button></div>`;
      box.hidden = true;
      sum.hidden = false;
      WN.paint(sum);
      $('studyAgain').addEventListener('click', start);
      $('studyAgain').focus({ preventScroll: true });
    }

    function show(on) {
      document.body.classList.toggle('studying', on);
      $('studyCard').hidden = !on;
    }
    function start() {
      round = [];
      now = null;
      show(true);
      box.hidden = false;
      $('studySum').hidden = true;
      ask();
      window.scrollTo({ top: 0 });
    }

    box.addEventListener('submit', e => {
      e.preventDefault();
      if (done) { if (round.length < ROUND) ask(); else { progress(); summary(); } }
      else if (input.value.trim()) answer(input.value);
      else input.focus();
    });
    input.addEventListener('input', () => { if (!done) drawTiles(); });
    $('studySkip').addEventListener('click', () => { input.value = ''; answer(''); });
    $('studyStart').addEventListener('click', start);
    $('studyEnd').addEventListener('click', () => { show(false); drawSum(); draw(); $('studyStart').focus(); });

    return {
      /** 0 (zorlanıyor) … 4 (öğrendi); hiç sorulmadıysa undefined. */
      level: note => (note.id in steps ? step(note) : undefined),
      refresh() {
        // Anlamı boş olan ya da kelimenin kendisinden başka ipucu vermeyen kayıt sorulmaz.
        pool = notes.filter(n => (n.meaning || '').trim()).map(n => ({ note: n, clue: clue(n) })).filter(p => letters(p.clue));
        const saved = WN.store.get(KEY, {});
        steps = Object.fromEntries(notes.filter(n => n.id in saved).map(n => [n.id, saved[n.id]])); // silinen kayıtlar düşer
        const enough = pool.length >= LEAST;
        say($('studyHint'), enough ? 'study_hint' : 'study_few', { n: enough ? pool.length : LEAST, m: pool.length });
        $('studyStart').hidden = !enough;
      },
    };
  })();

  edit(null);
  // Oyun sonundaki "Deftere ekle" kelimeyi buraya taşır.
  if (query.get('word')) {
    open(true);
    form.elements.word.value = query.get('word');
    if (query.get('lang') === 'en') form.elements.lang.value = 'en';
    form.elements.meaning.focus();
  }
  load().catch(() => WN.show(messages, 'err_network'));
})();
