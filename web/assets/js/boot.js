// Her sayfanın <head> bölümünde, sayfa çizilmeden önce çalışır: tema, arayüz dili, oturum özeti ve ortak küçük yardımcılar.
window.WN = {};
(function (d) {
  const IDLE_MS = 30 * 60 * 1000;
  const version = (document.currentScript.src.match(/\?.*$/) || [''])[0]; // adresin sonundaki ?v=… ortaktır

  // ---------------------------------------------------------------- tarayıcı deposu

  const read = (key, area = localStorage) => { try { return JSON.parse(area.getItem(key)); } catch (e) { return null; } };
  const write = (key, value, area = localStorage) => {
    try { value === null ? area.removeItem(key) : area.setItem(key, JSON.stringify(value)); } catch (e) { }
  };
  const text = key => { try { return localStorage.getItem(key); } catch (e) { return null; } };
  WN.store = { get: (key, fallback = null) => read(key) ?? fallback, set: write };

  // Bir sonraki sayfada bir kez gösterilecek mesaj / kurtarma kodu.
  WN.flash = value => write('wn_flash', value, sessionStorage);
  WN.takeFlash = () => { const f = read('wn_flash', sessionStorage); write('wn_flash', null, sessionStorage); return f; };

  // ---------------------------------------------------------------- tema ve dil

  window.WN_SRC = {
    lang: { tr: 'assets/js/lang/tr.js' + version, en: 'assets/js/lang/en.js' + version },
    nerdy: 'assets/img/nerdy/',
    theme: name => 'assets/img/themes/' + name + '.svg' + version,
    scenery: 'assets/css/scenery.css' + version,
  };
  // Sahnesi olan temalar ve sahnedeki parça sayısı; bu stiller yalnızca gerekince yüklenir.
  const PARTS = { aqua: 13, forest: 18, gold: 16, neon: 8, chill: 8, granite: 12, ruby: 14, retro: 7, stardust: 13 };
  let link = null;
  WN.scene = theme => {
    if (!(theme in PARTS)) return;
    if (!link) {
      link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = WN_SRC.scenery;
      document.head.appendChild(link);
    }
    const box = document.querySelector('.theme-fx');
    if (box) box.innerHTML = '<i></i>'.repeat(PARTS[theme]);
  };

  const theme = text('wn_theme'), lang = text('wn_ui_lang');
  d.dataset.theme = theme && theme !== 'amethyst' ? theme : matchMedia('(prefers-color-scheme: dark)').matches ? 'classic-dark' : 'classic';
  if (text('wn_colorblind') === 'on') d.dataset.colorblind = 'on';
  if (lang === 'en') {
    d.lang = 'en';
    d.classList.add('i18n-wait'); // Türkçe metin bir an görünmesin
  }
  // Sayfa yalnızca kendi dilinin metinlerini indirir. defer sırası korunsun diye etiket buraya yazılır.
  document.write(`<script defer src="${WN_SRC.lang[d.lang]}"><\/script>`);

  // Çizilmeden terk edilen sayfanın geçişi yarıda kalır; bu bir hata değildir.
  ['pagereveal', 'pageswap'].forEach(name => addEventListener(name, e => {
    if (e.viewTransition) ['ready', 'finished', 'updateCallbackDone'].forEach(p => { if (e.viewTransition[p]) e.viewTransition[p].catch(() => { }); });
  }));

  // ---------------------------------------------------------------- oturum özeti

  // WN.me yalnızca görünüm içindir; yetkiyi her zaman sunucu denetler. Asıl oturumu auth.js yönetir.
  const token = read('wn_auth');
  WN.me = token ? read('wn_me') : null;
  WN.isMember = () => !!WN.me && WN.me.role !== 'guest';

  // 30 dakika işlem yapılmadıysa üyenin oturumu kapanır (misafirde süre yok). Süre sekmeler arasında ortaktır.
  // Girişte "Beni hatırla" seçildiyse (wn_keep) kapanmaz; yöneticide bu seçim geçersizdir.
  WN.expired = false;
  if (WN.isMember()) {
    const timed = WN.me.role === 'admin' || read('wn_keep') !== true;
    if (timed && Date.now() - (read('wn_seen') || 0) > IDLE_MS) {
      WN.expired = true;
      WN.me = null;
      write('wn_me', null);
      WN.flash({ key: 'msg_session_timeout', type: 'error' });
    } else {
      if (timed) d.dataset.idle = String(IDLE_MS / 1000);
      write('wn_seen', Date.now());
      let last = Date.now();
      const touch = () => { if (Date.now() - last > 5000) { last = Date.now(); write('wn_seen', last); } };
      ['pointerdown', 'keydown', 'scroll', 'touchstart'].forEach(ev => document.addEventListener(ev, touch, { passive: true }));
    }
  }
  if (WN.me) d.dataset.user = '1';

  // ---------------------------------------------------------------- sayfalar arası geçiş

  // Kendi sayfalarımız arasında "Siteden ayrılınsın mı?" sorulmaz; common.js bu işarete bakar.
  let leaving = false;
  WN.leaving = () => leaving;
  WN.leave = () => { leaving = true; setTimeout(() => { leaving = false; }, 4000); };
  WN.go = (url, replace) => { WN.leave(); if (replace) location.replace(url); else location.href = url; };
  WN.reload = () => { WN.leave(); location.reload(); };
  addEventListener('pageshow', () => { leaving = false; });

  WN.siteName = location.host + location.pathname.replace(/[^/]*$/, '').replace(/\/$/, '');
  WN.page = location.pathname.split('/').pop() || 'index.html';
  WN.loginUrl = () => 'login.html?next=' + encodeURIComponent(WN.page + location.search);
  // Hiç oturum yoksa <html data-need> sayfaları beklemeden girişe gider; geri kalan durumlara auth.js bakar.
  if ('need' in d.dataset && !token) {
    d.classList.add('gone');
    WN.go(WN.loginUrl(), true);
  }

  // ---------------------------------------------------------------- HTML parçaları

  const esc = WN.esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  WN.icon = (name, size = 18, cls = '') => `<svg class="ico${cls ? ' ' + cls : ''}" width="${size}" height="${size}" aria-hidden="true"><use href="assets/img/icons.svg#${name}"/></svg>`;
  // <span data-i18n>: metni sayfanın dilinde basar, dil değişince yenilenir.
  WN.text = (key, params) => `<span data-i18n="${esc(key)}"${params ? ` data-i18n-params="${esc(JSON.stringify(params))}"` : ''}>${WN.t ? esc(WN.t(key, params)) : ''}</span>`;
  WN.avatarTag = (avatar, size, mood) => `<span class="avatar" style="width:${size}px;height:${size}px" data-avatar="${esc(JSON.stringify(avatar || {}))}"${mood ? ` data-mood="${mood}"` : ''}></span>`;
  WN.nerdyTag = (anim = 'idle', cls = '', id = '') => `<span class="nerdy ${cls}"${id ? ` id="${id}"` : ''} data-anim="${anim}" aria-hidden="true"><em class="nerdy-tile"></em></span>`;
  // '2026-12-24' ya da zaman damgası -> 24.12.2026
  WN.day = value => (value.includes('T') ? new Date(value).toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric' }) : value.split('-').reverse().join('.'));
  WN.profileUrl = name => 'profile.html?u=' + encodeURIComponent(name);
})(document.documentElement);
