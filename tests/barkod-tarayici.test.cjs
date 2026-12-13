const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const tarayiciKodu = fs.readFileSync(require.resolve('../js/barkod-tarayici.js'), 'utf8');

function duzenek({ yerelAlgilayici, taramaBaslat, guvenli = true } = {}) {
  const goruntu = {
    hidden: true,
    readyState: 2,
    srcObject: null,
    pause() {},
    async play() {},
  };
  const durum = { textContent: '' };
  const baslat = { disabled: false, addEventListener() {} };
  const durdur = { hidden: true, addEventListener() {} };
  const bulunanKodlar = [];
  let kare;
  let sonucBildir;
  let kontrolDurmaSayisi = 0;
  let izDurmaSayisi = 0;
  const kontroller = { stop() { kontrolDurmaSayisi += 1; } };
  const akim = { getTracks: () => [{ stop() { izDurmaSayisi += 1; } }] };

  class YedekOkuyucu {
    decodeFromConstraints(kisitlar, hedef, geriCagri) {
      assert.equal(hedef, goruntu);
      assert.equal(kisitlar.video.facingMode.ideal, 'environment');
      sonucBildir = kod => geriCagri({ getText: () => kod }, null, kontroller);
      return taramaBaslat ? taramaBaslat(kontroller) : Promise.resolve(kontroller);
    }
  }

  const ortam = {
    isSecureContext: guvenli,
    navigator: { mediaDevices: { getUserMedia: async () => akim } },
    ZXingBrowser: { BrowserMultiFormatOneDReader: YedekOkuyucu },
    BarcodeDetector: yerelAlgilayici,
    document: { hidden: false, addEventListener() {} },
    addEventListener() {},
    requestAnimationFrame(fn) { kare = fn; return 1; },
    cancelAnimationFrame() { kare = null; },
  };
  ortam.window = ortam;
  vm.runInNewContext(tarayiciKodu, ortam);
  const tarayici = ortam.barkodTarayicisiKur({
    video: goruntu,
    durum,
    baslatDugmesi: baslat,
    durdurDugmesi: durdur,
    kodBulundu: kod => { bulunanKodlar.push(kod); },
  });
  return {
    tarayici, goruntu, durum, baslat, durdur, bulunanKodlar,
    sonucBildir: kod => sonucBildir(kod),
    kareTara: () => kare(),
    kontrolDurmaSayisi: () => kontrolDurmaSayisi,
    izDurmaSayisi: () => izDurmaSayisi,
  };
}

test('yerel BarcodeDetector olmayan telefonda yedek okuyucu barkodu aramaya verir', async () => {
  const testOrtami = duzenek();
  await testOrtami.tarayici.baslat();
  assert.equal(testOrtami.goruntu.hidden, false);
  testOrtami.sonucBildir('8690504012345');
  await Promise.resolve();
  assert.deepEqual(testOrtami.bulunanKodlar, ['8690504012345']);
  assert.equal(testOrtami.kontrolDurmaSayisi(), 1);
  assert.equal(testOrtami.goruntu.hidden, true);
  assert.equal(testOrtami.baslat.disabled, false);
});

test('geçersiz kod kamerayı durdurmaz ve arama yapmaz', async () => {
  const testOrtami = duzenek();
  await testOrtami.tarayici.baslat();
  testOrtami.sonucBildir('KASA-123');
  assert.deepEqual(testOrtami.bulunanKodlar, []);
  assert.equal(testOrtami.kontrolDurmaSayisi(), 0);
  assert.match(testOrtami.durum.textContent, /8–14 haneli/);
  testOrtami.tarayici.durdur();
});

test('kamera izni beklerken durdurma, sonradan açılan kamerayı da kapatır', async () => {
  let izinVer;
  let gecAcilanKameraDurdu = 0;
  const testOrtami = duzenek({ taramaBaslat: () => new Promise(resolve => { izinVer = resolve; }) });
  const baslama = testOrtami.tarayici.baslat();
  testOrtami.tarayici.durdur();
  izinVer({ stop() { gecAcilanKameraDurdu += 1; } });
  await baslama;
  assert.equal(gecAcilanKameraDurdu, 1);
  assert.equal(testOrtami.goruntu.hidden, true);
  assert.equal(testOrtami.baslat.disabled, false);
});

test('yerel okuyucu ürünü algılar ve kamera izini kapatır', async () => {
  class YerelAlgilayici {
    static async getSupportedFormats() { return ['ean_13']; }
    async detect() { return [{ rawValue: '8690504012345' }]; }
  }
  const testOrtami = duzenek({ yerelAlgilayici: YerelAlgilayici });
  await testOrtami.tarayici.baslat();
  await testOrtami.kareTara();
  assert.deepEqual(testOrtami.bulunanKodlar, ['8690504012345']);
  assert.equal(testOrtami.izDurmaSayisi(), 1);
  assert.equal(testOrtami.goruntu.hidden, true);
});

test('yerel okuyucunun biçimi yoksa yedek okuyucu devreye girer', async () => {
  class YerelAlgilayici {
    static async getSupportedFormats() { return []; }
  }
  const testOrtami = duzenek({ yerelAlgilayici: YerelAlgilayici });
  await testOrtami.tarayici.baslat();
  testOrtami.sonucBildir('8690504012345');
  await Promise.resolve();
  assert.deepEqual(testOrtami.bulunanKodlar, ['8690504012345']);
});

test('izin reddinde açıklayıcı hata verir ve düğmeyi yeniden açar', async () => {
  const hata = Object.assign(new Error('izin yok'), { name: 'NotAllowedError' });
  const testOrtami = duzenek({ taramaBaslat: () => Promise.reject(hata) });
  await testOrtami.tarayici.baslat();
  assert.match(testOrtami.durum.textContent, /Kamera izni verilmedi/);
  assert.equal(testOrtami.baslat.disabled, false);
  assert.equal(testOrtami.goruntu.hidden, true);
});

test('sabit ZXing dosyası tarayıcıda bir boyutlu barkod okuyucuyu açar', () => {
  const paket = fs.readFileSync(require.resolve('../js/vendor/zxing-browser-0.2.1.min.js'), 'utf8');
  const ortam = {};
  ortam.window = ortam;
  ortam.self = ortam;
  vm.runInNewContext(paket, ortam);
  assert.equal(typeof ortam.ZXingBrowser.BrowserMultiFormatOneDReader, 'function');
  assert.equal(typeof ortam.ZXingBrowser.BrowserMultiFormatOneDReader.prototype.decodeFromConstraints, 'function');
});
