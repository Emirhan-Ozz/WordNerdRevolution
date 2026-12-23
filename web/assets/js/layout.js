// Ortak sayfa iskeleti: üst menü, bir seferlik mesajlar, form yardımcıları. common.js'ten önce yüklenir.
(function () {
  const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  WN.esc = esc;
  const me = WN.me;
  const member = WN.isMember();
  const admin = member && me.role === 'admin';
  const page = (location.pathname.split('/').pop() || 'index.html').replace('challenge.html', 'challenges.html');

  const avatar = size => `<span class="avatar" style="width:${size}px;height:${size}px" data-avatar="${esc(JSON.stringify(me.avatar || {}))}"></span>`;
  const link = (href, key, tr) => `<a href="${href}" class="${page === href ? 'active' : ''}" data-i18n="${key}">${tr}</a>`;
  const pop = (href, ico, key, tr) => `<a class="pop-link pp-link" href="${href}" role="menuitem"><span class="pp-ico" aria-hidden="true">${ico}</span><span data-i18n="${key}">${tr}</span></a>`;
  const setting = (hash, key, tr, cls = '') => `<a class="pop-link${cls}" href="settings.html#${hash}" role="menuitem" data-i18n="${key}">${tr}</a>`;
  const CB = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor"/></svg>';
  const EXIT = '<svg class="ico-logout" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path class="door" d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><g class="arrow"><path d="M3 12h11M10 8l4 4-4 4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></g></svg> <span data-i18n="logout">Çıkış</span>';
  const GEAR = '<svg class="ico-gear" viewBox="0 0 24 24" width="19" height="19" aria-hidden="true"><path d="M19.4 13.5a7.6 7.6 0 0 0 0-3l2-1.6-2-3.4-2.4 1a7.5 7.5 0 0 0-2.6-1.5L14 2.4h-4l-.4 2.6A7.5 7.5 0 0 0 7 6.5l-2.4-1-2 3.4 2 1.6a7.6 7.6 0 0 0 0 3l-2 1.6 2 3.4 2.4-1a7.5 7.5 0 0 0 2.6 1.5l.4 2.6h4l.4-2.6a7.5 7.5 0 0 0 2.6-1.5l2.4 1 2-3.4z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>';
  const THEMES = [['classic', 'Klasik'], ['classic-dark', 'Klasik Koyu'], ['aqua', 'Okyanus'], ['neon', 'Neon'], ['granite', 'Granit'],
    ['chill', 'Toprak'], ['ruby', 'Yakut'], ['forest', 'Orman'], ['retro', 'Retro Dalga'], ['gold', 'Altın'], ['stardust', 'Yıldız Tozu']];

  const guestTools = () => `<span class="who guest-who" title="Misafir" data-i18n-title="guest">${avatar(30)}<span>@${esc(me.username)}</span></span>
    <a class="btn small primary" href="register.html" data-i18n="register_link">Kayıt ol</a>
    <form class="logout-form" data-logout><button class="btn small ghost logout-btn" title="Çıkış" data-i18n-title="logout">${EXIT}</button></form>`;

  // Zilin içini social.js doldurur.
  const BELL = '<svg class="ico-bell" viewBox="0 0 24 24" width="19" height="19" aria-hidden="true"><path d="M12 3.2a5.6 5.6 0 0 0-5.6 5.6v3.6c0 .9-.4 1.8-1 2.4l-.9 1h15l-.9-1c-.6-.6-1-1.5-1-2.4V8.8A5.6 5.6 0 0 0 12 3.2z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path class="clapper" d="M9.8 18.8a2.3 2.3 0 0 0 4.4 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  const memberTools = () => `<div class="tool-menu">
      <a class="icon-btn labeled" href="notifications.html" title="Bildirimler" data-i18n-title="notifications" aria-label="Bildirimler"><span class="bell" id="bell">${BELL}</span><span class="tool-label" data-i18n="notifications">Bildirimler</span></a>
      <div class="tool-pop notif-pop" role="menu">
        <b class="pop-title" data-i18n="notifications">Bildirimler</b>
        <div id="bellList"></div>
        <a class="pop-more" href="notifications.html" data-i18n="notif_more">Tümünü gör</a>
      </div>
    </div>
    <div class="tool-menu">
      <a class="who" href="profile.html" title="Profil" data-i18n-title="nav_profile">${avatar(30)}<span>@${esc(me.username)}</span></a>
      <div class="tool-pop profile-pop" role="menu">
        <div class="pp-head">${avatar(40)}<div><b>@${esc(me.username)}</b></div></div>
        ${pop('profile.html', '👤', 'pm_profile', 'Profilim')}${pop('profile.html#avatar', '🎨', 'edit_avatar', 'Avatarı düzenle')}
        ${pop('profile.html#rewards', '🏆', 'rewards', 'Ödüller')}${pop('profile.html#stats', '📊', 'pm_stats', 'İstatistiklerim')}
        ${pop('challenges.html', '⚔️', 'challenges', 'Meydan okumalar')}${pop('notebook.html', '📒', 'nav_notebook', 'Kelime defteri')}
        ${pop('follows.html', '👥', 'pm_follows', 'Takipçilerim')}
      </div>
    </div>
    <div class="tool-menu">
      <a class="icon-btn labeled settings-btn" href="settings.html" title="Ayarlar" data-i18n-title="settings" aria-label="Ayarlar">${GEAR}<span class="tool-label" data-i18n="settings">Ayarlar</span></a>
      <div class="tool-pop settings-pop" role="menu">
        <b class="pop-title" data-i18n="prefs_title">Tercihler</b>
        <div class="pop-pref"><span>${CB} <span data-i18n="cb_short">Renk körü</span></span>
          <button id="colorblindBtn" class="pref-switch" type="button" role="switch" aria-pressed="false" title="Renk körü modu" data-i18n-title="colorblind_mode" aria-label="Renk körü modu"></button></div>
        <div class="pop-pref"><span><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" fill="none" stroke="currentColor" stroke-width="1.6"/></svg> <span data-i18n="ui_language">Arayüz dili</span></span>
          <button id="uiLangBtn" class="btn small lang-btn" type="button" title="Arayüz dili" data-i18n-title="ui_language">TR</button></div>
        <b class="pop-title pop-title-sep" data-i18n="settings">Ayarlar</b>
        ${admin ? '' : setting('username', 'change_username', 'Kullanıcı adını değiştir')}
        ${setting('password', 'change_password', 'Şifre değiştir')}${setting('recovery', 'recovery_title', 'Kurtarma kodu')}
        ${setting('sessions', 'sessions_title', 'Diğer cihazlar')}
        <a class="pop-link" href="profile.html#avatar" role="menuitem" data-i18n="edit_avatar">Avatarı düzenle</a>
        ${admin ? '' : setting('delete', 'delete_account', 'Hesabı sil', ' danger')}
        <a class="pop-more" href="settings.html" data-i18n="settings_all">Tüm ayarlar</a>
        <form class="pop-logout" data-logout><button class="pop-link logout-btn" role="menuitem">${EXIT}</button></form>
      </div>
    </div>`;

  document.body.insertAdjacentHTML('afterbegin', `<div class="theme-fx" aria-hidden="true">${'<i></i>'.repeat(24)}</div>
<header class="topbar">
  <a class="brand" href="index.html"><span class="nerdy brand-nerdy" data-anim="flick" aria-hidden="true"><b></b><i></i><em class="nerdy-tile"></em></span><span class="brand-text">Word<span>Nerd</span></span></a>
  ${me ? `<nav class="nav">${link('index.html', 'nav_play', 'Oyna')}${link('challenges.html', 'nav_challenges', 'Meydan oku')}${link('leaderboard.html', 'nav_leaderboard', 'Liderlik')}</nav>
  <form class="search-box" action="search.html" role="search"><input name="q" maxlength="30" placeholder="@kullanıcı ara" data-i18n-placeholder="search_placeholder" aria-label="Kullanıcı ara" data-i18n-title="search_users" data-suggest="users"></form>` : ''}
  <div class="tools">
    <select id="themeSelect" title="Tema" data-i18n-title="theme">${THEMES.map(([v, tr]) => `<option value="${v}" data-i18n="theme_${v.replace('-', '_')}">${tr}</option>`).join('')}</select>
    ${member ? '' : `<button id="colorblindBtn" class="btn small" type="button" aria-pressed="false" title="Renk körü modu" data-i18n-title="colorblind_mode" aria-label="Renk körü modu">${CB}<span class="tool-label" data-i18n="cb_short">Renk körü</span></button>
    <button id="uiLangBtn" class="btn small lang-btn" type="button" title="Arayüz dili" data-i18n-title="ui_language">TR</button>`}
    ${member ? memberTools() : me ? guestTools() : ''}
  </div>
</header>`);

  if (admin) {
    const tab = (id, tr) => `<a href="admin.html?tab=${id}" data-i18n="tab_${id}">${tr}</a>`;
    document.querySelector('.footer').insertAdjacentHTML('afterend', `<nav class="admin-fab" aria-label="Yönetim">
  <div class="admin-fab-menu">${tab('words', 'Kelimeler')}${tab('dict', 'Sözlük kontrolü')}${tab('users', 'Kullanıcılar')}${tab('scores', 'Skorlar')}${tab('backup', 'Yedekleme')}</div>
  <a class="admin-fab-btn" href="admin.html" title="Yönetim paneli" data-i18n-title="admin_title"><span aria-hidden="true">🛠️</span> <span data-i18n="nav_admin">Yönetim</span></a>
</nav>`);
  }

  // ---------------------------------------------------------------- mesajlar ve formlar

  WN.alertBox = (key, type = 'error') => `<div class="alert ${type}" data-i18n="${esc(key)}">${esc(WN.t(key))}</div>`;
  WN.recoveryBox = code => `<div class="alert success recovery-box"><span data-i18n="recovery_show">${esc(WN.t('recovery_show'))}</span><b class="mono recovery-code">${esc(code)}</b></div>`;
  WN.show = (el, key, type) => { el.innerHTML = key ? WN.alertBox(key, type) : ''; };

  const flash = WN.shownFlash = WN.takeFlash();
  if (flash) {
    document.getElementById('messages').innerHTML =
      (flash.key ? WN.alertBox(flash.key, flash.type || 'success') : '') + (flash.code ? WN.recoveryBox(flash.code) : '');
  }

  // Gönderim sürerken düğmeyi kilitler; handler alanları nesne olarak alır.
  WN.onSubmit = (form, handler) => form.addEventListener('submit', async e => {
    e.preventDefault();
    const btn = form.querySelector('button:not([type="button"])');
    if (btn.disabled) return;
    btn.disabled = true;
    try { await handler(Object.fromEntries(new FormData(form))); }
    finally { btn.disabled = false; }
  });

  document.querySelectorAll('[data-logout]').forEach(form => WN.onSubmit(form, async () => {
    await WN.signOut();
    location.href = 'login.html';
  }));

  WN.guestForm = (form, message) => {
    if (WN.me) { form.hidden = true; return; }
    WN.onSubmit(form, async () => {
      WN.busy = true;
      const res = await WN.call('guest');
      const error = res.error || await WN.signIn(res.username, res.password);
      if (error) return WN.show(message, error);
      location.href = WN.landing();
    });
  };

  // Üye zaten girmişse giriş/kayıt formu yerine hesabı gösterir.
  WN.alreadyIn = to => {
    if (!member) return false;
    const box = document.getElementById('authBox');
    box.className = '';
    box.innerHTML = `<section class="card auth">
      <h2 data-i18n="already_title">Zaten giriş yapılmış</h2>
      <p><span data-i18n="already_as">Bu tarayıcıda şu hesapla giriş yapılmış:</span> <b>@${esc(me.username)}</b>
        ${admin ? '<span class="badge" data-i18n="role_admin">yönetici</span>' : ''}</p>
      <p class="muted" data-i18n="already_hint">Bu hesap senin değilse çıkış yap.</p>
      <div class="denied-actions"><a class="btn" href="${esc(WN.landing())}" data-i18n="already_continue">Bu hesapla devam et</a>
        <form><button class="btn primary" data-i18n="already_logout">Çıkış yap</button></form></div></section>`;
    WN.onSubmit(box.querySelector('form'), async () => { await WN.signOut(); location.href = to; });
    return true;
  };
})();
