// Liderlik tabloları. Sekme ve filtreler adres çubuğunda durur ve sayfa yenilenmeden değişir; filtreler sekme başına hatırlanır.
(function () {
  if (!WN.requireLogin()) return;
  const esc = WN.esc, t = WN.text;
  const root = document.getElementById('board');
  const TOP = 100; // uzun tabloda önce bu kadar satır çizilir; kişinin kendi satırı her zaman görünür
  const TABS = { daily: 'mode_daily', unlimited: 'mode_unlimited', challenge: 'challenges', timed: 'nav_timed' };
  const FILTERS = {
    lang: { '': 'all_langs', tr: 'lang_tr', en: 'lang_en' },
    period: { '': 'period_all', season: 'period_season', week: 'period_week', today: 'period_today' },
    scope: { '': 'scope_all', following: 'scope_following' },
  };
  const label = i => 'S' + i + (i === 0 ? ' (Test)' : '');
  const day = (d, year) => d.slice(8) + '.' + d.slice(5, 7) + (year ? '.' + d.slice(0, 4) : '');

  const query = new URLSearchParams(location.search);
  const view = { tab: TABS[query.get('tab')] ? query.get('tab') : 'daily', minutes: query.get('minutes') === '2' ? 2 : 1 };
  const storeKey = tab => 'wn_lb_filter' + (tab === 'daily' ? '' : '_' + tab);
  const filtersOf = from => Object.fromEntries(Object.keys(FILTERS).map(f => [f, from && from[f] in FILTERS[f] ? from[f] : '']));
  Object.assign(view, filtersOf(Object.keys(FILTERS).some(f => query.has(f)) ? Object.fromEntries(query) : WN.store.get(storeKey(view.tab))));
  let all = false;
  let latest = 0;

  // Değişiklikten sonraki görünüm; başka sekmeye geçince o sekmenin hatırlanan filtreleri gelir.
  const after = change => Object.assign({}, view, change.tab ? filtersOf(WN.store.get(storeKey(change.tab))) : {}, change);
  function url(v) {
    const p = new URLSearchParams({ tab: v.tab });
    if (v.tab === 'timed') p.set('minutes', v.minutes);
    for (const f in FILTERS) if (v[f]) p.set(f, v[f]);
    return 'leaderboard.html?' + p;
  }
  function go(change) {
    Object.assign(view, after(change));
    all = false;
    WN.store.set(storeKey(view.tab), { lang: view.lang, period: view.period, scope: view.scope });
    history.replaceState(null, '', url(view));
    load();
  }
  const link = (change, cls, inner) => `<a href="${esc(url(after(change)))}" class="${cls}" data-view="${esc(JSON.stringify(change))}">${inner}</a>`;

  const flame = n => (n > 0 ? `<span class="flame">${WN.icon('flame', 15)}${n}</span>` : '–');
  // İlk sütun tablonun sıralandığı değerdir, podyumda da o yazar.
  const COLUMNS = {
    daily: [['points', r => r.points], ['wins', r => r.wins], ['played', r => r.played], ['avg_guesses', r => r.avg ?? '–'], ['daily_streak', r => flame(r.streak)]],
    unlimited: [['points', r => r.points], ['wins', r => r.wins], ['played', r => r.played], ['win_rate', r => '%' + r.win_rate],
      ['avg_guesses', r => r.avg ?? '–'], ['best_streak', r => flame(r.streak)]],
    challenge: [['ch_won', r => r.won], ['ch_draw', r => r.draw], ['ch_lost', r => r.lost], ['ch_played', r => r.played],
      ['win_rate', r => '%' + r.win_rate], ['ch_round_wins', r => r.round_wins]],
    timed: [['timed_best', r => r.best], ['timed_best_words', r => r.best_solved], ['timed_avg', r => r.avg], ['timed_runs', r => r.runs]],
  };

  function seasonCard(s) {
    const id = Math.max(0, s.id);
    const boards = [...new Set((s.last || []).map(a => a.board))];
    return `<section class="card season-card"><div class="season-head"><span class="season-badge">S${id}</span><div>
      <b>${s.id < 0 ? t('season_upcoming', { s: label(0), d: day(s.from, true) })
        : t('season_now', { s: label(id), a: day(s.from), b: day(s.to, true), n: s.days_left })}</b>
      <p class="muted small" data-i18n="season_hint"></p></div>
      ${s.id >= 0 ? link({ period: 'season' }, 'btn small', t('season_show')) : ''}</div>
      ${boards.length ? `<div class="season-winners"><b>${t('season_last_winners', { s: label(s.id - 1) })}</b><ul>${boards.map(b =>
        `<li>${t('board_' + b)}: ${s.last.filter(a => a.board === b).map(a => `<span class="rank-${a.rank}">${a.rank}</span> <a href="${WN.profileUrl(a.username)}">@${esc(a.username)}</a>`).join(' ')}</li>`).join('')}</ul></div>` : ''}
    </section>`;
  }

  function podium(rows) {
    if (rows.length < 3) return '';
    const value = COLUMNS[view.tab][0][1];
    const key = { challenge: 'ch_won', timed: 'timed_points_label' }[view.tab] || 'points';
    return `<ol class="podium">${[1, 0, 2].map(i => `<li class="place-${i + 1}"><a href="${WN.profileUrl(rows[i].username)}">
      ${WN.avatarTag(rows[i].avatar, i === 0 ? 76 : 60, i === 0 ? 'happy' : '')}<b>${esc(rows[i].username)}</b>
      <span>${value(rows[i])} <small data-i18n="${key}"></small></span></a><i aria-hidden="true">${i + 1}</i></li>`).join('')}</ol>`;
  }

  function player(r) {
    const title = r.avatar.title;
    return `<td><a class="player" href="${WN.profileUrl(r.username)}">${WN.avatarTag(r.avatar, 36)}
      <div><div>${esc(r.username)}</div>${title !== 'none' ? `<small class="muted" data-i18n="title_${esc(title)}"></small>` : ''}</div></a></td>`;
  }

  function table(rows) {
    if (!rows.length) {
      return view.lang || view.period || view.scope ? WN.emptyNote('filter_no_match') : WN.emptyNote('no_games_first', ['index.html', 'nav_play', 'play'], 'wave');
    }
    const cols = COLUMNS[view.tab], cut = !all && rows.length > TOP;
    const line = (r, i) => (cut && i >= TOP && !r.me ? '' : `<tr class="${r.me ? 'me' : ''}"><td class="rank"><span class="rank-${Math.min(4, i + 1)}">${i + 1}</span></td>${player(r)}${
      cols.map(([, f], n) => `<td>${n ? f(r) : `<b>${f(r)}</b>`}</td>`).join('')}</tr>`);
    return `${podium(rows)}<div class="table-wrap"><table class="table leaderboard"><thead><tr><th>#</th><th data-i18n="player"></th>${cols.map(([k]) => `<th data-i18n="${k}"></th>`).join('')}</tr></thead>
      <tbody>${rows.map(line).join('')}</tbody></table></div>
      ${cut ? `<p class="show-all"><button type="button" class="btn small" id="showAll">${t('show_all_players', { n: rows.length })}</button></p>` : ''}`;
  }

  const hint = { daily: 'leaderboard_hint', unlimited: 'leaderboard_hint_unlimited', challenge: 'leaderboard_hint_challenge', timed: 'leaderboard_hint_timed' };
  let shown = null;
  function render(data) {
    shown = data;
    root.innerHTML = seasonCard(data.season) + `<section class="card"><div class="card-head"><div><h2 data-i18n="leaderboard_title"></h2>
        <p class="muted small" data-i18n="${hint[view.tab]}"></p></div>
        <form class="filters">${Object.entries(FILTERS).map(([f, opts]) => `<select name="${f}" aria-label="${f}">${Object.entries(opts).map(([v, k]) =>
          `<option value="${v}"${view[f] === v ? ' selected' : ''} data-i18n="${k}"></option>`).join('')}</select>`).join('')}</form></div>
      <nav class="tabs lb-tabs">${Object.entries(TABS).map(([v, k]) => link({ tab: v }, view.tab === v ? 'active' : '', t(k))).join('')}</nav>
      ${view.tab === 'timed' ? `<nav class="tabs lb-tabs sub-tabs">${[1, 2].map(m => link({ minutes: m }, view.minutes === m ? 'active' : '', t('timed_n_min', { n: m }))).join('')}</nav>` : ''}
      ${table(data.rows)}</section>`;
    WN.paint(root);
  }

  async function load() {
    const mine = ++latest;
    root.classList.add('busy');
    try {
      const data = await WN.rpc('leaderboard', { board: view.tab === 'timed' ? 'timed' + view.minutes : view.tab, lang: view.lang, period: view.period, scope: view.scope });
      if (!data || mine !== latest) return;
      if (data.ok) render(data);
      else WN.show(document.getElementById('messages'), data.error);
    } catch (e) {
      if (mine === latest) WN.show(document.getElementById('messages'), 'err_network');
    }
    if (mine === latest) root.classList.remove('busy');
  }

  root.addEventListener('change', e => { if (e.target.closest('.filters')) go({ [e.target.name]: e.target.value }); });
  root.addEventListener('click', e => {
    const to = e.target.closest('[data-view]');
    if (to && !e.ctrlKey && !e.metaKey && !e.shiftKey) { e.preventDefault(); go(JSON.parse(to.dataset.view)); }
    if (e.target.closest('#showAll')) { all = true; render(shown); }
  });
  load();
})();
