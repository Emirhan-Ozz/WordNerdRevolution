// Her sayfada: tercihler, bildirim balonu, onay penceresi, kaydedilmemiş form uyarısı, tema ve dil seçimi, menüler.
(function () {
  const root = document.documentElement;
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* ---------- Preferences ---------- */

  // lockGrey: letters known to be absent cannot be typed. Off by default: guessing them again is allowed.
  const PREFS = { lockGrey: false, sound: false, askExit: true, holidayThemes: false, nerdy: true };
  WN.prefs = Object.assign({}, PREFS, WN.store.get('wn_prefs', {}));
  WN.setPref = function (name, on) {
    WN.prefs[name] = on;
    WN.store.set('wn_prefs', WN.prefs);
    syncPrefs();
    document.dispatchEvent(new CustomEvent('wn:prefchange', { detail: { name, on } }));
  };
  const isOn = name => (name === 'colorblind' ? root.dataset.colorblind === 'on' : !!WN.prefs[name]);
  function syncPrefs() {
    root.dataset.lockGrey = WN.prefs.lockGrey ? 'on' : 'off';
    document.querySelectorAll('[data-pref]').forEach(b => b.setAttribute('aria-checked', String(isOn(b.dataset.pref))));
  }
  WN.syncPrefs = syncPrefs;
  function setColorblind(on) {
    WN.smoothly(() => {
      if (on) root.dataset.colorblind = 'on';
      else delete root.dataset.colorblind;
      syncPrefs();
    });
    try { localStorage.setItem('wn_colorblind', on ? 'on' : 'off'); } catch (e) { }
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-pref]');
    if (!b) return;
    const name = b.dataset.pref, on = !isOn(name);
    if (name === 'colorblind') setColorblind(on);
    else WN.setPref(name, on);
  });
  window.addEventListener('storage', e => {
    if (e.key !== 'wn_prefs') return;
    Object.assign(WN.prefs, PREFS, WN.store.get('wn_prefs', {}));
    syncPrefs();
    document.dispatchEvent(new CustomEvent('wn:prefchange', { detail: {} }));
  });

  /* ---------- Phone keyboard: the part of the screen it leaves free ---------- */

  // Android shrinks the page under the keyboard, iOS only slides it over the page. While it is up, --vis and --vis-top hold
  // the height and the start of the free part and 'wn:viewport' tells that they changed.
  const vv = window.visualViewport;
  const touch = window.matchMedia('(pointer: coarse)');
  const typingIn = () => { const el = document.activeElement; return !!el && el.matches('input, textarea, [contenteditable]'); };
  let rest = 0, wide = 0, left = 0;
  WN.viewport = { height: innerHeight, covered: 0 };
  function readViewport() {
    if (!touch.matches || vv.scale > 1.05) return;
    const h = Math.round(vv.height), w = innerWidth, busy = typingIn() || Date.now() - left < 700;
    if (w !== wide && busy && wide) { // turned while typing: the free height without the keyboard can only be estimated
      const long = Math.max(screen.width, screen.height), short = Math.min(screen.width, screen.height);
      rest = Math.max(h, Math.round((Math.abs(w - long) < Math.abs(w - short) ? short : long) * .86));
    } else rest = busy ? Math.max(rest, h) : h;
    wide = w;
    const covered = Math.max(rest, innerHeight) - h, up = covered > 120;
    WN.viewport = { height: h, covered };
    if (up) {
      root.style.setProperty('--vis', h + 'px');
      root.style.setProperty('--vis-top', Math.round(vv.offsetTop) + 'px');
    } else {
      root.style.removeProperty('--vis');
      root.style.removeProperty('--vis-top');
    }
    document.dispatchEvent(new Event('wn:viewport'));
  }
  if (vv) {
    document.addEventListener('focusout', () => { left = Date.now(); });
    vv.addEventListener('resize', readViewport);
    vv.addEventListener('scroll', readViewport);
    readViewport();
  }

  /* ---------- Toast: always above everything, open dialogs included ---------- */

  let toastEl = null, toastTimer = null;
  WN.toast = function (text, ms = 2000) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'toast';
      toastEl.setAttribute('role', 'status');
      if (toastEl.showPopover) toastEl.popover = 'manual';
      document.body.appendChild(toastEl);
    }
    if (toastEl.showPopover) {
      if (toastEl.matches(':popover-open')) toastEl.hidePopover();
      toastEl.showPopover();
    }
    toastEl.textContent = text;
    void toastEl.offsetWidth;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove('show');
      toastTimer = setTimeout(() => { if (toastEl.showPopover && toastEl.matches(':popover-open')) toastEl.hidePopover(); }, 250);
    }, ms);
  };

  /* ---------- Confirm dialog ---------- */

  let confirmDlg = null;
  WN.confirm = function ({ title, text = '', ok, cancel, danger = false }) {
    if (!confirmDlg) {
      confirmDlg = document.createElement('dialog');
      confirmDlg.className = 'dialog confirm-dialog';
      confirmDlg.setAttribute('aria-labelledby', 'confirmTitle');
      confirmDlg.innerHTML = '<h2 id="confirmTitle"></h2><p></p><div class="dialog-actions"><button type="button" class="btn" value="no"></button><button type="button" class="btn" value="yes"></button></div>';
      document.body.appendChild(confirmDlg);
    }
    const [no, yes] = confirmDlg.querySelectorAll('button');
    confirmDlg.querySelector('h2').textContent = title;
    const p = confirmDlg.querySelector('p');
    p.textContent = text;
    p.hidden = !text;
    no.textContent = cancel || WN.t('cancel');
    yes.textContent = ok || WN.t('ok');
    yes.className = 'btn ' + (danger ? 'danger-fill' : 'primary');
    return new Promise(resolve => {
      const finish = answer => {
        no.onclick = yes.onclick = confirmDlg.onclose = null;
        if (confirmDlg.open) confirmDlg.close();
        resolve(answer);
      };
      no.onclick = () => finish(false);
      yes.onclick = () => finish(true);
      confirmDlg.onclose = () => finish(false);
      if (confirmDlg.open) confirmDlg.close();
      confirmDlg.showModal();
      (danger ? no : yes).focus();
    });
  };

  // <form data-confirm="text key"> or <button data-confirm="text key">: ask first, then send exactly what was clicked.
  const approved = new WeakSet();
  async function askForm(form, submitter) {
    const src = submitter && submitter.dataset.confirm ? submitter : form;
    let params = {};
    try { params = JSON.parse(src.dataset.confirmParams || '{}'); } catch (e) { }
    const yes = await WN.confirm({
      title: WN.t(src.dataset.confirmTitle || 'confirm_title', params), text: WN.t(src.dataset.confirm, params),
      ok: WN.t(src.dataset.confirmOk || 'delete'), danger: !src.hasAttribute('data-confirm-soft'),
    });
    if (!yes) return;
    approved.add(form);
    form.requestSubmit(submitter || undefined);
  }
  document.addEventListener('submit', e => {
    const form = e.target, by = e.submitter;
    const needsOk = form.dataset.confirm || (by && by.dataset.confirm);
    if (needsOk && !approved.has(form)) {
      e.preventDefault();
      askForm(form, by);
      return;
    }
    approved.delete(form);
  }, true);

  /* ---------- Unsaved forms and leaving the page ---------- */

  const snapshot = form => JSON.stringify([...new FormData(form)].map(([k, v]) => [k, typeof v === 'string' ? v : v.name]));
  const guarded = new Map();
  WN.guardForm = form => guarded.set(form, snapshot(form));
  WN.isDirty = form => guarded.has(form) && guarded.get(form) !== snapshot(form);
  WN.askDiscard = () => WN.confirm({ title: WN.t('discard_title'), text: WN.t('discard_text'), ok: WN.t('discard_ok'), cancel: WN.t('discard_stay'), danger: true });
  document.querySelectorAll('form[data-guard]').forEach(WN.guardForm);

  /** A page can set WN.leaveCheck to a function that returns a question while leaving would lose something. */
  WN.leaveCheck = null;
  const dirtyForm = () => [...guarded.keys()].find(f => f.isConnected && WN.isDirty(f));
  const pending = () => (dirtyForm() ? WN.askDiscard : null) || (WN.leaveCheck && WN.leaveCheck()) || null;

  document.addEventListener('click', e => {
    const a = e.target.closest && e.target.closest('a[href]');
    if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target === '_blank' || a.hasAttribute('download')) return;
    const url = new URL(a.href, location.href);
    if (url.origin !== location.origin || (url.pathname === location.pathname && url.search === location.search && url.hash)) return;
    const ask = pending();
    if (!ask) { WN.leave(); return; }
    e.preventDefault();
    ask().then(yes => { if (yes) WN.go(a.href); });
  });
  document.addEventListener('submit', e => { if (!e.defaultPrevented) WN.leave(); });
  if (window.navigation) {
    navigation.addEventListener('navigate', e => {
      if (!e.hashChange && !e.downloadRequest && new URL(e.destination.url).origin === location.origin && !pending()) WN.leave();
    });
  }
  // Browsers show their own wording here ("Leave site?"); moving between our own pages never asks.
  window.addEventListener('beforeunload', e => {
    if (WN.leaving() || (!pending() && !(WN.prefs.askExit && root.dataset.user))) return;
    e.preventDefault();
    e.returnValue = '';
  });

  /* ---------- Notices ---------- */
  document.addEventListener('click', async e => {
    const copy = e.target.closest('[data-copy]');
    if (copy) {
      try { await navigator.clipboard.writeText(copy.dataset.copy); WN.toast(WN.t('copied')); } catch (err) { WN.toast(WN.t('copy_failed')); }
    }
    const out = e.target.closest('[data-dismiss]');
    if (out) out.closest('.alert').remove();
  });
  const brand = document.querySelector('.brand');
  if (brand && window.matchMedia('(hover: hover)').matches) {
    const mark = brand.querySelector('.nerdy');
    brand.addEventListener('pointerenter', () => WN.nerdy(mark, 'juggle'));
    brand.addEventListener('pointerleave', () => WN.nerdy(mark, 'idle'));
  }

  /* ---------- Themes ---------- */

  WN.smoothly = function (change) {
    if (calm.matches || !document.startViewTransition || document.hidden) return change();
    const t = document.startViewTransition(change);
    [t.ready, t.finished, t.updateCallbackDone].forEach(p => p.catch(() => { }));
  };

  WN.themeIcon = (theme, size) => `<img class="theme-ico" src="${WN_SRC.theme(theme)}" width="${size}" height="${size}" alt="">`;

  // The eye button hides everything on the page but the scenery and the theme list. It lasts until it is pressed again (or Esc), never across pages.
  const viewBtn = document.querySelector('.view-btn');
  const isBare = () => root.classList.contains('only-theme');
  if (viewBtn) {
    let bare = false;
    const show = on => {
      bare = on;
      const key = on ? 'view_back' : 'view_theme';
      root.style.setProperty('--sb', window.innerWidth - root.clientWidth + 'px'); // the button must not move when the scrollbar goes
      root.classList.toggle('only-theme', on);
      viewBtn.dataset.i18nTitle = key;
      viewBtn.title = WN.t(key);
      viewBtn.setAttribute('aria-label', WN.t(key));
      document.dispatchEvent(new Event('wn:viewmode'));
      if (calm.matches) return;
      document.querySelectorAll('body > :not(.theme-fx, .topbar, .view-btn, dialog, script), .topbar > :not(.tools), .tools > :not(.view-btn, .theme-picker)').forEach(el => {
        el.animate([{ offset: on ? 1 : 0, opacity: 0 }, { offset: 0, visibility: 'visible' }, { offset: 1, visibility: 'visible' }].sort((a, b) => a.offset - b.offset), { duration: 260, easing: 'ease-out' });
      });
    };
    viewBtn.addEventListener('click', e => {
      show(!bare);
      if (!bare && e.detail) viewBtn.blur(); // after a mouse click Enter means "guess" again
    });
    // Nothing typed while the page is hidden may reach the game behind it.
    window.addEventListener('keydown', e => {
      if (!bare || document.querySelector('dialog[open]')) return;
      if (/^Arrow(Up|Down)$/.test(e.key) && e.target.closest('.theme-menu')) return;
      e.stopImmediatePropagation();
      if (e.key === 'Escape') show(false);
    }, true);
  }

  const themeSelect = document.getElementById('themeSelect');
  if (themeSelect) {
    themeSelect.value = root.dataset.theme || 'classic';
    const picker = document.createElement('div');
    picker.className = 'theme-picker';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn small theme-btn';
    btn.setAttribute('aria-haspopup', 'listbox');
    btn.setAttribute('aria-expanded', 'false');
    const menu = document.createElement('div');
    menu.className = 'theme-menu';
    menu.setAttribute('role', 'listbox');
    menu.hidden = true;
    picker.append(btn, menu);
    themeSelect.after(picker);
    themeSelect.hidden = true;

    const label = opt => WN.t('theme_' + opt.value.replace('-', '_'));
    const draw = () => {
      btn.innerHTML = WN.themeIcon(themeSelect.value, 24) + `<span>${label(themeSelect.selectedOptions[0])}</span>` + WN.icon('down', 14);
      btn.title = WN.t('theme');
      btn.setAttribute('aria-label', WN.t('theme') + ': ' + label(themeSelect.selectedOptions[0]));
      const focused = menu.contains(document.activeElement);
      menu.replaceChildren(...[...themeSelect.options].filter(opt => WN.themeOpen(opt.value)).map(opt => {
        const item = document.createElement('button');
        item.type = 'button';
        item.className = 'theme-item' + (opt.value === themeSelect.value ? ' active' : '');
        item.setAttribute('role', 'option');
        item.setAttribute('aria-selected', String(opt.value === themeSelect.value));
        item.innerHTML = WN.themeIcon(opt.value, 32) + `<span>${label(opt)}</span>`;
        item.addEventListener('click', () => {
          if (!isBare()) { close(); btn.focus(); }
          WN.setTheme(opt.value);
        });
        return item;
      }));
      if (focused) menu.querySelector('.active').focus({ preventScroll: true });
    };
    WN.setTheme = (value, save = true) => {
      themeSelect.value = value;
      WN.scene(value);
      WN.smoothly(() => {
        root.dataset.theme = value;
        draw();
        document.dispatchEvent(new Event('wn:themechange'));
      });
      if (save) WN.saveTheme(value);
    };
    // Holiday themes were opened or closed: the list changes, and a theme that is closed now gives way to the player's own one.
    document.addEventListener('wn:prefchange', e => {
      if (e.detail.name && e.detail.name !== 'holidayThemes') return;
      if (!WN.themeOpen(themeSelect.value)) return WN.setTheme(WN.ownTheme(), false);
      draw();
      document.dispatchEvent(new Event('wn:themelist'));
    });
    const open = () => { menu.hidden = false; btn.setAttribute('aria-expanded', 'true'); (menu.querySelector('.active') || menu.firstChild).focus({ preventScroll: true }); };
    const close = () => { menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); };
    btn.addEventListener('click', () => (menu.hidden ? open() : close()));
    document.addEventListener('click', e => {
      if (e.target.closest('.theme-picker, .theme-item')) return; // a picked item is redrawn, so it may have left the picker by now
      if (isBare() && menu.hidden && !viewBtn.contains(e.target)) return reveal();
      if (!isBare() || !viewBtn.contains(e.target)) close();
    });
    // While only the theme shows, the list stays open: themes can be tried one after another. Clicking the scenery puts it away and back.
    const reveal = () => {
      menu.hidden = false;
      btn.setAttribute('aria-expanded', 'true');
      queueMicrotask(() => { // by then the list has moved to its place on phones, where it is a strip that scrolls sideways
        const now = menu.querySelector('.active');
        if (now) menu.scrollLeft = now.offsetLeft - (menu.clientWidth - now.offsetWidth) / 2;
      });
    };
    document.addEventListener('wn:viewmode', () => (isBare() ? reveal() : close()));
    menu.addEventListener('keydown', e => {
      const items = [...menu.children], i = items.indexOf(document.activeElement);
      const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      if (step) { e.preventDefault(); items[(i + step + items.length) % items.length].focus(); }
      if (e.key === 'Escape') { close(); btn.focus(); }
    });
    document.addEventListener('wn:langchange', draw);
    draw();
  }

  /* ---------- Interface language ---------- */

  const FLAGS = {
    tr: '<svg viewBox="0 0 30 20" width="22" height="15" aria-hidden="true"><rect width="30" height="20" fill="#e30a17"/><circle cx="11" cy="10" r="5" fill="#fff"/><circle cx="12.25" cy="10" r="4" fill="#e30a17"/><polygon fill="#fff" points="13.70,10.00 15.39,9.41 15.43,7.62 16.51,9.05 18.22,8.53 17.20,10.00 18.22,11.47 16.51,10.95 15.43,12.38 15.39,10.59"/></svg>',
    en: '<svg viewBox="0 0 60 40" width="22" height="15" aria-hidden="true"><rect width="60" height="40" fill="#012169"/><path d="M0,0 60,40 M60,0 0,40" stroke="#fff" stroke-width="8"/><path d="M0,0 60,40 M60,0 0,40" stroke="#c8102e" stroke-width="3"/><path d="M30,0V40 M0,20H60" stroke="#fff" stroke-width="12"/><path d="M30,0V40 M0,20H60" stroke="#c8102e" stroke-width="7"/></svg>',
  };
  const langBtns = document.querySelectorAll('[data-ui-lang]');
  // the button shows the language the page is in now; clicking switches to the other one
  function drawLang() {
    const cur = WN.uiLang();
    langBtns.forEach(b => {
      b.innerHTML = FLAGS[cur] + '<span>' + cur.toUpperCase() + '</span>';
      b.title = cur === 'tr' ? 'Dil: Türkçe (İngilizceye geç)' : 'Language: English (switch to Turkish)';
      b.setAttribute('aria-label', b.title);
    });
  }
  function translate() {
    WN.applyI18n();
    drawLang();
    root.classList.remove('i18n-wait');
    document.dispatchEvent(new Event('wn:langchange'));
  }
  langBtns.forEach(b => b.addEventListener('click', async () => {
    try { await WN.setUiLang(WN.uiLang() === 'tr' ? 'en' : 'tr'); } catch (e) { WN.toast(WN.t('err_network')); return; }
    WN.smoothly(translate);
  }));
  if (WN_LANG[WN.uiLang()]) drawLang();
  else WN.loadLang(WN.uiLang()).then(translate, () => root.classList.remove('i18n-wait'));
  syncPrefs();

  /* ---------- Header menus ---------- */

  const noHover = window.matchMedia('(hover: none)');
  const menus = [];
  WN.toolMenu = menu => {
    menus.push(menu);
    const opener = menu.firstElementChild;
    const set = open => { menu.classList.toggle('open', open); opener.setAttribute('aria-expanded', String(open)); };
    set(false);
    opener.addEventListener('click', e => {
      // The bell opens its page with a mouse and its menu on touch screens, where there is no hover. The avatar always opens its menu.
      if (opener.id === 'bell' && !noHover.matches || e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault();
      const open = !menu.classList.contains('open');
      menus.forEach(m => m !== menu && m.classList.remove('open'));
      set(open);
    });
    document.addEventListener('click', e => { if (!menu.contains(e.target)) set(false); });
    menu.addEventListener('keydown', e => { if (e.key === 'Escape') { set(false); opener.focus(); opener.blur(); } });
  };
  document.querySelectorAll('.tool-menu').forEach(WN.toolMenu);

  // phones: the theme picker moves into the gear menu
  const slot = document.querySelector('.theme-slot'), pickerEl = document.querySelector('.theme-picker');
  if (slot && pickerEl) {
    const phone = window.matchMedia('(max-width: 760px)'), home = pickerEl.parentNode, next = pickerEl.nextSibling;
    const place = () => { if (phone.matches && !isBare()) slot.append(pickerEl); else home.insertBefore(pickerEl, next); };
    phone.addEventListener('change', place);
    document.addEventListener('wn:viewmode', place);
    place();
  }

  /* ---------- Session timeout ---------- */

  // boot.js son hareketi wn_seen'e yazar (sekmeler arasında ortak). Yenilenen sayfa girişe gider; yarım form varsa beklenir.
  if (root.dataset.idle) {
    setInterval(() => {
      if (Date.now() - WN.store.get('wn_seen', 0) > root.dataset.idle * 1000 + 5000 && !dirtyForm()) WN.reload();
    }, 30000);
  }

  /* ---------- Form helpers ---------- */

  function passwordField(input) {
    const wrap = document.createElement('span');
    wrap.className = 'pw-wrap';
    input.parentNode.insertBefore(wrap, input);
    wrap.appendChild(input);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pw-toggle';
    const draw = () => {
      const shown = input.type === 'text';
      btn.innerHTML = WN.icon(shown ? 'eyeoff' : 'eye', 20);
      btn.title = WN.t(shown ? 'hide_password' : 'show_password');
      btn.setAttribute('aria-label', btn.title);
      btn.setAttribute('aria-pressed', String(shown));
    };
    btn.addEventListener('click', () => {
      const pos = input.selectionStart;
      input.type = input.type === 'password' ? 'text' : 'password';
      draw();
      input.focus();
      try { input.setSelectionRange(pos, pos); } catch (e) { }
    });
    if (input.form) input.form.addEventListener('submit', () => { input.type = 'password'; draw(); });
    document.addEventListener('wn:langchange', draw);
    wrap.appendChild(btn);
    draw();
  }

  function usernameField(input) {
    input.addEventListener('input', () => {
      const v = input.value;
      const key = /\s/.test(v) ? 'err_username_space' : /[^A-Za-z0-9_]/.test(v) ? 'err_username_chars' : '';
      input.setCustomValidity(key ? WN.t(key) : '');
      if (key) input.reportValidity();
    });
  }

  /** Brings freshly written HTML to life: texts, avatars, Nerdys, password eyes. Every script calls it after innerHTML. */
  WN.paint = function (box) {
    if (box !== document) WN.applyI18n(box);
    if (WN.renderAvatars) WN.renderAvatars(box);
    box.querySelectorAll('.nerdy').forEach(el => { if (!WN.nerdyKnown(el)) WN.nerdy(el, el.dataset.anim); });
    box.querySelectorAll('input[type="password"]').forEach(el => { if (!el.closest('.pw-wrap')) passwordField(el); });
    box.querySelectorAll('input[data-username]').forEach(usernameField);
    if (window.matchMedia('(hover: hover)').matches) {
      const first = box.querySelector('[data-autofocus]');
      if (first) first.focus({ preventScroll: true });
    }
    return box;
  };
  WN.paint(document);
})();

