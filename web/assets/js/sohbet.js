// Daily-word comments and general chat: polling list, spoilers, GIFs.
// WN.chat(root) runs one chat inside `root` (the chat page or the corner window).
(function () {
  WN.chat = function (root) {
  const $ = name => root.querySelector('[data-el="' + name + '"]');
  let room = root.dataset.room, lang = root.dataset.lang;
  const giphy = root.dataset.giphy || '';
  const list = $('list'), gate = $('gate'), form = $('form'), text = $('text');
  const note = $('note'), sendBtn = $('send'), spoilerBox = $('spoiler');
  const gifBtn = $('gifBtn'), gifPanel = $('gifPanel'), gifInput = $('gifInput'), gifResults = $('gifResults');
  const gifPreview = $('gifPreview'), gifPreviewImg = $('gifPreviewImg');
  const csrf = document.querySelector('meta[name="csrf"]').content;
  const revealKey = () => 'wn_chat_reveal_' + lang + '_' + new Date().toISOString().slice(0, 10);

  let last = 0, gif = '', busy = false, timer = null, canPost = true, solved = true, running = false;
  let seen = new Set();

  const query = extra => 'api/sohbet.php?' + new URLSearchParams(Object.assign({ room, lang }, extra));

  function esc(s) {
    return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function fmtTime(iso) {
    const d = new Date(iso);
    const today = new Date().toDateString() === d.toDateString();
    const loc = document.documentElement.lang === 'en' ? 'en-GB' : 'tr-TR';
    return today ? d.toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit' })
      : d.toLocaleDateString(loc, { day: 'numeric', month: 'short' }) + ' ' + d.toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit' });
  }

  // links become clickable, the rest stays plain text
  function linkify(s) {
    return esc(s).replace(/https?:\/\/[^\s<]+/g, u => `<a href="${u}" target="_blank" rel="noopener nofollow ugc">${u}</a>`);
  }

  function nearBottom() { return list.scrollHeight - list.scrollTop - list.clientHeight < 80; }

  function render(m) {
    if (seen.has(m.id)) return null;
    seen.add(m.id);
    const el = document.createElement('div');
    el.className = 'chat-msg' + (m.mine ? ' mine' : '');
    el.dataset.id = m.id;
    const href = /^guest/i.test(m.u) ? '#' : 'profile.php?u=' + encodeURIComponent(m.u);
    el.innerHTML =
      `<a class="chat-av" href="${href}"><span class="avatar" style="width:34px;height:34px" data-avatar="${esc(JSON.stringify(m.avatar))}"></span></a>` +
      `<div class="chat-bubble">` +
        `<div class="chat-meta"><a href="${href}">@${esc(m.u)}</a><time>${fmtTime(m.at)}</time>` +
          (m.del ? `<button type="button" class="chat-del" title="${esc(WN.t('chat_delete'))}" aria-label="${esc(WN.t('chat_delete'))}">✕</button>` : '') +
        `</div>` +
        `<div class="chat-body${m.sp ? ' spoiler' : ''}" ${m.sp ? 'tabindex="0" role="button"' : ''}>` +
          (m.sp ? `<span class="spoiler-tag">${esc(WN.t('chat_spoiler_click'))}</span>` : '') +
          (m.t ? `<p>${linkify(m.t)}</p>` : '') +
          (m.gif ? `<img class="chat-gif" src="${esc(m.gif)}" alt="GIF" loading="lazy" referrerpolicy="no-referrer">` : '') +
        `</div>` +
      `</div>`;
    const body = el.querySelector('.chat-body');
    if (m.sp) {
      const open = () => body.classList.add('open');
      body.addEventListener('click', open);
      body.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
    }
    const del = el.querySelector('.chat-del');
    if (del) del.addEventListener('click', () => remove(m.id, el));
    const img = el.querySelector('img.chat-gif');
    if (img) img.addEventListener('load', () => { if (stick) list.scrollTop = list.scrollHeight; }, { once: true });
    return el;
  }

  let stick = true;
  function add(msgs) {
    if (!msgs.length) return;
    stick = nearBottom() || last === 0;
    msgs.forEach(m => {
      const el = render(m);
      if (el) list.appendChild(el);
      last = Math.max(last, m.id);
    });
    list.querySelector('.chat-empty')?.remove();
    if (window.WN && WN.renderAvatars) WN.renderAvatars(list);
    if (stick) list.scrollTop = list.scrollHeight;
  }

  function applyGate() {
    const reveal = (() => { try { return sessionStorage.getItem(revealKey()) === '1'; } catch (e) { return false; } })();
    const hidden = room === 'daily' && !solved && !reveal;
    gate.hidden = !hidden;
    list.classList.toggle('gated', hidden);
  }

  function setNote() {
    let key = '';
    if (!canPost) key = 'chat_guest_note';
    else if (room === 'daily' && !solved) key = 'chat_solve_note';
    note.hidden = !key;
    if (key) note.textContent = WN.t(key);
    const off = !!key;
    [text, sendBtn, gifBtn, spoilerBox].forEach(x => { x.disabled = off; });
  }

  async function poll() {
    clearTimeout(timer);
    if (!running) return;
    try {
      const r = await fetch(query({ after: last }), { cache: 'no-store', credentials: 'same-origin' });
      const data = await r.json();
      if (data.ok) {
        canPost = data.canPost;
        if (room === 'daily') solved = !!data.solved;
        add(data.messages);
        (data.deleted || []).forEach(id => list.querySelector(`.chat-msg[data-id="${id}"]`)?.remove());
        if (!list.children.length) list.innerHTML = `<p class="chat-empty muted">${esc(WN.t(room === 'daily' ? 'chat_empty_daily' : 'chat_empty'))}</p>`;
        applyGate();
        setNote();
      }
    } catch (e) { /* try again on the next tick */ }
    if (running) timer = setTimeout(poll, document.hidden ? 15000 : 4000);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && running) poll(); });

  async function post(body) {
    const r = await fetch('api/sohbet.php', {
      method: 'POST', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-CSRF': csrf },
      body: JSON.stringify(Object.assign({ room, lang }, body)),
    });
    return r.json();
  }

  function toast(msg) {
    note.hidden = false;
    note.textContent = msg;
    note.classList.add('err');
    clearTimeout(toast.t);
    toast.t = setTimeout(() => { note.classList.remove('err'); setNote(); }, 3500);
  }

  async function remove(id, el) {
    if (!confirm(WN.t('chat_delete_confirm'))) return;
    const data = await post({ action: 'delete', id }).catch(() => null);
    if (data && data.ok) el.remove();
  }

  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (busy) return;
    const t = text.value.trim();
    if (!t && !gif) return;
    busy = true;
    sendBtn.disabled = true;
    try {
      const data = await post({ action: 'send', text: t, gif, spoiler: spoilerBox.checked });
      if (data && data.ok) {
        text.value = '';
        spoilerBox.checked = false;
        setGif('');
        gifPanel.hidden = true;
        gifBtn.setAttribute('aria-expanded', 'false');
        autosize();
        stick = true;
        add([data.message]);
        list.scrollTop = list.scrollHeight;
      } else {
        toast(WN.t(data && data.error ? data.error : 'err_network'));
      }
    } catch (err) {
      toast(WN.t('err_network'));
    } finally {
      busy = false;
      sendBtn.disabled = false;
      text.focus();
    }
  });

  text.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); }
  });
  function autosize() { text.style.height = 'auto'; text.style.height = Math.min(text.scrollHeight, 140) + 'px'; }
  text.addEventListener('input', autosize);

  $('reveal').addEventListener('click', () => {
    try { sessionStorage.setItem(revealKey(), '1'); } catch (e) {}
    applyGate();
    list.scrollTop = list.scrollHeight;
  });

  // ---- GIFs ----
  function setGif(url) {
    gif = url;
    gifPreview.hidden = !url;
    if (url) gifPreviewImg.src = url; else gifPreviewImg.removeAttribute('src');
  }
  $('gifClear').addEventListener('click', () => setGif(''));
  gifBtn.addEventListener('click', () => {
    gifPanel.hidden = !gifPanel.hidden;
    gifBtn.setAttribute('aria-expanded', String(!gifPanel.hidden));
    if (!gifPanel.hidden) gifInput.focus();
  });

  // a pasted link: giphy page links become direct GIF links, giphy/tenor media links are used as they are
  function directGif(v) {
    v = v.trim();
    const page = v.match(/^https?:\/\/(?:www\.)?giphy\.com\/(?:gifs|stickers)\/(?:[\w-]*-)?([A-Za-z0-9]{8,})\/?/);
    if (page) return 'https://media.giphy.com/media/' + page[1] + '/giphy.gif';
    if (/^https:\/\/(media\d?\.giphy\.com|i\.giphy\.com|media\.tenor\.com|c\.tenor\.com)\/\S+\.(gif|webp|mp4)$/i.test(v)) return v.replace(/\.mp4$/i, '.gif');
    return null;
  }

  let searchTimer = null;
  gifInput.addEventListener('input', () => {
    const v = gifInput.value.trim();
    const url = directGif(v);
    if (url) { setGif(url); gifResults.innerHTML = ''; return; }
    if (!giphy || /^https?:/i.test(v)) { gifResults.innerHTML = ''; return; }
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => searchGifs(v), 350);
  });
  gifInput.addEventListener('keydown', e => { if (e.key === 'Enter') e.preventDefault(); });

  async function searchGifs(q) {
    if (q.length < 2) { gifResults.innerHTML = ''; return; }
    try {
      const u = 'https://api.giphy.com/v1/gifs/search?' + new URLSearchParams({ api_key: giphy, q, limit: '18', rating: 'pg-13', lang: lang });
      const data = await (await fetch(u)).json();
      gifResults.innerHTML = '';
      (data.data || []).forEach(g => {
        const small = g.images && (g.images.fixed_height_small || g.images.fixed_height);
        const full = g.images && (g.images.downsized || g.images.original);
        if (!small || !full) return;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'gif-pick';
        b.innerHTML = `<img src="${esc(small.url)}" alt="${esc(g.title || 'GIF')}" loading="lazy">`;
        b.addEventListener('click', () => {
          const clean = String(full.url).split('?')[0];
          setGif(clean.replace(/^https:\/\/media\d\.giphy\.com/, 'https://media.giphy.com'));
          gifPanel.hidden = true;
          gifBtn.setAttribute('aria-expanded', 'false');
          text.focus();
        });
        gifResults.appendChild(b);
      });
    } catch (e) { gifResults.innerHTML = ''; }
  }
  if (giphy) {
    gifInput.placeholder = WN.t('chat_gif_search');
    $('gifHelp').hidden = true;
  }

  document.addEventListener('wn:langchange', () => {
    if (giphy) gifInput.placeholder = WN.t('chat_gif_search');
    list.querySelectorAll('.spoiler-tag').forEach(s => { s.textContent = WN.t('chat_spoiler_click'); });
    setNote();
  });

  return {
    start() { if (!running) { running = true; poll(); } },
    stop() { running = false; clearTimeout(timer); },
    setRoom(r, l) {
      room = r; lang = l; root.dataset.room = r; root.dataset.lang = l;
      last = 0; seen = new Set(); list.innerHTML = '';
      if (running) poll();
    },
  };
  };

  // the full chat page starts at once
  const page = document.getElementById('chat');
  if (page) WN.chat(page).start();

  // corner window: opens on demand, polls only while open
  const widget = document.getElementById('chatWidget');
  if (widget) {
    const ui = widget.querySelector('.chat-ui');
    const chat = WN.chat(ui);
    const roomSel = widget.querySelector('[data-el="room"]');
    const expand = widget.querySelector('.cw-expand');
    const syncExpand = () => {
      const [r, l] = roomSel.value.split(':');
      expand.href = 'sohbet.php?room=' + r + (l ? '&lang=' + l : '');
    };
    const setOpen = open => {
      widget.classList.toggle('open', open);
      widget.querySelector('.cw-launch').setAttribute('aria-expanded', String(open));
      try { sessionStorage.setItem('wn_cw_open', open ? '1' : '0'); } catch (e) {}
      if (open) { chat.start(); setTimeout(() => ui.querySelector('[data-el="list"]').scrollTop = 1e6, 50); } else chat.stop();
    };
    widget.querySelector('.cw-launch').addEventListener('click', () => setOpen(!widget.classList.contains('open')));
    widget.querySelector('.cw-close').addEventListener('click', () => setOpen(false));
    roomSel.addEventListener('change', () => {
      const [r, l] = roomSel.value.split(':');
      chat.setRoom(r, l || 'tr');
      syncExpand();
      try { sessionStorage.setItem('wn_cw_room', roomSel.value); } catch (e) {}
    });
    try {
      const saved = sessionStorage.getItem('wn_cw_room');
      if (saved && [...roomSel.options].some(o => o.value === saved)) { roomSel.value = saved; const [r, l] = saved.split(':'); chat.setRoom(r, l || 'tr'); }
    } catch (e) {}
    syncExpand();
    try { if (sessionStorage.getItem('wn_cw_open') === '1') setOpen(true); } catch (e) {}
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && widget.classList.contains('open')) setOpen(false); });
  }
})();
