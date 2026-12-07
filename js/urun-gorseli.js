function urunGorseliOlustur(urun, sinif, ayrintili = false) {
  const kutu = document.createElement('div');
  kutu.className = sinif;

  const yedek = document.createElement('i');
  yedek.className = 'bi bi-box-seam';
  yedek.setAttribute('aria-hidden', 'true');

  let adres;
  try {
    if (typeof urun.image_url !== 'string' || !urun.image_url.trim()) throw new Error('Görsel yok');
    adres = new URL(urun.image_url, location.href);
    if (adres.protocol !== 'https:' && adres.origin !== location.origin) adres = null;
  } catch { adres = null; }

  if (!adres) {
    kutu.append(yedek);
    return kutu;
  }

  const resim = document.createElement('img');
  resim.src = adres.href;
  resim.alt = ayrintili ? `${urun.name} ürün görseli` : '';
  resim.loading = 'lazy';
  resim.decoding = 'async';
  resim.addEventListener('error', () => kutu.replaceChildren(yedek), { once: true });
  kutu.append(resim);
  return kutu;
}
