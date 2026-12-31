// Profil sayfası: istatistik ve başarımlar. Avatar, kapak ve unvan NerdHouse ana sayfasındaki Skinler penceresinde seçilir.
(function () {
  const query = new URLSearchParams(location.search);
  const name = query.get('u');
  if (!(name ? WN.requireLogin() : WN.requireMember())) return;
  // Eski "Avatarı düzenle" bağlantısı
  if (!name && location.hash === '#avatar') return WN.go(WN.skinler, true);
  const esc = WN.esc;
  const root = document.getElementById('profile');
  const messages = document.getElementById('messages');
  const LANGS = { '': 'all_langs', tr: 'lang_tr', en: 'lang_en' };
  const view = { tab: query.get('tab') === 'unlimited' ? 'unlimited' : 'daily' };
  const storeKey = () => (name ? 'wn_profile_other_' : 'wn_profile_filter_') + view.tab;
  const savedLang = () => { const s = WN.store.get(storeKey(), {}); return s && s.lang in LANGS ? s.lang : ''; };
  view.lang = query.get('lang') in LANGS ? query.get('lang') : savedLang();

  const { avatarTag, icon } = WN;
  /** Profil arka planı: dört katmanı banners.css yerleştirir. */
  const banner = id => `<span class="profile-banner banner-${esc(id)}" aria-hidden="true"><i></i><i></i><i></i><i></i></span>`;
  const box = (value, key) => `<div class="stat"><b>${value}</b><span data-i18n="${key}"></span></div>`;

  function followStat(p, kind) {
    const href = `follows.html?u=${encodeURIComponent(p.username)}&type=${kind}`;
    const more = p[kind] > 5 ? `<a class="pop-more" href="${href}">… <span data-i18n="see_all"></span> (${p[kind]})</a>` : '';
    return `<div class="follow-stat"><a href="${href}"><b data-count="${kind}">${p[kind]}</b> <span data-i18n="${kind}"></span></a>
      ${p[kind] ? `<div class="follow-pop" role="tooltip">${p.people[kind].map(u => `<a class="pop-user" href="${WN.profileUrl(u.username)}">${avatarTag(u.avatar, 26)}<span>@${esc(u.username)}</span></a>`).join('')}${more}</div>` : ''}</div>`;
  }
  document.addEventListener('wn:follow', e => { root.querySelector('[data-count="followers"]').textContent = e.detail.followers; });

  function headCard(p) {
    const done = p.achievements.filter(a => a.unlocked).length;
    const stat = (value, key, cls = '') => `<div><b${cls}>${value}</b><span data-i18n="${key}"></span></div>`;
    return `<section class="card profile-head" id="profileHead">
      <div class="profile-cover">${banner(p.avatar.banner)}</div>
      <div class="profile-body"><div class="profile-avatar">${avatarTag(p.avatar, 136)}</div>
      <div class="profile-info"><h2>@${esc(p.username)}</h2>
        ${p.avatar.title !== 'none' ? `<span class="badge accent" data-i18n="title_${esc(p.avatar.title)}"></span>` : ''}
        <div class="profile-stats">${stat(icon('flame', 20) + p.streak.current, 'daily_streak', ' class="flame"')}${stat(p.streak.best, 'best_streak')}${stat(p.points, 'points')}${stat(done + '/' + p.achievements.length, 'rewards')}</div>
        <div class="follow-stats">${followStat(p, 'followers')}${followStat(p, 'following')}</div>
      </div>
      ${p.me ? `<div class="profile-actions"><a class="btn primary" href="${WN.skinler}">${icon('palette')}<span data-i18n="skins"></span></a>
        ${p.admin ? `<button type="button" class="btn ${p.unlock_all ? 'primary' : ''}" id="unlockAllBtn" aria-pressed="${p.unlock_all}">
          ${icon(p.unlock_all ? 'unlock' : 'lock')}<span data-i18n="${p.unlock_all ? 'unlock_all_off' : 'unlock_all_on'}"></span></button>` : ''}
        <a class="btn" href="notebook.html">${icon('book')}<span data-i18n="nav_notebook"></span></a></div>`
        : WN.isMember() ? `<div class="profile-actions">${WN.followButton(p)}<a class="btn small" href="challenges.html?invite=${encodeURIComponent(p.username)}" data-i18n="challenge_friend"></a></div>` : ''}</div>
    </section>`;
  }

  function rewardsCard(p) {
    const order = { easy: 0, medium: 1, hard: 2 };
    const list = p.achievements.slice().sort((a, b) => order[a.level] - order[b.level]);
    const gifts = id => p.items.filter(i => i[2] === id).map(([slot, item]) => `<span data-i18n="item_${slot}_${item}"></span>`).join(' + ');
    return `<section class="card" id="rewards"><h2 data-i18n="rewards"></h2>
      ${p.season_titles.length ? `<p class="muted small" data-i18n="season_titles_label"></p><div class="season-titles">${p.season_titles.map(i => `<span class="badge accent" data-i18n="title_${esc(i)}"></span>`).join('')}</div>` : ''}
      ${p.unlock_all ? '<p class="badge accent" data-i18n="unlock_all_note"></p>' : ''}
      
      <div class="achievements">${list.map(a => `<div class="ach ${a.unlocked ? 'done' : ''}"><div class="ach-icon">${icon(a.unlocked ? 'trophy' : 'lock', 22)}</div>
        <div class="ach-body"><div class="ach-title"><b data-i18n="ach_${a.id}"></b><span class="lvl lvl-${a.level}" data-i18n="lvl_${a.level}"></span></div>
        <small class="muted">${gifts(a.id)}</small>
        <div class="progress" title="${a.progress}/${a.target}"><span style="--w: ${(a.progress / a.target).toFixed(3)}"></span></div>
        <small class="muted">${a.progress} / ${a.target}</small></div></div>`).join('')}</div></section>`;
  }

  function challengesCard(p) {
    const c = p.challenges;
    const line = (key, n) => `<span data-i18n="${key}"></span>: <b>${n}</b>`;
    return `<section class="card" id="challenges"><div class="card-head"><h2 data-i18n="challenges"></h2>
        ${p.me ? '<a class="btn small" href="challenges.html" data-i18n="see_all"></a>' : ''}</div>
      <div class="stat-row">${box(c.played, 'ch_played')}${box(c.won, 'ch_won')}${box(c.draw, 'ch_draw')}${box(c.lost, 'ch_lost')}</div>
      <p class="muted small">${line('ch_active', c.active)} · ${line('ch_rounds', c.rounds)} · ${line('ch_round_wins', c.round_wins)}</p></section>`;
  }

  function statsCard(p) {
    const s = p.stats, daily = view.tab === 'daily', max = Math.max(1, ...s.dist);
    const up = r => r.answer.toLocaleUpperCase(r.lang === 'tr' ? 'tr-TR' : 'en-US');
    return `<section class="card" id="stats"><div class="card-head"><nav class="tabs">${['daily', 'unlimited'].map(m =>
        `<a href="#stats" data-tab="${m}" class="${view.tab === m ? 'active' : ''}" data-i18n="mode_${m}"></a>`).join('')}</nav>
        <form class="filters"><select name="lang" aria-label="lang">${Object.entries(LANGS).map(([v, k]) => `<option value="${v}"${view.lang === v ? ' selected' : ''} data-i18n="${k}"></option>`).join('')}</select></form></div>
      <div class="stat-row">${box(s.played, 'played')}${box('%' + s.win_rate, 'win_rate')}${box(s.streak, daily ? 'streak_days' : 'streak')}${box(s.best, 'best_streak')}</div>
      <h3 data-i18n="distribution"></h3>
      <div class="dist">${s.dist.map((n, i) => `<div class="dist-row"><span>${i + 1}</span><i style="--w: ${(n / max).toFixed(3)}">${n}</i></div>`).join('')}</div>
      <h3 data-i18n="recent_games"></h3>
      ${p.recent.length ? `<div class="table-wrap"><table class="table"><thead><tr>${['date', 'lang', 'word', 'result'].concat(daily ? 'points' : []).map(k => `<th data-i18n="${k}"></th>`).join('')}</tr></thead><tbody>
        ${p.recent.map(r => `<tr><td>${WN.day(r.date)}</td><td>${r.lang.toUpperCase()}${r.hard ? ' · <span data-i18n="hard_short"></span>' : ''}</td><td class="mono">${r.answer ? esc(up(r)) : '?????'}</td>
          <td>${WN.resultMark(r)}</td>${daily ? `<td>${r.points}</td>` : ''}</tr>`).join('')}</tbody></table></div>`
        : WN.emptyNote(view.lang ? 'filter_no_match' : 'no_games')}</section>`;
  }

  async function load() {
    try {
      const p = await WN.rpc('get_profile', { username: name, tab: view.tab, lang: view.lang });
      if (!p || p.ok) return p;
      root.innerHTML = `<section class="card">${WN.emptyNote(p.error, ['search.html', 'search_users', 'search'], 'sad')}</section>`;
      root.querySelector('p').dataset.i18nParams = JSON.stringify({ u: '@' + name });
      WN.paint(root);
      return null;
    } catch (e) {
      WN.show(messages, 'err_network');
      return null;
    }
  }

  function drawStats(p) {
    const old = document.getElementById('stats');
    old.outerHTML = statsCard(p);
    const card = document.getElementById('stats');
    const change = async () => { const next = await load(); if (next) drawStats(next); };
    card.querySelectorAll('[data-tab]').forEach(a => a.addEventListener('click', e => {
      e.preventDefault();
      view.tab = a.dataset.tab;
      view.lang = savedLang();
      change();
    }));
    card.querySelector('select').addEventListener('change', e => {
      view.lang = e.target.value;
      WN.store.set(storeKey(), { lang: view.lang });
      change();
    });
    WN.paint(card);
  }

  load().then(p => {
    if (!p) return;
    root.innerHTML = headCard(p) + challengesCard(p) + rewardsCard(p) + '<section id="stats"></section>';
    drawStats(p);
    WN.paint(root);
    WN.skinProfil(document.getElementById('profileHead'), p.avatar);
    if (p.admin) setupUnlock(p);
    const target = ['#rewards', '#stats', '#challenges'].includes(location.hash) && document.querySelector(location.hash);
    if (target) target.scrollIntoView({ block: 'start' });
  });

  // Yönetici: başarım beklemeden bütün parçaları dener. Kayıttan sonra üst menüdeki avatar da yenilensin.
  function setupUnlock(p) {
    const button = document.getElementById('unlockAllBtn');
    if (button) button.addEventListener('click', async () => {
      button.disabled = true;
      try {
        const res = await WN.rpc('set_unlock_all', { enabled: !p.unlock_all });
        if (!res) return;
        if (!res.ok) return WN.show(messages, res.error);
        WN.busy = true;
        await WN.loadMe();
        WN.flash({ key: p.unlock_all ? 'msg_unlock_all_off' : 'msg_unlock_all_on' });
        WN.go('profile.html', true);
      } catch (e) { WN.show(messages, 'err_network'); }
      finally { button.disabled = false; }
    });
  }
})();
