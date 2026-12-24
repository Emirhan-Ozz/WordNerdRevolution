// Kurtarma koduyla yeni şifre.
(function () {
  if (WN.isMember()) { WN.go('settings.html', true); return; }
  const message = document.getElementById('formMessage');
  const form = document.getElementById('forgotForm');
  WN.onSubmit(form, async f => {
    const res = await WN.call('recover', f);
    if (res.error) return WN.show(message, res.error);
    message.innerHTML = WN.alertBox('msg_password_reset', 'success') + WN.recoveryBox(res.code);
    form.reset();
    document.getElementById('forgotBox').hidden = true;
  });
})();
