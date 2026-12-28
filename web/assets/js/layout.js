// <body> etiketinin ilk satırı: tema sahnesi ve üst menü. Sayfa çizilmeden önce çalıştığı için menü sonradan belirmez.
// Kullanıcıyı boot.js'in okuduğu özetten (WN.me) bilir; zilin içini social.js doldurur.
(function () {
  const { icon, esc, me } = WN;
  const member = WN.isMember();
  const page = WN.page.replace('challenge.html', 'challenges.html').replace('timed.html', 'index.html');
  const THEMES = [['classic', 'Klasik'], ['classic-dark', 'Klasik Koyu'], ['aqua', 'Okyanus'], ['neon', 'Neon'], ['granite', 'Granit'],
    ['chill', 'Toprak'], ['ruby', 'Yakut'], ['forest', 'Orman'], ['retro', 'Retro Dalga'], ['gold', 'Altın'], ['stardust', 'Yıldız Tozu'],
    ['ekim29', '29 Ekim'], ['nisan23', '23 Nisan'], ['xmas', 'X-mas']];

  const nav = (href, key, tr, ico) => `<a href="${href}"${page === href ? ' class="active" aria-current="page"' : ''} title="${tr}" data-i18n-title="${key}">${icon(ico, 20)}<span data-i18n="${key}">${tr}</span></a>`;
  const pop = (href, ico, key, tr) => `<a class="pop-link" href="${href}">${icon(ico)}<span data-i18n="${key}">${tr}</span></a>`;
  const langBtn = '<button type="button" class="btn small lang-btn" data-ui-lang></button>';

  // Bu tarayıcıda saklanan açık/kapalı tercihler (common.js'teki WN.prefs). settings.html aynı satırları açıklamasıyla gösterir.
  const PREFS = [
    ['lockGrey', 'keyoff', 'pref_grey', 'Gri harfleri kilitle', 'pref_grey_hint', 'Kelimede olmadığı belli olan harfler yazılamaz. Kapalıyken istediğin harfi yazabilirsin.'],
    // Telefon klavyesi yalnızca dokunmatik cihazda bir şey değiştirir (play.js).
    ...(matchMedia('(pointer: coarse)').matches ? [['phoneKeys', 'keys', 'keys_phone', 'Telefon klavyesi', 'keys_phone_hint', 'Oyunda telefonunun kendi klavyesiyle yazarsın.']] : []),
    ['sound', 'sound', 'pref_sound', 'Ses ve titreşim', 'pref_sound_hint', 'Tuşlarda ve kareler dönerken kısa sesler; telefonda hafif titreşim.'],
    ['colorblind', 'contrast', 'cb_short', 'Renk körü modu', 'colorblind_mode', 'Turuncu ve mavi renkler, karelerde işaret (● doğru yer, ○ yanlış yer).'],
    ['holidayThemes', 'calendar', 'pref_holiday', 'Özel gün temalarını aç', 'pref_holiday_hint', '29 Ekim, 23 Nisan ve X-mas (24-31 Aralık) temaları yılın her günü seçilebilir. Kapalıyken yalnızca kendi günlerinde çıkar.'],
    ['nerdy', 'spark', 'pref_nerdy', 'Nerdy gezinsin', 'pref_nerdy_hint', 'Nerdy kartların arkasından bakar, sayfanın altında yürür ve ara sıra ipucu verir.'],
    ['askExit', 'door', 'pref_exit', 'Çıkarken sor', 'pref_exit_hint', 'Sekmeyi ya da pencereyi kapatırken onay ister.'],
  ];
  WN.prefRows = hints => PREFS.map(([pref, ico, key, tr, hintKey, hint]) => {
    const id = 'pref-' + pref + (hints ? '-page' : '');
    return `<div class="pref-row">${icon(ico)}<span class="pref-text"><span id="${id}" data-i18n="${key}">${tr}</span>${hints ? `<small class="muted" data-i18n="${hintKey}">${hint}</small>` : ''}</span>
      <button type="button" class="switch" role="switch" aria-checked="false" data-pref="${pref}" aria-labelledby="${id}"></button></div>`;
  }).join('');

  // Çıkış düğmesi hem profil hem ayarlar menüsünde; page.js data-logout formlarını çalıştırır.
  const logout = () => `<form class="pop-logout" data-logout${member ? '' : ' data-confirm="guest_logout_text" data-confirm-title="guest_logout_title" data-confirm-ok="logout"'}>
      <button class="pop-link danger">${icon('door')}<span data-i18n="logout">Çıkış yap</span></button></form>`;

  const bellMenu = () => `<div class="tool-menu">
      <a class="icon-btn" id="bell" href="notifications.html" title="Bildirimler" data-i18n-title="notifications" aria-label="Bildirimler">${icon('bell', 20)}</a>
      <div class="tool-pop notif-pop">
        <b class="pop-title" data-i18n="notifications">Bildirimler</b>
        <div id="bellList"></div>
        <a class="pop-more" href="notifications.html" data-i18n="notif_more">Tümünü gör</a>
      </div>
    </div>`;

  const profileMenu = () => `<div class="tool-menu">
      <a class="who" href="profile.html" title="Profil" data-i18n-title="nav_profile" aria-label="Profil">${WN.avatarTag(me.avatar, 34)}</a>
      <div class="tool-pop profile-pop">
        <div class="pp-head">${WN.avatarTag(me.avatar, 44)}<div><b>@${esc(me.username)}</b>${me.avatar && me.avatar.title && me.avatar.title !== 'none'
          ? `<small class="muted" data-i18n="title_${esc(me.avatar.title)}"></small>` : ''}</div></div>
        ${pop('profile.html', 'user', 'pm_profile', 'Profilim')}${pop('profile.html#avatar', 'palette', 'edit_avatar', 'Avatarı düzenle')}
        ${pop('profile.html#rewards', 'trophy', 'rewards', 'Ödüller')}${pop('profile.html#stats', 'chart', 'pm_stats', 'İstatistiklerim')}
        ${pop('challenges.html', 'swords', 'challenges', 'Meydan okumalar')}${pop('notebook.html', 'book', 'nav_notebook', 'Kelime defteri')}
        ${pop('follows.html', 'users', 'pm_follows', 'Takipçilerim')}
        ${logout()}
      </div>
    </div>`;

  // Misafir hesabı sayfa açıkken oluşunca signin.js bunları menüye sonradan ekler; bu yüzden kullanıcı o anki WN.me'dir.
  const guestMenu = (me = WN.me) => `<div class="tool-menu guest-menu">
      <button type="button" class="who guest-who" title="Misafir" data-i18n-title="guest" aria-label="Misafir">${WN.avatarTag(me.avatar, 30)}<span>@${esc(me.username)}</span></button>
      <div class="tool-pop profile-pop">
        <div class="pp-head">${WN.avatarTag(me.avatar, 44)}<div><b>@${esc(me.username)}</b><small class="muted" data-i18n="guest">Misafir</small></div></div>
        ${logout()}
      </div>
    </div>`;

  const settingsMenu = () => `<div class="tool-menu">
      <button type="button" class="icon-btn gear-btn" title="Ayarlar" data-i18n-title="settings" aria-label="Ayarlar">${icon('gear', 20)}</button>
      <div class="tool-pop settings-pop">
        <b class="pop-title" data-i18n="prefs_title">Tercihler</b>
        <div class="pref-row theme-slot">${icon('palette')}<span class="pref-text" data-i18n="theme">Tema</span></div>
        ${WN.prefRows()}
        <div class="pref-row">${icon('globe')}<span class="pref-text" data-i18n="ui_language">Arayüz dili</span>${langBtn}</div>
        ${member ? `<b class="pop-title sep" data-i18n="settings_account">Hesap</b>
          ${me.role === 'admin' ? '' : pop('settings.html#username', 'user', 'change_username', 'Kullanıcı adını değiştir')}
          ${pop('settings.html#password', 'key', 'change_password', 'Şifre değiştir')}${pop('settings.html#recovery', 'life', 'recovery_title', 'Kurtarma kodu')}
          ${pop('settings.html#sessions', 'laptop', 'sessions_title', 'Diğer cihazlar')}
          <a class="pop-more" href="settings.html" data-i18n="settings_all">Tüm ayarlar</a>` : ''}
        ${me ? logout() : ''}
      </div>
    </div>`;

  WN.guestTools = () => `${guestMenu()}<a class="btn small primary" href="register.html" data-i18n="register_link">Kayıt ol</a>`;
  WN.logoutRow = logout;

  document.currentScript.insertAdjacentHTML('beforebegin', `<a class="skip" href="#main" data-i18n="skip">İçeriğe geç</a>
<div class="theme-fx" aria-hidden="true"></div>
<header class="topbar">
  <a class="brand" href="index.html" aria-label="WordNerd">${WN.nerdyTag('idle', 'brand-nerdy')}<span class="brand-text">Word<span>Nerd</span></span></a>
  <nav class="nav" aria-label="Menü" data-i18n-aria="nav_label">${nav('index.html', 'nav_play', 'Oyna', 'play')}${nav('challenges.html', 'nav_challenges', 'Meydan oku', 'swords')}${nav('leaderboard.html', 'nav_leaderboard', 'Liderlik', 'trophy')}</nav>
  ${me ? `<form class="search-box" action="search.html" role="search">${icon('search', 16)}
    <input name="q" maxlength="30" placeholder="@kullanıcı ara" data-i18n-placeholder="search_placeholder" aria-label="Kullanıcı ara" data-i18n-aria="search_users" data-suggest="users"></form>` : ''}
  <div class="tools">
    <select id="themeSelect" title="Tema" data-i18n-title="theme">${THEMES.map(([v, tr]) => `<option value="${v}" data-i18n="theme_${v.replace('-', '_')}">${tr}</option>`).join('')}</select>
    <button type="button" class="icon-btn view-btn" title="Yalnızca temayı göster" data-i18n-title="view_theme" aria-label="Yalnızca temayı göster">${icon('eye', 20)}${icon('eyeoff', 20)}</button>
    ${me ? `<a class="icon-btn search-link" href="search.html" title="Ara" data-i18n-title="search_users" aria-label="Kullanıcı ara">${icon('search', 20)}</a>` : langBtn}
    ${member ? bellMenu() + profileMenu() : me ? WN.guestTools() : '<a class="btn small primary signin-btn" href="login.html" data-i18n="login_btn">Giriş yap</a>'}
    ${settingsMenu()}
  </div>
</header>`);
  WN.scene(document.documentElement.dataset.theme);
  // HouseNerd'deki oyunlarla ortak arkadaş listesi. Dosyası o depodadır (oyunlar/ortak/js/wordnerd.js); iki site aynı adreste durduğu için kayıt ortaktır.
  if (location.pathname.startsWith('/WordNerdRevolution/')) document.addEventListener('DOMContentLoaded', () => import('/HouseNerd/oyunlar/ortak/js/wordnerd.js').catch(() => { }));
})();
