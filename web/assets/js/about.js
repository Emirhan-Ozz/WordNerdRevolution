// Hakkında sayfası: tıklanınca siteyi anında değiştiren tema listesi ve rakamlar.
(function () {
  const list = document.getElementById('abThemes');
  const select = document.getElementById('themeSelect');
  if (!list || !select) return;
  function draw() {
    list.innerHTML = '';
    [...select.options].filter(opt => WN.themeOpen(opt.value)).forEach(opt => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ab-theme' + (opt.value === select.value ? ' active' : '');
      b.setAttribute('aria-pressed', opt.value === select.value ? 'true' : 'false');
      b.innerHTML = `${WN.themeIcon(opt.value, 34)}<span>${opt.textContent.trim()}</span>`;
      b.addEventListener('click', () => WN.setTheme(opt.value));
      list.appendChild(b);
    });
  }
  // Nerdy'nin gardırobu: her tema kendi kıyafetiyle.
  function dress() {
    const box = document.getElementById('abDress');
    box.hidden = false;
    box.innerHTML = [...select.options].map(opt => `<button type="button" class="ab-suit" data-theme="${opt.value}" title="${opt.textContent.trim()}" aria-label="${opt.textContent.trim()}">${WN.nerdyTag('idle')}</button>`).join('');
    box.querySelectorAll('.ab-suit').forEach(b => {
      const el = b.firstElementChild;
      b.addEventListener('pointerenter', () => WN.nerdyReact(el, ['wave', 'cheer', 'dance', 'love'][Math.floor(Math.random() * 4)], 1800));
      if (WN.themeOpen(b.dataset.theme)) b.addEventListener('click', () => WN.setTheme(b.dataset.theme)); else b.disabled = true;
    });
    WN.paint(box);
  }
  draw();
  dress();
  document.addEventListener('wn:langchange', draw);
  document.addEventListener('wn:themechange', draw);
  document.addEventListener('wn:themelist', draw);
})();

// Rakamlar: girişsiz de okunur, yalnızca dört toplam döner.
(async function () {
  const { data } = await WN.sb.rpc('site_stats');
  if (!data) return;
  document.querySelectorAll('[data-stat]').forEach(el => { el.textContent = Number(data[el.dataset.stat] || 0).toLocaleString('tr-TR'); });
})();
