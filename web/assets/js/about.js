// Hakkında sayfası: tıklanınca siteyi anında değiştiren tema listesi ve rakamlar.
(function () {
  const list = document.getElementById('abThemes');
  const select = document.getElementById('themeSelect');
  if (!list || !select || !WN.themeColors) return;
  function draw() {
    list.innerHTML = '';
    [...select.options].forEach(opt => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ab-theme' + (opt.value === select.value ? ' active' : '');
      b.setAttribute('aria-pressed', opt.value === select.value ? 'true' : 'false');
      const cols = WN.themeColors[opt.value] || WN.themeColors.classic;
      b.innerHTML = `<span class="ab-theme-sw" style="background:linear-gradient(135deg, ${cols[0]} 0 45%, ${cols[1]} 45% 72%, ${cols[2]} 72%)"></span>${WN.icon('theme-' + opt.value, 20, 'theme-ico')}<span>${opt.textContent.trim()}</span>`;
      b.addEventListener('click', () => WN.setTheme(opt.value));
      list.appendChild(b);
    });
  }
  draw();
  document.addEventListener('wn:langchange', draw);
  document.addEventListener('wn:themechange', draw);
})();

// Rakamlar: girişsiz de okunur, yalnızca dört toplam döner.
(async function () {
  const { data } = await WN.sb.rpc('site_stats');
  if (!data) return;
  document.querySelectorAll('[data-stat]').forEach(el => { el.textContent = Number(data[el.dataset.stat] || 0).toLocaleString('tr-TR'); });
})();