// Telefon ısınmasın: dokunmatik ekranda manzara, tahta açıkken ve bir süre dokunulmayınca dinlenir. Resim yerinde kalır, yalnızca kıpırdamaz; dokununca sürer.
// Dinlenirken <html> "dinlen" sınıfını alır (nerdy.js duran Nerdy'yi çizmez). NerdHouse oyunlarındaki karşılığı ortak/js/serin.js.
(function () {
  if (!matchMedia('(pointer: coarse)').matches) return;
  WN.rests = true; // ortak paket (HouseNerd) ikinci kez kurmasın
  const root = document.documentElement, start = performance.now(), IDLE = 15000, PLAY = 6000;
  let last = start, stopped = [];
  // Yalnız süsler: manzara ve çizimlerin içindeki kıpırtılar. Bekleme halkası, sayaç gibi bir şey anlatan hareketler sürer.
  const ornament = a => {
    const el = a.effect && a.effect.target;
    return el && a.effect.getComputedTiming().iterations === Infinity && (el === document.body || el.ownerSVGElement || el.closest('.theme-fx'));
  };
  function look() {
    if (document.hidden) return;
    const now = performance.now(), rest = now - last > IDLE || (now - start > PLAY && document.body.classList.contains('page-play'));
    if (rest) for (const a of document.getAnimations()) { if (a.playState === 'running' && ornament(a)) { a.pause(); stopped.push(a); } }
    else for (const a of stopped.splice(0)) if (a.effect && a.effect.target && a.effect.target.isConnected) a.play();
    if (rest !== root.classList.contains('dinlen')) { root.classList.toggle('dinlen', rest); if (!rest && WN.nerdyWake) WN.nerdyWake(); }
  }
  const touched = () => { const long = performance.now() - last > IDLE; last = performance.now(); if (long) look(); };
  for (const type of ['pointerdown', 'touchmove', 'scroll', 'keydown']) addEventListener(type, touched, { passive: true, capture: true });
  setInterval(look, 2000);
})();
