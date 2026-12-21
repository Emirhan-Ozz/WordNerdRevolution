(function () {
  const ALPHABET = {
    tr: 'abcçdefgğhıijklmnoöprsştuüvyz',
    en: 'abcdefghijklmnopqrstuvwxyz',
  };
  const KEYBOARD = {
    tr: ['qwertyuıopğü', 'asdfghjklşi', 'zxcvbnmöç'],
    en: ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'],
  };
  const EMOJI = { correct: '🟩', present: '🟨', absent: '⬜' };

  const $ = id => document.getElementById(id);
  const board = $('board'), keyboard = $('keyboard'), toast = $('toast'), sub = $('gameSub');
  const dialog = $('resultDialog');

  const stored = WN.store.get('wn_game_settings', {});
  const settings = { lang: stored.lang === 'en' ? 'en' : 'tr', mode: stored.mode === 'unlimited' ? 'unlimited' : 'daily', hard: !!stored.hard };

  const challengeId = new URLSearchParams(location.search).get('challenge');
  if (challengeId) document.body.classList.add('challenge-mode');

  let state = null;
  let revealed = false;
  const REVEAL_STEP = 140;
  let current = '';
  let busy = false;

  const locale = () => (settings.lang === 'tr' ? 'tr-TR' : 'en-US');
  const up = s => s.toLocaleUpperCase(locale());
  const low = s => s.toLocaleLowerCase(locale());
  const dailyKey = () => `wn_daily_${dialog.dataset.user}_${settings.lang}`;

  function showToast(text, ms = 1800) {
    toast.textContent = text;
    toast.classList.add('show');
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(() => toast.classList.remove('show'), ms);
  }

  async function api(action, data) {
    const res = await fetch('api/game.php', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF': document.querySelector('meta[name="csrf"]').content,
      },
      body: JSON.stringify(Object.assign({ action }, settings, challengeId ? { mode: 'challenge', challenge: challengeId } : {}, data)),
    });
    if (res.status === 401) { location.href = 'login.php'; return null; }
    const json = await res.json();
    if (json.error === 'err_challenge_join' || json.error === 'err_challenge_wait') {
      location.href = 'challenge.php?id=' + encodeURIComponent(json.id);
      return null;
    }
    return json;
  }

  function bindSegment(id, field, parse = v => v) {
    const seg = $(id);
    seg.querySelectorAll('button').forEach(btn => {
      btn.addEventListener('click', () => {
        btn.blur();
        if (busy) return;
        settings[field] = parse(btn.dataset.value);
        saveSettings();
        start();
      });
    });
  }
  function syncControls() {
    for (const [id, field] of [['langSeg', 'lang'], ['modeSeg', 'mode']]) {
      $(id).querySelectorAll('button').forEach(b => {
        b.classList.toggle('active', b.dataset.value === String(settings[field]));
      });
    }
    $('hardToggle').checked = settings.hard;
    updateLock();
  }
  function updateLock() {
    const locked = !!(state && state.rows.length > 0);
    $('hardWrap').classList.toggle('locked', locked);
    $('hardToggle').setAttribute('aria-disabled', locked ? 'true' : 'false');
  }
  function saveSettings() { WN.store.set('wn_game_settings', settings); }

  function hardAckKey() {
    return 'wn_hard_ack_' + settings.lang + '_' + new Date().toLocaleDateString('sv');
  }

  function checkHardCap() {
    if (!state || state.mode !== 'unlimited' || !state.hard || !state.hard_capped) return;
    if (state.status !== 'playing' || state.rows.length > 0) return;
    if (WN.store.get(hardAckKey(), false)) return;
    const dlg = $('hardDialog');
    if (dlg && !dlg.open) dlg.showModal();
  }

  bindSegment('langSeg', 'lang');
  bindSegment('modeSeg', 'mode');

  $('hardKeep').addEventListener('click', () => {
    WN.store.set(hardAckKey(), true);
    $('hardDialog').close();
  });
  $('hardOff').addEventListener('click', () => {
    $('hardDialog').close();
    settings.hard = false;
    saveSettings();
    start();
  });

  $('hardToggle').addEventListener('change', e => {
    e.target.blur();
    if (state && state.status === 'playing' && state.rows.length > 0) {
      e.target.checked = state.hard;
      const wrap = $('hardWrap');
      wrap.classList.remove('nope');
      void wrap.offsetWidth;
      wrap.classList.add('nope');
      showToast(WN.t('hard_locked'), 2500);
      return;
    }
    settings.hard = e.target.checked;
    saveSettings();
    start();
  });

  // Two mirrored Nerdys stand on both sides of the row being filled.
  const nerdyEls = [$('gameNerdy'), $('gameNerdyR')].filter(Boolean);
  const nerdyEl = nerdyEls[0];
  if (nerdyEl) WN.nerdyPreload(['think', 'hop', 'cheer', 'sad']);
  function nerdyAll(anim, then) { nerdyEls.forEach(el => WN.nerdy(el, anim, then)); }
  function nerdyMood() {
    if (!nerdyEl || !state) return 'idle';
    const mood = state.status === 'won' ? 'cheer' : state.status === 'lost' ? 'sad' : current ? 'think' : 'idle';
    nerdyEls.forEach(el => {
      if (el.dataset.anim !== 'hop') WN.nerdy(el, mood);
      else el.dataset.then = mood;
    });
    return mood;
  }
  function placeNerdy() {
    if (!nerdyEl || !state || !board.children.length) return;
    const idx = Math.max(0, Math.min(board.children.length - 1, state.status === 'playing' ? state.rows.length : state.rows.length - 1));
    const row = board.children[idx];
    nerdyEls.forEach(el => {
      const top = Math.round(row.offsetTop + row.offsetHeight - el.offsetHeight + 4);
      const old = parseFloat(el.style.top);
      if (!el.classList.contains('placed') || Number.isNaN(old)) {
        el.style.top = top + 'px';
        void el.offsetWidth;
        el.classList.add('placed');
        return;
      }
      if (top === old) return;
      el.style.top = top + 'px';
      if (top > old) {
        el.addEventListener('transitionend', function land(e) {
          if (e.propertyName !== 'top') return;
          el.removeEventListener('transitionend', land);
          el.classList.remove('land');
          void el.offsetWidth;
          el.classList.add('land');
        });
      }
    });
  }
  window.addEventListener('resize', () => nerdyEls.forEach(el => { el.classList.remove('placed'); }) || placeNerdy());

  async function start(isNew = false) {
    busy = true;
    current = '';
    syncControls();
    const saved = WN.store.get(dailyKey());
    try {
      const data = await api('start', {
        new: isNew,
        saved: settings.mode === 'daily' && saved ? saved.words : [],
        savedDate: saved ? saved.date : '',
      });
      if (!data) return;
      if (!data.ok) { showToast(WN.t(data.error)); return; }
      state = data.state;
      revealed = state.status === 'lost';
      settings.hard = state.hard;
      checkHardCap();
      if (challengeId) settings.lang = state.lang;
      syncControls();
      if (board.children.length) WN.smoothly(() => render());
      else render();
      nerdyMood();
      requestAnimationFrame(() => setTimeout(placeNerdy, 30));
    } catch (err) {
      showToast(WN.t('err_network'));
    } finally {
      busy = false;
    }
  }

  async function submit() {
    if (busy || !state || state.status !== 'playing') return;
    if ([...current].length !== state.length) {
      shake();
      showToast(WN.t('err_length', { n: state.length }));
      return;
    }
    if (state.rows.some(r => r.word === current)) {
      shake();
      showToast(WN.t('err_repeat_word'));
      return;
    }
    busy = true;
    try {
      const data = await api('guess', { word: current });
      if (!data) return;
      if (!data.ok) {
        shake();
        showToast(WN.t(data.error, data.params));
        return;
      }
      state = data.state;
      current = '';
      if (state.mode === 'daily') {
        WN.store.set(dailyKey(), { date: state.date, words: state.rows.map(r => r.word) });
      }
      render(true);
      setTimeout(() => {
        nerdyMood();
        placeNerdy();
        const last = state.rows[state.rows.length - 1];
        if (state.status === 'playing' && last && last.marks.includes('correct')) setTimeout(() => nerdyAll('hop', 'idle'), 450);
      }, state.length * REVEAL_STEP + 200);
      if (state.status !== 'playing') {
        setTimeout(openResult, state.length * REVEAL_STEP + 450);
      }
    } catch (err) {
      showToast(WN.t('err_network'));
    } finally {
      busy = false;
    }
  }

  function press(key) {
    if (!state || state.status !== 'playing' || busy) return;
    if (key === 'enter') return submit();
    if (key === 'back') {
      current = [...current].slice(0, -1).join('');
    } else if ([...current].length < state.length && ALPHABET[settings.lang].includes(key)) {
      if (WN.absentLetters(state.rows).has(key)) {
        shake();
        showToast(WN.t('err_absent_letter', { l: up(key) }));
        return;
      }
      current += key;
    }
    renderCurrentRow();
    nerdyMood();
  }

  document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = document.activeElement.tagName;
    if (['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON'].includes(tag) && e.key === 'Enter') return;
    if (['SELECT', 'TEXTAREA'].includes(tag) || (tag === 'INPUT' && document.activeElement.type !== 'checkbox')) return;
    if (dialog.open) return;
    if (e.key === 'Enter') { e.preventDefault(); press('enter'); }
    else if (e.key === 'Backspace') { e.preventDefault(); press('back'); }
    else if ([...e.key].length === 1) press(low(e.key));
  });

  function render(animateLast = false) {
    renderSub(false);

    board.style.setProperty('--cols', state.length);
    board.innerHTML = '';
    for (let r = 0; r < state.max; r++) {
      const row = document.createElement('div');
      row.className = 'row';
      const done = state.rows[r];
      const letters = done ? [...done.word] : [];
      for (let c = 0; c < state.length; c++) {
        const tile = document.createElement('div');
        tile.className = 'tile';
        if (done) {
          tile.textContent = up(letters[c]);
          tile.classList.add('filled', done.marks[c]);
          if (animateLast && r === state.rows.length - 1) {
            tile.classList.add('reveal');
            tile.style.animationDelay = (c * REVEAL_STEP) + 'ms';
          }
        }
        row.appendChild(tile);
      }
      board.appendChild(row);
    }
    renderCurrentRow();
    renderKeyboard();
    updateLock();
    $('showResultBtn').hidden = state.status === 'playing';
  }

  function renderSub(animate) {
    const parts = [];
    if (state.mode === 'challenge') parts.push(WN.t('sub_challenge', { u: '@' + state.creator }) + ' · ' + roundLabel());
    if (state.mode === 'daily') parts.push(WN.t('sub_daily'));
    sub.innerHTML = '';
    parts.forEach(p => sub.append(p));
    if (state.status === 'lost' && revealed) {
      const ans = document.createElement('span');
      ans.className = 'sub-answer' + (animate ? ' rise' : '');
      ans.textContent = up(state.answer);
      ans.setAttribute('aria-label', WN.t('the_word_was') + ' ' + up(state.answer));
      if (parts.length) sub.append(' · ');
      sub.append(ans);
    }
    if (state.mode === 'daily') sub.append(' · ' + state.date);
    if (state.mode === 'challenge') sub.append(' · ' + (state.lang === 'tr' ? 'Türkçe' : 'English') + (state.hard ? ' · ' + WN.t('hard_mode') : ''));
    sub.hidden = !sub.childNodes.length;
    const prev = $('prevWord');
    if (prev) {
      prev.hidden = !state.previous || state.mode === 'challenge';
      prev.textContent = '';
      if (!prev.hidden) {
        const word = document.createElement('b');
        word.textContent = up(state.previous);
        prev.append(WN.t(state.mode === 'daily' ? 'prev_daily' : 'prev_unlimited') + ': ', word);
      }
    }
  }

  function roundLabel() {
    return WN.t('round_of', { r: state.round, n: state.rounds === null ? '∞' : state.rounds });
  }

  function renderCurrentRow() {
    if (!state || state.status !== 'playing') return;
    reportTyping();
    const row = board.children[state.rows.length];
    if (!row) return;
    const letters = [...current];
    [...row.children].forEach((tile, i) => {
      tile.textContent = letters[i] ? up(letters[i]) : '';
      tile.classList.toggle('filled', !!letters[i]);
    });
  }

  const typing = { sent: null, timer: null, last: 0 };
  function reportTyping() {
    if (!challengeId || !state || state.status !== 'playing' || !state.round) return;
    const now = { round: state.round - 1, n: [...current].length };
    const key = now.round + ':' + now.n;
    if (key === typing.sent) return;
    clearTimeout(typing.timer);
    const wait = Math.max(0, 80 - (Date.now() - typing.last));
    typing.timer = setTimeout(() => {
      typing.sent = key;
      typing.last = Date.now();
      fetch('api/typing.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRF': document.querySelector('meta[name="csrf"]').content },
        body: JSON.stringify({ id: challengeId, round: now.round, n: now.n }),
      }).catch(() => { typing.sent = null; });
    }, wait);
  }

  function renderKeyboard() {
    const rank = { absent: 1, present: 2, correct: 3 };
    const best = {};
    state.rows.forEach(r => [...r.word].forEach((ch, i) => {
      const m = r.marks[i];
      if (!best[ch] || rank[m] > rank[best[ch]]) best[ch] = m;
    }));

    keyboard.innerHTML = '';
    KEYBOARD[settings.lang].forEach((line, i) => {
      const row = document.createElement('div');
      row.className = 'kb-row';
      if (i === KEYBOARD[settings.lang].length - 1) row.appendChild(keyButton('enter', WN.t('enter'), 'wide'));
      [...line].forEach(ch => {
        const btn = keyButton(ch, up(ch), best[ch] || '');
        if (!ALPHABET[settings.lang].includes(ch)) btn.disabled = true;
        row.appendChild(btn);
      });
      if (i === KEYBOARD[settings.lang].length - 1) row.appendChild(keyButton('back', '⌫', 'wide'));
      keyboard.appendChild(row);
    });
  }

  function keyButton(key, label, cls) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'key ' + cls;
    b.textContent = label;
    b.addEventListener('click', () => { press(key); b.blur(); });
    return b;
  }

  function shake() {
    const row = board.children[state ? state.rows.length : 0];
    if (!row) return;
    row.classList.remove('shake');
    void row.offsetWidth;
    row.classList.add('shake');
  }

  function shareText() {
    const kind = { daily: `${WN.t('share_daily')} ${state.date}`, unlimited: WN.t('share_unlimited'), challenge: state.mode === 'challenge' ? `${WN.t('share_challenge')} · ${roundLabel()}` : '' };
    const head = `WordNerd ${state.lang.toUpperCase()} ${state.length} · ${kind[state.mode]}`;
    const score = (state.status === 'won' ? state.rows.length : 'X') + '/' + state.max + (state.hard ? '*' : '');
    const grid = state.rows.map(r => r.marks.map(m => EMOJI[m]).join('')).join('\n');
    return `${head} · ${score}\n\n${grid}`;
  }

  function cssVar(name, fallback) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
  }

  function roundRect(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }

  function drawCard() {
    const W = 1080, H = 1080;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const g = canvas.getContext('2d');
    const font = getComputedStyle(document.body).fontFamily || 'sans-serif';
    const colors = {
      text: cssVar('--text', '#1a1a1b'), muted: cssVar('--muted', '#5f6468'), accent: cssVar('--accent', '#6aaa64'),
      surface: cssVar('--surface', '#ffffff'), border: cssVar('--tile-border', '#d3d6da'),
      correct: cssVar('--correct', '#6aaa64'), present: cssVar('--present', '#c9b458'), absent: cssVar('--absent', '#787c7e'),
    };

    const bg = g.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, cssVar('--bg-top', '#eef6ec'));
    bg.addColorStop(1, cssVar('--bg-bottom', '#e9ecee'));
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);
    const glow = g.createRadialGradient(W * 0.8, H * 0.15, 0, W * 0.8, H * 0.15, W * 0.6);
    glow.addColorStop(0, cssVar('--glow', 'rgba(106,170,100,.2)'));
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = glow;
    g.fillRect(0, 0, W, H);

    g.fillStyle = colors.surface;
    g.globalAlpha = 0.92;
    roundRect(g, 90, 90, W - 180, H - 180, 36);
    g.fill();
    g.globalAlpha = 1;
    g.strokeStyle = colors.border;
    g.lineWidth = 3;
    g.stroke();

    g.textBaseline = 'alphabetic';
    g.font = `800 64px ${font}`;
    const word = 'Word', nerd = 'Nerd';
    const total = g.measureText(word + nerd).width;
    g.fillStyle = colors.text;
    g.fillText(word, W / 2 - total / 2, 200);
    g.fillStyle = colors.accent;
    g.fillText(nerd, W / 2 - total / 2 + g.measureText(word).width, 200);

    const kind = state.mode === 'daily' ? `${WN.t('share_daily')} · ${state.date}`
      : state.mode === 'unlimited' ? WN.t('share_unlimited')
      : `${WN.t('share_challenge')} · ${roundLabel()}`;
    g.font = `600 30px ${font}`;
    g.fillStyle = colors.muted;
    g.textAlign = 'center';
    g.fillText(`${kind} · ${state.lang === 'tr' ? 'Türkçe' : 'English'}${state.hard ? ' · ' + WN.t('hard_mode') : ''}`, W / 2, 252);

    const size = 74, gap = 10;
    const gridW = state.length * size + (state.length - 1) * gap;
    const x0 = (W - gridW) / 2, y0 = 292;
    for (let r = 0; r < state.max; r++) {
      for (let c = 0; c < state.length; c++) {
        const x = x0 + c * (size + gap), y = y0 + r * (size + gap);
        const mark = state.rows[r] ? state.rows[r].marks[c] : null;
        roundRect(g, x, y, size, size, 10);
        if (mark) {
          g.fillStyle = colors[mark];
          g.fill();
        } else {
          g.strokeStyle = colors.border;
          g.lineWidth = 4;
          g.stroke();
        }
      }
    }

    const won = state.status === 'won';
    const scoreY = y0 + state.max * (size + gap) + 70;
    g.font = `800 64px ${font}`;
    g.fillStyle = won ? colors.correct : colors.text;
    g.fillText((won ? state.rows.length : 'X') + '/' + state.max, W / 2, scoreY);
    g.font = `600 30px ${font}`;
    g.fillStyle = colors.text;
    g.fillText(won ? WN.t('win_titles')[state.rows.length - 1] : WN.t('card_lost'), W / 2, scoreY + 48);

    g.font = `500 26px ${font}`;
    g.fillStyle = colors.muted;
    g.fillText(location.host, W / 2, H - 118);
    return canvas;
  }

  async function shareCard() {
    const btn = $('cardBtn');
    btn.disabled = true;
    try {
      const blob = await new Promise(resolve => drawCard().toBlob(resolve, 'image/png'));
      const file = new File([blob], 'wordnerd.png', { type: 'image/png' });
      const mobile = matchMedia('(pointer: coarse)').matches;
      if (mobile && navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file], text: shareText() });
          return;
        } catch (e) {
          if (e.name === 'AbortError') return;
        }
      }
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        showToast(WN.t('card_copied'), 2600);
        return;
      } catch (e) { }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'wordnerd.png';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      showToast(WN.t('card_downloaded'));
    } finally {
      btn.disabled = false;
    }
  }

  const definitions = {};

  function esc(t) {
    const d = document.createElement('div');
    d.textContent = t;
    return d.innerHTML;
  }

  function renderDefinition(def) {
    const box = $('definitionBox');
    if (!def) {
      box.innerHTML = `<p class="muted">${esc(WN.t('def_unavailable'))}</p>`;
      return;
    }
    if (!def.found) {
      box.innerHTML = `<p class="muted">${esc(WN.t('def_not_found'))}</p>`;
      return;
    }
    const items = def.meanings.map(m => `<li>${m.pos ? `<em>${esc(m.pos)}</em> ` : ''}${esc(m.text)}${m.example ? `<br><span class="example">“${esc(m.example)}”</span>` : ''}</li>`).join('');
    const audio = def.audio ? `<button type="button" class="btn small" id="playAudio" aria-label="${esc(WN.t('listen'))}">🔊 ${esc(WN.t('listen'))}</button>` : '';
    box.innerHTML = `<div class="def-head"><b>${esc(WN.t('meaning'))}</b>${def.phonetic ? `<span class="muted">${esc(def.phonetic)}</span>` : ''}${audio}</div>
      <ol>${items}</ol>
      <small class="muted">${esc(WN.t('source'))}: <a href="${esc(def.url)}" target="_blank" rel="noopener">${esc(def.source)}</a></small>`;
    if (def.audio) $('playAudio').addEventListener('click', () => new Audio(def.audio).play().catch(() => {}));
  }

  const pendingDefs = {};

  function fetchDefinition(lang, word) {
    const key = lang + ':' + word;
    if (key in definitions) return Promise.resolve(definitions[key]);
    pendingDefs[key] ??= fetch(`api/define.php?lang=${lang}&word=${encodeURIComponent(word)}`)
      .then(res => res.json())
      .then(data => data.ok ? data.definition : null)
      .catch(() => null)
      .then(def => { definitions[key] = def; delete pendingDefs[key]; return def; });
    return pendingDefs[key];
  }

  async function loadDefinition() {
    const key = state.lang + ':' + state.answer;
    if (key in definitions) return renderDefinition(definitions[key]);
    $('definitionBox').innerHTML = `<p class="muted">${esc(WN.t('def_loading'))}</p>`;
    const def = await fetchDefinition(state.lang, state.answer);
    if (dialog.open && key === state.lang + ':' + state.answer) renderDefinition(def);
  }

  const noteBtn = $('noteBtn');
  const noteResults = {};

  function setNoteButton(textKey, disabled) {
    if (!noteBtn) return;
    const label = noteBtn.querySelector('.bl');
    label.dataset.i18n = textKey;
    label.textContent = WN.t(textKey);
    noteBtn.querySelector('.bi').textContent = textKey === 'note_add_btn' ? '📒' : (disabled ? '✅' : '📒');
    noteBtn.disabled = disabled;
  }

  async function addToNotebook() {
    const word = state.answer;
    const lang = state.lang;
    const key = lang + ':' + word;
    setNoteButton('note_adding', true);
    const def = await fetchDefinition(lang, word);
    if (!def || !def.found) {
      location.href = 'notebook.php?lang=' + lang + '&word=' + encodeURIComponent(word);
      return;
    }
    let result = 'err_network';
    try {
      const res = await fetch('api/notebook.php', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF': document.querySelector('meta[name="csrf"]').content,
        },
        body: JSON.stringify({ word, lang, meaning: [...def.meanings[0].text].slice(0, 200).join('') }),
      });
      const data = await res.json();
      result = data.ok ? 'note_added' : data.error;
    } catch (e) { }
    const done = result === 'note_added' || result === 'note_exists';
    if (done) noteResults[key] = result;
    if (key === state.lang + ':' + state.answer) setNoteButton(result, done);
  }

  function openResult() {
    if (!state || state.status === 'playing') return;
    $('resultTitle').textContent = state.status === 'won'
      ? WN.t('win_titles')[state.rows.length - 1]
      : WN.t('lose_title');
    $('resultAnswer').textContent = up(state.answer);
    const av = $('resultAvatar');
    av.dataset.avatar = dialog.dataset.avatar;
    av.dataset.mood = state.status === 'won' ? 'happy' : 'sad';
    av.classList.toggle('bounce', state.status === 'won');
    WN.nerdy($('resultNerdy'), state.status === 'won' ? 'cheer' : 'sad');
    WN.renderAvatars(dialog);
    $('shareText').textContent = shareText() + (state.mode === 'daily' ? '\n\n' + WN.t('daily_done') : '');
    $('newGameBtn').hidden = state.mode !== 'unlimited';
    $('nextRoundBtn').hidden = !(state.mode === 'challenge' && state.next);
    const series = $('seriesLink');
    series.hidden = state.mode !== 'challenge';
    if (state.mode === 'challenge') series.href = 'challenge.php?id=' + encodeURIComponent(state.challenge);
    const comments = $('commentsLink');
    comments.hidden = state.mode !== 'daily';
    comments.href = 'sohbet.php?room=daily&lang=' + encodeURIComponent(state.lang);
    if (!dialog.open) dialog.showModal();
    const noted = noteResults[state.lang + ':' + state.answer];
    setNoteButton(noted || 'note_add_btn', !!noted);
    loadDefinition();
  }

  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    const btn = $('shareBtn'), label = btn.querySelector('.bl'), icon = btn.querySelector('.bi');
    label.textContent = WN.t('copied');
    icon.textContent = '✅';
    btn.classList.add('done');
    clearTimeout(copy.timer);
    copy.timer = setTimeout(() => { label.textContent = WN.t('share'); icon.textContent = '📋'; btn.classList.remove('done'); }, 1800);
  }

  $('shareBtn').addEventListener('click', () => copy(shareText()));
  $('cardBtn').addEventListener('click', e => { e.target.blur(); shareCard(); });
  $('showResultBtn').addEventListener('click', e => { e.target.blur(); openResult(); });
  if (noteBtn) noteBtn.addEventListener('click', addToNotebook);
  for (const id of ['newGameBtn', 'nextRoundBtn']) {
    $(id).addEventListener('click', () => { dialog.close(); start(true); });
  }
  $('closeDialogBtn').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    if (state && state.status === 'lost' && !revealed) {
      revealed = true;
      renderSub(true);
    }
  });

  document.addEventListener('wn:langchange', () => {
    if (!state) return;
    render();
    if (dialog.open) openResult();
  });

  if (challengeId) {
    const rivals = $('rivals');
    let lastLive = null;
    let finishShown = false;
    rivals.hidden = false;
    // On narrow screens the rivals sit below the keyboard, so your own board and keys stay together.
    const narrow = window.matchMedia('(max-width: 1099px)');
    const area = rivals.parentElement;
    const placeRivals = () => {
      if (narrow.matches) keyboard.after(rivals);
      else area.appendChild(rivals);
      rivals.classList.toggle('below', narrow.matches);
    };
    placeRivals();
    narrow.addEventListener('change', placeRivals);
    WN.pollChallenge(challengeId, () => (state && state.round ? state.round - 1 : null), data => {
      lastLive = data;
      WN.renderChallengeBoards(rivals, data, { skipMe: true });
      const leftOver = data.finished && (data.boards || []).some(b => b.status === 'forfeit');
      if (leftOver && state && state.status === 'playing') busy = true; // series is over: freeze the round
      if (data.finished && !finishShown && state && (state.status !== 'playing' || leftOver)) {
        finishShown = true;
        showToast(data.winner ? WN.t('series_winner', { u: '@' + data.winner }) : WN.t('st_draw'), 4000);
        $('nextRoundBtn').hidden = true;
      }
      if (data.finished && $('forfeitForm')) $('forfeitForm').hidden = true;
    }, 1000);
    document.addEventListener('wn:langchange', () => { if (lastLive) WN.renderChallengeBoards(rivals, lastLive, { skipMe: true }); });
  }

  start();
})();
