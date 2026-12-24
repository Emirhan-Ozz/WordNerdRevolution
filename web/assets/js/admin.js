// Yönetim paneli. Yetkiyi her admin_* fonksiyonu sunucuda ayrıca denetler; buradaki denetim yalnızca görünüm içindir.
(function () {
  if (!WN.requireLogin()) return;
  const esc = WN.esc;
  const root = document.getElementById('admin');
  const messages = document.getElementById('messages');
  const up = (text, lang) => text.toLocaleUpperCase(lang === 'tr' ? 'tr-TR' : 'en-US');

  if (WN.me.role !== 'admin') {
    root.innerHTML = `<section class="card denied">
      <div class="denied-tiles" aria-hidden="true"><span class="tile absent">H</span><span class="tile present">O</span><span class="tile absent">P</span><span class="tile present">!</span></div>
      ${WN.icon('lock', 44, 'denied-lock')}
      <h2 data-i18n="denied_title"></h2><p class="muted" data-i18n="denied_text"></p>
      <div class="denied-actions"><a class="btn primary" href="index.html" data-i18n="denied_back"></a>${WN.isMember() ? '' : '<a class="btn" href="register.html" data-i18n="register_link"></a>'}
        <form><button class="btn ghost" data-i18n="denied_switch"></button></form></div></section>`;
    WN.onSubmit(root.querySelector('form'), async () => { await WN.signOut(); WN.go('login.html?admin=1&next=admin.html'); });
    WN.paint(root);
    return;
  }

  const TABS = ['words', 'dict', 'users', 'backup', 'scores'];
  const wanted = new URLSearchParams(location.search).get('tab');
  const tab = TABS.includes(wanted) ? wanted : 'words';
  root.innerHTML = `<section class="card"><div class="card-head"><h2 data-i18n="admin_title"></h2>
    <nav class="tabs">${TABS.map(t => `<a href="?tab=${t}" class="${t === tab ? 'active' : ''}" data-i18n="tab_${t}"></a>`).join('')}</nav></div>
    <div id="panel"></div></section>`;
  WN.applyI18n(root);
  const panel = document.getElementById('panel');
  const $ = id => document.getElementById(id);
  const date = (iso, time) => new Date(iso).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul', dateStyle: 'short', ...(time && { timeStyle: 'short' }) });
  const empty = key => `<p class="muted" data-i18n="${key}"></p>`;
  // Her silme, neyin silineceğini yazan bir pencereyle sorulur.
  const sure = (kind, params) => WN.confirm({ title: WN.t(`confirm_${kind}_title`, params), text: WN.t(kind === 'user' ? 'confirm_delete_user' : `confirm_${kind}_text`, params), ok: WN.t('delete'), danger: true });
  const table = (heads, rows) => `<div class="table-wrap"><table class="table"><thead><tr>${heads.map(h => (h ? `<th data-i18n="${h}"></th>` : '<th></th>')).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;

  // Hata mesajını gösterir ve null döner.
  async function call(fn, args) {
    try {
      const res = await WN.rpc(fn, args);
      if (!res) return null;
      if (!res.ok) { WN.show(messages, res.error); return null; }
      return res;
    } catch (e) {
      WN.show(messages, 'err_network');
      return null;
    }
  }
  async function act(fn, args, message) {
    if (!await call(fn, args)) return false;
    WN.show(messages, message, 'success');
    await load();
    return true;
  }
  // Satırdaki düğmeler: data-do="ad"; işlem sürerken düğme kilitlenir.
  const actions = {};
  panel.addEventListener('click', async e => {
    const btn = e.target.closest('[data-do]');
    if (!btn || btn.disabled) return;
    btn.disabled = true;
    try { await actions[btn.dataset.do](btn.dataset); } finally { btn.disabled = false; }
  });

  let load;

  if (tab === 'words') {
    let lang = 'tr';
    let asked = 0;
    panel.innerHTML = `<div class="filters">
        <select id="wordLang" data-i18n-title="lang"><option value="tr" data-i18n="lang_tr"></option><option value="en" data-i18n="lang_en"></option></select>
        <input id="wordQuery" type="search" maxlength="30" autocomplete="off" data-i18n-placeholder="search" aria-label="Ara"></div>
      <p class="muted" id="wordCounts"></p>
      <form class="filters" id="wordAdd"><input name="word" required minlength="5" maxlength="5" autocomplete="off" data-i18n-placeholder="new_word" aria-label="Yeni kelime">
        <button class="btn primary small" data-i18n="add"></button></form>
      <form class="filters" id="wordEdit"><input name="old_word" required minlength="5" maxlength="5" autocomplete="off" data-i18n-placeholder="old_word" aria-label="Değişecek kelime">
        <input name="word" required minlength="5" maxlength="5" autocomplete="off" data-i18n-placeholder="new_word_value" aria-label="Yeni hali">
        <button class="btn small" data-i18n="update"></button></form>
      <div id="wordList"></div>`;
    load = async () => {
      const n = ++asked;
      const res = await call('admin_words', { lang, q: $('wordQuery').value });
      if (!res || n !== asked) return;
      $('wordCounts').innerHTML = `<span data-i18n="answer_count"></span>: <b>${res.answers}</b> · <span data-i18n="valid_count"></span>: <b>${res.valid}</b>`;
      $('wordList').innerHTML = !res.items.length ? empty('words_no_match')
        : `<div class="chips">${res.items.map(w => `<button type="button" class="chip" data-do="remove" data-word="${esc(w)}" data-i18n-title="delete">${esc(up(w, lang))} <span aria-hidden="true">×</span></button>`).join('')}</div>`
          + (res.found > res.items.length ? `<p class="muted">${res.items.length} / ${res.found} — <span data-i18n="use_search"></span></p>` : '');
      WN.paint(panel);
    };
    actions.remove = async ({ word }) => { if (await sure('word', { w: up(word, lang) })) await act('admin_word_remove', { lang, word }, 'msg_word_removed'); };
    let timer;
    $('wordQuery').addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(load, 200); });
    $('wordLang').addEventListener('change', e => { lang = e.target.value; load(); });
    WN.onSubmit($('wordAdd'), async f => { if (await act('admin_word_save', { lang, word: f.word }, 'msg_word_added')) $('wordAdd').reset(); });
    WN.onSubmit($('wordEdit'), async f => { if (await act('admin_word_save', { lang, word: f.word, old_word: f.old_word }, 'msg_word_updated')) $('wordEdit').reset(); });
  }

  if (tab === 'dict') {
    load = async () => {
      const res = await call('admin_dictionary');
      if (!res) return;
      panel.innerHTML = empty('dict_hint') + (!res.items.length ? empty('dict_empty') : table(['word', 'lang', 'date', ''], res.items.map(d => {
        const data = `data-lang="${d.lang}" data-word="${esc(d.word)}"`;
        return `<tr><td class="mono">${esc(up(d.word, d.lang))}</td><td>${d.lang.toUpperCase()}</td><td>${date(d.at)}</td>
          <td class="row-actions"><button type="button" class="btn small" data-do="keep" ${data} data-i18n="keep_word"></button>
          <button type="button" class="btn small danger" data-do="drop" ${data} data-i18n="remove_word"></button></td></tr>`;
      })));
      WN.paint(panel);
    };
    actions.keep = ({ lang, word }) => act('admin_dictionary_review', { lang, word, keep: true }, 'msg_saved');
    actions.drop = async ({ lang, word }) => { if (await sure('word', { w: up(word, lang) })) await act('admin_dictionary_review', { lang, word, keep: false }, 'msg_word_removed'); };
  }

  if (tab === 'users') {
    load = async () => {
      const res = await call('admin_users');
      if (!res) return;
      panel.innerHTML = table(['username', 'role', 'played', 'joined', ''], res.items.map(u => `<tr>
        <td><a href="${esc(WN.profileUrl(u.username))}">${esc(u.username)}</a></td>
        <td><span class="badge ${u.role === 'admin' ? 'accent' : ''}" data-i18n="${u.role === 'guest' ? 'guest' : 'role_' + u.role}"></span></td>
        <td>${u.played}</td><td>${date(u.at)}</td>
        <td class="row-actions">${u.fixed ? '' : `<button type="button" class="btn small danger" data-do="remove" data-name="${esc(u.username)}" data-i18n="delete"></button>`}</td></tr>`));
      WN.paint(panel);
    };
    actions.remove = async ({ name }) => { if (await sure('user', { u: name })) await act('admin_user_delete', { username: name }, 'msg_deleted'); };
  }

  if (tab === 'scores') {
    load = async () => {
      const res = await call('admin_scores');
      if (!res) return;
      panel.innerHTML = !res.items.length ? empty('no_games') : table(['date', 'player', 'mode', 'word', 'result', ''], res.items.map(s => `<tr>
        <td>${date(s.at, true)}</td><td>${esc(s.username)}</td>
        <td>${s.lang.toUpperCase()} · <span data-i18n="mode_${s.mode}"></span></td>
        <td class="mono">${esc(s.words.map(w => up(w, s.lang)).join(' → '))}</td><td>${WN.resultMark(s)}</td>
        <td><button type="button" class="btn small danger" data-do="remove" data-id="${esc(s.id)}" data-u="${esc(s.username)}" data-d="${date(s.at, true)}"
          data-w="${esc(s.words.map(w => up(w, s.lang)).join(' → '))}" data-i18n="delete"></button></td></tr>`));
      WN.paint(panel);
    };
    actions.remove = async ({ id, u, d, w }) => { if (await sure('score', { u, d, w })) await act('admin_score_delete', { score_id: id }, 'msg_deleted'); };
  }

  if (tab === 'backup') {
    panel.innerHTML = `<h3 data-i18n="backup_download_title"></h3><p class="muted" data-i18n="backup_download_hint"></p>
      <div class="filters"><button type="button" class="btn primary" data-do="download" data-i18n="backup_download_btn"></button>
        <button type="button" class="btn" data-do="now" data-i18n="backup_now_btn"></button></div>
      <h3 data-i18n="backup_auto_title"></h3><p class="muted" data-i18n="backup_auto_hint"></p><div id="backups"></div>`;
    load = async () => {
      const res = await call('admin_backups');
      if (!res) return;
      $('backups').innerHTML = !res.items.length ? empty('backup_none') : table(['date', 'size', ''], res.items.map(b => `<tr>
        <td>${date(b.at, true)}</td><td>${(b.size / 1024).toFixed(1)} KB</td>
        <td><button type="button" class="btn small" data-do="download" data-id="${b.id}" data-i18n="download"></button></td></tr>`));
      WN.paint(panel);
    };
    actions.now = () => act('admin_backup_now', {}, 'msg_backup_saved');
    actions.download = async ({ id }) => {
      const res = await call('admin_backup_get', { backup_id: id ? Number(id) : null });
      if (!res) return;
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([JSON.stringify(res.backup)], { type: 'application/json' }));
      link.download = 'wordnerd-' + res.backup.created_at.slice(0, 19).replace(/[-:]/g, '').replace('T', '-') + '.json';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    };
  }

  WN.paint(panel);
  WN.ready.then(reloading => { if (!reloading) load(); });
})();
