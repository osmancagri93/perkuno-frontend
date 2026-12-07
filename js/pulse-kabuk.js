(function () {
  'use strict';

  const yol = location.pathname;
  const rol = yol.includes('/store/') ? 'magaza' : yol.includes('/user/') ? 'kullanici' : null;
  if (!rol) return;

  const bolgeKimligiAnahtari = 'perkuno_bolge_id';
  const bolgeAdiAnahtari = 'perkuno_bolge_adi';

  function bolgeTercihiniOku() {
    try {
      const id = localStorage.getItem(bolgeKimligiAnahtari) || '';
      if (!/^[1-9]\d*$/.test(id)) return { id: '', ad: '' };
      return { id, ad: localStorage.getItem(bolgeAdiAnahtari) || '' };
    } catch { return { id: '', ad: '' }; }
  }

  function ustBolgeyiGuncelle() {
    const baglanti = document.querySelector('.pulse-ust-bolge');
    if (!baglanti) return;
    const { id, ad } = bolgeTercihiniOku();
    const yazi = baglanti.querySelector('span');
    if (yazi) yazi.textContent = id ? (ad || 'Seçili bölge') : 'Bölge seç';
    baglanti.href = 'urunler.html' + (id ? '?' + new URLSearchParams({ region_id: id }) : '') + '#filtreFormu';
  }

  function bolgeTercihiniSec(id, ad) {
    const kimlik = String(id || '');
    const gecerli = /^[1-9]\d*$/.test(kimlik);
    try {
      if (gecerli) {
        localStorage.setItem(bolgeKimligiAnahtari, kimlik);
        localStorage.setItem(bolgeAdiAnahtari, String(ad || '').trim().slice(0, 120));
      } else {
        localStorage.removeItem(bolgeKimligiAnahtari);
        localStorage.removeItem(bolgeAdiAnahtari);
      }
    } catch { /* Depolama kapalıysa geçerli sayfa seçimi çalışır. */ }
    ustBolgeyiGuncelle();
  }

  if (rol === 'kullanici') window.PerkunoBolge = { oku: bolgeTercihiniOku, sec: bolgeTercihiniSec };

  const gezinme = rol === 'kullanici' ? [
    { baslik: 'GÜNDELİK EKONOMİ', baglantilar: [
      ['user-dashboard.html', 'Genel bakış', 'bi-grid-1x2'],
      ['urunler.html', 'Keşfet', 'bi-search'],
      ['canli-piyasa.html', 'Güncel fiyatlar', 'bi-graph-up'],
      ['price-entry.html', 'Katkıda bulun', 'bi-clipboard-check'],
      ['rewards.html', 'Kazançlar', 'bi-wallet2'],
      ['user-profile.html', 'Profil', 'bi-person'],
    ] },
    { baslik: 'KAYITLARIM', baglantilar: [
      ['tasks.html', 'Görevler', 'bi-list-check'],
      ['price-history.html', 'Fiyat geçmişi', 'bi-clock-history'],
      ['verification-status.html', 'İnceleme durumu', 'bi-shield-check'],
      ['bildirimler.html', 'Bildirimler', 'bi-bell'],
    ] },
  ] : [
    { baslik: 'MAĞAZA', baglantilar: [
      ['magaza-paneli.html', 'Genel bakış', 'bi-house-door'],
      ['urun-yonetimi.html', 'İzlenen ürünler', 'bi-grid'],
      ['products.html', 'Fiyat kayıtları', 'bi-tags'],
      ['subeler.html', 'Şubeler', 'bi-geo-alt'],
      ['piyasa.html', 'Piyasa', 'bi-graph-up'],
      ['analizler.html', 'Analizler', 'bi-bar-chart'],
      ['rakip-karsilastirma.html', 'Rakip karşılaştırma', 'bi-intersect'],
    ] },
    { baslik: 'HESABIM', baglantilar: [
      ['store-profile.html', 'Mağaza profili', 'bi-shop'],
      ['subscription.html', 'Üyelik', 'bi-credit-card'],
      ['billing.html', 'Faturalar', 'bi-receipt'],
    ] },
  ];

  function ikonluBaglanti(adres, metin, ikon) {
    const baglanti = document.createElement('a');
    baglanti.href = adres;
    baglanti.className = 'nav-link' + (yol.endsWith('/' + adres) ? ' active' : '');
    const simge = document.createElement('i');
    simge.className = `bi ${ikon}`;
    simge.setAttribute('aria-hidden', 'true');
    baglanti.append(simge, document.createTextNode(metin));
    return baglanti;
  }

  function markaBaglantisiOlustur(sinif) {
    const marka = document.createElement('a');
    marka.className = sinif;
    marka.href = rol === 'kullanici' ? 'user-dashboard.html' : 'magaza-paneli.html';
    marka.setAttribute('aria-label', 'Perkuno ana sayfa');
    const logo = document.createElement('img');
    logo.className = 'pulse-marka-gorsel';
    logo.src = '../assets/perkuno-logosu.png';
    logo.alt = 'Perkuno by 2BS';
    marka.append(logo);
    return marka;
  }

  function yanMenuyuKur(anaAlan) {
    let yan = document.querySelector('.sidebar');
    if (!yan) {
      const yerlesim = document.createElement('div');
      yerlesim.className = 'pulse-yerlesim';
      anaAlan.parentNode.insertBefore(yerlesim, anaAlan);
      yan = document.createElement('aside');
      yan.className = 'pulse-yan sidebar';
      yerlesim.append(yan, anaAlan);
    } else yan.replaceChildren();
    yan.classList.add('pulse-yan');
    if (!yan.querySelector('.brand-link, .pulse-marka')) {
      yan.prepend(markaBaglantisiOlustur('pulse-marka'));
    }
    for (const bolum of gezinme) {
      if (bolum.baslik === 'KAYITLARIM' && rol === 'kullanici') {
        const bilgi = document.createElement('div');
        bilgi.className = 'pulse-yan-bilgi';
        const etiket = document.createElement('span');
        etiket.textContent = 'PERKUNO / BUGÜN';
        const baslik = document.createElement('strong');
        baslik.textContent = 'Keşfet ve katkıda bulun';
        const aciklama = document.createElement('small');
        aciklama.textContent = 'Yakın alışveriş ve gelişmiş analiz sonraki aşamalarda.';
        bilgi.append(etiket, baslik, aciklama);
        yan.append(bilgi);
      }
      const eksikler = bolum.baglantilar.filter(([adres]) => !yan.querySelector(`.nav-link[href="${adres}"]`));
      if (!eksikler.length) continue;
      const nav = document.createElement('nav');
      nav.className = 'nav flex-column';
      for (const [adres, metin, ikon] of eksikler) {
        if (rol === 'kullanici' && adres === 'price-entry.html') {
          const yakinda = document.createElement('span');
          yakinda.className = 'pulse-yan-plan';
          yakinda.innerHTML = '<i class="bi bi-geo-alt" aria-hidden="true"></i><span>Yakınımda <small>· yakında</small></span>';
          nav.append(yakinda);
        }
        nav.append(ikonluBaglanti(adres, metin, ikon));
      }
      if (bolum.baslik === 'KAYITLARIM') {
        const ayrinti = document.createElement('details');
        ayrinti.className = 'pulse-yan-ayrinti';
        if (eksikler.some(([adres]) => yol.endsWith('/' + adres))) ayrinti.open = true;
        const ozet = document.createElement('summary');
        ozet.textContent = 'Kayıtlarım';
        ayrinti.append(ozet, nav);
        yan.append(ayrinti);
      } else {
        const baslik = document.createElement('div');
        baslik.className = 'pulse-yan-baslik';
        baslik.textContent = bolum.baslik;
        yan.append(baslik, nav);
      }
    }
    if (typeof panelGecisleriniEkle === 'function') {
      panelGecisleriniEkle(Auth.getUser()?.roles || []);
    }
    if (!yan.querySelector('[data-pulse-cikis]')) {
      const alt = document.createElement('div');
      alt.className = 'pulse-yan-alt';
      const yardim = ikonluBaglanti('../help.html', 'Yardım ve güvenlik', 'bi-box-arrow-up-right');
      yardim.classList.add('pulse-yan-yardim');
      const cikis = ikonluBaglanti('#', 'Çıkış yap', 'bi-box-arrow-right');
      cikis.dataset.pulseCikis = '1';
      cikis.addEventListener('click', olay => { olay.preventDefault(); if (typeof logout === 'function') logout(); });
      alt.append(yardim, cikis);
      const slogan = document.createElement('strong');
      slogan.className = 'pulse-yan-slogan';
      slogan.textContent = 'Gündelik hayatın ekonomisi.';
      alt.append(slogan);
      yan.append(alt);
    }
    for (const baglanti of yan.querySelectorAll('a')) {
      if (baglanti.dataset.pulseCikis || !/çıkış yap/i.test(baglanti.textContent)) continue;
      baglanti.addEventListener('click', olay => { olay.preventDefault(); if (typeof logout === 'function') logout(); });
    }
  }

  function ustCubuguKur(anaAlan) {
    const ust = document.createElement('header');
    ust.className = 'pulse-ust';
    const mobilMarka = markaBaglantisiOlustur('pulse-mobil-marka');
    const sol = document.createElement(rol === 'kullanici' ? 'form' : 'div');
    sol.className = 'pulse-ust-arama';
    if (rol === 'kullanici') {
      sol.setAttribute('role', 'search');
      sol.action = 'urunler.html';
      sol.method = 'get';
      const aramaEtiketi = document.createElement('label');
      aramaEtiketi.className = 'visually-hidden';
      aramaEtiketi.htmlFor = 'perkunoUstArama';
      aramaEtiketi.textContent = 'Ürün ara';
      const arama = document.createElement('input');
      arama.id = 'perkunoUstArama';
      arama.name = 'q';
      arama.type = 'search';
      arama.maxLength = 100;
      arama.placeholder = 'Ürün veya barkod ara';
      arama.autocomplete = 'off';
      const aramaDugmesi = document.createElement('button');
      aramaDugmesi.type = 'submit';
      aramaDugmesi.setAttribute('aria-label', 'Ürünü ara');
      const aramaIkonu = document.createElement('i');
      aramaIkonu.className = 'bi bi-search';
      aramaIkonu.setAttribute('aria-hidden', 'true');
      aramaDugmesi.append(aramaIkonu);
      sol.append(aramaEtiketi, aramaDugmesi, arama);
      sol.addEventListener('submit', olay => {
        const deger = arama.value.trim();
        if (/^\d{8,14}$/.test(deger)) {
          olay.preventDefault();
          location.href = 'urunler.html?' + new URLSearchParams({ barcode: deger });
        }
      });
    } else {
      sol.textContent = 'Perkuno · Mağaza çalışma alanı';
    }
    const sag = document.createElement('div');
    sag.className = 'pulse-ust-sag';
    if (rol === 'kullanici') {
      const bolge = document.createElement('a');
      bolge.href = 'urunler.html#filtreFormu';
      bolge.className = 'pulse-ust-bolge';
      const bolgeMetni = document.createElement('span');
      bolgeMetni.textContent = 'Bölge seç';
      const bolgeSimge = document.createElement('i');
      bolgeSimge.className = 'bi bi-chevron-down';
      bolgeSimge.setAttribute('aria-hidden', 'true');
      bolge.append(bolgeMetni, bolgeSimge);
      const bildirim = document.createElement('a');
      bildirim.href = 'bildirimler.html';
      bildirim.className = 'pulse-ust-bildirim';
      bildirim.setAttribute('aria-label', 'Bildirimler');
      const simge = document.createElement('i');
      simge.className = 'bi bi-bell';
      simge.setAttribute('aria-hidden', 'true');
      bildirim.append(simge);
      sag.append(bolge, bildirim);
    }
    const hesap = document.createElement('a');
    hesap.className = 'pulse-hesap';
    hesap.href = rol === 'kullanici' ? 'user-profile.html' : 'store-profile.html';
    hesap.setAttribute('aria-label', 'Profil');
    const avatar = document.createElement('span');
    avatar.className = 'pulse-avatar';
    avatar.textContent = '?';
    const hesapAdi = document.createElement('span');
    hesapAdi.className = 'pulse-hesap-adi';
    hesapAdi.textContent = 'Profil';
    const hesapSimge = document.createElement('i');
    hesapSimge.className = 'bi bi-chevron-down';
    hesapSimge.setAttribute('aria-hidden', 'true');
    hesap.append(avatar, hesapAdi, hesapSimge);
    sag.append(hesap);
    ust.append(mobilMarka, sol, sag);
    const hedef = anaAlan.querySelector(':scope > .content-wrapper') || anaAlan;
    hedef.prepend(ust);
    ustBolgeyiGuncelle();
    return { avatar, hesapAdi };
  }

  function altMenuyuKur() {
    if (document.querySelector('.pulse-alt-menu')) return;
    const secenekler = rol === 'kullanici' ? [
      ['user-dashboard.html', 'Ana sayfa', 'bi-house-door'],
      ['canli-piyasa.html', 'Fiyatlar', 'bi-graph-up'],
      ['urunler.html', 'Keşfet', 'bi-search'],
      ['rewards.html', 'Kazanç', 'bi-wallet2'],
      ['user-profile.html', 'Profil', 'bi-person'],
    ] : [
      ['magaza-paneli.html', 'Panel', 'bi-house-door'],
      ['urun-yonetimi.html', 'Ürünler', 'bi-grid'],
      ['piyasa.html', 'Piyasa', 'bi-graph-up'],
      ['analizler.html', 'Analiz', 'bi-bar-chart'],
      ['store-profile.html', 'Profil', 'bi-person'],
    ];
    const nav = document.createElement('nav');
    nav.className = 'pulse-alt-menu';
    nav.setAttribute('aria-label', 'Mobil gezinme');
    for (const [adres, metin, ikon] of secenekler) {
      const baglanti = ikonluBaglanti(adres, metin, ikon);
      if (!baglanti.classList.contains('active') &&
          ((adres === 'urunler.html' && (yol.endsWith('/urun-detay.html') || yol.endsWith('/price-entry.html'))) ||
           (adres === 'canli-piyasa.html' && yol.endsWith('/canli-piyasa.html')) ||
           (adres === 'rewards.html' && yol.endsWith('/price-history.html')))) baglanti.classList.add('active');
      nav.append(baglanti);
    }
    document.body.append(nav);
  }

  function fotografiGoster(eleman, profil) {
    if (!eleman) return;
    if (typeof profilFotografiniGoster === 'function') {
      profilFotografiniGoster(eleman, profil);
      return;
    }
    const ad = String(profil.ad || profil.email || '').trim();
    const soyad = String(profil.soyad || '').trim();
    const harfler = ((ad[0] || '?') + (soyad[0] || '')).toLocaleUpperCase('tr-TR');
    eleman.textContent = harfler;
    const adres = profil.profile_photo_url || profil.avatar_url;
    if (!adres) return;
    try {
      const hedef = new URL(adres, location.origin);
      if (hedef.protocol !== 'https:' && hedef.origin !== location.origin) return;
      const img = document.createElement('img');
      img.src = hedef.href;
      img.alt = 'Profil fotoğrafı';
      img.style.cssText = 'width:100%;height:100%;object-fit:cover;border-radius:inherit';
      img.onerror = () => { eleman.textContent = harfler; };
      eleman.replaceChildren(img);
    } catch { /* Baş harf yedeği korunur. */ }
  }

  function hesapAdiniGoster(eleman, profil) {
    if (!eleman) return;
    eleman.textContent = [profil.ad, profil.soyad].filter(Boolean).join(' ').trim() || profil.email || 'Profil';
  }

  async function kabuguKur() {
    document.body.classList.add('pulse-sayfa');
    document.body.dataset.pulseRol = rol;
    if (!document.querySelector('link[href*="bootstrap-icons"]')) {
      const ikonlar = document.createElement('link');
      ikonlar.rel = 'stylesheet';
      ikonlar.href = 'https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.3/font/bootstrap-icons.min.css';
      document.head.append(ikonlar);
    }
    const anaAlan = document.querySelector('main') || document.querySelector('.page-wrap');
    if (!anaAlan) return;
    anaAlan.classList.add('pulse-icerik');
    yanMenuyuKur(anaAlan);
    const { avatar, hesapAdi } = ustCubuguKur(anaAlan);
    altMenuyuKur();
    if (typeof Auth === 'undefined' || !Auth.isLoggedIn()) return;
    const onceki = Auth.getUser() || {};
    fotografiGoster(avatar, onceki);
    hesapAdiniGoster(hesapAdi, onceki);
    try {
      const profil = await api.me();
      fotografiGoster(avatar, profil);
      hesapAdiniGoster(hesapAdi, profil);
      if (typeof fillUserInfo === 'function') fillUserInfo();
    } catch { /* Ekranın kendi hata durumu ve baş harf yedeği korunur. */ }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', kabuguKur, { once:true });
  else kabuguKur();
})();
