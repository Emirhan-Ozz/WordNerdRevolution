// Ocean theme (the fish SVG faces right, so it always swims head first): fish jump out of the water next to the board, and now and then a gull snatches one.
(function () {
  const fx = document.querySelector('.theme-fx');
  if (!fx || !fx.animate) return;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const FISH = '<svg viewBox="0 0 30 14"><g transform="matrix(-1 0 0 1 30 0)"><path fill="currentColor" d="M2 7 C6 1 16 0 22 5 L29 1 L27 7 L29 13 L22 9 C16 14 6 13 2 7Z"/><circle cx="7" cy="6" r="1.1" fill="#0b2033"/></g></svg>';
  const GULL = '<svg viewBox="0 0 40 18"><path fill="currentColor" d="M1 9 C7 2 13 2 20 10 C27 2 33 2 39 9 C33 6 27 7 20 14 C13 7 7 6 1 9Z"/></svg>';
  const CATCH_CHANCE = 0.02;
  let timer = null;

  const isOcean = () => document.documentElement.dataset.theme === 'aqua';
  const rand = (a, b) => a + Math.random() * (b - a);

  function add(cls, html) {
    const el = document.createElement('span');
    el.className = cls;
    if (html) el.innerHTML = html;
    fx.appendChild(el);
    return el;
  }

  // Free space on the left and right of the board (or of the page content).
  function sideX() {
    const target = document.getElementById('board') || document.querySelector('.board, main .card, main');
    const W = window.innerWidth;
    let l = W / 2 - 260, r = W / 2 + 260;
    if (target) { const b = target.getBoundingClientRect(); l = b.left; r = b.right; }
    const left = Math.random() < 0.5;
    const lo = left ? 24 : r + 50, hi = left ? l - 70 : W - 60;
    if (hi - lo < 40) return null;
    return { x: rand(lo, hi), dir: Math.random() < 0.5 ? 1 : -1 };
  }

  function splash(x, y) {
    const s = add('fx-splash');
    s.animate([
      { transform: `translate(${x - 17}px, ${y - 6}px) scale(.3, .5)`, opacity: .9 },
      { transform: `translate(${x - 17}px, ${y - 12}px) scale(1.2, 1)`, opacity: 0 },
    ], { duration: 550, easing: 'ease-out' }).onfinish = () => s.remove();
  }

  function jump() {
    if (!isOcean() || document.hidden || reduce.matches) return;
    const spot = sideX();
    if (!spot) return;
    const water = window.innerHeight - 58;
    const h = rand(130, 220), dx = spot.dir * rand(60, 120), dur = rand(1150, 1500);
    const x0 = spot.x, x1 = x0 + dx;
    const fish = add('fx-fish', FISH);
    const flip = spot.dir < 0 ? -1 : 1;
    const at = (t) => {
      const x = x0 + dx * t, y = water - 4 * h * t * (1 - t);
      const ang = Math.atan2(-(4 * h * (1 - 2 * t)), Math.abs(dx)) * 180 / Math.PI;
      return `translate(${x - 15}px, ${y - 7}px) scaleX(${flip}) rotate(${ang}deg)`;
    };
    splash(x0, water);
    const caught = Math.random() < CATCH_CHANCE;
    const steps = caught ? 6 : 11;
    const frames = Array.from({ length: steps }, (_, k) => ({ transform: at((caught ? 0.5 : 1) * k / (steps - 1)) }));
    const a = fish.animate(frames, { duration: caught ? dur / 2 : dur, easing: 'linear' });
    if (!caught) {
      a.onfinish = () => { splash(x1, water); fish.remove(); };
      return;
    }
    // A gull swoops in, grabs the fish at the top of its jump and flies off with it.
    const ax = x0 + dx / 2, ay = water - h;
    const gull = add('fx-gull', GULL);
    const fromLeft = Math.random() < 0.5;
    const sx = fromLeft ? -60 : window.innerWidth + 60, sy = rand(20, 80);
    const ex = fromLeft ? window.innerWidth + 80 : -80, ey = -60;
    gull.animate([
      { transform: `translate(${sx}px, ${sy}px)` },
      { transform: `translate(${ax - 22}px, ${ay - 18}px)` },
    ], { duration: dur / 2, easing: 'cubic-bezier(.3, 0, .7, 1)' });
    a.onfinish = () => {
      const away = { duration: 1700, easing: 'cubic-bezier(.4, 0, .9, .6)' };
      gull.animate([{ transform: `translate(${ax - 22}px, ${ay - 18}px)` }, { transform: `translate(${ex}px, ${ey}px)` }], away).onfinish = () => gull.remove();
      fish.animate([
        { transform: `translate(${ax - 15}px, ${ay - 4}px) rotate(80deg)` },
        { transform: `translate(${ex + 7}px, ${ey + 14}px) rotate(80deg)` },
      ], away).onfinish = () => fish.remove();
    };
  }

  function loop() {
    clearTimeout(timer);
    if (!isOcean()) return;
    jump();
    timer = setTimeout(loop, rand(2200, 4500));
  }
  document.addEventListener('wn:themechange', loop);
  loop();
})();
