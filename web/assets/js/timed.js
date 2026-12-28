// Zamanlı mod: 1 ya da 2 dakikada art arda kelime bulma.
(function () {
  const $ = id => document.getElementById(id);
  const intro = $('timedIntro'), game = $('timedGame'), dialog = $('timedDialog');
  const clock = $('timedClock'), timeEl = $('timedTime'), scoreEl = $('timedScore'), streakEl = $('timedStreak'), infoEl = $('timedInfo');

  const stored = WN.store.get('wn_timed_settings', {});
  const settings = { lang: stored.lang === 'en' ? 'en' : 'tr', minutes: stored.minutes === 2 ? 2 : 1 };

  let state = null;
  let busy = false;
  let endsAt = 0, total = 60000, tick = null, warned = 0;
  let last = null; // the word before this one

  const play = WN.playground({
    board: $('board'), keyboard: $('keyboard'), step: 70, flip: 300,
    ready: () => !!state && state.status === 'playing' && !busy && !game.hidden,
    onSubmit: submit,
  });
  const up = play.up;
  const running = () => !!state && state.status === 'playing' && !game.hidden;
  // Leaving does not stop the clock, so it is always asked first.
  WN.leaveCheck = () => (running() ? () => WN.confirm({ title: WN.t('timed_leave_title'), text: WN.t('timed_leave_text'), ok: WN.t('leave_ok'), cancel: WN.t('leave_stay'), danger: true }) : null);

  $(WN.isMember() ? 'timedGuest' : 'timedBests').remove();
  function showBests(best) {
    if (!WN.isMember() || !best) return;
    for (const m of [1, 2]) if (best[m] !== undefined) $('timedBest' + m).textContent = best[m] ?? '–';
  }

  for (const [id, field, parse] of [['timedLang', 'lang', v => v], ['timedMinutes', 'minutes', Number]]) {
    const seg = $(id);
    const sync = () => seg.querySelectorAll('button').forEach(b => {
      const on = parse(b.dataset.value) === settings[field];
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', String(on));
    });
    seg.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      settings[field] = parse(b.dataset.value);
      WN.store.set('wn_timed_settings', settings);
      sync();
    });
    sync();
  }

  function startClock() {
    clearInterval(tick);
    const draw = () => {
      const left = Math.max(0, endsAt - Date.now()), s = Math.ceil(left / 1000);
      const text = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
      if (timeEl.textContent !== text) timeEl.textContent = text;
      clock.style.setProperty('--left', Math.min(1, left / total).toFixed(3));
      clock.classList.toggle('low', left <= 10000);
      if (s <= 5 && s > 0 && s !== warned) { warned = s; WN.sound('tick'); }
      if (left <= 0) {
        clearInterval(tick);
        finish();
      }
    };
    draw();
    tick = setInterval(draw, 100);
  }

  // One clue row and one guess row: a wrong guess leaves the row, its colours stay on the keyboard.
  const clues = s => s.clues.map(r => Object.assign({ clue: true }, r));
  const view = s => ({ lang: s.lang, rows: s.clues.length + 1, cols: s.length, playing: true, done: clues(s) });
  const colour = () => play.colour(clues(state).concat(state.rows));

  function renderStatus() {
    scoreEl.textContent = state.score;
    streakEl.textContent = state.streak > 0 ? WN.t('timed_streak', { n: state.streak, p: state.next }) : WN.t('timed_next_worth', { p: state.next });
    streakEl.classList.toggle('hot', state.streak >= 2);
    const nodes = [];
    if (state.rows.length) {
      const row = state.rows[state.rows.length - 1], s = document.createElement('span'), mini = document.createElement('span');
      s.className = 'tries last';
      s.textContent = WN.t('timed_last_try');
      mini.className = 'timed-mini';
      mini.setAttribute('aria-hidden', 'true');
      mini.append(...[...row.word].map((ch, i) => {
        const t = document.createElement('i');
        t.className = row.marks[i];
        t.textContent = up(ch);
        return t;
      }));
      nodes.push(mini, s);
    } else if (last) {
      const s = document.createElement('span'), b = document.createElement('b');
      b.textContent = up(last.answer);
      s.append(WN.t('timed_prev') + ': ', b, last.won ? ' · +' + last.points : '');
      s.className = last.won ? 'won' : 'lost';
      nodes.push(s);
    }
    infoEl.replaceChildren(...nodes);
  }

  function bump(el, cls) {
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
  }

  function render() {
    play.render(view(state));
    colour();
    renderStatus();
  }

  /** Shows the answer of the server. The clock follows the server, also when a bonus arrives in the last second. */
  async function apply(next) {
    const before = state;
    state = next;
    endsAt = Date.now() + state.remaining;
    if (state.status === 'finished') {
      clearInterval(tick);
      showResult();
      return;
    }
    startClock();
    const done = state.completed;
    if (!before) { render(); return; }
    busy = true;
    const row = done ? done.rows[done.rows.length - 1] : state.rows[state.rows.length - 1];
    if (row) await play.reveal(state.clues.length, row);
    if (done) {
      last = done;
      renderStatus();
      if (done.won) {
        bump(scoreEl, 'bump');
        play.wave(state.clues.length);
        WN.sound('win');
        WN.toast('+' + done.points + ' ' + WN.t('timed_points_label') + (done.rows.length === 1 ? ' · ' + WN.t('timed_first') : ''), 900);
        if (done.bonus) {
          $('timedPlus').textContent = '+' + done.bonus;
          bump($('timedPlus'), 'show');
        }
      } else {
        WN.sound('lose');
        WN.toast(WN.t('timed_missed', { w: up(done.answer) }), 1500);
      }
      await WN.pause(done.won ? 480 : 750);
    } else {
      WN.sound('no');
      await WN.pause(520); // the colours are read before the row empties for the second try
    }
    busy = false;
    if (state === next && state.status === 'playing') render();
  }

  async function countdown() {
    const box = $('countdown'), text = $('countdownText');
    box.hidden = false;
    for (const step of ['3', '2', '1', WN.t('timed_go')]) {
      const go = step.length > 1;
      text.textContent = step;
      text.classList.toggle('go', go);
      bump(text, 'tick');
      WN.sound(go ? 'correct' : 'tick');
      await WN.pause(go ? 500 : 800);
    }
    box.hidden = true;
  }

  async function begin() {
    if (busy) return;
    busy = true;
    if (dialog.open) { close(); state = null; dialog.close(); }
    play.phone.open(); // phones open their keyboard only during the tap, so before the countdown
    const error = await WN.enter(); // a visitor gets the guest account here: the clock runs on the server
    if (error) {
      busy = false;
      play.phone.close();
      if (error === 'changed') WN.reload();
      else WN.toast(WN.t(error), 2600);
      return;
    }
    intro.hidden = true;
    game.hidden = true;
    await countdown();
    let data = null;
    try {
      data = await WN.rpc('timed_start', { lang: settings.lang, minutes: settings.minutes });
    } catch (e) { }
    busy = false;
    if (!data || !data.ok) {
      play.phone.close();
      intro.hidden = false;
      WN.toast(WN.t((data && data.error) || 'err_network'));
      return;
    }
    open(data.state);
  }

  function open(next) {
    state = last = null;
    warned = 0;
    total = next.minutes * 60000;
    intro.hidden = true;
    game.hidden = false;
    document.body.classList.add('playing');
    apply(next);
  }

  function close() {
    play.phone.close();
    game.hidden = true;
    intro.hidden = false;
    document.body.classList.remove('playing');
  }

  // Guesses and the finish run one after the other, never at the same time.
  let sending = null;
  async function submit(word) {
    if (state.rows.some(r => r.word === word)) { play.refuse('err_repeat_word'); return; }
    busy = true;
    let data = null;
    try {
      sending = WN.rpc('timed_guess', { word });
      data = await sending;
    } catch (e) {
      WN.toast(WN.t('err_network'));
    }
    sending = null;
    busy = false;
    if (!data) return;
    if (data.ok) return apply(data.state);
    if (data.error === 'err_no_game') { lostRun(data.error); return; }
    play.refuse(data.error, data.params);
  }

  async function finish() {
    if (sending) await sending.catch(() => { });
    if (!running() || Date.now() < endsAt) return;
    try {
      const data = await WN.rpc('timed_finish');
      if (!data) return;
      if (data.ok) apply(data.state);
      else if (data.error === 'err_timed_running') setTimeout(finish, 600);
      else lostRun(data.error);
    } catch (e) {
      setTimeout(finish, 1500);
    }
  }

  /** The run is gone on the server, for example it was finished in another tab. */
  function lostRun(error) {
    clearInterval(tick);
    state = null;
    close();
    WN.toast(WN.t(error), 3500);
  }

  function showResult() {
    const record = state.best !== null && state.best !== undefined && state.score > 0 && state.score >= state.best;
    $('timedFinal').textContent = state.score;
    $('timedSummary').textContent = WN.t(state.words ? 'timed_summary' : 'timed_none', { s: state.solved, w: state.words, b: state.bonus || 0 });
    $('timedBestLine').hidden = state.best === null || state.best === undefined;
    $('timedBest').textContent = state.best;
    showBests({ [state.minutes]: state.best ?? undefined });
    $('timedRecord').hidden = !record;
    $('timedBoardLink').href = 'leaderboard.html?tab=timed&minutes=' + state.minutes;
    const items = (state.done || []).map(d => [d.won, up(d.answer), d.won ? '+' + d.points : '']);
    if (state.unfinished) items.push([false, up(state.unfinished), '']);
    $('timedWords').replaceChildren(...items.map(([won, word, points]) => {
      const li = document.createElement('li'), b = document.createElement('b');
      li.className = won ? 'won' : 'lost';
      b.textContent = word;
      li.append(b, points);
      return li;
    }));
    WN.nerdy($('timedNerdy'), state.score > 0 ? 'cheer' : 'sad');
    WN.sound(state.score > 0 ? 'win' : 'lose');
    play.phone.close();
    if (!dialog.open) dialog.showModal();
    if (record) WN.confetti(clock);
  }

  $('timedStart').addEventListener('click', begin);
  $('timedAgain').addEventListener('click', begin);
  $('timedClose').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => { if (state && state.status === 'finished') close(); });
  document.addEventListener('wn:langchange', () => { if (running() && !busy) { colour(); renderStatus(); } });

  if (WN.me) WN.rpc('timed_state').then(data => {
    if (!data || !data.ok) return;
    showBests(data.best);
    if (data.state && data.state.status === 'playing' && !busy && !state) open(data.state);
  }).catch(() => { });
})();
