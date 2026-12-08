(() => {
  if (!Auth.isLoggedIn()) {
    requireAuth();
    return;
  }

  const fiyatDugmesi = document.getElementById('fiyatPanelDugme');
  const magazaKart = document.getElementById('magazaPanelKart');
  const basvuruDurumu = document.getElementById('magazaBasvuruDurumu');
  const basvuruBaglantisi = document.getElementById('magazaBasvuruBaglantisi');
  const anketGecis = document.getElementById('anketGecis');
  const bilgiDurumu = document.getElementById('panelBilgiDurumu');
  const bilgiMetni = document.getElementById('panelBilgiMetni');
  const yenileDugmesi = document.getElementById('panelYenileDugme');
  let yuklemeSirasi = 0;
  let erisimAciliyor = false;

  function roller(profil) {
    return Array.isArray(profil?.roles) ? profil.roles : [];
  }

  function fiyatDugmesiniGuncelle(roller) {
    const erisimVar = roller.includes('price_user') || roller.includes('admin');
    fiyatDugmesi.dataset.erisimVar = erisimVar ? '1' : '0';
    fiyatDugmesi.href = erisimVar ? 'user/user-dashboard.html' : '#';
    fiyatDugmesi.textContent = erisimVar ? 'Kullanıcı Paneline Git' : 'Fiyat erişimini aç';
  }

  function panelleriGoster(profil) {
    const mevcutRoller = roller(profil);
    const magazaYetkisi = mevcutRoller.includes('store_owner') || mevcutRoller.includes('admin');
    magazaKart.hidden = !magazaYetkisi;
    fiyatDugmesiniGuncelle(mevcutRoller);

    const basvuru = profil?.magaza_basvurusu;
    basvuruBaglantisi.hidden = !!basvuru || magazaYetkisi;
    basvuruDurumu.hidden = !basvuru || magazaYetkisi;
    if (basvuru && !magazaYetkisi) {
      basvuruDurumu.textContent = basvuru.status === 'pending'
        ? `${basvuru.store_name} mağaza başvurunuz incelemede.`
        : basvuru.status === 'rejected'
          ? `${basvuru.store_name} mağaza başvurunuz reddedildi.`
          : 'Mağaza yetkisi güncelleniyor. Lütfen tekrar giriş yapın.';
    }
    anketGecis.hidden = !mevcutRoller.includes('survey_user');
    anketGecis.href = anketPaneliAdresi();
  }

  async function panelleriYukle() {
    const sira = ++yuklemeSirasi;
    yenileDugmesi.disabled = true;
    try {
      const profil = await api.me();
      if (sira !== yuklemeSirasi || erisimAciliyor) return;
      Auth.set(Auth.getToken(), Auth.getRefreshToken(), { ...Auth.getUser(),
        id: profil.id || Auth.getUser()?.id,
        ad: profil.ad, soyad: profil.soyad,
        email: profil.email || Auth.getUser()?.email, roles: roller(profil) });
      panelleriGoster(profil);
      bilgiDurumu.hidden = true;
    } catch (hata) {
      if (sira !== yuklemeSirasi) return;
      if (hata.status === 428 && hata.data?.code === 'CONSENT_REQUIRED') {
        location.replace('consent.html');
        return;
      }
      bilgiMetni.textContent = hata.message || 'Panel bilgileri güncellenemedi.';
      bilgiDurumu.hidden = false;
    } finally {
      if (sira === yuklemeSirasi) yenileDugmesi.disabled = false;
    }
  }

  fiyatDugmesi.addEventListener('click', async olay => {
    if (fiyatDugmesi.dataset.erisimVar === '1') return;
    olay.preventDefault();
    if (erisimAciliyor) return;
    erisimAciliyor = true;
    fiyatDugmesi.classList.add('disabled');
    fiyatDugmesi.setAttribute('aria-disabled', 'true');
    fiyatDugmesi.textContent = 'Fiyat erişimi açılıyor...';
    try {
      const sonuc = await api.fiyatErisiminiAc();
      const yeniRoller = roller(sonuc);
      if (!yeniRoller.includes('price_user') && !yeniRoller.includes('admin')) {
        throw new Error('Fiyat erişimi açılamadı. Lütfen yeniden deneyin.');
      }
      Auth.set(Auth.getToken(), Auth.getRefreshToken(), { ...Auth.getUser(), roles: yeniRoller });
      location.assign('user/user-dashboard.html');
    } catch (hata) {
      if (hata.status === 428 && hata.data?.code === 'CONSENT_REQUIRED') {
        location.replace('consent.html');
        return;
      }
      bilgiMetni.textContent = hata.message || 'Fiyat erişimi açılamadı.';
      bilgiDurumu.hidden = false;
    } finally {
      erisimAciliyor = false;
      fiyatDugmesi.classList.remove('disabled');
      fiyatDugmesi.removeAttribute('aria-disabled');
      fiyatDugmesiniGuncelle(roller(Auth.getUser()));
    }
  });

  yenileDugmesi.addEventListener('click', panelleriYukle);
  panelleriGoster(Auth.getUser());
  panelleriYukle();
})();
