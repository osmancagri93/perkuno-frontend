const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const script = fs.readFileSync(path.join(__dirname, '..', 'js', 'panel-select.js'), 'utf8');

function element() {
  const classes = new Set();
  return {
    hidden: false, disabled: false, href: '', textContent: '', dataset: {},
    handlers: {}, attributes: {},
    classList: {
      add: name => classes.add(name),
      remove: name => classes.delete(name),
      contains: name => classes.has(name),
    },
    addEventListener(name, handler) { this.handlers[name] = handler; },
    setAttribute(name, value) { this.attributes[name] = value; },
    removeAttribute(name) { delete this.attributes[name]; },
  };
}

function paneliAc(user, me, fiyatErisiminiAc = async () => ({ roles: ['price_user'] })) {
  const ids = ['fiyatPanelDugme', 'magazaPanelKart', 'magazaBasvuruDurumu',
    'magazaBasvuruBaglantisi', 'anketGecis', 'panelBilgiDurumu',
    'panelBilgiMetni', 'panelYenileDugme'];
  const elements = Object.fromEntries(ids.map(id => [id, element()]));
  const auth = {
    user,
    isLoggedIn: () => true,
    getUser() { return this.user; },
    getToken: () => 'token',
    getRefreshToken: () => 'refresh',
    set(_token, _refresh, next) { this.user = next; },
  };
  const location = {
    assign(adres) { this.assigned = adres; },
    replace(adres) { this.replaced = adres; },
  };
  vm.runInNewContext(script, {
    Auth: auth, api: { me, fiyatErisiminiAc }, location,
    anketPaneliAdresi: () => 'https://tobusinessservice.com/dashboard.html',
    document: { getElementById: id => elements[id] },
  });
  return { elements, auth, location };
}

test('profil isteği beklerken kayıtlı mağaza rolü ve kullanıcı düğmesi hemen görünür', () => {
  const { elements } = paneliAc({ id: '1', roles: ['price_user', 'store_owner'] },
    () => new Promise(() => {}));
  assert.equal(elements.fiyatPanelDugme.textContent, 'Kullanıcı Paneline Git');
  assert.equal(elements.fiyatPanelDugme.classList.contains('disabled'), false);
  assert.equal(elements.magazaPanelKart.hidden, false);
});

test('profil yanıtı geldiğinde düğme yükleniyor yazısında kalmaz ve mağaza rolü güncellenir', async () => {
  const { elements, auth } = paneliAc({ id: '1', roles: [] },
    async () => ({ id: '1', roles: ['price_user', 'store_owner'] }));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(elements.fiyatPanelDugme.textContent, 'Kullanıcı Paneline Git');
  assert.equal(elements.fiyatPanelDugme.href, 'user/user-dashboard.html');
  assert.equal(elements.magazaPanelKart.hidden, false);
  assert.deepEqual(auth.getUser().roles, ['price_user', 'store_owner']);
});

test('profil isteği başarısız olduğunda kullanıcı düğmesi kilitli kalmaz', async () => {
  const { elements } = paneliAc({ id: '1', roles: ['price_user'] },
    async () => { throw new Error('Geçici bağlantı sorunu'); });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(elements.fiyatPanelDugme.textContent, 'Kullanıcı Paneline Git');
  assert.equal(elements.fiyatPanelDugme.classList.contains('disabled'), false);
  assert.equal(elements.panelBilgiDurumu.hidden, false);
  assert.equal(elements.panelBilgiMetni.textContent, 'Geçici bağlantı sorunu');
});

test('ilk Google girişinde fiyat erişimi düğmesi rolü açıp kullanıcı paneline gider', async () => {
  const { elements, auth, location } = paneliAc({ id: '1', roles: [] },
    () => new Promise(() => {}));
  assert.equal(elements.fiyatPanelDugme.textContent, 'Fiyat erişimini aç');
  await elements.fiyatPanelDugme.handlers.click({ preventDefault() {} });
  assert.deepEqual(auth.getUser().roles, ['price_user']);
  assert.equal(location.assigned, 'user/user-dashboard.html');
});

test('giriş dönüşü hem yeni kök alan adında hem eski /fiyat yolunda korunur', () => {
  const apiScript = fs.readFileSync(path.join(__dirname, '..', 'js', 'api.js'), 'utf8');
  for (const yol of ['/login.html', '/fiyat/login.html']) {
    const origin = 'https://perkuno.com';
    const location = { protocol: 'https:', port: '', origin,
      pathname: yol, href: `${origin}${yol}` };
    const hedef = yol.startsWith('/fiyat/') ? '/fiyat/user/urunler.html' : '/user/urunler.html';
    const sonuc = vm.runInNewContext(`${apiScript}\nguvenliDonusAdresi(${JSON.stringify(hedef)})`,
      { window: {}, location, URL, URLSearchParams });
    assert.equal(sonuc, `${origin}${hedef}`);
  }
});
