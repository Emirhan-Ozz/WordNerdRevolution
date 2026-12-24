// Nerdy'nin sitedeki hayatı: tıklanınca tepki verir, kartların arkasından bakar, sayfanın altında gezer, şifre yazılırken gözünü kapatır,
// uzun süre dokunulmazsa uyur. Gezinme ve ipuçları ayarlardan kapatılabilir (WN.prefs.nerdy).
(function () {
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  const rnd = (a, b) => a + Math.random() * (b - a);
  const any = list => list[Math.floor(Math.random() * list.length)];
  const wait = ms => new Promise(done => setTimeout(done, ms));
  const roams = () => WN.prefs.nerdy !== false;
  const everybody = () => [...document.querySelectorAll('.nerdy')].filter(el => WN.nerdyKnown(el) && el.offsetWidth);
  const busyScreen = () => document.hidden || document.querySelector('dialog[open]') || document.documentElement.classList.contains('only-theme');

  /* ---------- Tıklama ---------- */

  let pokes = 0, pokeAt = 0;
  document.addEventListener('click', e => {
    const el = e.target.closest && e.target.closest('.nerdy');
    if (!el || el.closest('a, button')) return;
    pokes = Date.now() - pokeAt < 900 ? pokes + 1 : 1;
    pokeAt = Date.now();
    if (pokes >= 5) { pokes = 0; WN.nerdyReact(el, 'dizzy', 3200); WN.nerdySay(el, WN.t('nerdy_dizzy')); return; }
    WN.nerdyReact(el, any(['laugh', 'love', 'spin', 'dance', 'surprise', 'juggle', 'cheer']), 2400);
    WN.nerdySay(el, WN.pick(Math.random() < .5 ? 'nerdy_poke' : 'nerdy_tips'));
  });

  /* ---------- Sayfadaki olaylar ---------- */

  const messages = document.getElementById('messages');
  if (messages) new MutationObserver(() => {
    const alert = messages.querySelector('.alert');
    if (alert) everybody().forEach(el => WN.nerdyReact(el, alert.classList.contains('error') ? 'no' : 'clap', 2000));
  }).observe(messages, { childList: true });
  // Kabul edilmeyen tahmin: başını sallar (play.js haber verir)
  document.addEventListener('wn:refused', () => everybody().forEach(el => WN.nerdyReact(el, 'no')));

  // Giriş ve kayıt: şifre alanında gözünü kapatır, "şifreyi göster" açıksa tek gözle bakar.
  const guard = document.querySelector('.welcome-nerdy');
  if (guard) {
    const look = () => {
      const f = document.activeElement, secret = f && f.closest && f.closest('.pw-wrap');
      const input = secret && secret.querySelector('input');
      WN.nerdy(guard, input ? (input.type === 'password' ? 'cover' : 'spy') : 'wave');
    };
    ['focusin', 'focusout', 'click'].forEach(type => document.addEventListener(type, () => setTimeout(look)));
  }
  // Yazarken gözleri imlece değil yazıya bakar.
  document.addEventListener('input', e => {
    if (!e.target.matches || !e.target.matches('input:not([type="password"]), textarea')) return;
    const r = e.target.getBoundingClientRect();
    WN.nerdyLook(r.left + Math.min(r.width - 10, 14 + (e.target.value || '').length * 9), r.top + r.height / 2);
  });

  /* ---------- Uyku ---------- */

  const DOZE = 75 * 1000;
  let dozing = false, dozeTimer = 0;
  const nap = el => WN.nerdyReact(el, 'sleep', Infinity);
  /** Yeni hâline geçer; herkes uyuyorsa o da uyur. */
  const pose = (el, anim) => { WN.nerdy(el, anim); if (dozing) nap(el); };
  function awake() {
    clearTimeout(dozeTimer);
    dozeTimer = setTimeout(() => { dozing = true; everybody().filter(el => el.dataset.anim !== 'walk').forEach(nap); }, DOZE);
    if (!dozing) return;
    dozing = false;
    everybody().forEach(el => WN.nerdyReact(el, 'surprise', 1100));
  }
  if (!calm.matches) {
    ['pointerdown', 'pointermove', 'keydown', 'scroll'].forEach(type => addEventListener(type, awake, { passive: true }));
    awake();
  }

  /* ---------- Kart arkasından bakan Nerdy ---------- */

  let tips = 0;
  const tip = el => { if (tips < 3 && !dozing) { tips++; WN.nerdySay(el, WN.pick('nerdy_tips'), 5200); } };

  const LEDGE = ['leaderboard.html', 'challenges.html', 'follows.html', 'notifications.html', 'search.html', 'settings.html', 'profile.html', 'forgot.html'];
  async function ledge() {
    const first = [...document.querySelectorAll('#main > *')].find(el => !el.matches('h1, .sr-only, #messages, script, dialog'));
    if (!first) return;
    const shelf = document.createElement('div');
    shelf.className = 'nd-ledge';
    shelf.innerHTML = `<i>${WN.nerdyTag('peek')}</i>`;
    first.before(shelf);
    const el = shelf.querySelector('.nerdy');
    const place = () => shelf.style.setProperty('--at', rnd(.5, .9).toFixed(3));
    place();
    WN.paint(shelf);
    await wait(500);
    shelf.classList.add('up');
    let jump = null;
    el.addEventListener('click', () => { clearTimeout(jump); jump = setTimeout(move, 2300); });
    async function move() {
      shelf.classList.remove('up');
      await wait(rnd(700, 1700));
      place();
      await wait(60);
      pose(el, Math.random() < .3 ? 'wave' : 'peek');
      shelf.classList.add('up');
    }
    if (calm.matches) return;
    for (let n = 1; shelf.isConnected && roams(); n++) {
      await wait(rnd(9000, 15000));
      if (busyScreen() || dozing || el.matches(':hover') || shelf.querySelector('.say.show')) continue;
      if (n % 3 === 1) tip(el); else await move();
    }
  }

  /* ---------- Sayfanın altında gezen Nerdy ---------- */

  async function stroll() {
    const footer = document.querySelector('.footer');
    if (!footer) return;
    footer.classList.add('nd-path');
    footer.insertAdjacentHTML('afterbegin', WN.nerdyTag('idle', 'nd-walker'));
    const el = footer.firstElementChild;
    const room = () => Math.max(0, footer.clientWidth - el.offsetWidth - 16);
    let at = rnd(.3, .7) * room();
    const go = (x, sec) => { el.style.transition = `transform ${sec}s linear`; el.style.transform = `translateX(${Math.round(x)}px)`; };
    go(at, 0);
    WN.paint(footer);
    // Üstüne gelince olduğu yerde durur.
    let arrive = null;
    el.addEventListener('pointerenter', () => {
      if (!arrive) return;
      at = new DOMMatrix(getComputedStyle(el).transform).m41;
      go(at, 0);
      arrive();
    });
    const REST = ['idle', 'idle', 'wave', 'read', 'juggle', 'dance', 'think', 'flick'];
    while (el.isConnected && roams()) {
      await wait(rnd(3500, 8000));
      if (busyScreen() || dozing || el.matches(':hover')) continue;
      const r = el.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight) continue;
      if (Math.random() < .62) {
        const to = rnd(.12, .88) * room(), sec = Math.abs(to - at) / 62;
        if (sec < 1) continue;
        WN.nerdyFace(el, to > at ? 1 : -1);
        WN.nerdy(el, 'walk');
        go(to, sec);
        at = to;
        await new Promise(done => { arrive = done; setTimeout(done, sec * 1000); });
        arrive = null;
        WN.nerdyFace(el, 1);
        pose(el, 'idle');
      } else {
        WN.nerdy(el, any(REST));
        if (Math.random() < .35) tip(el);
      }
    }
  }

  let settled = false;
  function settle() {
    if (settled || !roams()) return;
    settled = true;
    if (LEDGE.includes(WN.page)) ledge();
    if (!document.querySelector('.game-area') && !calm.matches) stroll();
  }
  document.addEventListener('wn:prefchange', () => {
    if (roams()) { settle(); return; }
    settled = false;
    document.querySelectorAll('.nd-ledge, .nd-walker').forEach(el => el.remove());
    document.querySelectorAll('.nd-path').forEach(el => el.classList.remove('nd-path'));
  });
  settle();
})();
