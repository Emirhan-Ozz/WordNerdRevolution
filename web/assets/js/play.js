// Board, keyboard, typing, sounds and confetti: shared by the normal and the timed game.
(function () {
  const ABC = { tr: 'abcçdefgğhıijklmnoöprsştuüvyz', en: 'abcdefghijklmnopqrstuvwxyz' };
  const KEYS = {
    tr: ['qwertyuıopğü', 'asdfghjklşi', 'zxcvbnmöç'],
    en: ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'],
  };
  const RANK = { absent: 1, present: 2, correct: 3 };
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  const pause = ms => new Promise(r => setTimeout(r, ms));
  WN.pause = pause;

  /**
   * One board with its keyboard. Rows and keys are built once and only their classes change afterwards.
   *   ready()    may the player type now?
   *   onSubmit(word)   Enter on a full row
   *   onChange(count)  letters in the open row changed
   */
  WN.playground = function ({ board, keyboard, ready, onSubmit, onChange = () => { }, step = 150, flip = 460 }) {
    let lang = 'tr', cols = 0, rows = 0, open = -1;
    let letters = [], cursor = 0;
    let best = {};
    let keys = new Map(), keysFor = '';

    board.style.setProperty('--step', step + 'ms');
    board.style.setProperty('--flip', flip + 'ms');
    const live = document.createElement('p');
    live.className = 'sr-only';
    live.setAttribute('aria-live', 'polite');
    board.after(live);

    const up = s => s.toLocaleUpperCase(lang === 'tr' ? 'tr-TR' : 'en-US');
    const low = s => s.toLocaleLowerCase(lang === 'tr' ? 'tr-TR' : 'en-US');
    const tiles = r => [...board.children[r].children];
    const speak = row => [...row.word].map((ch, i) => up(ch) + ' ' + WN.t('mark_' + row.marks[i])).join(', ');

    function build(nextRows, nextCols) {
      if (rows === nextRows && cols === nextCols) return;
      rows = nextRows;
      cols = nextCols;
      board.style.setProperty('--cols', cols);
      board.style.setProperty('--rows', rows);
      board.replaceChildren(...Array.from({ length: rows }, () => {
        const row = document.createElement('div');
        row.className = 'row';
        row.append(...Array.from({ length: cols }, (_, c) => {
          const tile = document.createElement('div');
          tile.className = 'tile';
          tile.style.setProperty('--i', c);
          return tile;
        }));
        return row;
      }));
    }

    function fill(r, row, extra = '') {
      const el = board.children[r];
      el.className = 'row' + (r === open ? ' open' : '') + (row && row.clue ? ' clue-row' : '');
      if (row) { el.setAttribute('role', 'img'); el.setAttribute('aria-label', speak(row)); }
      else { el.removeAttribute('role'); el.removeAttribute('aria-label'); }
      const chars = row ? [...row.word] : [];
      tiles(r).forEach((tile, c) => {
        tile.textContent = row ? up(chars[c]) : '';
        tile.className = 'tile' + (row ? ' filled ' + row.marks[c] + extra : '');
      });
    }

    /** Draws the finished rows; the row after them is open for typing while `playing`. `keep` leaves the typed letters in it. */
    function render({ lang: l, rows: total, cols: width, done, playing, keep }) {
      const typed = keep && !done.some(row => row.word === letters.join('')) ? [letters, cursor] : null;
      lang = l;
      build(total, width);
      open = playing && done.length < total ? done.length : -1;
      if (!playing) rest();
      for (let r = 0; r < total; r++) fill(r, done[r] || null);
      colour(done);
      clear();
      if (typed && open >= 0) { [letters, cursor] = typed; draw(); }
    }

    /** Turns the tiles of a guess one by one. Resolves when the last one lies face up. */
    async function reveal(r, row) {
      open = -1;
      fill(r, row, calm.matches ? '' : ' reveal');
      live.textContent = WN.t('guess_n', { n: r + 1 }) + ': ' + speak(row);
      if (!calm.matches) {
        row.marks.forEach((m, i) => setTimeout(() => WN.sound(m, i), i * step + flip / 2));
        await pause((cols - 1) * step + flip);
      }
    }

    /** A little jump that runs along a won row. */
    function wave(r) {
      tiles(r).forEach(t => t.classList.add('win'));
    }

    function clear() {
      letters = Array(cols).fill('');
      cursor = 0;
      forget();
      draw();
    }

    function draw() {
      if (open < 0) return;
      tiles(open).forEach((tile, i) => {
        const ch = letters[i] ? up(letters[i]) : '';
        if (tile.textContent !== ch) tile.textContent = ch;
        tile.classList.toggle('filled', !!ch);
        tile.classList.toggle('cursor', i === cursor);
      });
      onChange(letters.filter(Boolean).length);
    }

    function shake() {
      const row = board.children[Math.max(open, 0)];
      if (!row) return;
      row.classList.remove('shake');
      void row.offsetWidth;
      row.classList.add('shake');
      document.dispatchEvent(new Event('wn:refused'));
    }

    /** Refused input: shake the row, say why. */
    function refuse(key, params) {
      shake();
      WN.sound('no');
      WN.toast(WN.t(key, params));
    }

    /** Returns true when a letter was written. */
    function press(key, field = false) {
      if (!ready() || open < 0 || (field && document.querySelector('dialog[open]'))) return;
      if (key === 'enter') {
        if (letters.some(ch => !ch)) { refuse('err_length', { n: cols }); return; }
        onSubmit(letters.join(''));
        return;
      }
      if (key === 'back') {
        if (!letters[cursor]) cursor = Math.max(0, cursor - 1);
        letters[cursor] = '';
        WN.sound('back');
      } else if (key === 'left' || key === 'right') {
        cursor = Math.min(cols - 1, Math.max(0, cursor + (key === 'left' ? -1 : 1)));
      } else {
        if (cursor >= cols || !ABC[lang].includes(key)) return;
        // only for players who switched "lock grey letters" on
        if (WN.prefs.lockGrey && best[key] === 'absent') { refuse('err_absent_letter', { l: up(key) }); return; }
        letters[cursor] = key;
        const tile = tiles(open)[cursor];
        cursor++;
        tile.classList.remove('pop');
        void tile.offsetWidth;
        tile.classList.add('pop');
        WN.sound('key');
      }
      draw();
      return key.length === 1;
    }

    board.addEventListener('click', e => {
      const tile = e.target.closest('.row.open .tile');
      if (!tile || !ready()) return;
      cursor = [...tile.parentNode.children].indexOf(tile);
      draw();
    });

    /* Keyboard on the screen */

    const KEY_ICON = {
      back: WN.icon('backspace', 22),
      enter: WN.icon('enter', 22),
    };
    function buildKeys() {
      const id = lang + WN.uiLang();
      if (keysFor === id) return;
      keysFor = id;
      keys = new Map();
      const make = (key, wide) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'key' + (wide ? ' wide key-' + key : '');
        b.dataset.key = key;
        if (wide) {
          b.innerHTML = KEY_ICON[key];
          b.setAttribute('aria-label', WN.t(key === 'enter' ? 'enter' : 'key_back'));
        } else {
          b.textContent = up(key);
          if (!ABC[lang].includes(key)) b.disabled = true;
          keys.set(key, b);
        }
        return b;
      };
      keyboard.dataset.lang = lang;
      keyboard.replaceChildren(...KEYS[lang].map((line, i, all) => {
        const row = document.createElement('div');
        row.className = 'kb-row';
        const last = i === all.length - 1;
        if (last) row.append(make('enter', true));
        row.append(...[...line].map(ch => make(ch)));
        if (last) row.append(make('back', true));
        return row;
      }));
    }

    function colour(done) {
      best = {};
      done.forEach(row => [...row.word].forEach((ch, i) => {
        if (!best[ch] || RANK[row.marks[i]] > RANK[best[ch]]) best[ch] = row.marks[i];
      }));
      buildKeys();
      keys.forEach((b, ch) => {
        const mark = best[ch] || '';
        b.className = 'key ' + mark;
        if (mark) b.setAttribute('aria-label', up(ch) + ', ' + WN.t('mark_' + mark));
        else b.removeAttribute('aria-label');
      });
    }

    // A key answers the moment it is touched; click only serves keyboards and screen readers.
    let touched = 0;
    keyboard.addEventListener('pointerdown', e => {
      const b = e.target.closest('.key');
      if (!b || b.disabled || e.button) return;
      e.preventDefault();
      touched = Date.now();
      press(b.dataset.key);
    });
    keyboard.addEventListener('click', e => {
      const b = e.target.closest('.key');
      if (b && Date.now() - touched > 800) press(b.dataset.key);
    });

    const NAMED = { Backspace: 'back', ArrowLeft: 'left', ArrowRight: 'right' };
    document.addEventListener('keydown', e => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing || e.defaultPrevented) return;
      if (!ready() || document.querySelector('dialog[open], .chat-widget.open.over')) return;
      const el = document.activeElement;
      const control = el && el !== document.body && el.closest('a, button, summary, input, select, textarea, [contenteditable]');
      if (control && (control.matches('select, textarea, [contenteditable]') || (control.matches('input') && control.type !== 'checkbox'))) return;
      if (e.key === 'Enter') {
        if (control) return; // Enter belongs to the focused link or button
        e.preventDefault();
        press('enter');
      } else if (NAMED[e.key]) {
        e.preventDefault();
        press(NAMED[e.key]);
      } else if ([...e.key].length === 1 && ABC[lang].includes(low(e.key))) {
        if (control) control.blur(); // typing goes on, so the next Enter means "guess"
        press(low(e.key));
      }
    });

    /* The phone's own keyboard, for players who chose it (WN.prefs.phoneKeys). An invisible field takes the letters. */

    const touch = window.matchMedia('(pointer: coarse)');
    // A phone on its side has no room for a board above its own keyboard: there the drawn keys stand beside the board (style.css).
    const turned = window.screen.orientation;
    const flat = () => !!turned && turned.type.startsWith('landscape') && Math.min(screen.width, screen.height) < 600;
    const phone = () => touch.matches && !!WN.prefs.phoneKeys && !flat();
    // Backspace says nothing in an empty field, so two spaces always stand in it.
    const REST = '  ';
    const field = document.createElement('input');
    Object.assign(field, { type: 'text', className: 'phone-field', autocomplete: 'off', autocapitalize: 'none', spellcheck: false, enterKeyHint: 'go', value: REST });
    field.setAttribute('autocorrect', 'off');
    const swap = document.createElement('button');
    swap.type = 'button';
    swap.className = 'chip-btn kb-swap';
    keyboard.before(swap);
    document.body.append(field); // outside the game, so it can take the focus while the board is still hidden

    // What the field holds and which of its letters are on the board. Android keyboards rewrite a whole word at once,
    // so the field is never touched while they compose: only the difference is played.
    let held = [...REST], played = held.map(() => false);
    function settle() {
      held = [...REST];
      played = held.map(() => false);
      if (field.value !== REST) field.value = REST;
      field.setSelectionRange(REST.length, REST.length);
    }
    function forget() { played.fill(false); }

    function take() {
      const now = [...field.value.normalize('NFC')].map(low);
      let a = 0, z = 0;
      while (a < now.length && a < held.length && now[a] === held[a]) a++;
      while (z < now.length - a && z < held.length - a && now[now.length - 1 - z] === held[held.length - 1 - z]) z++;
      const gone = played.slice(a, held.length - z).filter(Boolean).length, cut = held.length - z - a, fresh = now.slice(a, now.length - z);
      // the player deleted: at least one letter goes, also when the field had nothing of this row
      for (let n = fresh.length || !cut ? gone : Math.max(1, gone); n > 0; n--) press('back');
      const kept = [played.slice(0, a), played.slice(held.length - z)];
      held = now;
      played = [...kept[0], ...fresh.map(ch => press(ch, true) === true), ...kept[1]];
    }

    field.addEventListener('input', e => {
      take();
      if (!e.isComposing) settle();
    });
    field.addEventListener('compositionend', () => { take(); settle(); });
    field.addEventListener('beforeinput', e => {
      if (e.inputType === 'insertLineBreak') { e.preventDefault(); press('enter'); }
      else if (!field.value && e.inputType.startsWith('delete')) press('back');
    });
    field.addEventListener('keydown', e => {
      if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
      const key = { Enter: 'enter', ArrowLeft: 'left', ArrowRight: 'right' }[e.key];
      if (!key) return;
      e.preventDefault();
      press(key);
    });

    // Is the phone's keyboard up? Only the room it takes tells.
    const vv = window.visualViewport;
    const tall = {};
    const raised = () => {
      const h = vv.height * vv.scale, w = Math.round(vv.width * vv.scale);
      tall[w] = Math.max(tall[w] || 0, h);
      return h < tall[w] - 120;
    };
    function fit() {
      const on = raised() && document.activeElement === field, was = document.body.classList.contains('kb-up');
      document.body.classList.toggle('kb-up', on);
      document.body.classList.toggle('kb-tight', on && vv.height < 400);
      if (on) document.body.style.setProperty('--seen', Math.floor(vv.height) + 'px');
      if (on && !was) window.scrollTo(0, 0);
    }
    vv.addEventListener('resize', fit);
    field.addEventListener('focus', () => { settle(); fit(); });
    field.addEventListener('blur', fit);
    fit();

    /** Opens the phone's keyboard; must run in a tap. */
    function type() {
      if (!phone()) return;
      if (document.activeElement === field && !raised()) field.blur(); // Android keeps the focus when its keyboard is put away
      field.focus({ preventScroll: true });
    }
    const rest = () => field.blur();

    function syncPhone() {
      const on = phone();
      swap.hidden = !touch.matches || flat();
      const name = WN.t(on ? 'keys_game' : 'keys_phone');
      swap.innerHTML = WN.icon('keys', 18) + '<span></span>';
      swap.lastChild.textContent = name;
      swap.setAttribute('aria-label', name);
      field.setAttribute('aria-label', WN.t('keyboard_label'));
      field.hidden = !on;
      if (!on) rest();
      keyboard.classList.toggle('strip', on);
    }
    syncPhone();
    touch.addEventListener('change', syncPhone);
    if (turned) turned.addEventListener('change', syncPhone);
    document.addEventListener('wn:prefchange', syncPhone);
    document.addEventListener('wn:langchange', syncPhone);
    swap.addEventListener('click', () => {
      WN.setPref('phoneKeys', !WN.prefs.phoneKeys);
      if (open >= 0) type();
    });
    for (const el of [board, keyboard]) el.addEventListener('click', () => { if (open >= 0 && ready()) type(); });
    // A tap beside the field would take its focus and put the keyboard away.
    for (const el of [board, keyboard, swap]) el.addEventListener('mousedown', e => { if (phone()) e.preventDefault(); });

    return {
      render, reveal, wave, colour, clear, shake, refuse, up, type, rest,
      row: r => board.children[r],
      get open() { return open; },
      get count() { return letters.filter(Boolean).length; },
    };
  };

  /* ---------- Sounds: a few synthesised notes, no files ---------- */

  let audio = null;
  function note(freq, at, len, vol, type = 'triangle') {
    const t = audio.currentTime + at, osc = audio.createOscillator(), gain = audio.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(vol, t + .008);
    gain.gain.exponentialRampToValueAtTime(.0001, t + len);
    osc.connect(gain).connect(audio.destination);
    osc.start(t);
    osc.stop(t + len + .02);
  }
  const SCALE = [1, 1.125, 1.25, 1.5, 1.6875, 2, 2.25];
  const SOUNDS = {
    key: () => note(560, 0, .05, .05),
    back: () => note(380, 0, .05, .04),
    no: () => { note(170, 0, .12, .09, 'square'); note(140, .09, .16, .08, 'square'); },
    absent: i => note(196 * SCALE[i], 0, .12, .05),
    present: i => note(330 * SCALE[i], 0, .2, .09),
    correct: i => { note(523 * SCALE[i], 0, .3, .1); note(1046 * SCALE[i], 0, .2, .03, 'sine'); },
    win: () => [0, 2, 3, 5, 6].forEach((s, i) => note(523 * SCALE[s], i * .09, .5, .1)),
    lose: () => [3, 2, 0].forEach((s, i) => note(262 * SCALE[s], i * .18, .45, .08)),
    tick: () => note(880, 0, .05, .05, 'sine'),
  };
  const BUZZ = { key: 7, back: 7, no: [25, 40, 25], win: [30, 40, 30, 40, 90], lose: 120 };
  WN.sound = function (name, n = 0) {
    if (!WN.prefs.sound) return;
    try {
      audio ??= new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === 'suspended') audio.resume();
      SOUNDS[name](n);
      if (BUZZ[name] && navigator.vibrate) navigator.vibrate(BUZZ[name]);
    } catch (e) { }
  };
  document.addEventListener('wn:prefchange', e => { if (e.detail.name === 'sound' && e.detail.on) WN.sound('win'); });

  /* ---------- Confetti in the shape of the theme ---------- */

  const SHAPES = {
    tile(g, s, p) {
      g.beginPath();
      g.roundRect(-s, -s, s * 2, s * 2, s * .4);
      g.fill();
      if (!p.letter) return;
      g.fillStyle = 'rgba(0, 0, 0, .55)';
      g.font = `800 ${s * 1.35}px system-ui, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(p.letter, 0, s * .08);
    },
    star(g, s) {
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 ? s * .5 : s * 1.15, a = i * Math.PI / 5 - Math.PI / 2;
        g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      g.fill();
    },
    bubble(g, s) {
      g.beginPath();
      g.arc(0, 0, s, 0, 7);
      g.globalAlpha *= .75;
      g.fill();
      g.fillStyle = 'rgba(255, 255, 255, .8)';
      g.beginPath();
      g.arc(-s * .35, -s * .35, s * .25, 0, 7);
      g.fill();
    },
    leaf(g, s) {
      g.beginPath();
      g.moveTo(0, -s * 1.2);
      g.quadraticCurveTo(s * 1.1, -s * .2, 0, s * 1.2);
      g.quadraticCurveTo(-s * 1.1, -s * .2, 0, -s * 1.2);
      g.fill();
    },
    gem(g, s) {
      g.beginPath();
      [[0, -s * 1.2], [s, 0], [0, s * 1.2], [-s, 0]].forEach(([x, y]) => g.lineTo(x, y));
      g.fill();
    },
  };
  const THEME_SHAPE = { aqua: 'bubble', stardust: 'star', gold: 'star', forest: 'leaf', ruby: 'gem', retro: 'gem', xmas: 'star', ekim29: 'star', nisan23: 'bubble' };

  WN.confetti = function (from, word = '') {
    if (calm.matches || document.hidden) return;
    const css = getComputedStyle(document.documentElement);
    const colours = ['--correct', '--present', '--accent', '--correct'].map(v => css.getPropertyValue(v).trim());
    const extra = THEME_SHAPE[document.documentElement.dataset.theme];
    const chars = [...word];
    const box = from.getBoundingClientRect();
    const canvas = document.createElement('canvas'), g = canvas.getContext('2d');
    const dpr = Math.min(2, window.devicePixelRatio || 1), W = innerWidth, H = innerHeight;
    canvas.className = 'confetti';
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    document.body.append(canvas);
    const bits = Array.from({ length: W < 600 ? 60 : 110 }, (_, i) => {
      const a = -Math.PI / 2 + (Math.random() - .5) * 2.1, v = 420 + Math.random() * 620;
      const shape = extra && i % 3 ? extra : 'tile';
      return {
        x: box.left + Math.random() * box.width, y: box.top + box.height / 2,
        vx: Math.cos(a) * v, vy: Math.sin(a) * v, s: 6 + Math.random() * 7, r: Math.random() * 6, vr: (Math.random() - .5) * 9,
        flip: Math.random() * 6, vf: 4 + Math.random() * 7, colour: colours[i % colours.length], shape,
        letter: shape === 'tile' && i % 2 ? chars[i % chars.length] : '',
      };
    });
    const begin = performance.now();
    let last = begin;
    requestAnimationFrame(function frame(now) {
      const dt = Math.min(.04, (now - last) / 1000), age = (now - begin) / 1000;
      last = now;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, W, H);
      bits.forEach(p => {
        p.vy += 1150 * dt;
        p.vx *= 1 - 1.1 * dt;
        p.vy *= 1 - .9 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.r += p.vr * dt;
        p.flip += p.vf * dt;
        g.save();
        g.translate(p.x, p.y);
        g.rotate(p.r);
        g.scale(1, p.letter ? 1 : Math.cos(p.flip));
        g.globalAlpha = Math.min(1, Math.max(0, 2.9 - age));
        g.fillStyle = p.colour;
        SHAPES[p.shape](g, p.s, p);
        g.restore();
      });
      if (age < 2.9) requestAnimationFrame(frame);
      else canvas.remove();
    });
  };
})();
