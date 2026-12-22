// Oturum: Supabase istemcisi, giriş yapan kullanıcı (WN.me), hareketsizlik süresi, ortak yardımcılar.
// WN.me yalnızca görünüm içindir; yetkiyi her zaman sunucu denetler.
(function () {
  const IDLE_MS = 30 * 60 * 1000;
  const TOKEN_KEY = 'wn_auth';
  const sb = WN.sb = supabase.createClient(WN_CONFIG.supabaseUrl, WN_CONFIG.supabaseKey, {
    auth: { storageKey: TOKEN_KEY, detectSessionInUrl: false },
  });

  const read = (key, area = localStorage) => { try { return JSON.parse(area.getItem(key)); } catch (e) { return null; } };
  const write = (key, value, area = localStorage) => {
    try { value === null ? area.removeItem(key) : area.setItem(key, JSON.stringify(value)); } catch (e) {}
  };

  // Bir sonraki sayfada bir kez gösterilecek mesaj / kurtarma kodu.
  WN.flash = value => write('wn_flash', value, sessionStorage);
  WN.takeFlash = () => { const f = read('wn_flash', sessionStorage); write('wn_flash', null, sessionStorage); return f; };

  WN.emailFor = name => name.trim().toLowerCase() + '@users.wordnerd.local';
  WN.isMember = () => !!WN.me && WN.me.role !== 'guest';

  const param = name => new URLSearchParams(location.search).get(name) || '';
  WN.next = () => (/^[a-z_]+\.html(\?[A-Za-z0-9_=&%.\-]*)?$/.test(param('next')) ? param('next') : 'index.html');
  WN.landing = () => (WN.next().startsWith('admin.html') && (!WN.me || WN.me.role !== 'admin') ? 'index.html' : WN.next());

  WN.me = read(TOKEN_KEY) ? read('wn_me') : null;

  // 30 dakika işlem yapılmadıysa üyenin oturumu kapanır (misafirde süre yok). Süre sekmeler arasında ortaktır.
  let expired = false;
  if (WN.isMember()) {
    if (Date.now() - (read('wn_seen') || 0) > IDLE_MS) {
      expired = true;
      WN.me = null;
      write('wn_me', null);
      WN.flash({ key: 'msg_session_timeout', type: 'error' });
    } else {
      document.documentElement.dataset.idle = String(IDLE_MS / 1000);
      write('wn_seen', Date.now());
      let last = Date.now();
      const touch = () => { if (Date.now() - last > 5000) { last = Date.now(); write('wn_seen', last); } };
      ['pointerdown', 'keydown', 'scroll', 'touchstart'].forEach(ev => document.addEventListener(ev, touch, { passive: true }));
    }
  }

  const loadMe = WN.loadMe = async () => {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) { write('wn_me', null); return null; }
    const { data, error } = await sb.from('profiles').select('id,username,role,is_demo,avatar').eq('id', session.user.id).maybeSingle();
    if (error) return read('wn_me'); // ağ hatası: oturumu düşürme
    write('wn_me', data);
    return data;
  };

  // Sayfa önbellekteki kullanıcıyla çizilir; gerçek durum farklıysa bir kez yenilenir.
  WN.ready = (async () => {
    if (expired) { await sb.auth.signOut({ scope: 'local' }); return false; }
    const before = JSON.stringify(WN.me);
    const me = await loadMe();
    if (JSON.stringify(me) === before || WN.busy) return false;
    location.reload();
    return true;
  })();

  // Başarılıysa null, değilse i18n anahtarı döner.
  WN.signIn = async (username, password) => {
    WN.busy = true;
    await WN.ready;
    const { data, error } = await sb.auth.signInWithPassword({ email: WN.emailFor(username), password });
    if (error) {
      WN.busy = false;
      if (error.status === 429) return 'err_rate_limit';
      return error.code === 'invalid_credentials' || error.code === 'validation_failed' ? 'err_login' : 'err_network';
    }
    write('wn_seen', Date.now());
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
    write('wn_me', null);
  };

  // Edge Function çağrısı: { error: 'i18n_anahtarı' } ya da sonuç döner.
  WN.call = async (name, body = {}) => {
    const { data, error } = await sb.functions.invoke(name, { body });
    if (!error) return data;
    return { error: error.name === 'FunctionsHttpError' ? 'err_server' : 'err_network' };
  };

  // Veritabanı fonksiyonu çağrısı. Oturum düştüyse null döner ve girişe yönlendirir; ağ hatasında exception fırlatır.
  WN.rpc = async (fn, args) => {
    const { data, error, status } = await sb.rpc(fn, args);
    if (status === 401 || error?.code === '42501' || data?.error === 'err_session') {
      WN.flash({ key: 'err_session', type: 'error' });
      await WN.signOut();
      location.href = 'login.html';
      return null;
    }
    if (error) throw error;
    return data;
  };

  // Süresi dolan oturum kapanmadan ayrılınmaz; layout.js'in aldığı mesaj da sonraki sayfaya taşınır.
  const leave = to => {
    WN.ready.then(reloading => {
      if (reloading) return;
      if (WN.shownFlash) WN.flash(WN.shownFlash);
      location.replace(to);
    });
    return false;
  };
  const loginUrl = () => 'login.html?next=' + encodeURIComponent((location.pathname.split('/').pop() || 'index.html') + location.search);
  WN.requireLogin = () => !!WN.me || leave(loginUrl());
  WN.requireMember = () => WN.isMember() || leave(WN.me ? 'register.html?guest=1' : loginUrl());
})();
