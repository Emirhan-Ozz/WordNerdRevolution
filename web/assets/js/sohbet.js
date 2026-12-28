// Günün kelimesi yorumları ve genel sohbet: canlı liste, spoiler, GIF, fısıltı (/msg). Bütün kuralları sunucu uygular (chat_post, whisper_send).
// WN.chat(root) sohbeti root içinde çalıştırır: sohbet sayfası (sohbet.html) ya da köşedeki pencere.
(function () {
  const page = document.getElementById('chat');
  if (!WN.me) { if (page) WN.requireLogin(); return; }
  const esc = WN.esc;

  const UI = `<div class="chat-wrap">
      <div class="chat-list" data-el="list" aria-live="polite"></div>
      <div class="chat-gate" data-el="gate" hidden>
        <div class="chat-gate-box"><b data-i18n="chat_spoiler_title"></b><p data-i18n="chat_spoiler_text"></p>
          <div class="chat-gate-actions"><a class="btn primary" href="index.html" data-i18n="chat_play_first"></a>
            <button type="button" class="btn" data-el="reveal" data-i18n="chat_show_anyway"></button></div></div>
      </div>
    </div>
    <form class="chat-form" data-el="form" autocomplete="off">
      <p class="chat-note muted small" data-el="note" role="status" hidden></p>
      <div class="chat-lock" data-el="lock" hidden><span data-el="lockText"></span><a class="btn small primary" data-el="lockGo"></a></div>
      <div class="chat-gif-preview" data-el="gifPreview" hidden><img alt="GIF" data-el="gifPreviewImg">
        <button type="button" class="btn small ghost" data-el="gifClear" aria-label="GIF'i kaldır" data-i18n-aria="chat_gif_remove">${WN.icon('close', 14)}</button></div>
      <div class="chat-gif-panel" data-el="gifPanel" hidden>
        <input type="text" data-el="gifInput" data-i18n-placeholder="chat_gif_placeholder">
        <div class="gif-results" data-el="gifResults"></div>
        <p class="muted small" data-el="gifHelp" data-i18n="chat_gif_help"></p>
      </div>
      <div class="chat-cmds" data-el="cmds" role="listbox" hidden></div>
      <p class="chat-whisper-bar" data-el="whisperBar" hidden>${WN.icon('lock', 14)}<span data-el="whisperTo"></span>
        <button type="button" class="chat-del" data-el="whisperOff" data-i18n-title="cancel" aria-label="Vazgeç" data-i18n-aria="cancel">${WN.icon('close', 13)}</button></p>
      <div class="chat-row">
        <button type="button" class="btn small chat-gif-btn" data-el="gifBtn" aria-expanded="false">GIF</button>
        <textarea data-el="text" rows="1" maxlength="400" data-i18n-placeholder="chat_placeholder"></textarea>
        <label class="chat-spoiler" data-i18n-title="chat_spoiler_label"><input type="checkbox" data-el="spoiler"> <span data-i18n="chat_spoiler_short"></span></label>
        <button class="btn primary" data-el="send" data-i18n="chat_send"></button>
      </div>
    </form>`;

  WN.chat = function (root) {
  const $ = name => root.querySelector('[data-el="' + name + '"]');
  let room = root.dataset.room, lang = root.dataset.lang;
  const giphy = WN_CONFIG.giphyKey || ''; // boşsa GIF yalnızca link yapıştırarak eklenir
  const list = $('list'), gate = $('gate'), form = $('form'), text = $('text');
  const note = $('note'), sendBtn = $('send'), spoilerBox = $('spoiler');
  const gifBtn = $('gifBtn'), gifPanel = $('gifPanel'), gifInput = $('gifInput'), gifResults = $('gifResults');
  const gifPreview = $('gifPreview'), gifPreviewImg = $('gifPreviewImg');
  const revealKey = () => 'wn_chat_reveal_' + lang + '_' + new Date().toLocaleDateString('sv');
  const revealed = () => { try { return sessionStorage.getItem(revealKey()) === '1'; } catch (e) { return false; } };
  const roomName = () => (room === 'daily' ? 'daily:' + lang : 'general');

  const cmds = $('cmds');
  let last = 0, lastWhisper = 0, gif = '', busy = false, conn = null, canPost = true, solved = true, day = null;
  let replyTo = ''; // /r: son fısıldayan
  let seen = new Set();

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

  // m.to doluysa fısıltıdır: kimlikleri ayrı bir sayaçtan gelir.
  function render(m) {
    const key = (m.to ? 'w' : '') + m.id;
    if (seen.has(key)) return null;
    seen.add(key);
    const el = document.createElement('div');
    el.className = 'chat-msg' + (m.mine ? ' mine' : '') + (m.to ? ' whisper' : '');
    el.dataset.id = key;
    const partner = m.mine ? m.to : m.u;
    const canWhisper = canPost && partner && !/^guest/i.test(partner);
    const href = /^guest/i.test(m.u) ? '#' : WN.profileUrl(m.u);
    el.innerHTML =
      `<a class="chat-av" href="${href}">${WN.avatarTag(m.avatar, 34)}</a>` +
      `<div class="chat-bubble">` +
        `<div class="chat-meta"><a href="${href}">@${esc(m.u)}</a><time>${fmtTime(m.at)}</time>` +
          (canWhisper ? `<button type="button" class="chat-del chat-reply" title="${esc(WN.t(m.to ? 'chat_reply' : 'chat_whisper'))}" aria-label="${esc(WN.t(m.to ? 'chat_reply' : 'chat_whisper'))}">${WN.icon(m.to ? 'chat' : 'lock', 13)}</button>` : '') +
          (m.del ? `<button type="button" class="chat-del" data-del title="${esc(WN.t('chat_delete'))}" aria-label="${esc(WN.t('chat_delete'))}">${WN.icon('close', 13)}</button>` : '') +
        `</div>` +
        (m.to ? `<p class="chat-whisper-tag">${WN.icon('lock', 12)}${WN.text(m.mine ? 'chat_whisper_sent' : 'chat_whisper_got', { u: '@' + m.to })}</p>` : '') +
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
    const del = el.querySelector('[data-del]');
    if (del) del.addEventListener('click', () => remove(m, el));
    el.querySelector('.chat-reply')?.addEventListener('click', () => whisperTo(partner));
    if (m.to && !m.mine) replyTo = m.u;
    const keep = stick; // GIF yüklenince liste en altta kalsın
    const img = el.querySelector('img.chat-gif');
    if (img) img.addEventListener('load', () => { if (keep) list.scrollTop = list.scrollHeight; }, { once: true });
    return el;
  }

  let stick = true;
  function add(msgs) {
    if (!msgs.length) return;
    stick = stick || nearBottom() || last === 0;
    msgs.forEach(m => {
      const el = render(m);
      if (el) list.appendChild(el);
      if (m.to) lastWhisper = Math.max(lastWhisper, m.id); else last = Math.max(last, m.id);
    });
    list.querySelector('.chat-empty')?.remove();
    WN.renderAvatars(list);
    if (stick) list.scrollTop = list.scrollHeight;
    stick = false;
  }

  function applyGate() {
    const hidden = room === 'daily' && !solved && !revealed();
    gate.hidden = !hidden;
    list.classList.toggle('gated', hidden);
  }

  function setNote() {
    let key = '';
    if (!canPost) key = 'chat_guest_note';
    else if (room === 'daily' && !solved) key = 'chat_solve_note';
    if (!note.classList.contains('err')) note.hidden = true;
    // Yazılamayan odada boş alan yerine sebebi ve çıkış yolu durur: misafire kayıt, günü bitirmeyene genel sohbet.
    const off = !!key;
    $('lock').hidden = !off;
    form.classList.toggle('locked', off);
    if (off) {
      $('lockText').textContent = WN.t(key);
      $('lockGo').textContent = WN.t(canPost ? 'chat_general' : 'register_link');
      $('lockGo').href = canPost ? 'sohbet.html?room=general' : 'register.html';
      gifPanel.hidden = true;
    }
    [text, sendBtn, gifBtn, spoilerBox].forEach(x => { x.disabled = off; });
  }

  function clear() { last = lastWhisper = 0; seen = new Set(); list.innerHTML = ''; }

  async function poll() {
    const asked = roomName();
    const data = await WN.rpc('chat_view', { room: asked, after_id: last, reveal: revealed(), after_whisper: lastWhisper, seen: !document.hidden });
    if (!data || !data.ok || asked !== roomName()) return;
    if (day && data.date && day !== data.date) { day = data.date; clear(); return poll(); } // gün değişti
    day = data.date;
    canPost = data.can_post;
    solved = data.solved;
    add(data.messages.concat(data.whispers).sort((a, b) => new Date(a.at) - new Date(b.at)));
    data.deleted.forEach(id => { seen.add(String(id)); list.querySelector(`.chat-msg[data-id="${id}"]`)?.remove(); });
    const kept = new Set(data.whisper_ids.map(id => 'w' + id));
    list.querySelectorAll('.whisper').forEach(el => { if (!kept.has(el.dataset.id)) el.remove(); });
    // Sunucu fısıltı bildirimlerini okundu saydı; zil de öyle göstersin.
    if (data.whispers.some(m => !m.mine) && document.querySelector('#bell .badge-dot')) document.dispatchEvent(new Event('wn:bell'));
    if (!list.children.length && !data.gated) list.innerHTML = `<p class="chat-empty muted">${esc(WN.t(room === 'daily' ? 'chat_empty_daily' : 'chat_empty'))}</p>`;
    applyGate();
    setNote();
  }
  const connect = () => { conn = WN.live('chat:' + roomName(), poll, { down: 4000, up: 30000 }); };

  function toast(msg) {
    note.hidden = false;
    note.textContent = msg;
    note.classList.add('err');
    clearTimeout(toast.t);
    toast.t = setTimeout(() => { note.classList.remove('err'); setNote(); }, 3500);
  }

  async function remove(m, el) {
    const said = (el.querySelector('.chat-body p') || {}).textContent || 'GIF';
    if (!await WN.confirm({ title: WN.t('chat_delete_confirm'), text: '“' + (said.length > 90 ? said.slice(0, 90) + '…' : said) + '”', ok: WN.t('delete'), danger: true })) return;
    const data = await (m.to ? WN.rpc('whisper_delete', { whisper_id: m.id }) : WN.rpc('chat_delete', { message_id: m.id })).catch(() => null);
    if (data && data.ok) { el.remove(); conn?.refresh(); } else toast(WN.t(data ? data.error : 'err_network'));
  }

  // ---- komutlar: /msg kullanıcı mesaj (kısası /w), /r mesaj ----
  const WHISPER = /^\/(?:msg|w)\s+@?([A-Za-z0-9_]{3,20})(?:\s+([\s\S]*))?$/i;
  // Eğik çizgiyle başlayan metin hiçbir zaman odaya gitmez: yanlış yazılan /mgs özel mesajı herkese gösterirdi.
  const isCommand = t => /^\/\p{L}/u.test(t);
  function command(t) {
    const w = t.match(WHISPER), r = t.match(/^\/r(?:\s+([\s\S]*))?$/i);
    if (w) return { to: w[1], message: w[2] || '' };
    if (r && replyTo) return { to: replyTo, message: r[1] || '' };
    return { error: r ? 'chat_no_reply' : 'chat_cmd_unknown' };
  }

  function whisperTo(name) {
    const old = text.value.match(WHISPER);
    const rest = old ? old[2] || '' : isCommand(text.value) ? '' : text.value;
    text.value = '/msg ' + name + ' ' + rest;
    text.focus();
    text.setSelectionRange(text.value.length, text.value.length);
    typed();
  }

  let found = [], active = 0, findTimer = null, asked = '';
  const pickCmd = i => { const f = found[i]; if (f.name) whisperTo(f.name); else { text.value = f.cmd + ' '; text.focus(); typed(); } };
  function showCmds(items) {
    found = items;
    active = 0;
    cmds.hidden = !items.length;
    cmds.innerHTML = items.map((f, i) => `<button type="button" role="option" class="suggest-item${i ? '' : ' active'}" aria-selected="${!i}">${f.name
      ? `${WN.avatarTag(f.avatar, 24)}<span>@${esc(f.name)}</span>` : `<b>${f.cmd}</b><span class="muted small">${esc(WN.t(f.help))}</span>`}</button>`).join('');
    WN.renderAvatars(cmds);
  }
  cmds.addEventListener('mousedown', e => {
    const b = e.target.closest('button');
    if (b) { e.preventDefault(); pickCmd([...cmds.children].indexOf(b)); }
  });

  // Yazarken: komut listesi, kişi önerisi ve "yalnızca … görecek" satırı.
  function typed() {
    autosize();
    const t = text.value, to = isCommand(t) ? command(t).to : '', name = t.match(/^\/(?:msg|w)\s+@?([A-Za-z0-9_]*)$/i);
    const sure = to && !name;
    form.classList.toggle('whispering', !!sure);
    $('whisperBar').hidden = !sure;
    if (sure) $('whisperTo').textContent = WN.t('chat_whisper_note', { u: '@' + to });
    clearTimeout(findTimer);
    asked = name ? name[1] : '';
    if (asked) {
      findTimer = setTimeout(async () => {
        const q = asked, d = await WN.rpc('search_users', { q, max_rows: 6 }).catch(() => null);
        if (d && d.ok && q === asked) showCmds(d.items.filter(u => !u.me && !/^guest/i.test(u.username)).slice(0, 5).map(u => ({ name: u.username, avatar: u.avatar })));
      }, 150);
    } else {
      showCmds(/^\/\p{L}*$/u.test(t) ? [{ cmd: '/msg', help: 'chat_cmd_msg' }, ...(replyTo ? [{ cmd: '/r', help: 'chat_cmd_r' }] : [])].filter(c => c.cmd.startsWith(t.toLowerCase())) : []);
    }
  }
  $('whisperOff').addEventListener('click', () => {
    const w = command(text.value);
    text.value = w.message || '';
    text.focus();
    typed();
  });

  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (busy) return;
    const t = text.value.trim();
    if (!t && !gif) return;
    const whisper = isCommand(t) ? command(t) : null;
    if (whisper && whisper.error) return toast(WN.t(whisper.error));
    if (whisper && !whisper.message.trim() && !gif) return toast(WN.t('chat_cmd_empty', { u: '@' + whisper.to }));
    const sentTo = roomName();
    busy = true;
    sendBtn.disabled = true;
    try {
      const data = whisper ? await WN.rpc('whisper_send', { to_name: whisper.to, message: whisper.message, gif, spoiler: spoilerBox.checked })
        : await WN.rpc('chat_post', { room: sentTo, message: t, gif, spoiler: spoilerBox.checked });
      if (!data) return;
      if (data.ok) {
        text.value = whisper ? '/msg ' + data.to + ' ' : ''; // konuşma sürerken sıradaki mesaj da özel kalsın
        spoilerBox.checked = false;
        setGif('');
        gifPanel.hidden = true;
        gifBtn.setAttribute('aria-expanded', 'false');
        typed();
        stick = true;
        // Arada başkasının mesajı gelmiş olabilir; sıra bozulmasın diye liste sunucudan okunur.
        if (sentTo === roomName()) conn?.refresh();
      } else {
        toast(WN.t(data.error, whisper ? { u: '@' + whisper.to } : undefined));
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
    if (!cmds.hidden) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        active = (active + (e.key === 'ArrowDown' ? 1 : found.length - 1)) % found.length;
        [...cmds.children].forEach((b, i) => { b.classList.toggle('active', i === active); b.setAttribute('aria-selected', String(i === active)); });
        return;
      }
      if (e.key === 'Tab' || (e.key === 'Enter' && !e.shiftKey)) { e.preventDefault(); pickCmd(active); return; }
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); showCmds([]); return; }
    }
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); }
  });
  function autosize() { text.style.height = 'auto'; text.style.height = Math.min(text.scrollHeight, 140) + 'px'; }
  text.addEventListener('input', typed);
  text.addEventListener('blur', () => setTimeout(() => showCmds([]), 120));

  $('reveal').addEventListener('click', () => {
    try { sessionStorage.setItem(revealKey(), '1'); } catch (e) {}
    applyGate();
    stick = true;
    conn?.refresh();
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

  // ---- telefon klavyesi: yazarken sohbet, ekranın klavyeden kalan bölümüne yerleşir ----
  const frame = root.closest('.chat-widget') || root, vv = window.visualViewport;
  let leave = null;
  function fit() {
    const on = !!vv && matchMedia('(pointer: coarse)').matches && form.contains(document.activeElement) && document.activeElement.matches('textarea, [type="text"]');
    if (on && vv.scale > 1.05) return; // kullanıcı sayfayı yakınlaştırmış
    const bottom = nearBottom(), was = frame.classList.contains('typing');
    if (frame === page && on !== was) page.parentElement.style.minHeight = on ? page.parentElement.offsetHeight + 'px' : ''; // kart yerinden çıkınca sayfa kısalmasın
    frame.classList.toggle('typing', on);
    frame.classList.toggle('short', on && vv.height < 260);
    if (on) {
      frame.style.setProperty('--vt', vv.offsetTop + 'px');
      frame.style.setProperty('--vh', vv.height + 'px');
    }
    if (on || was) autosize();
    if (bottom) list.scrollTop = list.scrollHeight;
  }
  // Alandan çıkınca biraz beklenir: basılan düğme parmağın altından kaçmasın.
  form.addEventListener('focusin', e => { if (e.target.matches('textarea, [type="text"]')) { clearTimeout(leave); fit(); } });
  form.addEventListener('focusout', () => { clearTimeout(leave); leave = setTimeout(fit, 200); });
  if (vv) ['resize', 'scroll'].forEach(type => vv.addEventListener(type, () => { if (frame.classList.contains('typing')) fit(); }));
  [sendBtn, gifBtn].forEach(b => b.addEventListener('mousedown', e => e.preventDefault())); // odak alanda, klavye açık kalsın

  document.addEventListener('wn:notified', () => conn?.refresh()); // fısıltı bildirimi geldi
  document.addEventListener('wn:langchange', () => {
    typed();
    if (giphy) gifInput.placeholder = WN.t('chat_gif_search');
    list.querySelectorAll('.spoiler-tag').forEach(s => { s.textContent = WN.t('chat_spoiler_click'); });
    setNote();
  });

  return {
    whisperTo,
    start() { if (!conn) connect(); },
    stop() { conn?.stop(); conn = null; },
    setRoom(r, l) {
      const open = !!conn;
      this.stop();
      room = r; lang = l; day = null;
      clear();
      if (open) connect();
    },
  };
  };

  if (page) {
    const query = new URLSearchParams(location.search);
    const room = query.get('room') === 'general' ? 'general' : 'daily';
    const lang = query.get('lang') === 'en' ? 'en' : 'tr';
    page.dataset.room = room;
    page.dataset.lang = lang;
    const seg = l => `<a class="seg-btn ${lang === l ? 'active' : ''}" href="sohbet.html?room=daily&lang=${l}" data-i18n="lang_${l}"></a>`;
    page.innerHTML = `<div class="card-head chat-head"><h2 data-i18n="nav_chat"></h2><nav class="tabs chat-tabs">
        <a href="sohbet.html?room=daily&lang=${lang}" class="${room === 'daily' ? 'active' : ''}" data-i18n="chat_daily"></a>
        <a href="sohbet.html?room=general" class="${room === 'general' ? 'active' : ''}" data-i18n="chat_general"></a></nav></div>
      ${room === 'daily' ? `<div class="chat-sub"><div class="seg chat-lang" role="group">${seg('tr')}${seg('en')}</div></div>` : ''}${UI}`;
    WN.paint(page);
    const chat = WN.chat(page);
    chat.start();
    if (/^[A-Za-z0-9_]{3,20}$/.test(query.get('msg') || '')) chat.whisperTo(query.get('msg')); // fısıltı bildiriminden gelindi
    return;
  }

  // Köşedeki pencere: açılınca bağlanır, kapanınca bağlantıyı keser.
  document.querySelector('main').insertAdjacentHTML('afterend', `<aside class="chat-widget" id="chatWidget" aria-label="Sohbet">
    <div class="cw-panel" role="dialog" aria-label="Sohbet">
      <div class="cw-head">
        <select data-el="room" aria-label="Oda" data-i18n-title="chat_room"><option value="general" data-i18n="chat_general"></option>
          <option value="daily:tr" data-i18n="chat_daily_tr"></option><option value="daily:en" data-i18n="chat_daily_en"></option></select>
        <a class="cw-icon cw-expand" href="sohbet.html?room=general" data-i18n-title="chat_open_page" aria-label="Sohbet sayfasında aç">${WN.icon('expand', 16)}</a>
        <button type="button" class="cw-icon cw-close" data-i18n-title="close" aria-label="Kapat">${WN.icon('close', 16)}</button>
      </div>
      <div class="chat-ui cw-body" data-room="general" data-lang="tr">${UI}</div>
    </div>
    <button type="button" class="cw-launch" aria-expanded="false" data-i18n-title="nav_chat">${WN.icon('chat', 20)}<span class="cw-label" data-i18n="nav_chat"></span></button>
  </aside>`);
  const widget = WN.paint(document.getElementById('chatWidget'));
  const ui = widget.querySelector('.chat-ui');
  const chat = WN.chat(ui);
  const roomSel = widget.querySelector('[data-el="room"]');
  const expand = widget.querySelector('.cw-expand');
  const syncExpand = () => {
    const [r, l] = roomSel.value.split(':');
    expand.href = 'sohbet.html?room=' + r + (l ? '&lang=' + l : '');
  };
  // Dar ekranda pencere oyunun ve sayfanın üstünü kaplar: arkası karartılır, boşluğa dokununca kapanır.
  const narrow = window.matchMedia(document.body.classList.contains('page-play') ? '(max-width: 1099px)' : '(max-width: 760px)');
  const cover = () => widget.classList.toggle('over', narrow.matches);
  cover();
  narrow.addEventListener('change', cover);
  const setOpen = open => {
    widget.classList.toggle('open', open);
    widget.querySelector('.cw-launch').setAttribute('aria-expanded', String(open));
    try { sessionStorage.setItem('wn_cw_open', open ? '1' : '0'); } catch (e) {}
    if (open) { chat.start(); setTimeout(() => ui.querySelector('[data-el="list"]').scrollTop = 1e6, 50); } else chat.stop();
  };
  widget.querySelector('.cw-launch').addEventListener('click', () => setOpen(!widget.classList.contains('open')));
  widget.querySelector('.cw-close').addEventListener('click', () => setOpen(false));
  widget.addEventListener('click', e => { if (e.target === widget && widget.classList.contains('over')) setOpen(false); });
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
  ui.querySelector('[data-el="lockGo"]').addEventListener('click', e => {
    if (!e.currentTarget.search) return; // misafir: kayıt sayfasına
    e.preventDefault();
    roomSel.value = 'general';
    roomSel.dispatchEvent(new Event('change'));
  });
  syncExpand();
  // Açık bırakılan pencere, içeriğin yanında boş yer varsa sonraki sayfada da açık gelir.
  const roomy = window.innerWidth - (document.body.classList.contains('page-play') ? 640 : 990) >= 800;
  try { if (roomy && sessionStorage.getItem('wn_cw_open') === '1') setOpen(true); } catch (e) {}
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && widget.classList.contains('open')) setOpen(false); });
})();
