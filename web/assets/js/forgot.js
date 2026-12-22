(function () {
  if (WN.isMember()) { location.replace('settings.html'); return; }
  const message = document.getElementById('formMessage');
  WN.onSubmit(document.getElementById('forgotForm'), async f => {
    const res = await WN.call('recover', f);
    if (res.error) return WN.show(message, res.error);
    message.innerHTML = WN.alertBox('msg_password_reset', 'success') + WN.recoveryBox(res.code);
    document.getElementById('forgotBox').hidden = true;
  });
})();
