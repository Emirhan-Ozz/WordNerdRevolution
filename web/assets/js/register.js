// Kayıt; başarılı olunca kurtarma kodu bir sonraki sayfada bir kez gösterilir.
(function () {
  if (WN.alreadyIn('register.html')) return;
  const message = document.getElementById('formMessage');
  document.getElementById('loginLink').href = 'login.html?next=' + encodeURIComponent(WN.next());
  if (new URLSearchParams(location.search).has('guest')) WN.show(message, 'msg_guest_only', 'success');
  WN.guestForm(document.getElementById('guestForm'), message);

  WN.onSubmit(document.getElementById('registerForm'), async ({ remember, ...f }) => {
    const res = await WN.call('register', f);
    if (res.error) return WN.show(message, res.error);
    // Hesap açıldı; giriş aksasa bile kod kaybolmasın.
    WN.flash({ key: 'msg_registered', code: res.code });
    const error = await WN.signIn(f.username, f.password, !!remember);
    if (error) WN.flash({ key: error, type: 'error', code: res.code });
    WN.go(error ? 'login.html' : WN.landing());
  });
})();
