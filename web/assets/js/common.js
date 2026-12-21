(function () {
  WN.store = {
    get(key, fallback = null) {
      try { const v = localStorage.getItem(key); return v === null ? fallback : JSON.parse(v); }
      catch (e) { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { }
    },
  };

  // Nerdy: sprite-strip animations rendered in Blender (see design/nerdy).
  const nerdyAnims = ['idle', 'wave', 'think', 'hop', 'cheer', 'sad', 'flick'];
  const nerdyLoaded = {};
  function nerdyLoad(anim) {
    if (!nerdyLoaded[anim]) {
      const one = src => new Promise(done => { const im = new Image(); im.onload = im.onerror = done; im.src = src; });
      const dir = 'assets/img/nerdy/';
      const files = anim === 'flick' ? ['lean-grid.webp', 'lean-mask.webp'] : [anim + '.webp', anim + '-mask.webp'];
      nerdyLoaded[anim] = Promise.all(files.map(f => one(dir + f)));
    }
    return nerdyLoaded[anim];
  }
  function nerdyRestart(el) {
    el.querySelectorAll('b, i').forEach(x => { x.style.animation = 'none'; });
    void el.offsetWidth;
    el.querySelectorAll('b, i').forEach(x => { x.style.animation = ''; });
  }
  // Play an animation; one-shot animations (hop) go back to `then` when they end.
  // Letters every earlier row marked grey; they cannot be typed again.
  WN.absentLetters = function (rows) {
    const rank = { absent: 1, present: 2, correct: 3 };
    const best = {};
    rows.forEach(r => [...r.word].forEach((ch, i) => {
      const m = r.marks[i] || 'absent';
      if (!best[ch] || rank[m] > rank[best[ch]]) best[ch] = m;
    }));
    return new Set(Object.keys(best).filter(ch => best[ch] === 'absent'));
  };

  WN.nerdy = function (el, anim, then) {
    if (!el || !nerdyAnims.includes(anim)) return;
    el.dataset.want = anim;
    el.dataset.then = then || '';
    if (el.dataset.anim === anim && anim !== 'hop') return;
    nerdyLoad(anim).then(() => {
      if (el.dataset.want !== anim) return;
      el.dataset.anim = anim;
      nerdyRestart(el);
      el.classList.add('ready');
    });
  };
  WN.nerdyPreload = function (list) { (list || nerdyAnims).forEach(nerdyLoad); };
  document.addEventListener('animationend', e => {
    const el = e.target.parentElement;
    if (!el || !el.classList.contains('nerdy') || e.target.tagName !== 'B') return;
    if (el.dataset.anim === 'hop') WN.nerdy(el, el.dataset.then || 'idle');
  });
  // The letter tile Nerdy flicks up: a random letter (and tile colour) every round.
  const nerdyLetters = { tr: 'ABCÇDEFGĞHIİJKLMNOÖPRSŞTUÜVYZ', en: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ' };
  function nerdyTile(em) {
    const abc = [...(nerdyLetters[document.documentElement.lang] || nerdyLetters.tr)];
    em.textContent = abc[Math.floor(Math.random() * abc.length)];
    em.dataset.tone = Math.random() < 0.6 ? 'correct' : 'present';
  }
  document.addEventListener('animationiteration', e => {
    if (e.target.classList && e.target.classList.contains('nerdy-tile')) nerdyTile(e.target);
  });
  document.querySelectorAll('.nerdy').forEach(el => {
    const anim = el.dataset.anim;
    const em = el.querySelector('.nerdy-tile');
    if (em) nerdyTile(em);
    nerdyLoad(anim).then(() => el.classList.add('ready'));
  });

  WN.smoothly = function (change) {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) return change();
    if (document.startViewTransition) {
      const t = document.startViewTransition(change);
      t.ready.catch(() => {});
      t.finished.catch(() => {});
      t.updateCallbackDone.catch(() => {});
      return;
    }
    const root = document.documentElement;
    root.classList.add('fade-colors');
    change();
    clearTimeout(WN.smoothly.timer);
    WN.smoothly.timer = setTimeout(() => root.classList.remove('fade-colors'), 450);
  };

  const THEME_COLORS = {
    classic: ['#f7f8f7', '#6aaa64', '#c9b458'],
    'classic-dark': ['#121213', '#538d4e', '#b59f3b'],
    aqua:    ['#032c4d', '#14c8b4', '#ffaa52'],
    neon:    ['#0a0a14', '#00c97b', '#ff2bd6'],
    granite: ['#26292c', '#5f9a64', '#5d8aa8'],
    chill:   ['#262624', '#7fa86a', '#d97757'],
    ruby:    ['#220c11', '#3fae84', '#e11d48'],
    forest:  ['#13291d', '#3daf62', '#dcb446'],
    retro:   ['#120b2a', '#ff4fa3', '#1fcfc0'],
    gold:    ['#17130b', '#f5c518', '#46b06a'],
    stardust: ['#590283', '#ff6fb5', '#36b98a'],
  };
  const swatch = theme => '<span class="theme-swatch" aria-hidden="true">' +
    (THEME_COLORS[theme] || THEME_COLORS.classic).map(c => `<i style="background:${c}"></i>`).join('') + '</span>';

  const themeSelect = document.getElementById('themeSelect');
  const currentTheme = document.documentElement.dataset.theme || 'classic';
  if (themeSelect) {
    themeSelect.value = currentTheme;
    const setTheme = value => {
      themeSelect.value = value;
      WN.smoothly(() => { document.documentElement.dataset.theme = value; });
      try { localStorage.setItem('wn_theme', value); } catch (e) {}
    };
    themeSelect.addEventListener('change', () => setTheme(themeSelect.value));
    WN.themeColors = THEME_COLORS;

    const picker = document.createElement('div');
    picker.className = 'theme-picker';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn small theme-btn';
    btn.setAttribute('aria-haspopup', 'listbox');
    btn.setAttribute('aria-expanded', 'false');
    btn.title = themeSelect.title;
    const menu = document.createElement('div');
    menu.className = 'theme-menu';
    menu.setAttribute('role', 'listbox');
    menu.hidden = true;
    picker.append(btn, menu);
    themeSelect.after(picker);
    themeSelect.hidden = true;

    const label = opt => opt.textContent.trim();
    const draw = () => {
      const cur = themeSelect.selectedOptions[0];
      btn.innerHTML = swatch(themeSelect.value) + `<span>${label(cur)}</span>` +
        '<svg class="chev" viewBox="0 0 12 12" width="10" height="10" aria-hidden="true"><path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      menu.innerHTML = '';
      [...themeSelect.options].forEach(opt => {
        const item = document.createElement('button');
        item.type = 'button';
        item.className = 'theme-item' + (opt.value === themeSelect.value ? ' active' : '');
        item.setAttribute('role', 'option');
        item.setAttribute('aria-selected', opt.value === themeSelect.value ? 'true' : 'false');
        item.innerHTML = swatch(opt.value) + `<span>${label(opt)}</span>`;
        item.addEventListener('click', () => { close(); setTheme(opt.value); draw(); btn.focus(); document.dispatchEvent(new Event('wn:themechange')); });
        menu.appendChild(item);
      });
    };
    WN.setTheme = value => { setTheme(value); draw(); document.dispatchEvent(new Event('wn:themechange')); };
    const open = () => { menu.hidden = false; btn.setAttribute('aria-expanded', 'true'); (menu.querySelector('.active') || menu.firstChild).focus(); };
    const close = () => { menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); };
    btn.addEventListener('click', () => (menu.hidden ? open() : close()));
    document.addEventListener('click', e => { if (!picker.contains(e.target)) close(); });
    menu.addEventListener('keydown', e => {
      const items = [...menu.children];
      const i = items.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
      if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
      if (e.key === 'Escape') { close(); btn.focus(); }
    });
    document.addEventListener('wn:langchange', draw);
    draw();
  }

  const colorblindBtn = document.getElementById('colorblindBtn');
  if (colorblindBtn) {
    const root = document.documentElement;
    const sync = () => colorblindBtn.setAttribute('aria-pressed', root.dataset.colorblind === 'on' ? 'true' : 'false');
    colorblindBtn.addEventListener('click', () => {
      const on = root.dataset.colorblind !== 'on';
      WN.smoothly(() => {
        if (on) root.dataset.colorblind = 'on';
        else delete root.dataset.colorblind;
        sync();
      });
      try { localStorage.setItem('wn_colorblind', on ? 'on' : 'off'); } catch (e) {}
    });
    sync();
  }

  const langBtn = document.getElementById('uiLangBtn');
  const FLAGS = {
    TR: '<svg viewBox="0 0 30 20" width="22" height="15" aria-hidden="true"><rect width="30" height="20" fill="#e30a17"/><circle cx="11" cy="10" r="5" fill="#fff"/><circle cx="12.25" cy="10" r="4" fill="#e30a17"/><polygon fill="#fff" points="13.70,10.00 15.39,9.41 15.43,7.62 16.51,9.05 18.22,8.53 17.20,10.00 18.22,11.47 16.51,10.95 15.43,12.38 15.39,10.59"/></svg>',
    EN: '<svg viewBox="0 0 60 40" width="22" height="15" aria-hidden="true"><rect width="60" height="40" fill="#012169"/><path d="M0,0 60,40 M60,0 0,40" stroke="#fff" stroke-width="8"/><path d="M0,0 60,40 M60,0 0,40" stroke="#c8102e" stroke-width="3"/><path d="M30,0V40 M0,20H60" stroke="#fff" stroke-width="12"/><path d="M30,0V40 M0,20H60" stroke="#c8102e" stroke-width="7"/></svg>',
  };
  function refreshLangButton() {
    if (!langBtn) return;
    // the button shows the language the page is in now; clicking switches to the other one
    const cur = WN.uiLang() === 'tr' ? 'TR' : 'EN';
    langBtn.innerHTML = FLAGS[cur] + '<span>' + cur + '</span>';
    langBtn.title = cur === 'TR' ? 'Dil: Türkçe (İngilizceye geç)' : 'Language: English (switch to Turkish)';
  }
  if (langBtn) {
    langBtn.addEventListener('click', () => {
      try { localStorage.setItem('wn_ui_lang', WN.uiLang() === 'tr' ? 'en' : 'tr'); } catch (e) {}
      WN.smoothly(() => {
        WN.applyI18n();
        refreshLangButton();
        document.dispatchEvent(new Event('wn:langchange'));
      });
    });
  }
  WN.applyI18n();
  refreshLangButton();

  // touch screens have no hover: the first tap on the gear opens its menu instead of leaving the page
  const noHover = window.matchMedia('(hover: none)');
  document.querySelectorAll('.tool-menu > .settings-btn, .tool-menu > .who').forEach(gear => {
    const menu = gear.parentElement;
    gear.addEventListener('click', e => {
      if (!noHover.matches) return;
      e.preventDefault();
      menu.classList.toggle('open');
    });
    document.addEventListener('click', e => { if (!menu.contains(e.target)) menu.classList.remove('open'); });
  });

  const idle = parseInt(document.documentElement.dataset.idle || '0', 10);
  if (idle > 0) {
    let last = Date.now();
    const touch = () => { last = Date.now(); };
    ['pointerdown', 'keydown', 'scroll', 'touchstart'].forEach(ev => document.addEventListener(ev, touch, { passive: true }));
    setInterval(() => {
      if (Date.now() - last > idle * 1000 + 5000) location.reload();
    }, 30000);
  }

  const EYE = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
  const EYE_OFF = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M4 20L20 4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  document.querySelectorAll('input[type="password"]').forEach(input => {
    const wrap = document.createElement('span');
    wrap.className = 'pw-wrap';
    input.parentNode.insertBefore(wrap, input);
    wrap.appendChild(input);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pw-toggle';
    const draw = () => {
      const shown = input.type === 'text';
      btn.innerHTML = shown ? EYE_OFF : EYE;
      const label = WN.t(shown ? 'hide_password' : 'show_password');
      btn.title = label;
      btn.setAttribute('aria-label', label);
      btn.setAttribute('aria-pressed', shown ? 'true' : 'false');
    };
    btn.addEventListener('click', () => {
      const pos = input.selectionStart;
      input.type = input.type === 'password' ? 'text' : 'password';
      draw();
      input.focus();
      try { input.setSelectionRange(pos, pos); } catch (e) {}
    });
    if (input.form) input.form.addEventListener('submit', () => { input.type = 'password'; });
    document.addEventListener('wn:langchange', draw);
    wrap.appendChild(btn);
    draw();
  });

  document.querySelectorAll('input[data-username]').forEach(input => {
    input.addEventListener('input', () => {
      const v = input.value;
      const key = /\s/.test(v) ? 'err_username_space' : /[^A-Za-z0-9_]/.test(v) ? 'err_username_chars' : '';
      input.setCustomValidity(key ? WN.t(key) : '');
      if (key) input.reportValidity();
    });
  });

  document.querySelectorAll('form[data-remember]').forEach(form => {
    const key = form.dataset.remember;
    const saved = WN.store.get(key);

    if (!location.search && saved && Object.values(saved).some(v => v)) {
      location.replace('?' + new URLSearchParams(saved).toString());
      return;
    }
    WN.store.set(key, Object.fromEntries(new FormData(form)));
  });
})();
