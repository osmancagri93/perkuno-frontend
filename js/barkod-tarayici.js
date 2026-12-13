(function (kok) {
  'use strict';

  function barkodTarayicisiKur({ video, durum, baslatDugmesi, durdurDugmesi, kodBulundu }) {
    let akim = null;
    let zxingDenetimleri = null;
    let kareIsteği = null;
    let calismaKimligi = 0;
    let calisiyor = false;
    let sonDeneme = 0;
    let ardisikHata = 0;
    let yerelOkuyucuDevreDisi = false;

    function destekleniyor() {
      return Boolean(kok.isSecureContext && kok.navigator?.mediaDevices?.getUserMedia
        && (typeof kok.BarcodeDetector === 'function'
          || typeof kok.ZXingBrowser?.BrowserMultiFormatOneDReader === 'function'));
    }

    function durumuYaz(metin) {
      if (durum) durum.textContent = metin;
    }

    function durdur(metin = 'Tarama durduruldu.') {
      calismaKimligi += 1;
      calisiyor = false;
      if (kareIsteği !== null) kok.cancelAnimationFrame(kareIsteği);
      kareIsteği = null;
      if (zxingDenetimleri) {
        zxingDenetimleri.stop();
        zxingDenetimleri = null;
      }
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

    async function yedekTaramayiBaslat(kimlik) {
      const okuyucu = new kok.ZXingBrowser.BrowserMultiFormatOneDReader();
      video.hidden = false;
      video.muted = true;
      video.playsInline = true;
      const denetimler = await okuyucu.decodeFromConstraints(
        { audio: false, video: { facingMode: { ideal: 'environment' } } },
        video,
        (sonuc, _hata, geciciDenetimler) => {
          if (kimlik !== calismaKimligi || !sonuc) return;
          const kod = String(sonuc.getText() || '').trim();
          if (/^\d{8,14}$/.test(kod)) {
            // İlk kare, başlatma tamamlanmadan gelebilir.
            zxingDenetimleri = geciciDenetimler;
            durdur('Barkod okundu. Katalogda aranıyor...');
            Promise.resolve().then(() => kodBulundu(kod)).catch(hata => {
              durumuYaz(hata.message || 'Barkod araması başarısız oldu. Kodu elle arayabilirsiniz.');
            });
          } else {
            durumuYaz('Okunan kod 8–14 haneli ürün barkodu değil. Başka bir barkod okutun veya elle girin.');
          }
        }
      );
      if (kimlik !== calismaKimligi) {
        denetimler.stop();
        return;
      }
      zxingDenetimleri = denetimler;
      durumuYaz('Barkodu kameranın önünde sabit tutun. Görüntü cihazınızda işlenir.');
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
        if (yerelOkuyucuDevreDisi || typeof kok.BarcodeDetector !== 'function') {
          await yedekTaramayiBaslat(kimlik);
          return;
        }
        let bicimler;
        if (typeof kok.BarcodeDetector.getSupportedFormats === 'function') {
          let desteklenen;
          try { desteklenen = await kok.BarcodeDetector.getSupportedFormats(); }
          catch (hata) {
            if (kimlik !== calismaKimligi) return;
            if (typeof kok.ZXingBrowser?.BrowserMultiFormatOneDReader !== 'function') throw hata;
            yerelOkuyucuDevreDisi = true;
            await yedekTaramayiBaslat(kimlik);
            return;
          }
          if (kimlik !== calismaKimligi) return;
          bicimler = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf']
            .filter(bicim => desteklenen.includes(bicim));
          if (!bicimler.length) {
            if (typeof kok.ZXingBrowser?.BrowserMultiFormatOneDReader === 'function') {
              yerelOkuyucuDevreDisi = true;
              await yedekTaramayiBaslat(kimlik);
              return;
            }
            throw new Error('Bu cihaz ürün barkodlarını okuyamıyor.');
          }
        }
        if (kimlik !== calismaKimligi) return;
        let algilayici;
        try {
          algilayici = bicimler ? new kok.BarcodeDetector({ formats: bicimler }) : new kok.BarcodeDetector();
        } catch (hata) {
          if (typeof kok.ZXingBrowser?.BrowserMultiFormatOneDReader !== 'function') throw hata;
          yerelOkuyucuDevreDisi = true;
          await yedekTaramayiBaslat(kimlik);
          return;
        }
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
                if (typeof kok.ZXingBrowser?.BrowserMultiFormatOneDReader === 'function') {
                  yerelOkuyucuDevreDisi = true;
                  durdur('Yerel barkod okuyucu çalışmadı. Yedek okuyucu açılıyor...');
                  void baslat();
                } else {
                  durdur('Kamera görüntüsü okunamadı. Barkodu elle girebilirsiniz.');
                }
                return;
              }
            }
          }
          if (kimlik === calismaKimligi) kareIsteği = kok.requestAnimationFrame(kareyiTara);
        }
        kareIsteği = kok.requestAnimationFrame(kareyiTara);
      } catch (hata) {
        if (kimlik !== calismaKimligi) return;
        const metin = hata.name === 'NotAllowedError' || hata.name === 'PermissionDeniedError'
          ? 'Kamera izni verilmedi. Tarayıcı ayarlarından izin verebilir veya barkodu elle girebilirsiniz.'
          : hata.name === 'NotFoundError' || hata.name === 'DevicesNotFoundError'
            ? 'Bu cihazda kamera bulunamadı. Barkodu elle girebilirsiniz.'
            : hata.name === 'NotReadableError' || hata.name === 'TrackStartError'
              ? 'Kamera başka bir uygulamada kullanılıyor. Diğer uygulamayı kapatıp yeniden deneyin.'
              : hata.message === 'Bu cihaz ürün barkodlarını okuyamıyor.'
                ? hata.message + ' Barkodu elle girebilirsiniz.'
                : 'Kamera açılamadı. Barkodu elle girebilir veya yeniden deneyebilirsiniz.';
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
      durumuYaz(kok.isSecureContext
        ? 'Kamera ile tarama bu tarayıcıda kullanılamıyor. Barkodu elle girebilirsiniz.'
        : 'Kamerayla taramak için sayfayı güvenli HTTPS bağlantısıyla açın. Barkodu elle girebilirsiniz.');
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
