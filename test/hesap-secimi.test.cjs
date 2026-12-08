const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');

const root = path.join(__dirname, '..');
const chooserScript = fs.readFileSync(path.join(root, 'js/hesap-secimi.js'), 'utf8');
const loginHtml = fs.readFileSync(path.join(root, 'login.html'), 'utf8');
const loginScript = loginHtml.match(/<script>\s*([\s\S]*?)<\/script>\s*<\/body>/)?.[1];

function element() {
  return {
    hidden: false, disabled: false, href: '', textContent: '', handlers: {},
    addEventListener(type, fn) { this.handlers[type] = fn; },
    prepend() {},
  };
}

function ortam({ user = null, me = async () => ({ id: '1', roles: ['price_user'] }),
  fiyatErisiminiAc = async () => ({ roles: ['price_user'] }),
  login = async () => ({ accessToken: 'token', refreshToken: 'refresh',
    user: { id: '1', roles: ['price_user'] } }),
  oauthSession = null, search = '', next = null, gis = false } = {}) {
  const ids = ['girisAlani', 'hesapSecimAlani', 'fiyatPanelDugme', 'magazaPanelDugme',
    'magazaSecimAciklamasi', 'hesapSecimDurumu', 'anketGecis', 'hesapSecimCikis',
    'loginForm', 'loginEmail', 'loginPassword', 'loginBtn', 'googleLoginBtn', 'googleLegalNotice',
    'googleGISAlani', 'googleEskiDugmeAlani'];
  const elements = Object.fromEntries(ids.map(id => [id, element()]));
  elements.hesapSecimAlani.hidden = true;
  elements.loginEmail.value = 'ornek@mail.com';
  elements.loginPassword.value = 'secret';
  const auth = {
    user, token: user ? 'token' : null,
    isLoggedIn() { return !!this.token; },
    getToken() { return this.token; },
    getRefreshToken() { return 'refresh'; },
    getUser() { return this.user; },
    set(token, _refresh, nextUser) { this.token = token; this.user = nextUser; },
    clear() { this.token = null; this.user = null; },
  };
  const location = {
    protocol: 'https:', port: '', origin: 'https://www.perkuno.com',
    hostname: gis ? 'www.perkuno.com' : 'localhost',
    pathname: '/login.html', href: `https://www.perkuno.com/login.html${search}`,
    search, hash: '',
    assign(address) { this.assigned = address; },
    replace(address) { this.replaced = address; },
  };
  const session = new Map();
  if (next) session.set('2bs_oauth_next', next);
  const history = { replaceState(_state, _title, address) { this.address = String(address); } };
  const google = { accounts: { id: {
    initialize(options) { this.options = options; },
    renderButton(_container, options) { this.buttonOptions = options; },
  } } };
  let idTokenRequest;
  const context = vm.createContext({
    Auth: auth, location, history, URL, URLSearchParams,
    crypto: webcrypto, btoa, TextEncoder,
    document: { getElementById: id => elements[id], createElement: element },
    api: { me, fiyatErisiminiAc, login, consentConfig: async () => ({ enabled: false }) },
    window: { supabase: { createClient: () => ({ auth: {
      getSession: async () => ({ data: { session: oauthSession } }),
      exchangeCodeForSession: async () => ({ data: { session: oauthSession } }),
      signInWithIdToken: async request => {
        idTokenRequest = request;
        return { data: { session: oauthSession }, error: null };
      },
    } }) }, google: gis ? google : undefined },
    sessionStorage: {
      getItem: key => session.get(key) || null,
      setItem: (key, value) => session.set(key, value),
      removeItem: key => session.delete(key),
    },
    guvenliDonusAdresi: address => address ? new URL(address, location.href).href : null,
    anketPaneliAdresi: () => 'https://tobusinessservice.com/dashboard.html',
    logout: () => auth.clear(),
    showFormError: (_form, error) => { elements.loginForm.error = error; },
    clearFormError: () => {},
    setButtonLoading: (button, loading) => { button.disabled = loading; },
  });
  vm.runInContext(chooserScript, context);
  return { context, elements, auth, location, history, session, google,
    get idTokenRequest() { return idTokenRequest; } };
}

