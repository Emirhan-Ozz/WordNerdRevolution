(function () {
  const ALPHABET = {
    tr: 'abcçdefgğhıijklmnoöprsştuüvyz',
    en: 'abcdefghijklmnopqrstuvwxyz',
  };
  const KEYBOARD = {
    tr: ['qwertyuıopğü', 'asdfghjklşi', 'zxcvbnmöç'],
    en: ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'],
  };
  const $ = id => document.getElementById(id);
  const intro = $('timedIntro'), game = $('timedGame'), board = $('board'), keyboard = $('keyboard');
  const clock = $('timedClock'), timeEl = $('timedTime'), scoreEl = $('timedScore'), streakEl = $('timedStreak');
  const lastEl = $('timedLast'), toast = $('toast');
  const dialog = $('timedDialog');

  const stored = WN.store.get('wn_timed_settings', {});
  const settings = { lang: stored.lang === 'en' ? 'en' : 'tr', minutes: stored.minutes === 2 ? 2 : 1 };

  let state = null;
  let current = '';
  let busy = false;
  let endsAt = 0;
  let tick = null;
  let lastCompleted = null;

  const locale = () => (state && state.lang === 'en') || (!state && settings.lang === 'en') ? 'en-US' : 'tr-TR';
  const up = s => s.toLocaleUpperCase(locale());
  const low = s => s.toLocaleLowerCase(locale());
  const lang = () => (state ? state.lang : settings.lang);

  function showToast(text, ms = 1600) {
    toast.textContent = text;
    toast.classList.add('show');
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(() => toast.classList.remove('show'), ms);
  }

  async function api(action, data = {}) {
    const res = await fetch('api/timed.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRF': document.querySelector('meta[name="csrf"]').content },
      body: JSON.stringify(Object.assign({ action }, data)),
    });
    if (res.status === 401) { location.href = 'login.php'; return null; }
    return res.json();
  }

  function bindSeg(id, field, parse) {
    const seg = $(id);
    const sync = () => seg.querySelectorAll('button').forEach(b => b.classList.toggle('active', parse(b.dataset.value) === settings[field]));
    seg.querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
      settings[field] = parse(b.dataset.value);
      WN.store.set('wn_timed_settings', settings);
      sync();
    }));
    sync();
  }
  bindSeg('timedLang', 'lang', v => v);
  bindSeg('timedMinutes', 'minutes', v => Number(v));

  function fmt(ms) {
    const s = Math.max(0, Math.ceil(ms / 1000));
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }

  function startClock() {
    clearInterval(tick);
    const draw = () => {
      const left = endsAt - Date.now();
      timeEl.textContent = fmt(left);
      clock.classList.toggle('low', left <= 10000);
      if (left <= 0) {
        clearInterval(tick);
        finish();
      }
    };
    draw();
    tick = setInterval(draw, 200);
  }

  function renderBoard(clues, shown, final = false) {
    board.style.setProperty('--cols', state.length);
    board.innerHTML = '';
    const all = clues.map(r => Object.assign({ clue: true }, r)).concat(shown ? [shown] : []);
    const total = clues.length + 1;
    for (let r = 0; r < total; r++) {
      const row = document.createElement('div');
      row.className = 'row' + (r < clues.length ? ' clue-row' : '');
      const done = all[r];
      for (let c = 0; c < state.length; c++) {
        const tile = document.createElement('div');
        tile.className = 'tile';
        if (done) {
          tile.textContent = up([...done.word][c]);
          tile.classList.add('filled', done.marks[c]);
          if (final && r === clues.length) {
            tile.classList.add('reveal');
            tile.style.animationDelay = (c * 90) + 'ms';
          }
        }
        row.appendChild(tile);
      }
      board.appendChild(row);
    }
  }

  // Wrong tries for the current word, as small rows next to the board.
  function renderMisses() {
    const box = $('timedMisses');
    const list = $('timedMissList');
    if (!box || !list) return;
    list.innerHTML = '';
    state.rows.forEach(r => {
      const row = document.createElement('div');
      row.className = 'mini-row';
      [...r.word].forEach((ch, i) => {
        const t = document.createElement('span');
        t.className = 'mini-tile ' + r.marks[i];
        t.textContent = up(ch);
        row.appendChild(t);
      });
      list.appendChild(row);
    });
    box.hidden = state.rows.length === 0;
  }

  function renderCurrentRow() {
    const row = board.children[state.clues.length];
    if (!row) return;
    const letters = [...current];
    [...row.children].forEach((tile, i) => {
      tile.textContent = letters[i] ? up(letters[i]) : '';
      tile.classList.toggle('filled', !!letters[i]);
    });
  }

  function renderKeyboard() {
    const rank = { absent: 1, present: 2, correct: 3 };
    const best = {};
    state.clues.concat(state.rows).forEach(r => [...r.word].forEach((ch, i) => {
      const m = r.marks[i];
      if (!best[ch] || rank[m] > rank[best[ch]]) best[ch] = m;
    }));
    keyboard.innerHTML = '';
    KEYBOARD[lang()].forEach((line, i, all) => {
      const row = document.createElement('div');
      row.className = 'kb-row';
      if (i === all.length - 1) row.appendChild(keyButton('enter', WN.t('enter'), 'wide'));
      [...line].forEach(ch => row.appendChild(keyButton(ch, up(ch), best[ch] || '')));
      if (i === all.length - 1) row.appendChild(keyButton('back', '⌫', 'wide'));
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

  function renderLast() {
    if (!lastCompleted) { lastEl.hidden = true; return; }
    lastEl.hidden = false;
    lastEl.textContent = '';
    const word = document.createElement('b');
    word.textContent = up(lastCompleted.answer);
    lastEl.append(WN.t('timed_prev') + ': ', word, lastCompleted.won ? ' ✅ +' + lastCompleted.points : ' ❌');
  }

  function renderStatus() {
    scoreEl.textContent = state.score;
    streakEl.textContent = state.streak > 0
      ? WN.t('timed_streak', { n: state.streak, p: state.next })
      : WN.t('timed_next_worth', { p: state.next });
    streakEl.classList.toggle('hot', state.streak >= 2);
  }

  function render() {
    renderBoard(state.clues, null);
    const tries = $('timedTries');
    if (tries) {
      const left = (state.tries || 3) - state.rows.length;
      tries.hidden = state.rows.length === 0;
      tries.textContent = left <= 1 ? WN.t('timed_last_try') : WN.t('timed_tries_left', { n: left });
    }
    renderCurrentRow();
    renderMisses();
    renderKeyboard();
    renderLast();
    renderStatus();
  }

  function flashBonus(sec) {
    const plus = $('timedPlus');
    plus.textContent = '+' + sec;
    plus.classList.remove('show');
    void plus.offsetWidth;
    plus.classList.add('show');
  }

  function apply(next, animate) {
    state = next;
    endsAt = Date.now() + state.remaining;
    if (state.status === 'finished') {
      clearInterval(tick);
      showResult();
      return;
    }
    if (state.completed) {
      const done = state.completed;
      lastCompleted = done;
      renderBoard(done.clues, done.rows[done.rows.length - 1], animate);
      renderKeyboard();
      renderStatus();
      busy = true;
      setTimeout(() => { busy = false; render(); }, animate ? 850 : 0);
      if (done.won) {
        showToast('✓ ' + up(done.answer) + ' · +' + done.points + ' ' + WN.t('timed_points_label'), 1100);
        if (done.bonus) flashBonus(done.bonus);
      } else {
        showToast(WN.t('timed_missed', { w: up(done.answer) }), 1500);
      }
      return;
    }
    if (animate && state.rows.length) {
      renderBoard(state.clues, state.rows[state.rows.length - 1], true);
      renderKeyboard();
      renderStatus();
      busy = true;
      setTimeout(() => { busy = false; render(); }, 950);
      return;
    }
    render();
  }

  const wait = ms => new Promise(r => setTimeout(r, ms));

  async function countdown() {
    const box = $('countdown'), text = $('countdownText');
    box.hidden = false;
    for (const step of ['3', '2', '1', WN.t('timed_go')]) {
      text.textContent = step;
      text.classList.toggle('go', step.length > 1);
      text.classList.remove('tick');
      void text.offsetWidth;
      text.classList.add('tick');
      await wait(step.length > 1 ? 700 : 1000);
    }
    box.hidden = true;
  }

  async function begin() {
    if (busy) return;
    busy = true;
    if (dialog.open) dialog.close();
    intro.hidden = true;
    await countdown();
    try {
      const data = await api('start', { lang: settings.lang, minutes: settings.minutes });
      if (!data || !data.ok) { intro.hidden = false; showToast(WN.t((data && data.error) || 'err_network')); return; }
      lastCompleted = null;
      current = '';
      intro.hidden = true;
      game.hidden = false;
      if (dialog.open) dialog.close();
      apply(data.state, false);
      startClock();
    } catch (e) {
      intro.hidden = false;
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
    let data = null;
    try {
      data = await api('guess', { word: current });
    } catch (e) {
      showToast(WN.t('err_network'));
    }
    busy = false;
    if (!data) return;
    if (!data.ok) {
      shake();
      showToast(WN.t(data.error, data.params));
      return;
    }
    current = '';
    apply(data.state, true);
  }

  async function finish() {
    if (!state || state.status === 'finished') return;
    try {
      const data = await api('finish');
      if (data && data.ok) apply(data.state, false);
      else if (data && data.error === 'err_timed_running') setTimeout(finish, 800);
    } catch (e) {
      setTimeout(finish, 1500);
    }
  }

  function shake() {
    const row = board.children[state ? state.clues.length : 0];
    if (!row) return;
    row.classList.remove('shake');
    void row.offsetWidth;
    row.classList.add('shake');
  }

  function press(key) {
    if (!state || state.status !== 'playing' || busy) return;
    if (key === 'enter') return submit();
    if (key === 'back') current = [...current].slice(0, -1).join('');
    else if ([...current].length < state.length && ALPHABET[lang()].includes(key)) {
      if (WN.absentLetters(state.clues.concat(state.rows)).has(key)) {
        shake();
        showToast(WN.t('err_absent_letter', { l: up(key) }));
        return;
      }
      current += key;
    }
    renderCurrentRow();
  }

  document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || dialog.open || game.hidden) return;
    const tag = document.activeElement.tagName;
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes(tag)) return;
    if (e.key === 'Enter') { e.preventDefault(); press('enter'); }
    else if (e.key === 'Backspace') { e.preventDefault(); press('back'); }
    else if ([...e.key].length === 1) press(low(e.key));
  });

  function showResult() {
    $('timedFinal').textContent = state.score;
    $('timedSummary').textContent = WN.t('timed_summary', { s: state.solved, w: state.words, b: state.bonus || 0 });
    const bestLine = $('timedBestLine');
    bestLine.hidden = state.best === null || state.best === undefined;
    if (!bestLine.hidden) $('timedBest').textContent = state.best;
    $('timedBoardLink').href = 'leaderboard.php?tab=timed&minutes=' + state.minutes;
    const list = $('timedWords');
    list.innerHTML = '';
    (state.done || []).forEach(d => {
      const li = document.createElement('li');
      li.className = d.won ? 'won' : 'lost';
      li.textContent = (d.won ? '✅ ' : '❌ ') + up(d.answer) + (d.won ? ' · +' + d.points : '');
      list.appendChild(li);
    });
    if (state.unfinished) {
      const li = document.createElement('li');
      li.className = 'lost';
      li.textContent = '⏱️ ' + up(state.unfinished);
      list.appendChild(li);
    }
    if (!dialog.open) dialog.showModal();
  }

  $('timedStart').addEventListener('click', begin);
  $('timedAgain').addEventListener('click', begin);
  $('timedClose').addEventListener('click', () => {
    dialog.close();
    game.hidden = true;
    intro.hidden = false;
  });

  document.addEventListener('wn:langchange', () => { if (state && state.status === 'playing') render(); });

  api('state').then(data => {
    if (!data || !data.ok || !data.state || data.state.status !== 'playing') return;
    intro.hidden = true;
    game.hidden = false;
    apply(data.state, false);
    startClock();
  }).catch(() => {});
})();
