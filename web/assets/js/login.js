// Giriş: kullanıcı ve admin sekmesi, misafir girişi.
(function () {
  const params = new URLSearchParams(location.search);
  const adminMode = params.has('admin');
  if (WN.alreadyIn(adminMode ? 'login.html?admin=1&next=admin.html' : 'login.html')) return;

  const message = document.getElementById('formMessage');
  const next = 'next=' + encodeURIComponent(WN.next());
  document.getElementById('tabUser').href = 'login.html?' + next;
  document.getElementById('tabAdmin').href = 'login.html?admin=1&' + next;
  document.getElementById('registerLink').href = 'register.html?' + next;
  document.getElementById(adminMode ? 'tabAdmin' : 'tabUser').className = 'active';
  if (adminMode) {
    document.getElementById('loginTitle').dataset.i18n = 'login_tab_admin';
    document.getElementById('userOnly').hidden = true;
    document.getElementById('guestForm').hidden = true;
    document.getElementById('rememberRow').remove(); // yöneticide 30 dakika kuralı her zaman geçerli
    WN.applyI18n(document.getElementById('authBox'));
  }
  else WN.guestForm(document.getElementById('guestForm'), message);

  WN.onSubmit(document.getElementById('loginForm'), async f => {
    let error = await WN.signIn(f.username, f.password, !!f.remember);
    if (!error && adminMode !== (WN.role === 'admin')) {
      await WN.signOut();
      error = adminMode ? 'err_admin_login' : 'err_use_admin_login';
    }
    if (error) return WN.show(message, error === 'err_login' && adminMode ? 'err_admin_login' : error);
    WN.go(WN.landing());
  });
})();
