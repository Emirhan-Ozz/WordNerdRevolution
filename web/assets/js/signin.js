// Giriş ve kayıt penceresi, "giriş gerekli" ekranı ve misafirin sonradan menüye eklenmesi. Her sayfada, auth.js'ten hemen sonra yüklenir.
// login.html ve register.html bağlantıları da bu pencereyi açar; o iki dosya yalnızca eski ve dışarıdan gelen bağlantılar için durur.
(function () {
  const { icon } = WN;
  const field = (key, attrs, hint = '') => `<label><span data-i18n="${key}"></span><input ${attrs}>${hint ? `<small class="muted" data-i18n="${hint}"></small>` : ''}</label>`;
  const remember = `<label class="check"><input type="checkbox" name="remember"><span data-i18n="remember_me"></span><small class="muted" data-i18n="remember_hint"></small></label>`;

  // Oturum açılınca kişi olduğu sayfada kalır; "şifremi unuttum" sayfasında kalacak bir şey yoktur.
  const stay = () => (WN.page === 'forgot.html' ? WN.go('index.html') : WN.reload());

  // ---------------------------------------------------------------- pencere

  let dlg = null, tab = 'login', sending = false, code = false, done = true, after = null;
  const $ = sel => dlg.querySelector(sel);
  const form = name => $(`form[data-tab="${name}"]`);
  const typed = () => [...dlg.querySelectorAll('form[data-tab] input')].some(i => (i.type === 'checkbox' ? i.checked : i.value));
  const say = (key, type) => WN.show($('.signin-message'), key, type);

  function build() {
    dlg = document.createElement('dialog');
    dlg.className = 'dialog signin-dialog';
    dlg.setAttribute('aria-labelledby', 'signinTitle');
    dlg.innerHTML = `<button type="button" class="dialog-x" data-act="close" data-i18n-title="close" data-i18n-aria="close">${icon('close')}</button>
      <h2 id="signinTitle"></h2>
      <div class="tabs signin-tabs"><button type="button" data-act="login" data-i18n="login_btn"></button><button type="button" data-act="register" data-i18n="register_btn"></button></div>
      <div class="signin-message"></div>
      <form class="form" data-tab="login">
        ${field('username', 'name="username" required autocomplete="username"')}
        ${field('password', 'name="password" type="password" required autocomplete="current-password"')}
        ${remember}
        <button class="btn primary wide" data-i18n="login_btn"></button>
      </form>
      <form class="form" data-tab="register">
        ${field('username', 'name="username" data-username required pattern="[A-Za-z0-9_]{3,20}" maxlength="20" autocomplete="username"', 'username_hint')}
        ${field('password', 'name="password" type="password" required minlength="6" autocomplete="new-password"')}
        ${field('password_again', 'name="password2" type="password" required minlength="6" autocomplete="new-password"')}
        ${remember}
        <button class="btn primary wide" data-i18n="register_btn"></button>
      </form>
      <p class="signin-foot"><a class="small" href="forgot.html" data-i18n="forgot_link"></a><button type="button" class="btn small" data-act="guest" data-i18n="guest_continue"></button></p>`;
    document.body.append(dlg);
    WN.paint(dlg);
    WN.guardForm(form('register')); // sayfadan ayrılırken de sorulur

    dlg.addEventListener('cancel', e => { if (e.cancelable) { e.preventDefault(); close(); } });
    // Esc'ye art arda basılınca tarayıcı cancel olayını atlayıp pencereyi kapatır; içinde yazı ya da kurtarma kodu varsa geri açılır.
    dlg.addEventListener('close', () => {
      if (done || !(sending || code || typed())) return;
      dlg.showModal();
      close();
    });
    dlg.addEventListener('click', e => {
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act === 'close') close();
      else if (act === 'guest') guest();
      else if (act) show(act);
      else if (code && e.target.closest('.recovery-box [data-dismiss]')) noted();
    });
    WN.onSubmit(form('login'), f => run(async () => {
      const error = await WN.signIn(f.username, f.password, !!f.remember);
      if (error) say(error);
      else leave();
    }));
    WN.onSubmit(form('register'), ({ remember: keep, ...f }) => run(async () => {
      const res = await WN.call('register', f);
      if (res.error) return say(res.error);
      // Hesap açıldı. Kod görülmeden sayfa yenilenirse ya da giriş aksarsa bir sonraki açılışta yeniden gösterilir.
      WN.flash({ key: 'msg_registered', code: res.code });
      const error = await WN.signIn(f.username, f.password, !!keep);
      code = true;
      after = error ? { key: error, type: 'error', login: true } : { key: 'msg_registered' };
      if (error) WN.flash({ ...after, code: res.code });
      dlg.classList.add('coded');
      $('.signin-message').innerHTML = (error ? WN.alertBox(error) : '') + WN.recoveryBox(res.code);
      $('.recovery-box [data-dismiss]').focus();
    }));
  }

  async function run(work) {
    sending = true;
    say(null);
    try { await work(); } finally { sending = false; }
  }

  function shut() {
    done = true;
    dlg.querySelectorAll('form[data-tab]').forEach(f => f.reset());
    dlg.close();
  }

  function leave() {
    shut();
    stay();
  }

  // Kurtarma kodu not alındı.
  function noted() {
    code = false;
    WN.flash(after);
    leave();
  }

  async function close() {
    if (sending) return;
    if (code) { $('.recovery-box').classList.remove('nope'); void dlg.offsetWidth; $('.recovery-box').classList.add('nope'); return; }
    if (typed() && !await WN.askDiscard()) return;
    shut();
  }

  // Açık sayfada pencereyi kapatmak yeter: hesap ilk tahminde açılır. Oturum isteyen sayfada hesap şimdi açılır.
  async function guest() {
    if (sending) return;
    if (!document.documentElement.classList.contains('gated')) return close();
    const btn = $('[data-act="guest"]');
    btn.disabled = true;
    await run(async () => {
      const error = await WN.enter();
      if (error && error !== 'changed') say(error);
      else leave();
    });
    btn.disabled = false;
  }

  function show(name) {
    if (sending || code) return;
    const from = form(tab).elements.username.value, to = form(name).elements.username;
    if (name !== tab && from) to.value = from;
    if (name !== tab) say(null);
    tab = name;
    for (const n of ['login', 'register']) {
      form(n).hidden = n !== name;
      $(`.signin-tabs [data-act="${n}"]`).setAttribute('aria-pressed', String(n === name));
    }
    const title = $('#signinTitle');
    title.dataset.i18n = name + '_title';
    title.textContent = WN.t(name + '_title');
    $('.signin-foot a').hidden = name !== 'login';
    $('[data-act="guest"]').hidden = !!WN.me || memberOnly;
    if (matchMedia('(hover: hover)').matches) form(name).querySelector('input').focus({ preventScroll: true });
  }

  WN.openSignIn = (name = 'login', key = null, type = 'error') => {
    if (WN.isMember()) return;
    if (!dlg) build();
    if (!dlg.open) dlg.showModal();
    done = false;
    show(name);
    if (key) say(key, type);
  };

  document.addEventListener('click', e => {
    const a = e.target.closest?.('a[href]');
    if (!a || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || WN.isMember()) return;
    const name = { 'login.html': 'login', 'register.html': 'register' }[a.getAttribute('href').split('?')[0]];
    if (!name) return;
    e.preventDefault();
    WN.openSignIn(name);
  }, true); // common.js bağlantıya tıklamayı "sayfadan ayrılıyor" saymadan önce

  // ---------------------------------------------------------------- oturum isteyen sayfa

  // member: misafirlere de kapalı. Sunucu bu sayfaların verisini oturumsuz vermez.
  let memberOnly = false;
  WN.gate = member => {
    memberOnly = member;
    const root = document.documentElement, first = member && WN.me ? 'register' : 'login';
    if (root.classList.contains('gated')) return;
    root.classList.add('gated');
    document.getElementById('main').insertAdjacentHTML('beforeend', `<section class="card gate-box">${WN.nerdyTag('wave')}
      <h2 data-i18n="gate_title"></h2><p class="muted" data-i18n="${member ? 'msg_guest_only' : 'gate_text'}"></p>
      <div class="denied-actions"><a class="btn primary" href="login.html" data-i18n="login_btn"></a><a class="btn" href="register.html" data-i18n="register_btn"></a>
        <a class="btn ghost" href="index.html" data-i18n="nf_back"></a></div></section>`);
    WN.paint(document.querySelector('.gate-box'));
    WN.openSignIn(first, WN.shownFlash?.login ? WN.shownFlash.key : null);
  };

  // ---------------------------------------------------------------- misafir hesabı sayfa açıkken oluştu

  document.addEventListener('wn:enter', () => {
    const btn = document.querySelector('.signin-btn');
    if (!btn) return;
    btn.insertAdjacentHTML('beforebegin', WN.guestTools());
    const [menu, register] = [btn.previousElementSibling.previousElementSibling, btn.previousElementSibling];
    btn.remove();
    document.querySelector('.tools > .lang-btn')?.remove(); // oturum varken dil yalnızca Ayarlar menüsündedir
    const gear = document.querySelector('.settings-pop');
    gear.insertAdjacentHTML('beforeend', WN.logoutRow());
    for (const box of [menu, register, gear.lastElementChild]) WN.paint(box);
    WN.applyI18n(menu.parentNode);
    WN.toolMenu(menu);
    WN.bindLogout(menu);
    WN.bindLogout(gear);
  });

  // ---------------------------------------------------------------- açılışta

  // Eski login.html ve register.html buraya #giris / #kayit ile yönlendirir.
  const fromHash = () => {
    const name = { '#giris': 'login', '#kayit': 'register' }[location.hash];
    if (!name) return;
    history.replaceState(history.state, '', location.pathname + location.search);
    WN.openSignIn(name);
  };
  addEventListener('hashchange', fromHash);
  WN.signingIn = /^#(giris|kayit)$/.test(location.hash) || !!WN.shownFlash?.login; // oyun ilk gelişteki yardım penceresini o zaman açmaz
  WN.ready.then(reloading => {
    if (reloading) return;
    if (WN.shownFlash?.login) WN.openSignIn('login', WN.shownFlash.key);
    fromHash();
  });
})();
