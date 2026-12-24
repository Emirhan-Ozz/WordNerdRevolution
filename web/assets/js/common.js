// Her sayfada: tercihler, bildirim balonu, onay penceresi, kaydedilmemiş form uyarısı, Nerdy, tema ve dil seçimi, menüler.
(function () {
  const root = document.documentElement;
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* ---------- Preferences ---------- */

  // lockGrey: letters known to be absent cannot be typed. Off by default: guessing them again is allowed.
  const PREFS = { lockGrey: false, sound: false, askExit: true, holidayThemes: false };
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

  /* ---------- Nerdy: sprite strips rendered in Blender (design/nerdy), tinted once and drawn frame by frame ---------- */

  const NERDY = { // frames, columns, seconds
    idle: [48, 48, 2], wave: [36, 36, 1.5], think: [48, 48, 2], hop: [18, 18, .75], cheer: [36, 36, 1.5], sad: [48, 48, 2], flick: [72, 36, 3], still: [1, 1, 1],
  };
  const NERDY_FILES = { flick: ['lean-grid', 'lean-mask'] };
  const sheets = {};
  const loadImage = src => new Promise((done, fail) => { const im = new Image(); im.onload = () => done(im); im.onerror = fail; im.src = src; });

  function nerdySheet(anim) {
    const [a, b] = NERDY_FILES[anim] || [anim, anim + '-mask'];
    sheets[anim] ??= Promise.all([loadImage(WN_SRC.nerdy + a + '.webp'), loadImage(WN_SRC.nerdy + b + '.webp')]).then(([strip, mask]) => {
      const c = document.createElement('canvas');
      c.width = mask.width;
      c.height = mask.height;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(mask, 0, 0);
      const px = g.getImageData(0, 0, c.width, c.height), d = px.data;
      for (let i = 0; i < d.length; i += 4) { d[i + 3] = d[i + 3] * d[i] / 255; d[i] = d[i + 1] = d[i + 2] = 255; } // brightness becomes opacity
      g.putImageData(px, 0, 0);
      return { strip, mask: c, tint: null, tone: '' };
    });
    return sheets[anim];
  }

  /** The mask of a sheet filled with the two body colours of the theme. */
  function nerdyTint(sheet) {
    const css = getComputedStyle(root);
    const a = css.getPropertyValue('--nerdy-a').trim() || '#5fae58', b = css.getPropertyValue('--nerdy-b').trim() || a;
    if (sheet.tone === a + b) return sheet.tint;
    const c = sheet.tint || document.createElement('canvas');
    c.width = sheet.mask.width;
    c.height = sheet.mask.height;
    const g = c.getContext('2d');
    g.drawImage(sheet.mask, 0, 0);
    g.globalCompositeOperation = 'source-in';
    const fill = g.createLinearGradient(0, 0, 0, c.height);
    fill.addColorStop(.1, b);
    fill.addColorStop(.9, a);
    g.fillStyle = fill;
    g.fillRect(0, 0, c.width, c.height);
    sheet.tint = c;
    sheet.tone = a + b;
    return c;
  }

  const actors = new Map();
  function nerdyDraw(el, me, frame) {
    const [frames, cols] = NERDY[me.anim], rows = frames / cols;
    const { strip, mask } = me.sheet;
    const w = strip.width / cols, h = strip.height / rows, mw = mask.width / frames;
    const g = me.canvas.getContext('2d'), W = me.canvas.width, H = me.canvas.height;
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, W, H);
    g.drawImage(strip, (frame % cols) * w, Math.floor(frame / cols) * h, w, h, 0, 0, W, H);
    g.globalCompositeOperation = 'multiply';
    g.drawImage(nerdyTint(me.sheet), frame * mw, 0, mw, mask.height, 0, 0, W, H);
    // multiply leaves colour outside the figure untouched only where the figure is opaque
    g.globalCompositeOperation = 'destination-in';
    g.drawImage(strip, (frame % cols) * w, Math.floor(frame / cols) * h, w, h, 0, 0, W, H);
  }

  let ticking = false;
  function nerdyTick(now) {
    ticking = false;
    actors.forEach((me, el) => {
      if (!el.isConnected) { actors.delete(el); return; }
      if (!me.sheet || !me.seen) return;
      const [frames, , sec] = NERDY[me.anim];
      const pos = (now - me.start) / 1000 / sec;
      if (me.anim === 'hop' && pos >= 1) { WN.nerdy(el, me.then || 'idle'); return; }
      const frame = calm.matches ? 0 : Math.floor(pos * frames) % frames;
      if (frame !== me.frame) { me.frame = frame; nerdyDraw(el, me, Math.max(0, frame)); }
      if (!calm.matches && frames > 1) ticking = true;
    });
    if (ticking) requestAnimationFrame(nerdyTick);
  }
  function nerdyWake() { if (!ticking) { ticking = true; requestAnimationFrame(nerdyTick); } }

  const nerdyView = new IntersectionObserver(list => {
    list.forEach(({ target: el, isIntersecting }) => {
      const me = actors.get(el);
      if (!me) return;
      me.seen = isIntersecting;
      if (isIntersecting && !me.sheet) nerdyShow(el, me, me.anim);
    });
    nerdyWake();
  });

  function nerdyShow(el, me, anim) {
    me.want = anim;
    return nerdySheet(anim).then(sheet => {
      if (me.want !== anim) return;
      const size = Math.min(320, Math.round(el.clientWidth * Math.min(2, window.devicePixelRatio || 1))) || 120;
      if (me.canvas.width !== size) { me.canvas.width = size; me.canvas.height = Math.round(size * 154 / 160); }
      Object.assign(me, { sheet, anim, frame: -1, start: performance.now() });
      el.dataset.anim = anim;
      el.classList.add('ready');
      nerdyWake();
    }).catch(() => { });
  }

  /** Plays an animation. "hop" plays once and goes on with `then`. Hidden Nerdys (phones) load nothing. */
  WN.nerdy = function (el, anim, then) {
    if (!el || !NERDY[anim]) return;
    let me = actors.get(el);
    if (!me) {
      me = { canvas: document.createElement('canvas'), anim, seen: false, want: anim };
      el.prepend(me.canvas);
      actors.set(el, me);
      nerdyView.observe(el);
      return;
    }
    me.then = then;
    if (!me.seen && !me.sheet) { me.anim = anim; return; }
    if (me.want === anim && anim !== 'hop') return;
    nerdyShow(el, me, anim);
  };
  WN.nerdyPreload = list => list.forEach(a => nerdySheet(a).catch(() => { }));
  document.addEventListener('wn:themechange', () => { actors.forEach(me => { me.frame = -1; }); nerdyWake(); });

  // The logo Nerdy stands still and flicks its letter tile only while the pointer is on it.
  const nerdyLetters = { tr: 'ABCÇDEFGĞHIİJKLMNOÖPRSŞTUÜVYZ', en: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ' };
  function nerdyTile(em) {
    const abc = [...(nerdyLetters[root.lang] || nerdyLetters.tr)];
    em.textContent = abc[Math.floor(Math.random() * abc.length)];
    em.dataset.tone = Math.random() < .6 ? 'correct' : 'present';
  }
  document.addEventListener('animationiteration', e => {
    if (e.target.classList && e.target.classList.contains('nerdy-tile')) nerdyTile(e.target);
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
    brand.addEventListener('pointerenter', () => WN.nerdy(mark, 'flick'));
    brand.addEventListener('pointerleave', () => WN.nerdy(mark, 'still'));
  }

  /* ---------- Themes ---------- */

  WN.smoothly = function (change) {
    if (calm.matches || !document.startViewTransition || document.hidden) return change();
    const t = document.startViewTransition(change);
    [t.ready, t.finished, t.updateCallbackDone].forEach(p => p.catch(() => { }));
  };

  const THEME_COLORS = {
    classic: ['#f5f7f2', '#63c05f', '#f2c14b'],
    'classic-dark': ['#17191d', '#57b35c', '#e0b33e'],
    aqua: ['#05395f', '#1fd1bd', '#ffb35c'],
    neon: ['#12121f', '#12d98b', '#ff4fdd'],
    granite: ['#2c3135', '#6fb476', '#7fb0d0'],
    chill: ['#2f2c29', '#8fbd78', '#e68a69'],
    ruby: ['#331119', '#4ec295', '#ff5c7d'],
    forest: ['#183224', '#4fc274', '#e6c04f'],
    retro: ['#1c1240', '#2ad9ca', '#ff6bb3'],
    gold: ['#211b0f', '#f5c518', '#58c07c'],
    stardust: ['#590283', '#ff85c1', '#4fcb9c'],
    ekim29: ['#7a1020', '#ff4d55', '#ffffff'],
    nisan23: ['#8fd6ff', '#ffc53d', '#ff6b5e'],
    xmas: ['#0f3040', '#f04e55', '#3fbf6f'],
  };
  const swatch = theme => '<span class="theme-swatch" aria-hidden="true">' +
    (THEME_COLORS[theme] || THEME_COLORS.classic).map(c => `<i style="background:${c}"></i>`).join('') + '</span>';
  WN.themeColors = THEME_COLORS;
  WN.themeIcon = (theme, size) => `<img class="theme-ico" src="${WN_SRC.theme(theme)}" width="${size}" height="${size}" alt="">`;

  // The eye button hides everything on the page but the scenery. It lasts until it is pressed again (or Esc), never across pages.
  const viewBtn = document.querySelector('.view-btn');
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
      if (calm.matches) return;
      document.querySelectorAll('body > :not(.theme-fx, .topbar, .view-btn, dialog, script), .topbar > :not(.tools), .tools > :not(.view-btn)').forEach(el => {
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
      btn.innerHTML = swatch(themeSelect.value) + `<span>${label(themeSelect.selectedOptions[0])}</span>` + WN.themeIcon(themeSelect.value, 24) + WN.icon('down', 14);
      btn.title = WN.t('theme');
      btn.setAttribute('aria-label', WN.t('theme') + ': ' + label(themeSelect.selectedOptions[0]));
      menu.replaceChildren(...[...themeSelect.options].filter(opt => WN.themeOpen(opt.value)).map(opt => {
        const item = document.createElement('button');
        item.type = 'button';
        item.className = 'theme-item' + (opt.value === themeSelect.value ? ' active' : '');
        item.setAttribute('role', 'option');
        item.setAttribute('aria-selected', String(opt.value === themeSelect.value));
        item.innerHTML = swatch(opt.value) + `<span>${label(opt)}</span>` + WN.themeIcon(opt.value, 32);
        item.addEventListener('click', () => { close(); WN.setTheme(opt.value); btn.focus(); });
        return item;
      }));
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
    document.addEventListener('click', e => { if (!picker.contains(e.target)) close(); });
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
  const menus = [...document.querySelectorAll('.tool-menu')];
  menus.forEach(menu => {
    const opener = menu.firstElementChild;
    const set = open => { menu.classList.toggle('open', open); opener.setAttribute('aria-expanded', String(open)); };
    set(false);
    opener.addEventListener('click', e => {
      // links (bell, avatar) open their page with a mouse and their menu on touch screens, where there is no hover
      if (opener.tagName === 'A' && !noHover.matches) return;
      e.preventDefault();
      const open = !menu.classList.contains('open');
      menus.forEach(m => m !== menu && m.classList.remove('open'));
      set(open);
    });
    document.addEventListener('click', e => { if (!menu.contains(e.target)) set(false); });
    menu.addEventListener('keydown', e => { if (e.key === 'Escape') { set(false); opener.focus(); opener.blur(); } });
  });

  // phones: the theme picker moves into the gear menu
  const slot = document.querySelector('.theme-slot'), pickerEl = document.querySelector('.theme-picker');
  if (slot && pickerEl) {
    const phone = window.matchMedia('(max-width: 760px)'), home = pickerEl.parentNode, next = pickerEl.nextSibling;
    const place = () => { if (phone.matches) slot.append(pickerEl); else home.insertBefore(pickerEl, next); };
    phone.addEventListener('change', place);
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
    box.querySelectorAll('.nerdy').forEach(el => { if (!actors.has(el)) WN.nerdy(el, el.dataset.anim); });
    box.querySelectorAll('.nerdy-tile:empty').forEach(nerdyTile);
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
