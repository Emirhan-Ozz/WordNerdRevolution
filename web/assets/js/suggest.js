// Kullanıcı arama kutularında (data-suggest) yazarken çıkan öneriler.
(function () {
  document.querySelectorAll('input[data-suggest]').forEach(input => {
    const box = document.createElement('div');
    box.className = 'suggest-box';
    box.hidden = true;
    input.setAttribute('autocomplete', 'off');
    input.parentElement.classList.add('suggest-wrap');
    input.after(box);

    let items = [];
    let active = -1;
    let timer = null;
    let lastQuery = null;

    function choose(item) {
      WN.go(WN.profileUrl(item.username));
    }

    function render() {
      box.innerHTML = '';
      items.forEach((item, i) => {
        const row = document.createElement('button');
        row.type = 'button';
        row.className = 'suggest-item' + (i === active ? ' active' : '');
        row.innerHTML = WN.avatarTag(item.avatar, 24) + `<span>@${WN.esc(item.username)}</span>`;
        row.addEventListener('mousedown', e => { e.preventDefault(); choose(item); });
        box.appendChild(row);
      });
      if (!items.length) {
        const empty = document.createElement('div');
        empty.className = 'suggest-empty';
        empty.textContent = WN.t('no_results');
        box.appendChild(empty);
      }
      box.hidden = false;
      WN.renderAvatars(box);
    }

    async function load() {
      const q = input.value.trim().replace(/^@/, '');
      if (q === lastQuery) return;
      lastQuery = q;
      if (!q) { items = []; box.hidden = true; return; }
      try {
        const data = await WN.rpc('search_users', { q, max_rows: 8 });
        if (!data || q !== lastQuery) return;
        items = data.ok ? data.items : [];
        active = -1;
        render();
      } catch (e) { box.hidden = true; }
    }

    input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(load, 150); });
    input.addEventListener('focus', () => { if (items.length && input.value.trim()) box.hidden = false; });
    input.addEventListener('blur', () => { setTimeout(() => { box.hidden = true; }, 100); });
    input.addEventListener('keydown', e => {
      if (box.hidden || !items.length) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        active = (active + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length;
        render();
      } else if (e.key === 'Enter' && active >= 0) {
        e.preventDefault();
        choose(items[active]);
      } else if (e.key === 'Escape') {
        box.hidden = true;
      }
    });
  });
})();
