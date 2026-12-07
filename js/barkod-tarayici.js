(function (kok) {
  'use strict';

  function barkodTarayicisiKur({ video, durum, baslatDugmesi, durdurDugmesi, kodBulundu }) {
    let akim = null;
    let kareIsteği = null;
    let calismaKimligi = 0;
    let calisiyor = false;
    let sonDeneme = 0;
    let ardisikHata = 0;

    function destekleniyor() {
      return Boolean(kok.isSecureContext && kok.navigator?.mediaDevices?.getUserMedia
        && typeof kok.BarcodeDetector === 'function');
    }

    function durumuYaz(metin) {
      if (durum) durum.textContent = metin;
    }

    function durdur(metin = 'Tarama durduruldu.') {
      calismaKimligi += 1;
      calisiyor = false;
      if (kareIsteği !== null) kok.cancelAnimationFrame(kareIsteği);
      kareIsteği = null;
      if (akim) {
        akim.getTracks().forEach(iz => iz.stop());
        akim = null;
      }
      if (video) {
        video.pause();
        video.srcObject = null;
        video.hidden = true;
      }
      if (baslatDugmesi) baslatDugmesi.disabled = !destekleniyor();
      if (durdurDugmesi) durdurDugmesi.hidden = true;
      durumuYaz(metin);
    }

    async function baslat() {
      if (calisiyor) return;
      if (!destekleniyor()) {
        durumuYaz('Bu tarayıcıda kamera ile barkod okuma kullanılamıyor. Barkodu elle girebilirsiniz.');
        return;
      }
      calisiyor = true;
      const kimlik = ++calismaKimligi;
      if (baslatDugmesi) baslatDugmesi.disabled = true;
      if (durdurDugmesi) durdurDugmesi.hidden = false;
      durumuYaz('Kamera izni bekleniyor...');
      try {
        let bicimler;
        if (typeof kok.BarcodeDetector.getSupportedFormats === 'function') {
          const desteklenen = await kok.BarcodeDetector.getSupportedFormats();
          bicimler = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf']
            .filter(bicim => desteklenen.includes(bicim));
          if (!bicimler.length) throw new Error('Bu cihaz ürün barkodlarını okuyamıyor.');
        }
        if (kimlik !== calismaKimligi) return;
        const algilayici = bicimler ? new kok.BarcodeDetector({ formats: bicimler }) : new kok.BarcodeDetector();
        const acilanAkim = await kok.navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: 'environment' } },
        });
        if (kimlik !== calismaKimligi) {
          acilanAkim.getTracks().forEach(iz => iz.stop());
          return;
        }
        akim = acilanAkim;
        video.srcObject = akim;
        video.hidden = false;
        video.muted = true;
        video.playsInline = true;
        await video.play();
        if (kimlik !== calismaKimligi) return;
        durumuYaz('Barkodu kameranın önünde sabit tutun. Görüntü cihazınızda işlenir.');

        async function kareyiTara() {
          if (kimlik !== calismaKimligi) return;
          const simdi = Date.now();
          if (video.readyState >= 2 && simdi - sonDeneme >= 250) {
            sonDeneme = simdi;
            try {
              const bulunanlar = await algilayici.detect(video);
              if (kimlik !== calismaKimligi) return;
              const degerler = bulunanlar.map(kayit => String(kayit.rawValue || '').trim());
              const kod = degerler.find(deger => /^\d{8,14}$/.test(deger));
              if (kod) {
                durdur('Barkod okundu. Katalogda aranıyor...');
                try { await kodBulundu(kod); }
                catch (hata) { durumuYaz(hata.message || 'Barkod araması başarısız oldu. Kodu elle arayabilirsiniz.'); }
                return;
              }
              if (degerler.length) {
                durumuYaz('Okunan kod 8–14 haneli ürün barkodu değil. Başka bir barkod okutun veya elle girin.');
              }
              ardisikHata = 0;
            } catch {
              ardisikHata += 1;
              if (ardisikHata >= 3) {
                durdur('Kamera görüntüsü okunamadı. Barkodu elle girebilirsiniz.');
                return;
              }
            }
          }
          if (kimlik === calismaKimligi) kareIsteği = kok.requestAnimationFrame(kareyiTara);
        }
        kareIsteği = kok.requestAnimationFrame(kareyiTara);
      } catch (hata) {
        if (kimlik !== calismaKimligi) return;
        const metin = hata.name === 'NotAllowedError'
          ? 'Kamera izni verilmedi. Barkodu elle girebilirsiniz.'
          : hata.message === 'Bu cihaz ürün barkodlarını okuyamıyor.'
            ? hata.message + ' Barkodu elle girebilirsiniz.'
            : 'Kamera açılamadı. Barkodu elle girebilirsiniz.';
        durdur(metin);
      }
    }

    if (baslatDugmesi) {
      baslatDugmesi.disabled = !destekleniyor();
      baslatDugmesi.addEventListener('click', baslat);
    }
    if (durdurDugmesi) {
      durdurDugmesi.hidden = true;
      durdurDugmesi.addEventListener('click', () => durdur());
    }
    if (!destekleniyor()) {
      durumuYaz('Kamera ile tarama bu tarayıcıda kullanılamıyor. Barkodu elle girebilirsiniz.');
    }
    if (kok.document) {
      kok.document.addEventListener('visibilitychange', () => {
        if (kok.document.hidden && calisiyor) durdur('Sayfa arka plana geçtiği için kamera kapatıldı.');
      });
      kok.addEventListener('pagehide', () => { if (calisiyor) durdur(); });
    }
    return { baslat, durdur, destekleniyor };
  }

  kok.barkodTarayicisiKur = barkodTarayicisiKur;
})(window);
