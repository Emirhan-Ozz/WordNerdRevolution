// Bildirimler sayfası: son 50 bildirim; açılınca hepsi okundu sayılır.
(function () {
  if (!WN.requireMember()) return;
  const root = document.getElementById('list');
  const load = async () => {
    const d = await WN.rpc('notifications_list', { mark_read: true });
    if (!d) return;
    if (!d.ok) return WN.show(document.getElementById('messages'), d.error);
    root.innerHTML = d.items.length ? `<ul class="user-list notif-list">${d.items.map(n => {
      const v = WN.notification(n, 36);
      return `<li class="${n.read ? '' : 'unread'}"><a class="player" href="${v.href}">${v.avatar}${v.text}</a><small class="muted">${v.day}.${v.year} ${v.time}</small></li>`;
    }).join('')}</ul>` : WN.emptyNote('no_notifications', ['challenges.html', 'nav_challenges', 'swords']);
    WN.paint(root);
  };
  const run = () => load().catch(() => WN.show(document.getElementById('messages'), 'err_network'));
  document.addEventListener('wn:notified', run);
  run();
})();
