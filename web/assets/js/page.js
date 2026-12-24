// Sayfa iskeletinin geri kalanı: bir seferlik mesajlar, form yardımcıları, boş liste notu, yönetim düğmesi.
(function () {
  const { icon, esc, me } = WN;
  const member = WN.isMember();
  const admin = member && me.role === 'admin';
  const params = p => (p ? ` data-i18n-params="${esc(JSON.stringify(p))}"` : '');

  WN.alertBox = (key, type = 'error', p = null) => `<div class="alert ${type}" role="${type === 'error' ? 'alert' : 'status'}"><span data-i18n="${esc(key)}"${params(p)}>${esc(WN.t(key, p))}</span>
    <button type="button" class="alert-x" data-dismiss title="${esc(WN.t('close'))}" data-i18n-title="close" aria-label="${esc(WN.t('close'))}">${icon('close', 16)}</button></div>`;
  WN.recoveryBox = code => `<div class="alert success recovery-box"><span data-i18n="recovery_show">${esc(WN.t('recovery_show'))}</span><b class="mono recovery-code">${esc(code)}</b>
    <span class="recovery-actions"><button type="button" class="btn small" data-copy="${esc(code)}">${icon('copy')}<span class="bl" data-i18n="copy">${esc(WN.t('copy'))}</span></button>
    <button type="button" class="btn small primary" data-dismiss data-i18n="recovery_noted">${esc(WN.t('recovery_noted'))}</button></span></div>`;
  WN.show = (el, key, type, p) => { el.innerHTML = key ? WN.alertBox(key, type, p) : ''; };

  // Boş listede görünen: Nerdy, bir cümle ve varsa sıradaki adım. cta: [adres, metin anahtarı, simge]
  WN.emptyNote = (key, cta, anim = 'think') => `<div class="empty-note">${WN.nerdyTag(anim)}<p data-i18n="${esc(key)}"></p>${cta
    ? `<a class="btn small primary" href="${cta[0]}">${icon(cta[2])}<span class="bl" data-i18n="${cta[1]}"></span></a>` : ''}</div>`;

  WN.resultMark = r => `<span class="mark ${r.won ? 'won' : 'lost'}">${r.won ? r.attempts : 'X'}/6</span>`;

  const flash = WN.shownFlash = WN.takeFlash();
  if (flash) {
    document.getElementById('messages').innerHTML =
      (flash.key ? WN.alertBox(flash.key, flash.type || 'success', flash.params) : '') + (flash.code ? WN.recoveryBox(flash.code) : '');
  }

  // Gönderim sürerken düğmeyi kilitler; handler alanları nesne olarak alır. data-confirm olan formda önce common.js sorar.
  WN.onSubmit = (form, handler) => form.addEventListener('submit', async e => {
    if (e.defaultPrevented) return;
    e.preventDefault();
    const btn = form.querySelector('button:not([type="button"])');
    if (btn.disabled) return;
    btn.disabled = true;
    form.classList.add('sending');
    try { await handler(Object.fromEntries(new FormData(form))); }
    finally { btn.disabled = false; form.classList.remove('sending'); }
  });

  document.querySelectorAll('[data-logout]').forEach(form => WN.onSubmit(form, async () => {
    await WN.signOut();
    WN.go('login.html');
  }));

  WN.guestForm = (form, message) => {
    if (me) { form.hidden = true; return; }
    WN.onSubmit(form, async () => {
      WN.busy = true;
      const res = await WN.call('guest');
      const error = res.error || await WN.signIn(res.username, res.password);
      if (error) return WN.show(message, error);
      WN.go(WN.landing());
    });
  };

  // Üye zaten girmişse giriş/kayıt formu yerine hesabı gösterir.
  WN.alreadyIn = to => {
    if (!member) return false;
    const box = document.getElementById('authBox');
    box.className = '';
    box.innerHTML = `<section class="card auth">
      <h2 data-i18n="already_title"></h2>
      <p><span data-i18n="already_as"></span> <b>@${esc(me.username)}</b> ${admin ? '<span class="badge" data-i18n="role_admin"></span>' : ''}</p>
      <p class="muted" data-i18n="already_hint"></p>
      <div class="denied-actions"><a class="btn" href="${esc(WN.landing())}" data-i18n="already_continue"></a>
        <form><button class="btn primary" data-i18n="already_logout"></button></form></div></section>`;
    WN.paint(box);
    WN.onSubmit(box.querySelector('form'), async () => { await WN.signOut(); WN.go(to); });
    return true;
  };

  if (admin) {
    const tab = id => `<a href="admin.html?tab=${id}" data-i18n="tab_${id}"></a>`;
    document.querySelector('.footer').insertAdjacentHTML('afterend', `<nav class="admin-fab" aria-label="Yönetim">
      <div class="admin-fab-menu">${['words', 'dict', 'users', 'scores', 'backup'].map(tab).join('')}</div>
      <a class="admin-fab-btn" href="admin.html" title="Yönetim paneli" data-i18n-title="admin_title">${icon('wrench')}<span data-i18n="nav_admin"></span></a></nav>`);
    WN.paint(document.querySelector('.admin-fab'));
  }
})();
