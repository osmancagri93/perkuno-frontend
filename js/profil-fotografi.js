// Ortak hesaptaki profil fotoğrafını gösterir; görsel yüklenemezse baş harflere döner.
function profilFotografiniGoster(eleman, profil = {}, yedekAd = '') {
  if (!eleman) return;
  const ad = String(profil.ad || yedekAd || '').trim();
  const soyad = String(profil.soyad || '').trim();
  const basHarfler = ((ad[0] || '?') + (soyad[0] || '')).toLocaleUpperCase('tr-TR');
  eleman.textContent = basHarfler;

  const adres = profil.profile_photo_url || profil.avatar_url || profil.profil_foto_url || '';
  if (!adres) return;
  let goruntuAdresi;
  try {
    goruntuAdresi = new URL(adres, location.origin);
    if (goruntuAdresi.protocol !== 'https:' && goruntuAdresi.origin !== location.origin) return;
  } catch { return; }

  const fotograf = document.createElement('img');
  fotograf.alt = 'Profil fotoğrafı';
  fotograf.loading = 'lazy';
  fotograf.style.cssText = 'width:100%;height:100%;object-fit:cover;display:block;border-radius:inherit';
  fotograf.onerror = () => {
    if (eleman.contains(fotograf)) eleman.textContent = basHarfler;
  };
  fotograf.src = goruntuAdresi.href;
  eleman.replaceChildren(fotograf);
}
