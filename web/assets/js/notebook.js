// Kelime defteri. Okuma doğrudan tablodan (yalnızca kendi kayıtları), yazma note_save / note_delete ile.
(function () {
  if (!WN.requireMember()) return;
  const esc = WN.esc;
  const $ = id => document.getElementById(id);
  const form = $('noteForm');
  const messages = $('messages');
  const query = new URLSearchParams(location.search);
  const up = (text, lang) => text.toLocaleUpperCase(lang === 'tr' ? 'tr-TR' : 'en-US');
  let notes = [];
  let editing = null;

  function draw() {
    const q = $('noteSearch').elements.q.value.trim();
    const found = notes.filter(n => up(`${n.word} ${n.meaning} ${n.note}`, n.lang).includes(up(q, n.lang)));
    $('notes').innerHTML = !notes.length ? WN.emptyNote('notes_empty', ['index.html', 'nav_play', 'play']) : !found.length ? WN.emptyNote('notes_no_match')
      : `<div class="table-wrap"><table class="table notes-table"><thead><tr>${['word', 'lang', 'meaning', 'note', 'date'].map(k => `<th data-i18n="${k}"></th>`).join('')}<th></th></tr></thead><tbody>
        ${found.map(n => `<tr><td><b>${esc(up(n.word, n.lang))}</b></td><td>${n.lang.toUpperCase()}</td><td>${esc(n.meaning)}</td><td>${esc(n.note) || '–'}</td><td>${WN.day(n.created_at)}</td>
          <td class="row-actions"><button type="button" class="btn small" data-edit="${n.id}" data-i18n="edit"></button> <button type="button" class="btn small danger" data-delete="${n.id}" data-i18n="delete"></button></td></tr>`).join('')}
        </tbody></table></div>`;
    WN.paint($('notes'));
  }

  function edit(note) {
    editing = note ? note.id : null;
    form.reset();
    if (note) ['word', 'meaning', 'note', 'lang'].forEach(k => { form.elements[k].value = note[k]; });
    $('noteTitle').dataset.i18n = note ? 'note_edit_title' : 'note_add_title';
    $('noteSubmit').dataset.i18n = note ? 'save' : 'add';
    $('noteCancel').hidden = !note;
    WN.applyI18n(form.closest('.card'));
    WN.guardForm(form);
  }

  async function load() {
    await WN.ready;
    const { data, error } = await WN.sb.from('notebook_entries').select('id,lang,word,meaning,note,created_at').order('created_at', { ascending: false });
    if (error) throw error;
    notes = data;
    draw();
  }

  // Sonuç başarılıysa listeyi yeniler ve true döner.
  async function write(fn, args, message) {
    try {
      const res = await WN.rpc(fn, args);
      if (!res) return false;
      WN.show(messages, res.ok ? message : res.error, res.ok ? 'success' : 'error');
      if (res.ok) await load();
      return res.ok;
    } catch (e) {
      WN.show(messages, 'err_network');
      return false;
    }
  }

  WN.onSubmit(form, async f => {
    const ok = await write('note_save', { word: f.word, meaning: f.meaning, note: f.note, lang: f.lang, note_id: editing }, editing ? 'msg_note_updated' : 'msg_note_added');
    if (ok) edit(null);
  });
  const mayDrop = async () => !WN.isDirty(form) || WN.askDiscard();
  $('noteCancel').addEventListener('click', async () => { if (await mayDrop()) edit(null); });
  $('noteSearch').addEventListener('submit', e => e.preventDefault());
  $('noteSearch').addEventListener('input', draw);
  $('notes').addEventListener('click', async e => {
    const { edit: editId, delete: deleteId } = e.target.dataset;
    if (editId) {
      if (!await mayDrop()) return;
      edit(notes.find(n => n.id === editId));
      form.scrollIntoView({ behavior: 'smooth', block: 'center' });
      form.elements.word.focus({ preventScroll: true });
    } else if (deleteId) {
      const note = notes.find(n => n.id === deleteId), w = up(note.word, note.lang);
      if (!await WN.confirm({ title: WN.t('confirm_note_title', { w }), text: WN.t('confirm_note_text', { w }), ok: WN.t('delete'), danger: true })) return;
      if (await write('note_delete', { note_id: deleteId }, 'msg_note_deleted') && editing === deleteId) edit(null);
    }
  });

  edit(null);
  // Oyun sonundaki "Deftere ekle" kelimeyi buraya taşır.
  if (query.get('word')) {
    form.elements.word.value = query.get('word');
    if (query.get('lang') === 'en') form.elements.lang.value = 'en';
    form.elements.meaning.focus();
  }
  load().catch(() => WN.show(messages, 'err_network'));
})();
