// Metinler lang/tr.js ve lang/en.js içindedir; sayfa yalnızca kendi dilini indirir (boot.js).
window.WN_LANG = window.WN_LANG || {};

WN.uiLang = function () {
  return document.documentElement.lang === 'en' ? 'en' : 'tr';
};

WN.loadLang = function (lang) {
  if (WN_LANG[lang]) return Promise.resolve();
  return new Promise((done, fail) => {
    const s = document.createElement('script');
    s.src = WN_SRC.lang[lang];
    s.onload = done;
    s.onerror = fail;
    document.head.appendChild(s);
  });
};

WN.setUiLang = async function (lang) {
  await WN.loadLang(lang);
  document.documentElement.lang = lang;
  try { localStorage.setItem('wn_ui_lang', lang); } catch (e) { }
};

WN.t = function (key, params) {
  const dict = WN_LANG[WN.uiLang()] || Object.values(WN_LANG)[0] || {};
  let text = key in dict ? dict[key] : key;
  if (!(key in dict) && /^title_[a-z]+nerd-/.test(key)) return WN.skinUnvan ? WN.skinUnvan(key.slice(6)) : ''; // oyun unvanı: skin.js
  const season = !(key in dict) && /^title_s(\d+)_(daily|unlimited|challenge|timed1|timed2)_([123])$/.exec(key);
  if (season) text = 'S' + season[1] + (season[1] === '0' ? ' ' + dict.season_test : '') + ' ' + WN.t('board_' + season[2]) + ' ' + dict.season_ranks[season[3] - 1];
  if (typeof text === 'string' && params) {
    for (const p in params) {
      const value = typeof params[p] === 'string' && params[p].startsWith('@t:') ? WN.t(params[p].slice(3)) : params[p];
      text = text.split('{' + p + '}').join(value);
    }
  }
  return text;
};

// Metin listesinden rastgele bir satır.
WN.pick = function (key) {
  const list = WN.t(key);
  return Array.isArray(list) ? list[Math.floor(Math.random() * list.length)] : list;
};

WN.applyI18n = function (root = document) {
  root.querySelectorAll('[data-i18n]').forEach(el => {
    let params = null;
    try { params = el.dataset.i18nParams ? JSON.parse(el.dataset.i18nParams) : null; } catch (e) { }
    el.textContent = WN.t(el.dataset.i18n, params);
  });
  root.querySelectorAll('[data-i18n-placeholder]').forEach(el => { el.placeholder = WN.t(el.dataset.i18nPlaceholder); });
  root.querySelectorAll('[data-i18n-title]').forEach(el => {
    el.title = WN.t(el.dataset.i18nTitle);
    if (el.hasAttribute('aria-label')) el.setAttribute('aria-label', el.title);
  });
  root.querySelectorAll('[data-i18n-aria]').forEach(el => { el.setAttribute('aria-label', WN.t(el.dataset.i18nAria)); });
  const title = document.documentElement.dataset.title;
  if (title && root === document) document.title = WN.t(title) + ' · WordNerd';
};

// Bütün betikler sayfa okunduktan sonra (defer) çalıştığı için metinler burada hemen yerine konur.
if (WN_LANG[WN.uiLang()]) {
  WN.applyI18n();
  document.documentElement.classList.remove('i18n-wait');
}
