(function () {
  const POLL_MS = 2500;

  WN.fetchChallenge = async function (id, round, since, signal) {
    const params = new URLSearchParams({ id });
    if (round !== undefined && round !== null) params.set('round', round);
    if (since) params.set('since', since);
    const res = await fetch('api/challenge.php?' + params, { cache: 'no-store', signal });
    return res.json();
  };

  const FLIP_STEP = 90;
  const FLIP_TIME = 320;

  WN.renderChallengeBoards = function (container, data, opts = {}) {
    const first = !container.__seen;
    const seen = container.__seen || (container.__seen = {});
    const now = Date.now();
    container.innerHTML = '';
    const head = document.createElement('div');
    head.className = 'live-head';
    const roundText = WN.t('round_of', { r: data.round + 1, n: data.rounds === null ? '∞' : data.rounds });
    head.textContent = data.finished
      ? (data.winner ? WN.t('series_winner', { u: '@' + data.winner }) : WN.t('st_draw'))
      : roundText;
    if (data.finished) head.classList.add('done');
    container.appendChild(head);

    const grid = document.createElement('div');
    grid.className = 'live-grid';
    data.boards.forEach(b => {
      if (opts.skipMe && b.me) return;
      const card = document.createElement('div');
      card.className = 'rival' + (b.me ? ' me' : '') + (data.winner === b.name ? ' winner' : '');

      const top = document.createElement('div');
      top.className = 'rival-head';
      const av = document.createElement('span');
      av.className = 'avatar';
      av.style.width = av.style.height = '28px';
      av.dataset.avatar = JSON.stringify(b.avatar);
      const nm = document.createElement('b');
      nm.textContent = '@' + b.name;
      const wins = document.createElement('span');
      wins.className = 'badge';
      wins.textContent = b.wins;
      wins.title = WN.t('ch_round_wins');
      top.append(av, nm, wins);

      const board = document.createElement('div');
      board.className = 'rival-board';
      board.style.setProperty('--cols', data.length);
      const prev = seen[b.name];
      let flip = prev && prev.round === data.round ? prev.flip : null;
      const known = prev && prev.round === data.round ? prev.rows : 0;
      if (!first && b.rows.length > known) flip = { from: known, at: now };
      if (flip && now - flip.at > data.length * FLIP_STEP + FLIP_TIME) flip = null;
      seen[b.name] = { round: data.round, rows: b.rows.length, flip };
      for (let r = 0; r < data.max; r++) {
        for (let c = 0; c < data.length; c++) {
          const sq = document.createElement('i');
          const mark = b.rows[r] ? b.rows[r][c] : '';
          const typing = r === b.rows.length && c < (b.typing || 0);
          sq.className = 'rb-sq ' + mark + (typing ? ' typing' : '');
          if (flip && mark && r >= flip.from) {
            sq.classList.add('reveal');
            sq.style.animationDelay = (c * FLIP_STEP - (now - flip.at)) + 'ms';
          }
          board.appendChild(sq);
        }
      }

      const st = document.createElement('small');
      st.className = 'rival-status st-' + b.status;
      st.textContent = WN.t('rv_' + b.status, { n: b.attempts, m: data.max });

      card.append(top, board, st);
      grid.appendChild(card);
    });
    container.appendChild(grid);
    if (WN.renderAvatars) WN.renderAvatars(container);
  };

  WN.pollChallenge = function (id, getRound, onData, every = POLL_MS) {
    let stopped = false;
    let stamp = null;
    let asked = null;
    let ctrl = null;
    let timer = null;

    function schedule(ms) {
      clearTimeout(timer);
      timer = setTimeout(tick, ms);
    }

    async function tick() {
      if (stopped) return;
      if (document.hidden) { schedule(every); return; }
      asked = getRound();
      const mine = ctrl = new AbortController();
      try {
        const data = await WN.fetchChallenge(id, asked, stamp, mine.signal);
        if (ctrl === mine) ctrl = null;
        if (data.ok) {
          stamp = data.stamp;
          onData(data);
        }
        schedule(data.lp ? 60 : every);
      } catch (e) {
        if (ctrl === mine) ctrl = null;
        if (e.name === 'AbortError') { stamp = null; schedule(0); return; }
        schedule(every);
      }
    }

    function refresh() {
      if (ctrl) ctrl.abort(); else schedule(0);
    }

    const watch = setInterval(() => {
      if (ctrl && getRound() !== asked) refresh();
    }, 300);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });

    tick();
    return () => { stopped = true; clearInterval(watch); clearTimeout(timer); if (ctrl) ctrl.abort(); };
  };

  const live = document.getElementById('liveBoards');
  if (!live) return;
  const id = live.dataset.id;
  const version = live.dataset.version;
  const wasReady = live.dataset.ready === '1';
  let lastData = null;

  WN.pollChallenge(id, () => null, data => {
    if (data.version !== version) {
      if (!wasReady && data.ready && data.player && data.next !== null) {
        location.href = 'index.php?challenge=' + encodeURIComponent(id);
      } else {
        location.reload();
      }
      return;
    }
    lastData = data;
    if (data.ready) WN.renderChallengeBoards(live, data);
  }, 1500);
  document.addEventListener('wn:langchange', () => { if (lastData) WN.renderChallengeBoards(live, lastData); });
})();
