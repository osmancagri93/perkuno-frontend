// Giriş sayfasındaki tek hesap seçimi akışı.
const HesapSecimi = (() => {
  const alan = document.getElementById('hesapSecimAlani');
  const giris = document.getElementById('girisAlani');
  const fiyatDugmesi = document.getElementById('fiyatPanelDugme');
  const magazaDugmesi = document.getElementById('magazaPanelDugme');
  const magazaAciklamasi = document.getElementById('magazaSecimAciklamasi');
  const durum = document.getElementById('hesapSecimDurumu');
  const anketGecis = document.getElementById('anketGecis');
  let profil = null;
  let sonrakiAdres = null;
  let islemSuruyor = false;

  function rolleriOku() {
    return Array.isArray(profil?.roles) ? profil.roles : [];
  }

  function durumGoster(metin) {
    durum.textContent = metin;
    durum.hidden = !metin;
  }

  function oturumBittiyseGirisGoster() {
    if (Auth.isLoggedIn()) return false;
    alan.hidden = true;
    giris.hidden = false;
    showFormError(document.getElementById('loginForm'),
      'Oturumunuz sona erdi. Yeniden giriş yapın.');
    return true;
  }

  function ciz() {
    const roller = rolleriOku();
    const magazaYetkisi = roller.includes('store_owner') || roller.includes('admin');
    const basvuru = profil?.magaza_basvurusu;
    if (magazaYetkisi) {
      magazaAciklamasi.textContent = 'Mağaza yönetimi, ürünler ve piyasa analizi.';
      magazaDugmesi.textContent = 'Mağaza paneline git';
      magazaDugmesi.disabled = false;
    } else if (basvuru?.status === 'pending') {
      magazaAciklamasi.textContent = `${basvuru.store_name || 'Mağaza'} başvurunuz inceleniyor. Onaydan sonra mağaza paneli açılacak.`;
      magazaDugmesi.textContent = 'Başvuru incelemede';
      magazaDugmesi.disabled = true;
    } else if (basvuru?.status === 'approved') {
      magazaAciklamasi.textContent = 'Mağaza yetkiniz güncelleniyor. Lütfen biraz sonra tekrar deneyin.';
      magazaDugmesi.textContent = 'Yetkiyi yeniden kontrol et';
      magazaDugmesi.disabled = false;
    } else {
      magazaAciklamasi.textContent = 'Mağaza paneli için başvuru yapın. Yönetici onayından sonra erişebilirsiniz.';
      magazaDugmesi.textContent = basvuru?.status === 'rejected'
        ? 'Yeniden mağaza başvurusu yap' : 'Mağaza başvurusu yap';
      magazaDugmesi.disabled = false;
    }
    anketGecis.hidden = !roller.includes('survey_user');
    anketGecis.href = anketPaneliAdresi();
  }

  function goster(guncelProfil, next = null) {
    if (!Auth.isLoggedIn()) return;
    profil = guncelProfil || Auth.getUser() || {};
    sonrakiAdres = guvenliDonusAdresi(next);
    giris.hidden = true;
    alan.hidden = false;
    durumGoster('');
    ciz();
  }

  function secilenAdres(rol, varsayilan) {
    if (!sonrakiAdres) return varsayilan;
    const yol = new URL(sonrakiAdres).pathname;
    return yol.includes(`/${rol}/`) ? sonrakiAdres : varsayilan;
  }

  async function fiyatPanelineGit() {
    if (islemSuruyor) return;
    islemSuruyor = true;
    fiyatDugmesi.disabled = true;
    durumGoster('');
    try {
      if (!Auth.isLoggedIn()) throw new Error('Oturumunuz sona erdi. Yeniden giriş yapın.');
      const roller = rolleriOku();
      if (!roller.includes('price_user') && !roller.includes('admin')) {
        const sonuc = await api.fiyatErisiminiAc();
        const yeniRoller = Array.isArray(sonuc.roles) ? sonuc.roles : [];
        if (!yeniRoller.includes('price_user') && !yeniRoller.includes('admin')) {
          throw new Error('Kullanıcı erişimi açılamadı. Lütfen yeniden deneyin.');
        }
        profil = { ...profil, roles: yeniRoller };
        Auth.set(Auth.getToken(), Auth.getRefreshToken(), { ...Auth.getUser(), roles: yeniRoller });
      }
      location.assign(secilenAdres('user', 'user/user-dashboard.html'));
    } catch (hata) {
      if (oturumBittiyseGirisGoster()) return;
      if (hata.status === 428 && hata.data?.code === 'CONSENT_REQUIRED') {
        location.replace('consent.html');
        return;
      }
      durumGoster(hata.message || 'Kullanıcı paneli açılamadı.');
    } finally {
      islemSuruyor = false;
      fiyatDugmesi.disabled = false;
    }
  }

  async function magazaPanelineGit() {
    if (islemSuruyor) return;
    durumGoster('');
    if (oturumBittiyseGirisGoster()) return;
    const roller = rolleriOku();
    if (roller.includes('store_owner') || roller.includes('admin')) {
      location.assign(secilenAdres('store', 'store/magaza-paneli.html'));
      return;
    }
    islemSuruyor = true;
    magazaDugmesi.disabled = true;
    try {
      // Parola girişinde yalnız roller gelir; başvuru durumunu ilk tıklamada kontrol et.
      const guncelProfil = await api.me();
      profil = guncelProfil;
      Auth.set(Auth.getToken(), Auth.getRefreshToken(), { ...Auth.getUser(),
        roles: Array.isArray(profil.roles) ? profil.roles : [] });
      ciz();
      if (rolleriOku().includes('store_owner') || rolleriOku().includes('admin')) {
        location.assign(secilenAdres('store', 'store/magaza-paneli.html'));
      } else if (profil?.magaza_basvurusu?.status === 'pending') {
        durumGoster('Mağaza başvurunuz inceleniyor. Onaydan sonra mağaza paneli açılacak.');
      } else if (profil?.magaza_basvurusu?.status === 'approved') {
        durumGoster('Mağaza paneli yetkiniz henüz açılmadı.');
      } else {
        location.assign('magaza-basvurusu.html');
      }
    } catch (hata) {
      if (oturumBittiyseGirisGoster()) return;
      if (hata.status === 428 && hata.data?.code === 'CONSENT_REQUIRED') {
        location.replace('consent.html');
        return;
      }
      durumGoster(hata.message || 'Mağaza bilgileri kontrol edilemedi.');
    } finally { islemSuruyor = false; ciz(); }
  }

  fiyatDugmesi.addEventListener('click', fiyatPanelineGit);
  magazaDugmesi.addEventListener('click', magazaPanelineGit);
  document.getElementById('hesapSecimCikis').addEventListener('click', () => logout());
  return { goster };
})();
