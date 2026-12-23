// Kullanıcı arama (search.html) ve takipçi listeleri (follows.html).
(function () {
  if (!WN.requireLogin()) return;
  const esc = WN.esc;
  const query = new URLSearchParams(location.search);
  const root = document.getElementById('people');
  const messages = document.getElementById('messages');
  const empty = key => `<p class="muted" data-i18n="${key}"></p>`;
  const rows = (items, small) => `<ul class="user-list">${items.map(u => `<li><a class="player" href="${WN.profileUrl(u.username)}">${WN.avatarTag(u.avatar, 40)}
    <div><div>@${esc(u.username)}</div>${small(u)}</div></a>${WN.followButton(u)}</li>`).join('')}</ul>`;

  document.addEventListener('wn:follow', e => {
    const count = root.querySelector(`[data-count="${e.detail.username}"]`);
    if (count) count.textContent = e.detail.followers;
  });

  async function search() {
    const q = (query.get('q') || '').trim();
    document.getElementById('searchForm').elements.q.value = q;
    if (!q) return empty('search_hint');
    const d = await WN.rpc('search_users', { q });
    if (!d) return null;
    if (!d.ok) return `<div class="alert error" data-i18n="${d.error}"></div>`;
    return (d.items.length ? rows(d.items, u => `<small class="muted"><span data-count="${esc(u.username)}">${u.followers}</span> <span data-i18n="followers"></span></small>`) : empty('no_results'));
  }

  async function follows() {
    const kind = query.get('type') === 'following' ? 'following' : 'followers';
    const d = await WN.rpc('follow_list', { username: query.get('u'), kind });
    if (!d) return null;
    if (!d.ok) return `<div class="alert error" data-i18n="${d.error}" data-i18n-params="${esc(JSON.stringify({ u: '@' + query.get('u') }))}"></div>`;
    const tab = k => `<a href="follows.html?u=${encodeURIComponent(d.username)}&type=${k}" class="${k === kind ? 'active' : ''}" data-i18n="${k}"></a>`;
    return `<div class="card-head"><h2><a href="${WN.profileUrl(d.username)}">@${esc(d.username)}</a> · <span data-i18n="${kind}"></span> (${d.items.length})</h2>
      <nav class="tabs">${tab('followers')}${tab('following')}</nav></div>` + (d.items.length
      ? rows(d.items, u => (u.avatar.title !== 'none' ? `<small class="muted" data-i18n="title_${esc(u.avatar.title)}"></small>` : '')) : empty('nobody_here'));
  }

  (document.getElementById('searchForm') ? search() : follows()).then(html => {
    if (html === null) return;
    root.innerHTML = html;
    WN.applyI18n();
    WN.renderAvatars(root);
  }).catch(() => WN.show(messages, 'err_network'));
})();
