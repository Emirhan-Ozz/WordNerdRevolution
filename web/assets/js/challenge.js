// Meydan okuma: canlı tahtalar (oyun sayfası da kullanır) ve seri sayfası.
// Sunucu 'challenge:<id>' kanalına yalnızca "değişti" der; veri her seferinde challenge_view ile okunur.
(function () {
  const POLL_LIVE = 20000; // kanal açıkken yedek yoklama
  const POLL_DOWN = 3000;  // kanal kapalıyken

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

  // onData(data): veri değişince ya da rakip yazınca çağrılır. getRound() null ise sunucu turu seçer ve tur tablosunu da verir.
  WN.watchChallenge = function (id, getRound, onData) {
    const typing = {}; // ad -> { round, row, n }
    let data = null;
    let seen = '';
    let live = false;
    let loading = false;
    let again = false;
    let timer = null;

    const emit = () => {
      data.boards.forEach(b => {
        const t = typing[b.name];
        const now = t && t.round === data.round && t.row === b.rows.length && (b.status === 'playing' || b.status === 'waiting');
        b.typing = now && !data.finished ? t.n : 0;
      });
      onData(data);
    };

    async function refresh() {
      if (loading) { again = true; return; }
      loading = true;
      again = false;
      clearTimeout(timer);
      try {
        const next = await WN.rpc('challenge_view', { challenge_id: id, round: getRound() });
        if (!next) return;
        const text = JSON.stringify(next);
        if (next.ok ? text !== seen : !data || data.ok !== false) {
          seen = text;
          if (next.ok) { data = next; emit(); } else onData(next);
        }
      } catch (e) { /* ağ hatası: bir sonraki yoklamada denenir */ }
      loading = false;
      if (again) return refresh();
      timer = setTimeout(() => (document.hidden ? null : refresh()), live ? POLL_LIVE : POLL_DOWN);
    }

    const channel = WN.sb.channel('challenge:' + id, { config: { private: true } });
    channel.on('broadcast', { event: 'change' }, refresh);
    channel.on('broadcast', { event: 'typing' }, ({ payload: p }) => {
      if (!p || !Number.isInteger(p.n)) return;
      typing[p.name] = { round: p.round, row: p.row, n: Math.max(0, Math.min(5, p.n)) };
      if (data) emit();
    });
    WN.ready.then(() => WN.sb.realtime.setAuth()).then(() => channel.subscribe(status => {
      live = status === 'SUBSCRIBED';
      refresh(); // bağlanana kadar kaçan değişiklikler
    }));
    document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });

    refresh();
    return {
      refresh,
      typing: (round, row, n) => { if (live) channel.send({ type: 'broadcast', event: 'typing', payload: { name: WN.me.username, round, row, n } }); },
    };
  };

  // ---------------------------------------------------------------- seri sayfası

  const root = document.getElementById('series');
  if (!root || !WN.requireLogin()) return;
  const esc = WN.esc;
  const messages = document.getElementById('messages');
  const id = new URLSearchParams(location.search).get('id') || '';
  const live = document.createElement('div');
  live.className = 'live-boards';
  let last = null;
  let drawn = '';

  const t = (key, params) => `<span data-i18n="${key}"${params ? ` data-i18n-params="${esc(JSON.stringify(params))}"` : ''}></span>`;
  const avatar = (a, mood) => `<span class="avatar" style="width:48px;height:48px" data-avatar="${esc(JSON.stringify(a))}"${mood ? ` data-mood="${mood}"` : ''}></span>`;
  const profile = name => 'profile.html?u=' + encodeURIComponent(name);
  const button = (action, key, cls) => `<button type="button" class="btn ${cls}" data-action="${action}" data-i18n="${key}"></button>`;
  const CONFIRM = { cancel: 'confirm_cancel_challenge', forfeit: 'confirm_forfeit', end: 'confirm_end_series' };

  function scoreCard(b, d) {
    const win = d.winner === b.name;
    const tag = b.guest ? 'div' : 'a';
    return `<${tag} class="score-card ${b.me ? 'me' : ''} ${win ? 'winner' : ''}"${b.guest ? '' : ` href="${profile(b.name)}"`}>
      ${avatar(b.avatar, win ? 'happy' : '')}<b>@${esc(b.name)}</b><span class="score-num">${b.wins}</span>
      ${b.forfeited ? '<small class="forfeit-tag" data-i18n="rival_forfeited"></small>' : `<small class="muted">${b.played} <span data-i18n="rounds_played"></span></small>`}</${tag}>`;
  }

  function roundCell(cell, win, d) {
    if (!cell) return '<td><span class="muted">…</span></td>';
    const up = w => w.toLocaleUpperCase(d.lang === 'tr' ? 'tr-TR' : 'en-US');
    return `<td class="${win ? 'round-win' : ''}"><div class="round-cell"><b>${cell.won ? cell.attempts : 'X'}/${d.max}</b><div class="mini-grid">${cell.marks.map((row, i) =>
      `<div class="mini-row"><span class="sq-row">${row.map(m => `<i class="sq ${m}"></i>`).join('')}</span>${cell.words ? `<span class="mini-word mono">${esc(up(cell.words[i]))}</span>` : ''}</div>`).join('')}</div></div></td>`;
  }

  function roundsTable(d) {
    if (!d.table.length) return '';
    const up = w => w.toLocaleUpperCase(d.lang === 'tr' ? 'tr-TR' : 'en-US');
    return `<h3 data-i18n="rounds"></h3><div class="table-wrap"><table class="table rounds-table">
      <thead><tr><th>#</th>${d.boards.map(b => `<th>@${esc(b.name)}</th>`).join('')}<th data-i18n="word"></th></tr></thead>
      <tbody>${d.table.map((r, i) => `<tr><td><b>${i + 1}</b></td>${r.cells.map((c, k) => roundCell(c, r.winner === d.boards[k].name, d)).join('')}
        <td>${r.answer ? `<span class="mono">${esc(up(r.answer))}</span><br>` : ''}${!r.complete ? '<small class="muted" data-i18n="round_waiting"></small>'
          : r.winner ? '' : '<small class="muted" data-i18n="round_draw"></small>'}</td></tr>`).join('')}</tbody></table></div>
      ${d.finished ? '' : '<p class="muted small" data-i18n="challenge_hidden"></p>'}`;
  }

  function draw(d) {
    const waiting = d.state === 'waiting';
    root.innerHTML = `<section class="card"><div class="card-head"><div>
        <h2><span class="badge accent">${d.format === 'endless' ? '∞' : d.format.toUpperCase()}</span> <span data-i18n="fmt_title_${d.format}"></span></h2>
        <p class="muted small">${t('challenge_by')}: <a href="${profile(d.creator)}">@${esc(d.creator)}</a> · ${d.lang === 'tr' ? 'Türkçe' : 'English'}
          · ${d.size} ${t('players')}${d.hard ? ' · ' + t('hard_mode') : ''} · ${d.created}</p></div>
        <span class="ch-status st-${d.status[0]}" data-i18n="${d.status[0]}" data-i18n-params="${esc(JSON.stringify(d.status[1]))}"></span></div>
      <div class="scoreboard">${d.boards.map(b => scoreCard(b, d)).join('')}
        ${d.invited.map(p => `<div class="score-card pending">${avatar(p.avatar)}<b>@${esc(p.name)}</b><small class="muted" data-i18n="invited"></small></div>`).join('')}
        ${'<div class="score-card slot"><span class="slot-plus" aria-hidden="true">+</span><small class="muted" data-i18n="ch_open_slot"></small></div>'.repeat(d.finished ? 0 : d.open)}</div>
      <div id="liveSlot"></div>
      ${waiting ? '<p class="muted small live-wait" data-i18n="ch_wait_live"></p>' : ''}
      <div class="ch-buttons">
        ${d.can_join ? button('join', 'join_challenge', 'primary') + (d.invited_me ? button('decline', 'decline', 'ghost') : '') : ''}
        ${d.next !== null ? `<a class="btn primary" href="index.html?challenge=${d.id}" data-i18n="play_round" data-i18n-params="${esc(JSON.stringify({ r: d.next + 1 }))}"></a>` : ''}
        ${d.mine && waiting ? button('cancel', 'cancel_challenge', 'danger') : ''}
        ${d.player && d.ready && !d.forfeited ? button('forfeit', 'forfeit_challenge', 'danger') : ''}
        ${d.format === 'endless' && d.player && !d.finished ? button('end', 'end_series', '') : ''}</div>
      ${waiting ? `<div class="challenge-share"><input type="text" readonly value="${esc(new URL('challenge.html?id=' + d.id, location.href).href)}" aria-label="${esc(WN.t('copy_link'))}">
        <button type="button" class="btn small" id="copyChallengeBtn" data-i18n="copy_link"></button></div>` : ''}
      <p class="muted small" data-i18n="${d.format === 'endless' ? 'rules_endless' : 'rules_bo'}" data-i18n-params="${esc(JSON.stringify({ n: d.rounds }))}"></p>
      ${roundsTable(d)}</section>`;
    document.getElementById('liveSlot').replaceWith(live);
    const copyBtn = document.getElementById('copyChallengeBtn');
    if (copyBtn) copyBtn.addEventListener('click', async () => {
      const input = copyBtn.previousElementSibling;
      input.select();
      try { await navigator.clipboard.writeText(input.value); } catch (e) { document.execCommand('copy'); }
      copyBtn.textContent = WN.t('copied');
    });
    WN.applyI18n();
    WN.renderAvatars(root);
  }

  const watch = WN.watchChallenge(id, () => null, d => {
    if (!d.ok) {
      last = null;
      root.innerHTML = `<section class="card"><h2 data-i18n="challenge_title"></h2><p class="muted" data-i18n="${d.error}"></p>
        <a class="btn" href="challenges.html" data-i18n="challenges"></a></section>`;
      WN.applyI18n();
      return;
    }
    // Seri beklerken doldu: doğrudan oyuna geç.
    if (last && last.state === 'waiting' && d.ready && d.player && d.next !== null) {
      location.href = 'index.html?challenge=' + d.id;
      return;
    }
    last = d;
    const key = JSON.stringify(d, (k, v) => (k === 'typing' ? undefined : v));
    if (key !== drawn) { drawn = key; draw(d); }
    if (d.state !== 'waiting') WN.renderChallengeBoards(live, d);
  });

  root.addEventListener('click', async e => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    if (CONFIRM[action] && !confirm(WN.t(CONFIRM[action]))) return;
    btn.disabled = true;
    try {
      const res = await WN.rpc('challenge_action', { challenge_id: id, action });
      if (!res) return;
      if (res.ok && (action === 'cancel' || action === 'decline')) { location.href = 'challenges.html'; return; }
      if (res.ok && res.ready) { location.href = 'index.html?challenge=' + id; return; }
      WN.show(messages, res.ok ? null : res.error);
      watch.refresh();
    } catch (err) {
      WN.show(messages, 'err_network');
    }
    btn.disabled = false;
  });
  document.addEventListener('wn:langchange', () => { if (last && last.state !== 'waiting') WN.renderChallengeBoards(live, last); });
})();