const flush = () => new Promise(resolve => setImmediate(resolve));

test('parola girişinden sonra seçim aynı sayfada açılır ve kullanıcı paneline gider', async () => {
  const state = ortam();
  assert.ok(loginScript);
  vm.runInContext(loginScript, state.context);
  await state.elements.loginForm.handlers.submit({ preventDefault() {} });
  assert.equal(state.elements.girisAlani.hidden, true);
  assert.equal(state.elements.hesapSecimAlani.hidden, false);
  assert.equal(state.location.assigned, undefined);
  assert.equal(state.location.replaced, undefined);
  await state.elements.fiyatPanelDugme.handlers.click();
  assert.equal(state.location.assigned, 'user/user-dashboard.html');
});

test('ilk Google girişinde profil yüklenir, seçim açılır ve callback temizlenir', async () => {
  const state = ortam({ search: '?code=ornek', oauthSession: {
    access_token: 'google-token', refresh_token: 'google-refresh',
    user: { id: '1', email: 'ornek@mail.com' },
  }, me: async () => ({ id: '1', email: 'ornek@mail.com', roles: [] }) });
  vm.runInContext(loginScript, state.context);
  await flush();
  assert.equal(state.elements.hesapSecimAlani.hidden, false);
  assert.equal(state.location.replaced, undefined);
  assert.equal(state.history.address, 'https://www.perkuno.com/login.html');
  await state.elements.fiyatPanelDugme.handlers.click();
  assert.deepEqual(state.auth.getUser().roles, ['price_user']);
  assert.equal(state.location.assigned, 'user/user-dashboard.html');
});

test('Perkuno Google düğmesi ayrı Client ID ile kimliği sayfada tamamlar', async () => {
  const state = ortam({ gis: true, oauthSession: {
    access_token: 'google-token', refresh_token: 'google-refresh',
    user: { id: '1', email: 'ornek@mail.com' },
  }, me: async () => ({ id: '1', email: 'ornek@mail.com', roles: ['price_user'] }) });
  vm.runInContext(loginScript, state.context);
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.equal(state.elements.googleEskiDugmeAlani.hidden, true);
  assert.equal(state.elements.googleGISAlani.hidden, false);
  assert.equal(state.google.accounts.id.options.client_id,
    '91115097437-s1or217rl4161u5p61v5f46dgqd58bj1.apps.googleusercontent.com');
  assert.equal(state.google.accounts.id.buttonOptions.locale, 'tr');
  await state.google.accounts.id.options.callback({ credential: 'id-token' });
  assert.equal(state.idTokenRequest.provider, 'google');
  assert.equal(state.idTokenRequest.token, 'id-token');
  assert.ok(state.idTokenRequest.nonce);
  assert.equal(state.elements.hesapSecimAlani.hidden, false);
  assert.equal(state.location.replaced, undefined);
});

test('geçerli oturum giriş sayfasını yeniden yönlendirmeden seçimi açar', async () => {
  const state = ortam({ user: { id: '1', roles: ['price_user'] } });
  vm.runInContext(loginScript, state.context);
  await flush();
  assert.equal(state.elements.hesapSecimAlani.hidden, false);
  assert.equal(state.location.replaced, undefined);
});

test('mağaza yetkisi iki seçeneği de açık tutar; başvuru beklemesi gösterilir', async () => {
  const state = ortam({ user: { id: '1', roles: ['price_user', 'store_owner'] } });
  vm.runInContext('HesapSecimi.goster(Auth.getUser())', state.context);
  assert.equal(state.elements.magazaPanelDugme.disabled, false);
  await state.elements.magazaPanelDugme.handlers.click();
  assert.equal(state.location.assigned, 'store/magaza-paneli.html');

  const pending = ortam({ user: { id: '1', roles: ['price_user'],
    magaza_basvurusu: { status: 'pending', store_name: 'Örnek' } } });
  vm.runInContext('HesapSecimi.goster(Auth.getUser())', pending.context);
  assert.equal(pending.elements.fiyatPanelDugme.disabled, false);
  assert.equal(pending.elements.magazaPanelDugme.disabled, true);
  assert.match(pending.elements.magazaSecimAciklamasi.textContent, /inceleniyor/);
});

