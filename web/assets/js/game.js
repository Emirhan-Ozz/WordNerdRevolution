// Oyun sayfası: günlük, sınırsız ve düello turları.
(function () {
  const challengeId = new URLSearchParams(location.search).get('challenge');
  if (challengeId && !WN.requireLogin()) return; // düello turu davetli oyuncunundur; öteki oyunlar girmeden açılır
  const $ = id => document.getElementById(id);
  const board = $('board'), keyboard = $('keyboard'), sub = $('gameSub');
  const dialog = $('resultDialog');
  const guest = !WN.isMember();
  $(guest ? 'noteBtn' : 'registerBtn').remove();

  const stored = WN.store.get('wn_game_settings', {});
  const settings = { lang: stored.lang === 'en' ? 'en' : 'tr', mode: stored.mode === 'unlimited' ? 'unlimited' : 'daily', hard: !!stored.hard };

  const seriesUrl = 'challenge.html?id=' + encodeURIComponent(challengeId || '');
  let watch = null; // live boards of the rivals
  if (challengeId) document.body.classList.add('challenge-mode');

  let state = null;
  let revealed = false; // the answer of a lost game is shown on the page once the result was closed
  let busy = false;
  let unsure = false; // a guess got no answer, the server may have counted it
  let frozen = false; // the series ended while this round was open
  let closing = 0;

  const play = WN.playground({
    board, keyboard,
    ready: () => !!state && state.status === 'playing' && !busy && !frozen,
    onSubmit: submit,
    onChange: count => { reportTyping(count); mood(); },
  });
  const up = play.up;
  /* ---------- Settings above the board ---------- */

  function change(field, value) {
    if (busy || settings[field] === value) return;
    const before = Object.assign({}, settings);
    settings[field] = value;
    start(false, before);
  }
  for (const [id, field] of [['langSeg', 'lang'], ['modeSeg', 'mode']]) {
    $(id).addEventListener('click', e => {
      const b = e.target.closest('button');
      if (b) change(field, b.dataset.value);
    });
  }
  function syncControls() {
    for (const [id, field] of [['langSeg', 'lang'], ['modeSeg', 'mode']]) {
      $(id).querySelectorAll('button').forEach(b => {
        const on = b.dataset.value === settings[field];
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', String(on));
      });
    }
    $('hardToggle').checked = settings.hard;
    const locked = !!state && state.rows.length > 0;
    $('hardWrap').classList.toggle('locked', locked);
    $('hardToggle').setAttribute('aria-disabled', String(locked));
  }

  const hardAckKey = () => 'wn_hard_ack_' + settings.lang + '_' + new Date().toLocaleDateString('sv');
  function checkHardCap() {
    if (state.mode !== 'unlimited' || !state.hard || !state.hard_capped || state.status !== 'playing' || state.rows.length) return;
    if (!WN.store.get(hardAckKey(), false) && !$('hardDialog').open) $('hardDialog').showModal();
  }
  $('hardKeep').addEventListener('click', () => {
    WN.store.set(hardAckKey(), true);
    $('hardDialog').close();
  });
  $('hardOff').addEventListener('click', () => {
    $('hardDialog').close();
    change('hard', false);
  });
  $('hardToggle').addEventListener('change', e => {
    if (state && state.rows.length > 0) {
      e.target.checked = state.hard;
      const wrap = $('hardWrap');
      wrap.classList.remove('nope');
      void wrap.offsetWidth;
      wrap.classList.add('nope');
      WN.toast(WN.t(state.status === 'playing' ? 'hard_locked' : 'hard_next'), 2500);
      return;
    }
    change('hard', e.target.checked);
    WN.toast(WN.t(e.target.checked ? 'hard_on' : 'hard_off'), 1600);
  });

  /* ---------- Nerdy: one on each side of the open row, the left one talks ---------- */

  const nerdys = [$('gameNerdy'), $('gameNerdyR')];
  const bubble = document.createElement('span');
  bubble.className = 'say';
  nerdys[0].append(bubble);
  let sayTimer = null;
  function say(key, ms = 3200) {
    clearTimeout(sayTimer);
    bubble.textContent = WN.pick(key);
    bubble.classList.add('show');
    sayTimer = setTimeout(() => bubble.classList.remove('show'), ms);
  }
  function mood(hop) {
    if (!state) return;
    const m = state.status === 'won' ? (state.rows.length <= 3 ? 'dance' : 'cheer') : state.status === 'lost' ? 'sad' : play.count ? 'think' : 'idle';
    nerdys.forEach(el => {
      if (hop) WN.nerdy(el, 'hop', m);
      else if (el.dataset.anim !== 'hop') WN.nerdy(el, m);
    });
  }
  function placeNerdys() {
    if (!state || !board.children.length) return;
    const r = Math.min(board.children.length - 1, Math.max(0, state.status === 'playing' ? state.rows.length : state.rows.length - 1));
    const row = play.row(r);
    nerdys.forEach(el => el.style.setProperty('--y', Math.round(row.offsetTop + row.offsetHeight - el.offsetHeight + 4) + 'px'));
  }
  new ResizeObserver(placeNerdys).observe(board);

  /* ---------- Playing ---------- */

  /** Before the first guess of a visitor nothing exists on the server: the board is empty and the game opens with that guess. */
  const blank = () => ({
    id: null, lang: settings.lang, mode: settings.mode, hard: settings.hard, length: 5, max: 6, rows: [], status: 'playing', previous: null,
    date: new Date(Date.now() + 3 * 3600 * 1000).toISOString().slice(0, 10), // the day of the daily word follows Turkey
  });

  /** Opens the guest account and the game for the first guess. Returns a text key when it could not. */
  async function openGame() {
    const error = await WN.enter();
    if (error === 'changed') WN.reload(); // signed in in another tab meanwhile: that account has its own game
    if (error) return error;
    const data = await WN.rpc('start_game', { lang: state.lang, mode: state.mode, hard: state.hard, new_game: false });
    if (!data) return 'changed';
    if (!data.ok) return data.error;
    state = data.state;
    renderSub();
    return null;
  }

  /** `sync` reads the open game again after a lost answer: the typed letters stay. */
  async function start(isNew = false, before = null, sync = false) {
    busy = true;
    $('retryBtn').disabled = true;
    syncControls();
    let data = null, error = 'err_network';
    if (!WN.me && await WN.ready) return; // the page reloads with the user it found
    try {
      data = !WN.me ? { ok: true, state: blank() } : challengeId ? await WN.rpc('challenge_start', { challenge_id: challengeId })
        : await WN.rpc('start_game', { lang: settings.lang, mode: settings.mode, hard: settings.hard, new_game: isNew });
      if (!data) return;
      if (['err_challenge_join', 'err_challenge_wait', 'err_challenge_not_found'].includes(data.error)) { WN.go(seriesUrl, true); return; }
      if (!data.ok) error = data.error;
    } catch (e) { }
    busy = false;
    $('retryBtn').disabled = false;
    if (!data || !data.ok) {
      // keep showing the game that is still on the board
      if (before) Object.assign(settings, before);
      syncControls();
      WN.toast(WN.t(error), 2600);
      if (!state) startFailed(error);
      return;
    }
    const first = !state, old = state;
    state = data.state;
    unsure = false;
    frozen = false;
    $('retryBtn').hidden = true;
    revealed = state.status === 'lost';
    settings.hard = state.hard;
    if (challengeId) { settings.lang = state.lang; watch.refresh(); }
    else WN.store.set('wn_game_settings', settings);
    if (sync && old.id === state.id && old.round === state.round) {
      const over = old.status === 'playing' && state.status !== 'playing';
      if (over) revealed = false;
      render(true);
      if (over) finished(state.rows.length - 1);
      return;
    }
    if (first) render();
    else WN.smoothly(() => render());
    checkHardCap();
    if (state.status === 'playing' && !state.rows.length) say('say_start');
  }

  /** No game yet: say why next to a button that tries again. */
  function startFailed(error) {
    const s = document.createElement('span');
    s.dataset.i18n = error;
    s.textContent = WN.t(error);
    sub.replaceChildren(s);
    $('retryBtn').hidden = false;
  }
  $('retryBtn').addEventListener('click', () => { if (!busy) start(); });
  window.addEventListener('online', () => {
    if (busy || frozen) return;
    if (!state) start();
    else if (unsure) start(false, null, true);
  });

  async function submit(word) {
    if (state.rows.some(r => r.word === word)) { play.refuse('err_repeat_word'); return; }
    busy = true;
    const row = play.row(play.open);
    row.classList.add('sending');
    let data = null;
    try {
      const error = state.id || challengeId ? null : await openGame();
      if (error) {
        row.classList.remove('sending');
        busy = false;
        if (error !== 'changed') WN.toast(WN.t(error), 2600);
        return;
      }
      data = challengeId ? await WN.rpc('challenge_guess', { challenge_id: challengeId, round: state.round, word })
        : await WN.rpc('submit_guess', { game_id: state.id, word });
    } catch (e) {
      unsure = !!state.id;
      WN.toast(WN.t('err_network'));
    }
    row.classList.remove('sending');
    busy = false;
    if (!data) return;
    if (!data.ok) {
      // the server already has this word or the end of this game, so an answer was lost on the way
      if (data.error === 'err_repeat_word' || (data.error === 'err_finished' && !challengeId)) { start(false, null, true); return; }
      play.refuse(data.error, data.params);
      if (unsure || ['err_new_day', 'err_no_game', 'err_finished'].includes(data.error)) start(false, null, true);
      return;
    }
    state = data.state;
    unsure = false;
    busy = true;
    const mine = state, at = state.rows.length - 1, last = state.rows[at];
    if (at > play.open) play.render({ ...view(), done: state.rows.slice(0, at), playing: false }); // a row whose answer was lost
    syncControls();
    await play.reveal(at, last);
    if (state !== mine) return;
    busy = false;
    play.colour(state.rows);
    if (state.status === 'playing') {
      play.render(view());
      placeNerdys();
      const green = last.marks.filter(m => m === 'correct').length, yellow = last.marks.filter(m => m === 'present').length;
      mood(green > 0);
      if (state.rows.length === state.max - 1) nerdys.forEach(el => WN.nerdyReact(el, 'panic', 2600));
      say(state.rows.length === state.max - 1 ? 'say_last' : green + yellow >= 4 ? 'say_close' : green + yellow ? 'say_some' : 'say_none');
      return;
    }
    finished(at);
  }

  async function finished(at) {
    const won = state.status === 'won', mine = state;
    countGuestGame();
    mood();
    placeNerdys();
    say(won ? 'say_win' : 'say_lose', 6000);
    WN.sound(won ? 'win' : 'lose');
    $('showResultBtn').hidden = false;
    if (won) {
      play.wave(at);
      WN.confetti(play.row(at), up(state.answer));
    }
    await WN.pause(won ? 1500 : 900);
    play.phone.close(); // before the dialog opens, or closing it would bring the keyboard back
    if (state === mine) openResult();
  }

  const view = () => ({ lang: state.lang, rows: state.max, cols: state.length, done: state.rows, playing: state.status === 'playing' });

  function render(keep = false) {
    play.render({ ...view(), keep });
    renderSub();
    syncControls();
    $('showResultBtn').hidden = state.status === 'playing';
    mood();
    placeNerdys();
  }

  function renderSub() {
    const parts = [];
    if (state.mode === 'challenge') {
      parts.push(WN.t('sub_challenge', { u: '@' + state.creator }) + ' · ' + roundLabel(), (state.lang === 'tr' ? 'Türkçe' : 'English') + (state.hard ? ' · ' + WN.t('hard_mode') : ''));
    } else if (state.mode === 'daily') {
      parts.push(WN.t('sub_daily') + ' · ' + state.date.split('-').reverse().join('.'));
    }
    const nodes = parts.map(p => { const s = document.createElement('span'); s.textContent = p; return s; });
    if (state.status === 'lost' && revealed) {
      const s = document.createElement('span'), b = document.createElement('b');
      b.className = 'sub-answer';
      b.textContent = up(state.answer);
      s.append(WN.t('the_word_was') + ' ', b);
      nodes.push(s);
    } else if (state.previous && state.mode !== 'challenge') {
      const s = document.createElement('span'), b = document.createElement('b');
      b.textContent = up(state.previous);
      s.append(WN.t(state.mode === 'daily' ? 'prev_daily' : 'prev_unlimited') + ': ', b);
      nodes.push(s);
    }
    sub.replaceChildren(...nodes);
  }

  const roundLabel = () => WN.t('round_of', { r: state.round, n: state.rounds === null ? '∞' : state.rounds });

  // Rivals see how many letters are typed; challenge.js limits how often it is sent.
  function reportTyping(n) {
    if (watch && state && state.status === 'playing' && state.round) watch.typing(state.round - 1, state.rows.length, n);
  }

  /* ---------- Sharing ---------- */

  function shareText() {
    const cb = document.documentElement.dataset.colorblind === 'on';
    const emoji = { correct: cb ? '🟧' : '🟩', present: cb ? '🟦' : '🟨', absent: '⬜' };
    const kind = { daily: `${WN.t('share_daily')} ${state.date}`, unlimited: WN.t('share_unlimited'), challenge: state.mode === 'challenge' ? `${WN.t('share_challenge')} · ${roundLabel()}` : '' };
    const score = (state.status === 'won' ? state.rows.length : 'X') + '/' + state.max + (state.hard ? '*' : '');
    return `WordNerd ${state.lang.toUpperCase()} · ${kind[state.mode]} · ${score}\n\n`
      + state.rows.map(r => r.marks.map(m => emoji[m]).join('')).join('\n')
      + `\n\n${WN.siteName}`;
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
      text: cssVar('--text', '#1a1a1b'), muted: cssVar('--muted', '#5f6468'), accent: cssVar('--accent', '#63c05f'),
      surface: cssVar('--surface', '#ffffff'), border: cssVar('--tile-border', '#d3d6da'),
      correct: cssVar('--correct', '#63c05f'), present: cssVar('--present', '#f2c14b'), absent: cssVar('--absent', '#6b7278'),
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
    g.fillText(WN.siteName, W / 2, H - 118);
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
        WN.toast(WN.t('card_copied'), 2600);
        return;
      } catch (e) { }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'wordnerd.png';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      WN.toast(WN.t('card_downloaded'));
    } finally {
      btn.disabled = false;
    }
  }

  const definitions = {};

  const esc = WN.esc;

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
    const audio = def.audio ? `<button type="button" class="btn small" id="playAudio" aria-label="${esc(WN.t('listen'))}">${WN.icon('sound', 16)}<span>${esc(WN.t('listen'))}</span></button>` : '';
    box.innerHTML = `<div class="def-head"><b>${esc(WN.t('meaning'))}</b>${def.phonetic ? `<span class="muted">${esc(def.phonetic)}</span>` : ''}${audio}</div>
      <ol>${items}</ol>
      <small class="muted">${esc(WN.t('source'))}: <a href="${esc(def.url)}" target="_blank" rel="noopener">${esc(def.source)}</a></small>`;
    if (def.audio) $('playAudio').addEventListener('click', () => new Audio(def.audio).play().catch(() => {}));
  }

  const pendingDefs = {};

  function fetchDefinition(lang, word) {
    const key = lang + ':' + word;
    if (key in definitions) return Promise.resolve(definitions[key]);
    pendingDefs[key] ??= WN.call('define', { lang, word })
      .then(data => data.definition || null)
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

  /* ---------- Notebook ---------- */

  const noteBtn = $('noteBtn');
  const noteResults = {};
  function setNoteButton(textKey, disabled) {
    if (!noteBtn) return;
    const label = noteBtn.querySelector('.bl');
    label.dataset.i18n = textKey;
    label.textContent = WN.t(textKey);
    noteBtn.disabled = disabled;
  }
  async function addToNotebook() {
    const { answer: word, lang } = state;
    const key = lang + ':' + word;
    setNoteButton('note_adding', true);
    const def = await fetchDefinition(lang, word);
    if (!def || !def.found) {
      WN.go('notebook.html?lang=' + lang + '&word=' + encodeURIComponent(word));
      return;
    }
    let result = 'err_network';
    try {
      const data = await WN.rpc('note_save', { word, lang, meaning: [...def.meanings[0].text].slice(0, 200).join(''), only_new: true });
      if (!data) return;
      result = data.ok ? 'note_added' : data.error;
    } catch (e) { }
    const done = result === 'note_added' || result === 'note_exists';
    if (done) noteResults[key] = result;
    if (key === state.lang + ':' + state.answer) setNoteButton(result, done);
  }

  /* ---------- Result ---------- */

  const GUEST_STATS = 'wn_guest_stats';
  const emptyStats = () => ({ played: 0, wins: 0, streak: 0, best: 0, dist: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 } });

  /** Guests have no account on the server, so their numbers stay in this browser. */
  function countGuestGame() {
    if (!guest || state.mode === 'challenge') return;
    const all = WN.store.get(GUEST_STATS, {}), s = Object.assign(emptyStats(), all[state.mode]);
    s.played++;
    if (state.status === 'won') { s.wins++; s.streak++; s.best = Math.max(s.best, s.streak); s.dist[state.rows.length]++; }
    else s.streak = 0;
    all[state.mode] = s;
    WN.store.set(GUEST_STATS, all);
  }

  // Personal numbers of this mode and today's players in this language, asked for when a game ends.
  const summaries = {};
  async function loadSummary() {
    if (state.mode === 'challenge') return;
    const mine = state, box = $('resultStats');
    if (!summaries[mine.id]) {
      box.classList.add('loading');
      const ask = (fn, args) => WN.rpc(fn, args).then(d => (d && d.ok ? d : null), () => null);
      const [profile, board] = await Promise.all([
        guest ? null : ask('get_profile', { username: null, tab: mine.mode, lang: mine.lang }),
        mine.mode === 'daily' ? ask('leaderboard', { board: 'daily', lang: mine.lang, period: 'today', scope: '' }) : null,
      ]);
      const wins = board ? board.rows.reduce((n, r) => n + r.wins, 0) : 0;
      summaries[mine.id] = {
        stats: profile && Object.assign(profile.stats, { dist: Object.fromEntries(profile.stats.dist.map((n, i) => [i + 1, n])) }),
        today: board && {
          players: board.rows.length, rate: Math.round(wins / Math.max(1, board.rows.length) * 100),
          avg: wins ? (board.rows.reduce((n, r) => n + (r.avg || 0) * r.wins, 0) / wins).toLocaleString(WN.uiLang(), { maximumFractionDigits: 1 }) : '-',
        },
      };
      box.classList.remove('loading');
    }
    if (state === mine) renderSummary(summaries[mine.id]);
  }

  const text = (el, t) => { el.textContent = t; return el; };
  const make = (tag, cls, t) => { const el = document.createElement(tag); if (cls) el.className = cls; if (t !== undefined) el.textContent = t; return el; };

  function renderSummary(sum) {
    const box = $('resultStats');
    const stats = guest && state.mode !== 'challenge' ? WN.store.get(GUEST_STATS, {})[state.mode] : sum && sum.stats;
    box.hidden = !stats;
    if (stats) {
      const rate = stats.played ? Math.round(stats.wins / stats.played * 100) : 0;
      box.querySelector('.stat-row').replaceChildren(...[[stats.played, 'played'], [rate + '%', 'win_rate'], [stats.streak, 'streak'], [stats.best, 'best_streak']].map(([n, k]) => {
        const d = make('div', 'stat');
        d.append(make('b', '', n), make('span', '', WN.t(k)));
        return d;
      }));
      const top = Math.max(1, ...Object.values(stats.dist));
      box.querySelector('.dist').replaceChildren(...Object.entries(stats.dist).map(([n, count]) => {
        const li = make('div', 'dist-row' + (state.status === 'won' && Number(n) === state.rows.length ? ' now' : ''));
        const bar = make('i', '', count);
        bar.style.setProperty('--w', count / top);
        li.append(make('span', '', n), bar);
        return li;
      }));
    }
    const today = $('resultToday');
    today.hidden = !(sum && sum.today && sum.today.players > 1);
    if (!today.hidden) today.textContent = WN.t('today_line', { n: sum.today.players, p: sum.today.rate, a: sum.today.avg });
  }

  /* The next daily word: a clock in the result, and a fresh board at midnight. */
  let nextAt = 0, clockTimer = null;
  function runClock() {
    clearInterval(clockTimer);
    const line = $('resultNext');
    line.hidden = state.mode !== 'daily';
    if (line.hidden) return;
    nextAt = Date.parse(state.date + 'T00:00:00+03:00') + 24 * 60 * 60 * 1000; // the day changes at midnight in Istanbul
    const tick = () => {
      const s = Math.max(0, Math.round((nextAt - Date.now()) / 1000));
      text(line.querySelector('b'), [s / 3600, s / 60 % 60, s % 60].map(v => String(Math.floor(v)).padStart(2, '0')).join(':'));
      if (s > 0) return;
      clearInterval(clockTimer);
      if (dialog.open) dialog.close();
      start().then(() => WN.toast(WN.t('new_day'), 2600));
    };
    tick();
    clockTimer = setInterval(tick, 1000);
  }

  function openResult() {
    if (!state || state.status === 'playing') return;
    const won = state.status === 'won';
    text($('resultTitle'), won ? WN.t('win_titles')[state.rows.length - 1] : WN.t('lose_title'));
    $('resultAnswer').replaceChildren(...[...up(state.answer)].map(ch => make('span', 'tile ' + (won ? 'correct' : 'absent'), ch)));
    $('resultAnswer').setAttribute('aria-label', up(state.answer));
    const av = $('resultAvatar');
    av.dataset.avatar = JSON.stringify(WN.me.avatar || {});
    av.dataset.mood = won ? 'happy' : 'sad';
    WN.nerdy($('resultNerdy'), won ? (state.rows.length <= 3 ? 'dance' : 'cheer') : 'sad');
    WN.renderAvatars(dialog);
    $('shareText').textContent = shareText();
    $('newGameBtn').hidden = state.mode !== 'unlimited';
    $('goUnlimited').hidden = state.mode !== 'daily';
    $('nextRoundBtn').hidden = !(state.mode === 'challenge' && state.next);
    const series = $('seriesLink');
    series.hidden = state.mode !== 'challenge';
    if (state.mode === 'challenge') series.href = seriesUrl;
    const comments = $('commentsLink');
    comments.hidden = state.mode !== 'daily';
    comments.href = 'sohbet.html?room=daily&lang=' + encodeURIComponent(state.lang);
    dialog.classList.toggle('narrow', state.mode === 'challenge');   // a duel has no personal numbers to show
    renderSummary(null);
    runClock();
    if (!dialog.open) { dialog.showModal(); dialog.scrollTop = 0; $('resultTitle').focus({ preventScroll: true }); }
    const noted = noteResults[state.lang + ':' + state.answer];
    setNoteButton(noted || 'note_add_btn', !!noted);
    loadDefinition();
    loadSummary();
  }

  async function copy() {
    const value = shareText();
    try {
      await navigator.clipboard.writeText(value);
    } catch (e) {
      const ta = make('textarea');
      ta.value = value;
      dialog.append(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    const btn = $('shareBtn'), label = btn.querySelector('.bl');
    label.textContent = WN.t('copied');
    btn.classList.add('done');
    clearTimeout(closing);
    closing = setTimeout(() => { label.textContent = WN.t('share'); btn.classList.remove('done'); }, 1800);
  }

  $('shareBtn').addEventListener('click', copy);
  $('cardBtn').addEventListener('click', shareCard);
  $('showResultBtn').addEventListener('click', openResult);
  if (noteBtn) noteBtn.addEventListener('click', addToNotebook);
  for (const id of ['newGameBtn', 'nextRoundBtn']) {
    $(id).addEventListener('click', () => { dialog.close(); play.phone.open(); start(true); });
  }
  $('goUnlimited').addEventListener('click', () => { dialog.close(); play.phone.open(); change('mode', 'unlimited'); });
  dialog.addEventListener('click', e => { if (e.target === dialog || e.target.closest('[data-close]')) dialog.close(); });
  dialog.addEventListener('close', () => {
    if (state && state.status === 'lost' && !revealed) {
      revealed = true;
      renderSub();
    }
  });

  /* ---------- How to play ---------- */

  const help = $('helpDialog');
  $('helpBtn').addEventListener('click', () => help.showModal());
  help.addEventListener('click', e => { if (e.target === help || e.target.closest('[data-close]')) help.close(); });
  help.addEventListener('close', () => WN.store.set('wn_help_seen', true));
  if (!WN.store.get('wn_help_seen', false) && !challengeId && !WN.signingIn) help.showModal();

  document.addEventListener('wn:langchange', () => {
    if (!state || busy) return;
    play.colour(state.rows);
    renderSub();
    if (dialog.open) openResult();
  });

  /* ---------- Live challenge ---------- */

  if (challengeId) {
    const rivals = $('rivals');
    let lastLive = null, endShown = false;
    rivals.hidden = false;
    // On narrow screens the rivals shrink to a slim column, so both boards stay in sight above the keys.
    const narrow = window.matchMedia('(max-width: 1099px)');
    const slimRivals = () => rivals.classList.toggle('slim', narrow.matches);
    slimRivals();
    narrow.addEventListener('change', slimRivals);

    const seriesOver = async data => {
      const yes = await WN.confirm({
        title: data.winner ? WN.t('series_winner', { u: '@' + data.winner }) : WN.t('st_draw'), text: WN.t('series_over_text'),
        ok: WN.t('back_to_series'), cancel: WN.t('close'),
      });
      if (yes) WN.go(seriesUrl);
    };
    watch = WN.watchChallenge(challengeId, () => (state && state.round ? state.round - 1 : null), data => {
      if (!data.ok) return;
      lastLive = data;
      WN.renderChallengeBoards(rivals, data, { skipMe: true });
      $('forfeitForm').hidden = !(data.player && data.ready && !data.forfeited && !data.finished);
      if (!data.finished) return;
      $('nextRoundBtn').hidden = true;
      if (endShown || !state) return;
      endShown = true;
      if (state.status === 'playing') { frozen = true; play.phone.close(); seriesOver(data); }
      else WN.toast(data.winner ? WN.t('series_winner', { u: '@' + data.winner }) : WN.t('st_draw'), 4000);
    });
    WN.onSubmit($('forfeitForm'), async () => {
      try {
        if (await WN.rpc('challenge_action', { challenge_id: challengeId, action: 'forfeit' })) WN.go(seriesUrl);
      } catch (e) { WN.toast(WN.t('err_network')); }
    });
    document.addEventListener('wn:langchange', () => { if (lastLive) WN.renderChallengeBoards(rivals, lastLive, { skipMe: true }); });
  }

  play.render({ lang: settings.lang, rows: 6, cols: 5, done: [], playing: false }); // the empty board stands while the server answers
  start();
})();
