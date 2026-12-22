(function () {
  if (!WN.requireMember()) return;
  const messages = document.getElementById('messages');
  if (WN.me.is_demo) { document.getElementById('demoBox').hidden = false; return; }
  document.getElementById('settingsBox').hidden = false;
  document.getElementById('myName').textContent = '@' + WN.me.username;
  if (WN.me.role === 'admin') {
    document.querySelectorAll('[data-not-admin]').forEach(el => el.remove());
    document.getElementById('adminHint').hidden = false;
  }

  const say = (key, type) => { WN.show(messages, key, type); scrollTo({ top: 0, behavior: 'smooth' }); };
  const done = {
    async password(f) {
      // Şifre değişince sunucu bütün oturumları kapatır; bu cihaz yeni şifreyle yeniden girer.
      const error = await WN.signIn(WN.me.username, f.password);
      if (error) { await WN.signOut(); location.href = 'login.html'; return; }
      WN.busy = false;
      say('msg_password_changed', 'success');
    },
    async username() {
      WN.busy = true;
      await WN.loadMe();
      WN.flash({ key: 'msg_username_changed' });
      location.reload();
    },
    async recovery(f, res) {
      messages.innerHTML = WN.recoveryBox(res.code);
      scrollTo({ top: 0, behavior: 'smooth' });
    },
    async delete() {
      await WN.signOut();
      WN.flash({ key: 'msg_account_deleted' });
      location.href = 'login.html';
    },
  };

  document.querySelectorAll('form[data-action]').forEach(form => WN.onSubmit(form, async f => {
    const action = form.dataset.action;
    if (action === 'sessions') {
      const { error } = await WN.sb.auth.signOut({ scope: 'others' });
      return say(error ? 'err_network' : 'msg_sessions_closed', error ? 'error' : 'success');
    }
    if (action === 'delete' && !confirm(WN.t('confirm_delete_account'))) return;
    const res = await WN.call('account', { action, ...f });
    if (res.error) return say(res.error);
    form.reset();
    await done[action](f, res);
  }));
})();
