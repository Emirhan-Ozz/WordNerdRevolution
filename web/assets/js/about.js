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
  draw();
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
