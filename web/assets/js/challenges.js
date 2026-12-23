// Meydan okuma listesi ve yeni seri penceresi.
(function () {
  if (!WN.requireLogin()) return;
  const esc = WN.esc;
  const $ = id => document.getElementById(id);
  const messages = $('messages');
  const dialog = $('createDialog');
  const form = $('createForm');
  const TITLES = { friend: 'kind_friend', link: 'kind_link', group: 'kind_group' };
  const member = WN.isMember();
  $('createGrid').hidden = !member;
  $('guestNote').hidden = member;

  const showError = (key, params) => {
    WN.show(messages, key, 'error', params);
    messages.scrollIntoView({ block: 'nearest' });
  };

  function row(c) {
    const [key, params] = c.status;
    return `<li class="ch-row" data-id="${c.id}"><a class="ch-main" href="challenge.html?id=${c.id}">
      <span class="ch-avatars">${c.others.slice(0, 3).map(o => WN.avatarTag(o.avatar, 32)).join('') || '<span class="ch-empty">?</span>'}</span>
      <span class="ch-text"><b>${c.others.length ? c.others.map(o => '@' + esc(o.name)).join(', ') : '<span data-i18n="ch_open_slot"></span>'}</b>
        <small class="muted"><span class="badge">${c.format === 'endless' ? '∞' : c.format.toUpperCase()}</span> ${c.lang.toUpperCase()} · ${c.size} <span data-i18n="players"></span>
          ${c.hard ? ' · <span data-i18n="hard_short"></span>' : ''} · ${esc(c.score)}</small></span>
      <span class="ch-status st-${key}" data-i18n="${key}" data-i18n-params="${esc(JSON.stringify(params))}"></span></a>
      ${key === 'st_invited' ? `<div class="ch-actions"><button type="button" class="btn small primary" data-action="join" data-i18n="accept"></button>
        <button type="button" class="btn small ghost" data-action="decline" data-from="${esc(params.u.replace('@', ''))}" data-i18n="decline"></button></div>` : ''}</li>`;
  }
  const card = (key, list, empty) => (list.length || empty ? `<section class="card"><h2 data-i18n="${key}"></h2>
    ${list.length ? `<ul class="ch-list">${list.map(row).join('')}</ul>` : WN.emptyNote(empty)}</section>` : '');

  let drawn = '';
  async function load() {
    try {
      const d = await WN.rpc('challenge_list');
      if (!d || !d.ok) return d && showError(d.error);
      const text = JSON.stringify(d);
      if (text === drawn) return;
      drawn = text;
      $('lists').innerHTML = card('ch_invites', d.invites) + card('ch_active_list', d.active, 'ch_none_active') + card('ch_done_list', d.done);
      $('friendList').innerHTML = d.friends.map(f => `<option value="${esc(f)}">`).join('');
      WN.paint($('lists'));
    } catch (e) {
      if (!drawn) WN.show(messages, 'err_network');
    }
  }
  load();
  document.addEventListener('wn:notified', load); // yeni davet, katılan ya da biten seri
  document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });

  $('lists').addEventListener('click', async e => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const id = btn.closest('[data-id]').dataset.id;
    if (btn.dataset.action === 'decline'
      && !await WN.confirm({ title: WN.t('decline_title'), text: WN.t('confirm_decline', { u: btn.dataset.from }), ok: WN.t('decline'), danger: true })) return;
    btn.disabled = true;
    try {
      const res = await WN.rpc('challenge_action', { challenge_id: id, action: btn.dataset.action });
      if (!res) return;
      if (!res.ok) showError(res.error, res.params);
      else if (btn.dataset.action === 'join') { WN.go(res.ready ? 'index.html?challenge=' + id : 'challenge.html?id=' + id); return; }
      load();
    } catch (err) {
      showError('err_network');
    }
    btn.disabled = false;
  });

  if (!member) return;

  function sync() {
    const kind = form.kind.value;
    form.querySelectorAll('[data-only]').forEach(el => { el.hidden = !el.dataset.only.split(' ').includes(kind); });
    form.querySelectorAll('input[data-slot]').forEach(input => {
      const slot = Number(input.dataset.slot);
      input.hidden = slot >= (kind === 'group' ? 2 : 1);
      input.disabled = input.hidden || kind === 'link';
      input.required = kind === 'friend' && slot === 0;
    });
    $('createTitle').textContent = WN.t(TITLES[kind]);
  }
  function open(kind) {
    form.kind.value = kind;
    $('createError').innerHTML = '';
    sync();
    WN.guardForm(form);
    dialog.showModal();
  }
  async function close() {
    if (WN.isDirty(form) && !await WN.askDiscard()) return;
    form.reset();
    dialog.close();
  }
  document.querySelectorAll('.create-opt').forEach(btn => btn.addEventListener('click', () => open(btn.dataset.kind)));
  $('cancelCreate').addEventListener('click', close);
  dialog.addEventListener('cancel', e => { e.preventDefault(); close(); });
  document.addEventListener('wn:langchange', () => { if (form.kind.value) sync(); });

  WN.onSubmit(form, async () => {
    const f = new FormData(form);
    const fail = (key, params) => WN.show($('createError'), key, 'error', params);
    try {
      const res = await WN.rpc('challenge_create', { kind: f.get('kind'), lang: f.get('lang'), format: f.get('format'), hard: f.has('hard'), invites: f.getAll('invite') });
      if (!res) return;
      if (!res.ok) return fail(res.error, res.params);
      WN.flash({ key: 'msg_challenge_created' });
      WN.go('challenge.html?id=' + res.id);
    } catch (e) {
      fail('err_network');
    }
  });

  const invite = new URLSearchParams(location.search).get('invite');
  if (invite) {
    form.querySelector('[data-slot="0"]').value = invite;
    open('friend');
  }
})();
