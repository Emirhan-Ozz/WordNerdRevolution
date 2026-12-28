// Sayfa iskeletinin geri kalanı: bir seferlik mesajlar, form yardımcıları, boş liste notu.
(function () {
  const { icon, esc } = WN;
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

  WN.bindLogout = box => box.querySelectorAll('[data-logout]').forEach(form => WN.onSubmit(form, async () => {
    await WN.signOut();
    WN.go('index.html');
  }));
  WN.bindLogout(document);
})();
