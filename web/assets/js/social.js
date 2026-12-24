// Her sayfada: canlı kanal yardımcısı, bildirim zili, takip düğmesi. avatar.js'ten sonra yüklenir.
(function () {
  const esc = WN.esc;

  // Özel kanaldaki "change" yayınında refresh'i çağırır. Kanal açıkken seyrek, kapalıyken sık yoklar; sekme gizliyken yoklamaz.
  WN.live = function (topic, refresh, { down, up }) {
    let live = false;
    let stopped = false;
    let timer = null;
    let running = false;
    let again = false;
    async function run() {
      if (stopped) return;
      if (running) { again = true; return; }
      running = true;
      clearTimeout(timer);
      try { await refresh(); } catch (e) { /* ağ hatası: sonraki yoklamada denenir */ }
      running = false;
      if (stopped) return;
      if (again) { again = false; run(); return; }
      timer = setTimeout(() => { if (!document.hidden) run(); }, live ? up : down);
    }
    const onVisible = () => { if (!document.hidden) run(); };
    document.addEventListener('visibilitychange', onVisible);
    const channel = WN.sb.channel(topic, { config: { private: true } });
    channel.on('broadcast', { event: 'change' }, run);
    WN.ready.then(() => WN.sb.realtime.setAuth()).then(() => {
      if (!stopped) channel.subscribe(status => { live = status === 'SUBSCRIBED'; run(); });
    });
    run();
    return {
      refresh: run,
      stop() {
        stopped = true;
        clearTimeout(timer);
        document.removeEventListener('visibilitychange', onVisible);
        WN.sb.removeChannel(channel);
      },
    };
  };

  // ---------------------------------------------------------------- takip düğmesi

  const button = followed => `class="btn small ${followed ? 'ghost' : 'primary'}" data-followed="${followed}" data-i18n="${followed ? 'unfollow' : 'follow'}"`;
  // u: { username, me, followed }. Sonuç document üzerinde wn:follow olayıyla duyurulur.
  WN.followButton = u => (u.me || !WN.isMember() ? '' : `<button type="button" data-follow="${esc(u.username)}" ${button(u.followed)}>${esc(WN.t(u.followed ? 'unfollow' : 'follow'))}</button>`);
  document.addEventListener('click', async e => {
    const btn = e.target.closest('[data-follow]');
    if (!btn || btn.disabled) return;
    const leaving = btn.dataset.followed === 'true', u = btn.dataset.follow;
    if (leaving && !await WN.confirm({ title: WN.t('unfollow_title', { u }), text: WN.t('confirm_unfollow', { u }), ok: WN.t('unfollow'), danger: true })) return;
    btn.disabled = true;
    const messages = document.getElementById('messages');
    try {
      const res = await WN.rpc('set_follow', { username: u, follow: !leaving });
      if (!res) return;
      WN.show(messages, res.ok ? null : res.error);
      if (res.ok) {
        const box = document.createElement('div');
        box.innerHTML = WN.followButton({ username: u, followed: res.followed });
        btn.replaceWith(box.firstChild);
        document.dispatchEvent(new CustomEvent('wn:follow', { detail: { ...res, username: u } }));
      }
    } catch (err) {
      WN.show(messages, 'err_network');
    }
    btn.disabled = false;
  });

  // ---------------------------------------------------------------- bildirimler

  // Bildirimin gideceği adres ve metnin parametreleri.
  function view(n) {
    const params = { u: '@' + (n.actor || '') };
    if (n.type.startsWith('challenge_')) {
      if (n.type === 'challenge_invite') {
        params.f = n.data.format === 'endless' ? '∞' : String(n.data.format).toUpperCase();
        params.n = n.data.size;
      }
      return ['challenge.html?id=' + encodeURIComponent(n.data.id), params];
    }
    if (n.type === 'season_award') return ['profile.html', { ...params, t: '@t:title_' + n.data.title }];
    if (n.type === 'whisper') return ['sohbet.html?room=general&msg=' + encodeURIComponent(n.actor || ''), params];
    if (n.type === 'passed') return ['leaderboard.html', { ...params, p: n.data.points }];
    return [WN.profileUrl(n.actor || ''), params];
  }
  const two = x => String(x).padStart(2, '0');
  WN.notification = (n, size) => {
    const [href, params] = view(n);
    const d = new Date(n.at);
    return {
      href: esc(href), avatar: WN.avatarTag(n.avatar, size), day: two(d.getDate()) + '.' + two(d.getMonth() + 1), year: d.getFullYear(), time: two(d.getHours()) + ':' + two(d.getMinutes()),
      text: `<span data-i18n="notif_${esc(n.type)}" data-i18n-params="${esc(JSON.stringify(params))}"></span>`,
    };
  };

  const bell = document.getElementById('bell');
  if (bell) {
    const list = document.getElementById('bellList');
    let drawn = null;
    const live = WN.live('user:' + WN.me.id, async () => {
      const d = await WN.rpc('notifications_list', { max_rows: 5 });
      if (!d || !d.ok) return;
      const text = JSON.stringify(d);
      if (text === drawn) return;
      const first = drawn === null;
      drawn = text;
      bell.classList.toggle('ringing', d.unread > 0);
      document.querySelector('.cw-launch')?.classList.toggle('has-whisper', d.items.some(n => n.type === 'whisper' && !n.read));
      bell.querySelector('.badge-dot')?.remove();
      if (d.unread) bell.insertAdjacentHTML('beforeend', `<span class="badge-dot">${d.unread > 9 ? '9+' : d.unread}</span>`);
      list.innerHTML = d.items.map(n => {
        const v = WN.notification(n, 32);
        return `<a class="pop-item${n.read ? '' : ' unread'}" href="${v.href}">${v.avatar}<span class="pop-text">${v.text}<small class="muted">${v.day} ${v.time}</small></span></a>`;
      }).join('') || '<p class="muted small pop-empty" data-i18n="no_notifications"></p>';
      WN.paint(list);
      if (!first) document.dispatchEvent(new Event('wn:notified'));
    }, { down: 60000, up: 300000 });
    document.addEventListener('wn:bell', live.refresh);
  }
})();
