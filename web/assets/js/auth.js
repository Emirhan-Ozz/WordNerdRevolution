// Oturum: Supabase istemcisi, giriş ve çıkış, sunucu çağrıları. Kullanıcı özeti (WN.me) ve hareketsizlik süresi boot.js'tedir.
(function () {
  const sb = WN.sb = supabase.createClient(WN_CONFIG.supabaseUrl, WN_CONFIG.supabaseKey, {
    auth: { storageKey: 'wn_auth', detectSessionInUrl: false },
  });

  WN.emailFor = name => name.trim().toLowerCase() + '@users.wordnerd.local';

  const param = name => new URLSearchParams(location.search).get(name) || '';
  WN.next = () => (/^[a-z_]+\.html(\?[A-Za-z0-9_=&%.\-]*)?$/.test(param('next')) ? param('next') : 'index.html');
  WN.landing = () => (WN.next().startsWith('admin.html') && (!WN.me || WN.me.role !== 'admin') ? 'index.html' : WN.next());

  // Anahtar ağ yüzünden yenilenemediyse oturum boş döner ama tarayıcıda durur: bu bir çıkış değildir.
  // Sunucu anahtarı reddettiyse Supabase kaydı kendisi siler ve offline boş kalır.
  const getSession = async () => {
    const { data: { session }, error } = await sb.auth.getSession();
    return { session, offline: !session && error && WN.store.get('wn_auth') ? error : null };
  };

  const loadMe = WN.loadMe = async () => {
    const { session, offline } = await getSession();
    if (offline) return WN.store.get('wn_me');
    if (!session) { WN.store.set('wn_me', null); return null; }
    const { data, error } = await sb.from('profiles').select('id,username,role,is_demo,avatar').eq('id', session.user.id).maybeSingle();
    if (error) return WN.store.get('wn_me'); // ağ hatası: oturumu düşürme
    WN.store.set('wn_me', data);
    return data;
  };

  // Sayfa önbellekteki kullanıcıyla çizilir; gerçek durum farklıysa bir kez yenilenir.
  WN.ready = (async () => {
    if (WN.expired) { await sb.auth.signOut({ scope: 'local' }); return false; }
    const before = JSON.stringify(WN.me);
    const me = await loadMe();
    if (JSON.stringify(me) === before || WN.busy) return false;
    WN.reload();
    return true;
  })();

  // Başarılıysa null, değilse i18n anahtarı döner. remember verilmezse (şifre değişince yeniden giriş) önceki seçim kalır.
  WN.signIn = async (username, password, remember = WN.store.get('wn_keep')) => {
    WN.busy = true;
    await WN.ready;
    const { data, error } = await sb.auth.signInWithPassword({ email: WN.emailFor(username), password });
    if (error) {
      WN.busy = false;
      if (error.status === 429) return 'err_rate_limit';
      return error.code === 'invalid_credentials' || error.code === 'validation_failed' ? 'err_login' : 'err_network';
    }
    WN.store.set('wn_seen', Date.now());
    WN.store.set('wn_keep', remember === true ? true : null);
    WN.me = await loadMe();
    WN.role = data.user.app_metadata.role;
    return null;
  };

  // Misafir çıkınca hesabı da silinir; silinemezse 7 gün sonra sunucu temizler.
  WN.signOut = async () => {
    WN.busy = true;
    if (WN.me && WN.me.role === 'guest') await WN.call('account', { action: 'leave' });
    await sb.auth.signOut({ scope: 'local' });
    WN.me = null;
    WN.store.set('wn_me', null);
    WN.store.set('wn_keep', null);
  };

  // Edge Function çağrısı: { error: 'i18n_anahtarı' } ya da sonuç döner.
  WN.call = async (name, body = {}) => {
    const { data, error } = await sb.functions.invoke(name, { body });
    if (!error) return data;
    return { error: error.name === 'FunctionsHttpError' ? 'err_server' : 'err_network' };
  };

  // Veritabanı fonksiyonu çağrısı. Oturum düştüyse null döner ve girişe yönlendirir; ağ hatasında exception fırlatır.
  WN.rpc = async (fn, args) => {
    const { offline } = await getSession();
    if (offline) throw offline; // anahtarsız istek "oturum yok" cevabı alır ve kullanıcıyı boşuna çıkarırdı
    const { data, error, status } = await sb.rpc(fn, args);
    if (status === 401 || error?.code === '42501' || data?.error === 'err_session') {
      WN.flash({ key: 'err_session', type: 'error' });
      await WN.signOut();
      WN.go('login.html');
      return null;
    }
    if (error) throw error;
    return data;
  };

  // Süresi dolan oturum kapanmadan ayrılınmaz; page.js'in aldığı mesaj da sonraki sayfaya taşınır.
  const leave = to => {
    WN.ready.then(reloading => {
      if (reloading) return;
      if (WN.shownFlash) WN.flash(WN.shownFlash);
      WN.go(to, true);
    });
    return false;
  };
  WN.requireLogin = () => !!WN.me || leave(WN.loginUrl());
  WN.requireMember = () => WN.isMember() || leave(WN.me ? 'register.html?guest=1' : WN.loginUrl());
})();
