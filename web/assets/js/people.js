// Kullanıcı arama (search.html) ve takipçi listeleri (follows.html).
(function () {
  if (!WN.requireLogin()) return;
  const esc = WN.esc;
  const query = new URLSearchParams(location.search);
  const root = document.getElementById('people');
  const form = document.getElementById('searchForm');
  const past = document.getElementById('pastSearches');
  // Sonuçtan profiline gidilen kişi de son aramalara yazılır.
  if (form) root.addEventListener('click', e => { const a = e.target.closest('a.player'); if (a) WN.searches.add(new URL(a.href).searchParams.get('u'), true); });
  const rows = (items, small) => `<ul class="user-list">${items.map(u => `<li><a class="player" href="${WN.profileUrl(u.username)}">${WN.avatarTag(u.avatar, 40)}
    <div><div>@${esc(u.username)}</div>${small(u)}</div></a>${WN.followButton(u)}</li>`).join('')}</ul>`;

  document.addEventListener('wn:follow', e => {
    const count = root.querySelector(`[data-count="${e.detail.username}"]`);
    if (count) count.textContent = e.detail.followers;
  });

  async function search() {
    const q = form.elements.q.value.trim();
    if (!q) return WN.emptyNote('search_hint', null, 'wave');
    WN.searches.add(q);
    const d = await WN.rpc('search_users', { q });
    if (!d) return null;
    if (!d.ok) return WN.alertBox(d.error);
    return d.items.length ? rows(d.items, u => `<small class="muted"><span data-count="${esc(u.username)}">${u.followers}</span> <span data-i18n="followers"></span></small>`) : WN.emptyNote('no_results');
  }

  async function follows() {
    const kind = query.get('type') === 'following' ? 'following' : 'followers';
    const d = await WN.rpc('follow_list', { username: query.get('u'), kind });
    if (!d) return null;
    if (!d.ok) return WN.alertBox(d.error, 'error', { u: '@' + query.get('u') });
    const tab = k => `<a href="follows.html?u=${encodeURIComponent(d.username)}&type=${k}" class="${k === kind ? 'active' : ''}" data-i18n="${k}"></a>`;
    return `<div class="card-head"><h2><a href="${WN.profileUrl(d.username)}">@${esc(d.username)}</a> · <span data-i18n="${kind}"></span> (${d.items.length})</h2>
      <nav class="tabs">${tab('followers')}${tab('following')}</nav></div>` + (d.items.length
      ? rows(d.items, u => (u.avatar.title !== 'none' ? `<small class="muted" data-i18n="title_${esc(u.avatar.title)}"></small>` : ''))
      : WN.emptyNote('nobody_here', ['search.html', 'search_users', 'search']));
  }

  const draw = () => (form ? search() : follows()).then(html => {
    if (html === null) return;
    root.innerHTML = html;
    WN.paint(root);
    if (past) { past.hidden = !!form.elements.q.value.trim() || !WN.searches.list().length; WN.searches.draw(past, left => { past.hidden = !left; }); }
  }).catch(() => WN.show(document.getElementById('messages'), 'err_network'));

  if (form) {
    form.elements.q.value = query.get('q') || '';
    form.addEventListener('submit', e => {
      e.preventDefault();
      history.replaceState(null, '', 'search.html?' + new URLSearchParams(new FormData(form)));
      draw();
    });
  }
  draw();
})();
