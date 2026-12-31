// NerdHouse skinleri: öteki Nerd oyunlarının açtığı profil parçaları. Liste ve çizimler HouseNerd deposundadır (oyunlar/ortak/js/skin-ciz.js);
// yalnızca sayfada böyle bir parça varsa iner. İnmezse avatar varsayılan parçayla, unvan boş kalır. Skinler NerdHouse ana sayfasında seçilir.
(function () {
  let modul = null, istek = null;
  const getir = () => (istek ||= import('/HouseNerd/oyunlar/ortak/js/skin-ciz.js').then(m => { modul = m; yazilar(); return m; }).catch(() => { istek = null; return null; }));

  /** Unvanın adı (WN.t sorar); liste inene kadar boş. */
  WN.skinUnvan = function (id) {
    if (!modul) { getir(); return ''; }
    const skin = modul.skinBul('title', id);
    return skin ? skin[2][WN.uiLang() === 'en' ? 1 : 0] : '';
  };
  const yazilar = () => document.querySelectorAll('[data-i18n^="title_"][data-i18n*="nerd-"]').forEach(el => { el.textContent = WN.t(el.dataset.i18n); });

  // Çizimi henüz inmemiş avatar önce varsayılan parçayla görünür, dosya gelince yeniden çizilir.
  const ciz = WN.renderAvatars;
  WN.renderAvatars = function (root = document) {
    ciz(root);
    const yeni = [...root.querySelectorAll('.avatar[data-avatar*="nerd-"]')].filter(el => el.__skin !== el.dataset.avatar);
    if (!yeni.length) return;
    yeni.forEach(el => { el.__skin = el.dataset.avatar; });
    getir().then(m => m && m.avatarHazir(...yeni.map(el => JSON.parse(el.dataset.avatar)))).then(hazir => {
      if (!hazir) return yeni.forEach(el => { el.__skin = ''; }); // inmedi: sonraki çizimde yeniden denenir
      yeni.forEach(el => { el.__drawn = ''; });
      ciz(root);
    });
  };

  /** Profil kartı: oyun kapağının resmi ve seçilen renk (kapaksız profilin zemini, avatarın ve unvanın kenarı). */
  WN.skinProfil = async function (kart, avatar) {
    if (![avatar.banner, avatar.renk].some(id => /nerd-/.test(id))) return;
    const m = await getir();
    if (!m) return;
    const resim = m.kapakResmi(avatar.banner), renk = m.skinRenk(avatar.renk);
    if (resim) kart.querySelector('.profile-banner').innerHTML = `<img src="${resim}" alt="" decoding="async">`;
    if (!renk) return;
    kart.classList.add('renkli');
    kart.style.setProperty('--skin', `linear-gradient(120deg, ${renk.join(', ')})`);
    kart.style.setProperty('--skin1', renk[0]);
  };

  yazilar();
  WN.renderAvatars();
})();
