// Yazarken öneri: üye adları search_users ile.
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
      location.href = WN.profileUrl(item.value);
    }

    function render() {
      box.innerHTML = '';
      items.forEach((item, i) => {
        const row = document.createElement('button');
        row.type = 'button';
        row.className = 'suggest-item' + (i === active ? ' active' : '');
        if (item.avatar) {
          const av = document.createElement('span');
          av.className = 'avatar';
          av.style.width = av.style.height = '24px';
          av.dataset.avatar = JSON.stringify(item.avatar);
          row.appendChild(av);
        }
        const text = document.createElement('span');
        text.textContent = item.label;
        row.appendChild(text);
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
      if (WN.renderAvatars) WN.renderAvatars(box);
    }

    async function load() {
      const q = input.value.trim().replace(/^@/, '');
      if (q === lastQuery) return;
      lastQuery = q;
      if (!q) { items = []; box.hidden = true; return; }
      try {
        const data = await WN.rpc('search_users', { q, max_rows: 8 });
        if (!data || q !== lastQuery) return;
        items = data.ok ? data.items.map(u => ({ value: u.username, label: '@' + u.username, avatar: u.avatar })) : [];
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
