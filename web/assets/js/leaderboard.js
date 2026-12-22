// Liderlik tabloları. Sekme ve filtreler adres çubuğunda durur; filtreler sekme başına hatırlanır.
(function () {
  if (!WN.requireLogin()) return;
  const esc = WN.esc;
  const root = document.getElementById('board');
  const TABS = { daily: 'mode_daily', unlimited: 'mode_unlimited', challenge: 'challenges', timed: 'nav_timed' };
  const FILTERS = {
    lang: { '': 'all_langs', tr: 'lang_tr', en: 'lang_en' },
    period: { '': 'period_all', season: 'period_season', week: 'period_week', today: 'period_today' },
    scope: { '': 'scope_all', following: 'scope_following' },
  };
  const MEDALS = ['🥇', '🥈', '🥉'];
  const t = (key, params) => `<span data-i18n="${key}"${params ? ` data-i18n-params="${esc(JSON.stringify(params))}"` : ''}></span>`;
  const profile = name => 'profile.html?u=' + encodeURIComponent(name);
  const label = i => 'S' + i + (i === 0 ? ' (Test)' : '');
  const day = (d, year) => d.slice(8) + '.' + d.slice(5, 7) + (year ? '.' + d.slice(0, 4) : '');

  const query = new URLSearchParams(location.search);
  const view = { tab: TABS[query.get('tab')] ? query.get('tab') : 'daily', minutes: query.get('minutes') === '2' ? 2 : 1 };
  const storeKey = () => 'wn_lb_filter' + (view.tab === 'daily' ? '' : '_' + view.tab);
  const setFilters = from => { for (const f in FILTERS) view[f] = from[f] in FILTERS[f] ? from[f] : ''; };
  const fromUrl = Object.keys(FILTERS).some(f => query.has(f));
  setFilters(fromUrl ? Object.fromEntries(query) : WN.store.get(storeKey(), {}) || {});

  function url(changes) {
    const v = Object.assign({}, view, changes);
    const p = new URLSearchParams({ tab: v.tab });
    if (v.tab === 'timed') p.set('minutes', v.minutes);
    if (!('tab' in changes)) for (const f in FILTERS) if (v[f]) p.set(f, v[f]);
    return '?' + p;
  }

  const COLUMNS = {
    daily: [['points', r => `<b>${r.points}</b>`], ['wins', r => r.wins], ['played', r => r.played], ['avg_guesses', r => r.avg ?? '–'],
      ['daily_streak', r => r.streak > 0 ? '🔥 ' + r.streak : '–']],
    unlimited: [['points', r => `<b>${r.points}</b>`], ['wins', r => r.wins], ['played', r => r.played], ['win_rate', r => '%' + r.win_rate],
      ['avg_guesses', r => r.avg ?? '–'], ['best_streak', r => r.streak > 0 ? '🔥 ' + r.streak : '–']],
    challenge: [['ch_won', r => `<b>${r.won}</b>`], ['ch_draw', r => r.draw], ['ch_lost', r => r.lost], ['ch_played', r => r.played],
      ['win_rate', r => '%' + r.win_rate], ['ch_round_wins', r => r.round_wins]],
    timed: [['timed_best', r => `<b>${r.best}</b>`], ['timed_best_words', r => r.best_solved], ['timed_avg', r => r.avg], ['timed_runs', r => r.runs]],
  };

  function seasonCard(s) {
    const id = Math.max(0, s.id);
    const boards = [...new Set((s.last || []).map(a => a.board))];
    return `<section class="card season-card"><div class="season-head"><span class="season-badge">S${id}</span><div>
      <b>${s.id < 0 ? t('season_upcoming', { s: label(0), d: day(s.from, true) })
        : t('season_now', { s: label(id), a: day(s.from), b: day(s.to, true), n: s.days_left })}</b>
      <p class="muted small" data-i18n="season_hint"></p></div>
      ${s.id >= 0 ? `<a class="btn small" href="${url({ period: 'season' })}" data-i18n="season_show"></a>` : ''}</div>
      ${boards.length ? `<div class="season-winners"><b>${t('season_last_winners', { s: label(s.id - 1) })}</b><ul>${boards.map(b =>
        `<li>${t('board_' + b)}: ${s.last.filter(a => a.board === b).map(a => `${MEDALS[a.rank - 1]} <a href="${profile(a.username)}">@${esc(a.username)}</a>`).join(' ')}</li>`).join('')}</ul></div>` : ''}
    </section>`;
  }

  function player(r) {
    const title = r.avatar.title;
    return `<td><a class="player" href="${profile(r.username)}"><span class="avatar" style="width:36px;height:36px" data-avatar="${esc(JSON.stringify(r.avatar))}"></span>
      <div><div>${esc(r.username)}</div>${title !== 'none' ? `<small class="muted" data-i18n="title_${esc(title)}"></small>` : ''}</div></a></td>`;
  }

  function table(rows) {
    if (!rows.length) return `<p class="muted" data-i18n="${view.lang || view.period || view.scope ? 'filter_no_match' : 'no_games'}"></p>`;
    const cols = COLUMNS[view.tab];
    return `<div class="table-wrap"><table class="table leaderboard"><thead><tr><th>#</th><th data-i18n="player"></th>${cols.map(([k]) => `<th data-i18n="${k}"></th>`).join('')}</tr></thead>
      <tbody>${rows.map((r, i) => `<tr class="${r.me ? 'me' : ''}"><td class="rank">${MEDALS[i] || i + 1}</td>${player(r)}${cols.map(([, f]) => `<td>${f(r)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  }

  const hint = { daily: 'leaderboard_hint', unlimited: 'leaderboard_hint_unlimited', challenge: 'leaderboard_hint_challenge', timed: 'leaderboard_hint_timed' };
  function render(data) {
    root.innerHTML = seasonCard(data.season) + `<section class="card"><div class="card-head"><div><h2 data-i18n="leaderboard_title"></h2>
        <p class="muted small" data-i18n="${hint[view.tab]}"></p></div>
        <form class="filters">${Object.entries(FILTERS).map(([f, opts]) => `<select name="${f}" aria-label="${f}">${Object.entries(opts).map(([v, k]) =>
          `<option value="${v}"${view[f] === v ? ' selected' : ''} data-i18n="${k}"></option>`).join('')}</select>`).join('')}</form></div>
      <nav class="tabs lb-tabs">${Object.entries(TABS).map(([v, k]) => `<a href="${url({ tab: v })}" class="${view.tab === v ? 'active' : ''}" data-i18n="${k}"></a>`).join('')}</nav>
      ${view.tab === 'timed' ? `<nav class="tabs lb-tabs sub-tabs">${[1, 2].map(m => `<a href="${url({ minutes: m })}" class="${view.minutes === m ? 'active' : ''}">${t('timed_n_min', { n: m })}</a>`).join('')}</nav>` : ''}
      ${table(data.rows)}</section>`;
    root.querySelector('.filters').addEventListener('change', e => {
      view[e.target.name] = e.target.value;
      WN.store.set(storeKey(), { lang: view.lang, period: view.period, scope: view.scope });
      history.replaceState(null, '', url({}));
      load();
    });
    WN.applyI18n();
    WN.renderAvatars(root);
  }

  let latest = 0;
  async function load() {
    const mine = ++latest;
    try {
      const data = await WN.rpc('leaderboard', { board: view.tab === 'timed' ? 'timed' + view.minutes : view.tab, lang: view.lang, period: view.period, scope: view.scope });
      if (!data || mine !== latest) return;
      if (data.ok) render(data);
      else WN.show(document.getElementById('messages'), data.error);
    } catch (e) {
      if (mine === latest) WN.show(document.getElementById('messages'), 'err_network');
    }
  }
  load();
})();
