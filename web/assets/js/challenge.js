// Meydan okuma: canlı tahtalar (oyun sayfası da kullanır) ve seri sayfası.
// Sunucu 'challenge:<id>' kanalına yalnızca "değişti" der; veri her seferinde challenge_view ile okunur.
(function () {
  const POLL_LIVE = 20000; // kanal açıkken yedek yoklama
  const POLL_DOWN = 3000;  // kanal kapalıyken
  const TYPING_GAP = 150;  // "yazıyor" bilgisi en sık bu arayla gönderilir

  /** Draws the boards of a series. The elements are kept, later calls only change what is new. */
  WN.renderChallengeBoards = function (container, data, opts = {}) {
    const shown = data.boards.filter(b => !(opts.skipMe && b.me));
    const shape = [data.max, data.length].concat(shown.map(b => b.name)).join('|');
    let view = container.__view;
    if (!view || view.shape !== shape) view = container.__view = buildBoards(container, data, shown, shape);

    view.head.textContent = data.finished
      ? (data.winner ? WN.t('series_winner', { u: '@' + data.winner }) : WN.t('st_draw'))
      : WN.t('round_of', { r: data.round + 1, n: data.rounds === null ? '∞' : data.rounds });
    view.head.classList.toggle('done', !!data.finished);

    shown.forEach((b, i) => {
      const v = view.cards[i];
      v.card.className = 'rival' + (b.me ? ' me' : '') + (data.winner === b.name ? ' winner' : '') + (b.typing ? ' busy' : '');
      v.wins.textContent = b.wins;
      v.wins.title = WN.t('ch_round_wins');
      const fresh = v.round === data.round ? v.rows : v.round === null ? b.rows.length : 0;
      v.squares.forEach((sq, n) => {
        const r = Math.floor(n / data.length), c = n % data.length;
        const mark = b.rows[r] ? b.rows[r][c] : '';
        const flips = mark && (r >= fresh || (sq.classList.contains('reveal') && v.round === data.round));
        const cls = 'rb-sq ' + mark + (r === b.rows.length && c < (b.typing || 0) ? ' typing' : '') + (flips ? ' reveal' : '');
        if (sq.className !== cls) sq.className = cls;
      });
      v.round = data.round;
      v.rows = b.rows.length;
      v.status.className = 'rival-status st-' + b.status;
      v.status.textContent = WN.t('rv_' + b.status, { n: b.attempts, m: data.max });
    });
  };

  function buildBoards(container, data, shown, shape) {
    const make = (tag, cls) => { const el = document.createElement(tag); el.className = cls; return el; };
    const head = make('div', 'live-head'), grid = make('div', 'live-grid');
    const cards = shown.map(b => {
      const card = make('div', 'rival'), top = make('div', 'rival-head'), board = make('div', 'rival-board');
      const av = make('span', 'avatar'), name = make('b', ''), wins = make('span', 'badge'), status = make('small', 'rival-status');
      av.style.width = av.style.height = '30px';
      av.dataset.avatar = JSON.stringify(b.avatar);
      name.textContent = '@' + b.name;
      name.title = '@' + b.name;
      board.style.setProperty('--cols', data.length);
      const squares = Array.from({ length: data.max * data.length }, (_, n) => {
        const sq = make('i', 'rb-sq');
        sq.style.setProperty('--i', n % data.length);
        return sq;
      });
      board.append(...squares);
      top.append(av, name, wins);
      card.append(top, board, status);
      return { card, wins, squares, status, round: null, rows: 0 };
    });
    grid.append(...cards.map(c => c.card));
    container.replaceChildren(head, grid);
    WN.renderAvatars(container);
    return { shape, head, cards };
  }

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
    let sent = { key: '', at: 0, timer: null };
    return {
      refresh,
      typing(round, row, n) {
        const key = [round, row, n].join(':');
        clearTimeout(sent.timer);
        if (key === sent.key) return;
        sent.timer = setTimeout(() => {
          if (!live) return;
          sent.key = key;
          sent.at = Date.now();
          channel.send({ type: 'broadcast', event: 'typing', payload: { name: WN.me.username, round, row, n } });
        }, Math.max(0, TYPING_GAP - (Date.now() - sent.at)));
      },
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

  const t = WN.text;
  // Geri alınamayan işlemler önce sorulur: [metin, başlık, düğme, parametreler]
  const CONFIRM = {
    decline: d => ['confirm_decline', 'decline_title', 'decline', { u: d.creator }],
    cancel: d => ['confirm_cancel_challenge', 'cancel_title', 'delete', { p: d.boards.concat(d.invited).map(p => '@' + p.name).join(', ') }],
    forfeit: () => ['confirm_forfeit', 'forfeit_title', 'forfeit_ok', {}],
    end: d => ['confirm_end_series', 'end_title', 'end_series', { s: d.boards.map(b => b.wins).join(' - ') }],
  };
  const button = (action, key, cls, icon) => `<button type="button" class="btn ${cls}" data-action="${action}">${WN.icon(icon)}<span class="bl" data-i18n="${key}"></span></button>`;

  function scoreCard(b, d) {
    const win = d.winner === b.name;
    const tag = b.guest ? 'div' : 'a';
    return `<${tag} class="score-card ${b.me ? 'me' : ''} ${win ? 'winner' : ''}"${b.guest ? '' : ` href="${WN.profileUrl(b.name)}"`}>
      ${WN.avatarTag(b.avatar, 48, win ? 'happy' : '')}<b>@${esc(b.name)}</b><span class="score-num">${b.wins}</span>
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
        <p class="muted small">${t('challenge_by')}: <a href="${WN.profileUrl(d.creator)}">@${esc(d.creator)}</a> · ${d.lang === 'tr' ? 'Türkçe' : 'English'}
          · ${d.size} ${t('players')}${d.hard ? ' · ' + t('hard_mode') : ''} · ${WN.day(d.created)}</p></div>
        <span class="ch-status st-${d.status[0]}" data-i18n="${d.status[0]}" data-i18n-params="${esc(JSON.stringify(d.status[1]))}"></span></div>
      <div class="scoreboard">${d.boards.map(b => scoreCard(b, d)).join('')}
        ${d.invited.map(p => `<div class="score-card pending">${WN.avatarTag(p.avatar, 48)}<b>@${esc(p.name)}</b><small class="muted" data-i18n="invited"></small></div>`).join('')}
        ${'<div class="score-card slot"><span class="slot-plus" aria-hidden="true">+</span><small class="muted" data-i18n="ch_open_slot"></small></div>'.repeat(d.finished ? 0 : d.open)}</div>
      <div id="liveSlot"></div>
      ${waiting ? '<p class="muted small live-wait" data-i18n="ch_wait_live"></p>' : ''}
      <div class="ch-buttons">
        ${d.can_join ? button('join', 'join_challenge', 'primary', 'swords') + (d.invited_me ? button('decline', 'decline', 'ghost', 'close') : '') : ''}
        ${d.next !== null ? `<a class="btn primary" href="index.html?challenge=${d.id}">${WN.icon('play')}<span class="bl" data-i18n="play_round" data-i18n-params="${esc(JSON.stringify({ r: d.next + 1 }))}"></span></a>` : ''}
        ${d.mine && waiting ? button('cancel', 'cancel_challenge', 'danger', 'trash') : ''}
        ${d.player && d.ready && !d.forfeited && !d.finished ? button('forfeit', 'forfeit_challenge', 'danger', 'flag') : ''}
        ${d.format === 'endless' && d.player && !d.finished ? button('end', 'end_series', '', 'flag') : ''}
        ${d.finished && d.player && d.boards.length > 1 && WN.isMember() ? button('rematch', 'rematch', 'primary', 'swords') : ''}</div>
      ${waiting ? `<div class="challenge-share"><input type="text" readonly value="${esc(new URL('challenge.html?id=' + d.id, location.href).href)}" aria-label="${esc(WN.t('copy_link'))}">
        <button type="button" class="btn small" id="copyChallengeBtn">${WN.icon('copy', 16)}<span class="bl" data-i18n="copy_link"></span></button></div>` : ''}
      <p class="muted small" data-i18n="${d.format === 'endless' ? 'rules_endless' : 'rules_bo'}" data-i18n-params="${esc(JSON.stringify({ n: d.rounds }))}"></p>
      ${roundsTable(d)}</section>`;
    document.getElementById('liveSlot').replaceWith(live);
    const copyBtn = document.getElementById('copyChallengeBtn');
    if (copyBtn) copyBtn.addEventListener('click', async () => {
      const input = copyBtn.previousElementSibling;
      input.select();
      try { await navigator.clipboard.writeText(input.value); } catch (e) { document.execCommand('copy'); }
      const label = copyBtn.querySelector('.bl');
      label.textContent = WN.t('copied');
      setTimeout(() => { label.textContent = WN.t('copy_link'); }, 1800);
    });
    WN.paint(root);
  }

  // Aynı ayarlarla yeni seri. Misafir davet edilemez: iki kişilikte link serisi açılır, üç kişilikte yeri boş kalır. Sayfadan çıkılıyorsa true döner.
  async function rematch(d) {
    const invites = d.boards.filter(b => !b.me && !b.guest).map(b => b.name);
    const kind = d.size === 3 ? 'group' : invites.length ? 'friend' : 'link';
    const res = await WN.rpc('challenge_create', { kind, lang: d.lang, format: d.format, hard: d.hard, invites });
    if (!res) return true;
    if (!res.ok) { WN.show(messages, res.error, 'error', res.params); return false; }
    WN.flash({ key: invites.length === d.size - 1 ? 'msg_rematch_sent' : 'msg_challenge_created' });
    WN.go('challenge.html?id=' + res.id);
    return true;
  }

  const watch = WN.watchChallenge(id, () => null, d => {
    if (!d.ok) {
      last = null;
      root.innerHTML = `<section class="card"><h2 data-i18n="challenge_title"></h2>${WN.emptyNote(d.error, ['challenges.html', 'challenges', 'swords'], 'sad')}</section>`;
      WN.paint(root);
      return;
    }
    // Seri beklerken doldu: doğrudan oyuna geç.
    if (last && last.state === 'waiting' && d.ready && d.player && d.next !== null) {
      WN.go('index.html?challenge=' + d.id);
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
    if (CONFIRM[action]) {
      if (!last) return;
      const [text, title, ok, params] = CONFIRM[action](last);
      if (!await WN.confirm({ title: WN.t(title, params), text: WN.t(text, params), ok: WN.t(ok), danger: true })) return;
    }
    btn.disabled = true;
    try {
      if (action === 'rematch') { btn.disabled = await rematch(last); return; }
      const res = await WN.rpc('challenge_action', { challenge_id: id, action });
      if (!res) return;
      if (res.ok && (action === 'cancel' || action === 'decline')) { WN.go('challenges.html'); return; }
      if (res.ok && res.ready) { WN.go('index.html?challenge=' + id); return; }
      WN.show(messages, res.ok ? null : res.error);
      watch.refresh();
    } catch (err) {
      WN.show(messages, 'err_network');
    }
    btn.disabled = false;
  });
  document.addEventListener('wn:langchange', () => { if (last && last.state !== 'waiting') WN.renderChallengeBoards(live, last); });
})();
