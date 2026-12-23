// Profil sayfası: istatistik, başarımlar, avatar düzenleyici. Kilitleri sunucu denetler; buradaki yalnızca görünüm.
(function () {
  const query = new URLSearchParams(location.search);
  const name = query.get('u');
  if (!(name ? WN.requireLogin() : WN.requireMember())) return;
  const esc = WN.esc;
  const root = document.getElementById('profile');
  const messages = document.getElementById('messages');
  const COLOR_SLOTS = ['skin', 'hairColor', 'bg'];
  const SHAPE_SLOTS = ['hair', 'face', 'outfit', 'hat', 'glasses'];
  const LANGS = { '': 'all_langs', tr: 'lang_tr', en: 'lang_en' };
  const view = { tab: query.get('tab') === 'unlimited' ? 'unlimited' : 'daily' };
  const storeKey = () => (name ? 'wn_profile_other_' : 'wn_profile_filter_') + view.tab;
  const savedLang = () => { const s = WN.store.get(storeKey(), {}); return s && s.lang in LANGS ? s.lang : ''; };
  view.lang = query.get('lang') in LANGS ? query.get('lang') : savedLang();

  const { avatarTag, icon } = WN;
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
      <span class="profile-banner banner-${esc(p.avatar.banner)}" id="profileBanner" aria-hidden="true"></span>
      <div class="profile-avatar">${avatarTag(p.avatar, 120)}</div>
      <div class="profile-info"><h2>@${esc(p.username)}</h2>
        ${p.avatar.title !== 'none' ? `<span class="badge accent" data-i18n="title_${esc(p.avatar.title)}"></span>` : ''}
        <div class="profile-stats">${stat(icon('flame', 20) + p.streak.current, 'daily_streak', ' class="flame"')}${stat(p.streak.best, 'best_streak')}${stat(p.points, 'points')}${stat(done + '/' + p.achievements.length, 'rewards')}</div>
        <div class="follow-stats">${followStat(p, 'followers')}${followStat(p, 'following')}</div>
      </div>
      ${p.me ? `<div class="profile-actions"><button type="button" class="btn primary" id="editAvatarBtn" aria-expanded="false" aria-controls="avatarEditor">${icon('palette')}<span data-i18n="edit_avatar"></span></button>
        ${p.admin ? `<button type="button" class="btn ${p.unlock_all ? 'primary' : ''}" id="unlockAllBtn" aria-pressed="${p.unlock_all}">
          ${icon(p.unlock_all ? 'unlock' : 'lock')}<span data-i18n="${p.unlock_all ? 'unlock_all_off' : 'unlock_all_on'}"></span></button>` : ''}
        <a class="btn" href="notebook.html">${icon('book')}<span data-i18n="nav_notebook"></span></a></div>`
        : WN.isMember() ? `<div class="profile-actions">${WN.followButton(p)}<a class="btn small" href="challenges.html?invite=${encodeURIComponent(p.username)}" data-i18n="challenge_friend"></a></div>` : ''}
    </section>`;
  }

  function editorCard(p) {
    const open = new Set(p.achievements.filter(a => a.unlocked).map(a => a.id));
    const locked = need => need && !p.unlock_all && !open.has(need);
    const items = slot => p.items.filter(i => i[0] === slot);
    const option = (slot, item, need, inner) => `<label class="opt ${locked(need) ? 'locked' : ''}" ${locked(need) ? `data-need="${need}"` : ''} data-i18n-title="item_${slot}_${item}">
      <input type="radio" name="avatar[${slot}]" value="${item}"${p.avatar[slot] === item ? ' checked' : ''}${locked(need) ? ' disabled' : ''}>${inner}
      ${locked(need) ? `<span class="lock">${icon('lock', 12)}</span>` : ''}</label>`;
    const group = slot => `<fieldset class="opt-group"><legend data-i18n="slot_${slot}"></legend><div class="opts ${COLOR_SLOTS.includes(slot) ? 'swatches' : 'thumbs'}">
      ${items(slot).map(([, item, need]) => option(slot, item, need, `<span class="${COLOR_SLOTS.includes(slot) ? 'swatch' : 'avatar thumb'}" data-slot="${slot}" data-item="${item}"></span>`)).join('')}</div></fieldset>`;
    const title = (item, off) => `<option value="${esc(item)}"${p.avatar.title === item ? ' selected' : ''}${off ? ' disabled' : ''} data-i18n="title_${esc(item)}"></option>`;
    return `<section class="card" id="avatarEditor" hidden><div class="card-head"><h2 data-i18n="edit_avatar"></h2></div>
      <form class="avatar-editor" id="avatarForm">
        <div class="editor-preview"><span class="avatar" id="avatarPreview" style="width:160px;height:160px" data-avatar="{}"></span></div>
        <div class="editor-options">${COLOR_SLOTS.concat(SHAPE_SLOTS).map(group).join('')}
          <fieldset class="opt-group banner-group"><legend data-i18n="slot_banner"></legend><div class="opts banners">
            ${items('banner').map(([, item, need]) => option('banner', item, need, `<span class="banner-swatch"><span class="profile-banner banner-${item}"></span></span>`)).join('')}</div></fieldset>
          <fieldset class="opt-group"><legend data-i18n="slot_title"></legend><select name="avatar[title]">
            ${p.season_titles.map(i => title(i)).join('')}${items('title').map(([, item, need]) => title(item, locked(need))).join('')}</select></fieldset></div>
        <div class="editor-actions"><button class="btn primary" data-i18n="save"></button>
          <button type="button" class="btn ghost" id="cancelAvatarBtn" data-i18n="cancel"></button></div>
      </form></section>`;
  }

  function rewardsCard(p) {
    const order = { easy: 0, medium: 1, hard: 2 };
    const list = p.achievements.slice().sort((a, b) => order[a.level] - order[b.level]);
    const gifts = id => p.items.filter(i => i[2] === id).map(([slot, item]) => `<span data-i18n="item_${slot}_${item}"></span>`).join(' + ');
    return `<section class="card" id="rewards"><h2 data-i18n="rewards"></h2>
      ${p.season_titles.length ? `<p class="muted small" data-i18n="season_titles_label"></p><div class="season-titles">${p.season_titles.map(i => `<span class="badge accent" data-i18n="title_${esc(i)}"></span>`).join('')}</div>` : ''}
      ${p.unlock_all ? '<p class="badge accent" data-i18n="unlock_all_note"></p>' : ''}
      <p class="muted" data-i18n="rewards_hint"></p>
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
    root.innerHTML = headCard(p) + (p.me ? editorCard(p) : '') + challengesCard(p) + rewardsCard(p) + '<section id="stats"></section>';
    drawStats(p);
    WN.paint(root);
    if (p.me) setupEditor(p);
    const target = ['#rewards', '#stats', '#challenges'].includes(location.hash) && document.querySelector(location.hash);
    if (target) target.scrollIntoView({ block: 'start' });
  });

  function setupEditor(p) {
    const editor = document.getElementById('avatarEditor');
    const form = document.getElementById('avatarForm');
    const preview = document.getElementById('avatarPreview');

    // Kayıttan sonra üst menüdeki avatar da yenilensin.
    const finish = async (res, key) => {
      if (!res) return;
      if (!res.ok) return WN.show(messages, res.error);
      WN.busy = true;
      await WN.loadMe();
      WN.flash({ key });
      WN.go('profile.html', true);
    };
    const run = async (fn, args, key) => { try { await finish(await WN.rpc(fn, args), key); } catch (e) { WN.show(messages, 'err_network'); } };
    WN.onSubmit(form, () => run('save_avatar', { avatar: current() }, 'msg_avatar_saved'));
    const unlock = document.getElementById('unlockAllBtn');
    if (unlock) unlock.addEventListener('click', () => run('set_unlock_all', { enabled: !p.unlock_all }, p.unlock_all ? 'msg_unlock_all_off' : 'msg_unlock_all_on'));

    const openBtn = document.getElementById('editAvatarBtn');
    let drawn = false;
    WN.guardForm(form);
    function open() {
      editor.hidden = false;
      openBtn.setAttribute('aria-expanded', 'true');
      if (!drawn) { drawn = true; update(); } // yüz kadar küçük avatar yalnızca düzenleyici açılınca çizilir
      setTimeout(() => editor.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
    }
    async function close() {
      if (WN.isDirty(form) && !await WN.askDiscard()) return;
      form.reset();
      update();
      editor.hidden = true;
      openBtn.setAttribute('aria-expanded', 'false');
      openBtn.focus();
    }
    openBtn.addEventListener('click', open);
    document.getElementById('cancelAvatarBtn').addEventListener('click', close);
    editor.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
    // Profil menüsündeki profile.html#avatar düzenleyiciyi doğrudan açar.
    const fromHash = () => { if (location.hash === '#avatar') open(); };
    window.addEventListener('hashchange', fromHash);

    form.querySelectorAll('.swatch').forEach(el => {
      if (el.dataset.slot === 'bg') {
        el.style.background = WN.avatarBgCss(el.dataset.item);
      } else {
        const map = { skin: WN.avatarColors.SKIN, hairColor: WN.avatarColors.HAIR }[el.dataset.slot];
        el.style.background = map[el.dataset.item];
      }
    });

    function lockTitles() {
      form.querySelectorAll('.opt.locked').forEach(el => {
        el.title = WN.t('locked_by', { a: WN.t('ach_' + el.dataset.need) });
      });
      form.querySelectorAll('select option:disabled').forEach(opt => {
        opt.textContent = WN.t(opt.dataset.i18n) + ' 🔒';
      });
    }

    function current() {
      const data = {};
      new FormData(form).forEach((v, k) => {
        const m = k.match(/^avatar\[(\w+)\]$/);
        if (m) data[m[1]] = v;
      });
      return data;
    }

    function update() {
      const a = current();
      preview.dataset.avatar = JSON.stringify(a);
      form.querySelectorAll('.avatar.thumb').forEach(el => {
        const slot = el.dataset.slot;
        const extra = slot === 'hair' ? { hat: 'none' } : {};
        el.dataset.avatar = JSON.stringify(Object.assign({}, a, extra, { [slot]: el.closest('.opt').querySelector('input').value }));
      });
      WN.renderAvatars(form);
      const banner = document.getElementById('profileBanner');
      if (banner && a.banner) banner.className = 'profile-banner banner-' + a.banner;
    }

    form.addEventListener('change', update);
    document.addEventListener('wn:langchange', lockTitles);
    lockTitles();
    fromHash();
  }
})();
