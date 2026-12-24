// Kullanıcı arama kutularında (data-suggest) yazarken çıkan öneriler, kutu boşken son aramalar.
(function () {
  // Son 5 arama yalnızca bu tarayıcıda, kullanıcıya özel durur: [{ q, user }]. user: doğrudan profiline gidilen kişi.
  const KEY = 'wn_searches_' + (WN.me ? WN.me.id : ''), LIMIT = 5;
  const same = (a, b) => a.toLowerCase() === b.toLowerCase();
  const recent = WN.searches = {
    list() { const l = WN.store.get(KEY, []); return Array.isArray(l) ? l.filter(s => s && typeof s.q === 'string').slice(0, LIMIT) : []; },
    add(text, user = false) {
      const q = text.trim().replace(/^@/, '');
      if (!q || !WN.me) return;
      const old = recent.list().find(s => same(s.q, q));
      WN.store.set(KEY, [{ q, user: user || !!(old && old.user) }, ...recent.list().filter(s => !same(s.q, q))].slice(0, LIMIT));
    },
    remove(q) { WN.store.set(KEY, recent.list().filter(s => !same(s.q, q))); },
    clear() { WN.store.set(KEY, null); },
    url: s => (s.user ? WN.profileUrl(s.q) : 'search.html?q=' + encodeURIComponent(s.q)),
    /** Listeyi box içine çizer; bir şey silinince yeniden çizer ve changed'i çağırır. Boşsa box'ı da boşaltır. */
    draw(box, changed = () => { }) {
      const items = recent.list();
      box.innerHTML = items.length ? `<div class="recent-head"><span data-i18n="recent_searches"></span><button type="button" data-clear data-i18n="recent_clear"></button></div>
        ${items.map(s => `<div class="recent-item"><a class="suggest-item" href="${recent.url(s)}">${WN.icon(s.user ? 'user' : 'clock', 16)}<span>${s.user ? '@' : ''}${WN.esc(s.q)}</span></a>
          <button type="button" class="recent-x" data-q="${WN.esc(s.q)}" data-i18n-title="recent_remove" data-i18n-aria="recent_remove">${WN.icon('close', 13)}</button></div>`).join('')}` : '';
      WN.paint(box);
      box.onclick = e => {
        const b = e.target.closest('button');
        if (!b) return;
        if ('clear' in b.dataset) recent.clear(); else recent.remove(b.dataset.q);
        recent.draw(box, changed);
        changed(recent.list().length);
      };
    },
  };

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
      recent.add(item.username, true);
      WN.go(WN.profileUrl(item.username));
    }

    // Arama sayfası son aramaları kendi içinde gösterir (data-recent="page").
    function showRecent() {
      if (input.dataset.recent === 'page' || !recent.list().length) { box.hidden = true; return; }
      recent.draw(box, left => { box.hidden = !left; });
      box.hidden = false;
    }
    box.addEventListener('mousedown', e => { if (e.target.closest('.recent-item, .recent-head')) e.preventDefault(); }); // kutu odağı kaybetmesin

    function render() {
      box.innerHTML = '';
      box.onclick = null;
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
      if (!q) { items = []; showRecent(); return; }
      try {
        const data = await WN.rpc('search_users', { q, max_rows: 8 });
        if (!data || q !== lastQuery) return;
        items = data.ok ? data.items : [];
        active = -1;
        render();
      } catch (e) { box.hidden = true; }
    }

    input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(load, 150); });
    input.addEventListener('focus', () => { if (!input.value.trim()) showRecent(); else if (items.length) box.hidden = false; });
    input.addEventListener('blur', () => { setTimeout(() => { box.hidden = true; }, 100); });
    input.addEventListener('keydown', e => {
      if (e.key === 'Escape') { box.hidden = true; return; }
      if (box.hidden || !items.length) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        active = (active + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length;
        render();
      } else if (e.key === 'Enter' && active >= 0) {
        e.preventDefault();
        choose(items[active]);
      }
    });
  });
})();