test('parola girişinde mağaza başvurusu ilk tıklamada sunucudan doğrulanır', async () => {
  const state = ortam({ user: { id: '1', roles: ['price_user'] },
    me: async () => ({ id: '1', roles: ['price_user'],
      magaza_basvurusu: { status: 'pending', store_name: 'Örnek' } }) });
  vm.runInContext('HesapSecimi.goster(Auth.getUser())', state.context);
  await state.elements.magazaPanelDugme.handlers.click();
  assert.equal(state.location.assigned, undefined);
  assert.equal(state.elements.magazaPanelDugme.disabled, true);
  assert.match(state.elements.hesapSecimDurumu.textContent, /inceleniyor/);
});

test('oturum seçim sırasında biterse giriş formuna döner', async () => {
  let state;
  state = ortam({ user: { id: '1', roles: ['price_user'] },
    me: async () => {
      state.auth.clear();
      throw Object.assign(new Error('Oturum süresi doldu.'), { status: 401 });
    } });
  vm.runInContext('HesapSecimi.goster(Auth.getUser())', state.context);
  await state.elements.magazaPanelDugme.handlers.click();
  assert.equal(state.elements.girisAlani.hidden, false);
  assert.equal(state.elements.hesapSecimAlani.hidden, true);
  assert.match(state.elements.loginForm.error, /Yeniden giriş/);
});

test('eski panel seçimi adresi yalnız girişe yönlenir', () => {
  const oldPage = fs.readFileSync(path.join(root, 'panel-select.html'), 'utf8');
  assert.match(oldPage, /login\.html\?choose=1/);
  assert.doesNotMatch(oldPage, /fiyatPanelDugme|magazaPanelDugme/);
});

test('güvenli dönüş yalnız Perkuno panel yollarını kabul eder', () => {
  const source = fs.readFileSync(path.join(root, 'js/api.js'), 'utf8');
  const location = { origin: 'https://www.perkuno.com', protocol: 'https:',
    port: '', pathname: '/login.html', href: 'https://www.perkuno.com/login.html' };
  const context = vm.createContext({ window: {}, location, URL, URLSearchParams });
  vm.runInContext(source, context);
  assert.equal(vm.runInContext('guvenliDonusAdresi("user/urunler.html")', context),
    'https://www.perkuno.com/user/urunler.html');
  assert.equal(vm.runInContext('guvenliDonusAdresi("panel-select.html")', context), null);
  assert.equal(vm.runInContext('guvenliDonusAdresi("https://tobusinessservice.com/dashboard.html")', context), null);
});

test('yasal onay gerekiyorsa API girişten belge ekranına yönlendirir', async () => {
  const source = fs.readFileSync(path.join(root, 'js/api.js'), 'utf8');
  const location = { origin: 'https://www.perkuno.com', protocol: 'https:', port: '',
    pathname: '/user/user-dashboard.html', href: 'https://www.perkuno.com/user/user-dashboard.html',
    replace(address) { this.replaced = address; } };
  const localStorage = { getItem: () => null };
  const fetch = async () => ({ status: 428, ok: false,
    headers: { get: () => 'application/json' },
    json: async () => ({ code: 'CONSENT_REQUIRED', error: 'Onay gerekli.' }) });
  const context = vm.createContext({ window: {}, location, localStorage, fetch,
    URL, URLSearchParams, FormData });
  vm.runInContext(source, context);
  await assert.rejects(vm.runInContext('apiFetch("/auth/me")', context), /Onay gerekli/);
  assert.equal(location.replaced, '../consent.html');
});
