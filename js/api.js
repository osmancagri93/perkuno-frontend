/**
 * Perkuno - API İstemcisi
 * Yerel: :3003/api. Ortak domainde ters vekil: /fiyat-api.
 */

const API_BASE = window.FIYAT_API_BASE || (
  location.protocol.startsWith('http') && location.port === '3003'
    ? `${location.origin}/api`
    : `${location.origin}/fiyat-api`
);

// ── Token yönetimi ────────────────────────────────────────────
const Auth = {
  getToken()        { return localStorage.getItem('2bs_token'); },
  getRefreshToken() { return localStorage.getItem('2bs_refresh'); },
  getUser()         {
    try { return JSON.parse(localStorage.getItem('2bs_user') || 'null'); }
    catch { return null; }
  },
  set(token, refresh, user) {
    const oncekiKullanici = this.getUser();
    if (oncekiKullanici?.id && user?.id && oncekiKullanici.id !== user.id) {
      localStorage.removeItem('2bs_profile');
      localStorage.removeItem('2bs_profile_ts');
    }
    localStorage.setItem('2bs_token',   token);
    localStorage.setItem('2bs_refresh', refresh);
    localStorage.setItem('2bs_user',    JSON.stringify(user));
  },
  clear() {
    localStorage.removeItem('2bs_token');
    localStorage.removeItem('2bs_refresh');
    localStorage.removeItem('2bs_user');
    localStorage.removeItem('2bs_profile');
    localStorage.removeItem('2bs_profile_ts');
    Object.keys(localStorage).forEach(anahtar => {
      if (anahtar.startsWith('sb-') || anahtar.includes('supabase')) {
        localStorage.removeItem(anahtar);
      }
    });
    sessionStorage.removeItem('2bs_oauth_next');
  },
  isLoggedIn() { return !!this.getToken(); },
};

// ── Temel fetch sarmalayıcı ───────────────────────────────────
async function apiFetch(path, options = {}) {
  const kimlikGerekli = options.authenticated !== false;
  const dosyaGonderimi = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const headers = { ...(dosyaGonderimi ? {} : { 'Content-Type': 'application/json' }), ...(options.headers || {}) };

  const token = Auth.getToken();
  if (kimlikGerekli && token) headers['Authorization'] = `Bearer ${token}`;

  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  } catch {
    throw new Error('Fiyat sunucusuna ulaşılamadı. Bağlantınızı kontrol edin.');
  }

  // Token süresi dolmuşsa yenile
  if (res.status === 401 && kimlikGerekli && Auth.getRefreshToken()) {
    const refreshed = Auth.getToken() !== token || await tryRefreshToken(token);
    if (refreshed) {
      headers['Authorization'] = `Bearer ${Auth.getToken()}`;
      try {
        res = await fetch(`${API_BASE}${path}`, { ...options, headers });
      } catch {
        throw new Error('Fiyat sunucusuna ulaşılamadı. Bağlantınızı kontrol edin.');
      }
    } else {
      Auth.clear();
      redirectToLogin();
      throw Object.assign(new Error('Oturum süresi doldu. Yeniden giriş yapın.'), { status: 401 });
    }
  }

  if (res.status === 401 && kimlikGerekli) {
    Auth.clear();
    redirectToLogin();
    throw Object.assign(new Error('Oturum süresi doldu. Yeniden giriş yapın.'), { status: 401 });
  }
  const contentType = res.headers.get('content-type') || '';
  if (res.status === 204) return {};
  if (!contentType.includes('application/json')) {
    throw Object.assign(new Error('Sunucudan beklenmeyen yanıt alındı. Lütfen daha sonra yeniden deneyin.'),
      { status: res.status });
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 428 && data.code === 'CONSENT_REQUIRED' &&
      !/(^|\/)consent\.html$/.test(location.pathname)) {
    const hedef = location.pathname.includes('/user/') || location.pathname.includes('/store/')
      ? '../consent.html' : 'consent.html';
    location.replace(hedef);
  }
  if (!res.ok) throw Object.assign(new Error(data.error || data.message || 'Bir hata oluştu.'), { status: res.status, data });
  return data;
}

let yenilemeIstegi = null;
async function tryRefreshToken(eskiToken = Auth.getToken()) {
  if (yenilemeIstegi) return yenilemeIstegi;
  yenilemeIstegi = (async () => {
    const yenile = async () => {
      // Aynı kökendeki anket ve fiyat sekmeleri tek refresh token paylaşır.
      if (Auth.getToken() !== eskiToken) return true;
      const refresh = Auth.getRefreshToken();
      if (!refresh) return false;
      const res = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: refresh }),
      });
      if (!res.ok) return false;
      const { accessToken, refreshToken } = await res.json();
      if (!accessToken || !refreshToken) return false;
      if (Auth.getToken() !== eskiToken) return true;
      Auth.set(accessToken, refreshToken, Auth.getUser());
      return true;
    };
    try {
      if (typeof navigator !== 'undefined' && navigator.locks?.request) {
        return await navigator.locks.request('2bs-auth-refresh', yenile);
      }
      return await yenile();
    } catch {
      return false;
    }
  })();
  try { return await yenilemeIstegi; }
  finally { yenilemeIstegi = null; }
}

function redirectToLogin() {
  if (/(^|\/)login\.html$/.test(location.pathname)) return;
  const here = encodeURIComponent(location.href);
  const yol = location.pathname.includes('/user/') || location.pathname.includes('/store/')
    ? '../login.html' : 'login.html';
  location.href = `${yol}?next=${here}`;
}

function guvenliDonusAdresi(adres) {
  if (!adres) return null;
  try {
    const hedef = new URL(adres, location.href);
    if (hedef.origin !== location.origin) return null;
    const kok = location.pathname.startsWith('/fiyat/') ? '/fiyat' : '';
    if (!new RegExp(`^${kok}/(?:user/|store/)`).test(hedef.pathname)) return null;
    return hedef.href;
  } catch { return null; }
}

// ── Sayfa koruyucu: giriş gerektiren sayfalara ────────────────
function requireAuth() {
  if (!Auth.isLoggedIn()) { redirectToLogin(); return; }
  const roller = Auth.getUser()?.roles || [];
  const gerekliRol = location.pathname.includes('/user/') ? 'price_user'
    : location.pathname.includes('/store/') ? 'store_owner' : null;
  if (gerekliRol && !roller.includes(gerekliRol) && !roller.includes('admin')) {
    // Google dönüşünde ve diğer panelden geçişte saklı roller boş/eski olabilir.
    // Yetkiyi yalnız sunucunun güncel profiliyle doğruladıktan sonra yönlendir.
    api.me().then(profil => {
      const guncelRoller = Array.isArray(profil.roles) ? profil.roles : [];
      Auth.set(Auth.getToken(), Auth.getRefreshToken(), { ...Auth.getUser(),
        ad: profil.ad, soyad: profil.soyad,
        email: profil.email || Auth.getUser()?.email, roles: guncelRoller });
      if (!guncelRoller.includes(gerekliRol) && !guncelRoller.includes('admin')) {
        location.replace('../login.html?choose=1');
      } else panelGecisleriniEkle(guncelRoller);
    }).catch(hata => {
      if (hata.status === 428 && hata.data?.code === 'CONSENT_REQUIRED') {
        location.replace('../consent.html');
      }
    });
    return;
  }
  panelGecisleriniEkle(roller);
}

function anketPaneliAdresi() {
  if (window.ANKET_PANEL_URL) return window.ANKET_PANEL_URL;
  return 'https://tobusinessservice.com/dashboard.html';
}

function panelGecisleriniEkle(roller) {
  const kenarCubuk = document.querySelector('.sidebar');
  if (!kenarCubuk || document.getElementById('panelGecisleri')) return;
  const bolum = document.createElement('div');
  bolum.id = 'panelGecisleri';
  bolum.className = 'nav nav-pills flex-column';
  const baslik = document.createElement('div');
  baslik.className = 'sidebar-section-title';
  baslik.textContent = 'Paneller';
  kenarCubuk.appendChild(baslik);
  const baglantilar = [{ adres: '../login.html?choose=1', metin: 'Hesap türü seçimi' }];
  if (roller.includes('survey_user')) baglantilar.push({ adres: anketPaneliAdresi(), metin: 'Anket Paneli' });
  for (const baglanti of baglantilar) {
    const dugme = document.createElement('a');
    dugme.className = 'nav-link';
    dugme.href = baglanti.adres;
    dugme.textContent = baglanti.metin;
    bolum.appendChild(dugme);
  }
  kenarCubuk.appendChild(bolum);
  if (location.pathname.includes('/store/') && !kenarCubuk.querySelector('a[href="urun-yonetimi.html"]')) {
    const yonetim = document.createElement('div');
    yonetim.className = 'nav nav-pills flex-column';
    for (const [adres, metin] of [['urun-yonetimi.html', 'Ürün Yönetimi'], ['subeler.html', 'Şubeler']]) {
      const baglanti = document.createElement('a');
      baglanti.className = 'nav-link' + (location.pathname.endsWith('/' + adres) ? ' active' : '');
      baglanti.href = adres;
      baglanti.textContent = metin;
      yonetim.appendChild(baglanti);
    }
    kenarCubuk.appendChild(yonetim);
  }
  if (location.pathname.includes('/user/') && !kenarCubuk.querySelector('a[href="urunler.html"]')) {
    const katalogBaglantisi = document.createElement('a');
    katalogBaglantisi.href = 'urunler.html';
    katalogBaglantisi.className = 'nav-link' + (location.pathname.endsWith('/urunler.html') ? ' active' : '');
    katalogBaglantisi.textContent = 'Ürün kataloğu';
    kenarCubuk.appendChild(katalogBaglantisi);
  }
  if (location.pathname.includes('/user/') && !kenarCubuk.querySelector('a[href="bildirimler.html"]')) {
    const bildirimBaglantisi = document.createElement('a');
    bildirimBaglantisi.href = 'bildirimler.html';
    bildirimBaglantisi.className = 'nav-link' + (location.pathname.endsWith('/bildirimler.html') ? ' active' : '');
    bildirimBaglantisi.textContent = 'Bildirimler';
    kenarCubuk.appendChild(bildirimBaglantisi);
  }
  const mobilBaslik = document.querySelector('.mobile-topbar');
  if (mobilBaslik && !document.getElementById('mobilPanelGecisi')) {
    const mobilBaglanti = document.createElement('a');
    mobilBaglanti.id = 'mobilPanelGecisi';
    mobilBaglanti.className = 'btn btn-light-custom btn-sm';
    mobilBaglanti.href = '../login.html?choose=1';
    mobilBaglanti.textContent = 'Hesap seç';
    mobilBaslik.appendChild(mobilBaglanti);
  }
}

// ── Sayfa koruyucu: giriş yapılmışsa yönlendir ────────────────
function requireGuest(redirectTo = 'dashboard.html') {
  if (Auth.isLoggedIn()) location.href = redirectTo;
}

// ── Kullanıcı adını sidebar/topbar'a yaz ─────────────────────
function fillUserInfo() {
  const user = Auth.getUser();
  if (!user) return;
  document.querySelectorAll('[data-user-name]').forEach(el => {
    el.textContent = `${user.ad || ''} ${user.soyad || ''}`.trim() || user.email;
  });
  document.querySelectorAll('[data-user-email]').forEach(el => {
    el.textContent = user.email || '';
  });
  document.querySelectorAll('[data-user-initials]').forEach(el => {
    const name = (user.ad || user.email || 'U');
    el.textContent = name.charAt(0).toUpperCase();
  });
}

// ── Çıkış ────────────────────────────────────────────────────
async function logout() {
  try { await apiFetch('/auth/logout', { method: 'POST' }); } catch {}
  Auth.clear();
  location.href = location.pathname.includes('/user/') || location.pathname.includes('/store/')
    ? '../login.html' : 'login.html';
}

// ── Kısa API metodları ────────────────────────────────────────
const api = {
  // Auth
  login:    (email, password) => apiFetch('/auth/login',    { method: 'POST', authenticated: false, body: JSON.stringify({ email, password }) }),
  register: (payload)         => apiFetch('/auth/register', { method: 'POST', authenticated: false, body: JSON.stringify(payload) }),
  consentConfig: ()           => apiFetch('/auth/consent-config', { authenticated: false }),
  consentStatus: ()           => apiFetch('/auth/consent-status'),
  acceptConsent: (consent)    => apiFetch('/auth/consent', { method: 'POST', body: JSON.stringify({ consent }) }),
  me:       ()                => apiFetch('/auth/me'),
  updateMe: (payload)         => apiFetch('/auth/me',       { method: 'PATCH', body: JSON.stringify(payload) }),
  fiyatErisiminiAc: ()        => apiFetch('/auth/fiyat-erisimini-ac', { method: 'POST' }),
  magazaBasvurusu: (bilgiler) => apiFetch('/auth/magaza-basvurusu', { method: 'POST', body: JSON.stringify(bilgiler) }),

  // Katalog
  urunler: (q = '')           => apiFetch('/katalog/urunler?' + new URLSearchParams({ q })),
  katalogUrunleri: (parametreler = {}) => apiFetch('/katalog/urunler?' + new URLSearchParams(parametreler)),
  urunKategorileri: ()        => apiFetch('/katalog/kategoriler'),
  urunBasvurusuOlustur: (bilgiler) => apiFetch('/urun-basvurulari', { method: 'POST', body: JSON.stringify(bilgiler) }),
  urunBasvurularim: (sayfa = 1) => apiFetch('/urun-basvurulari?' + new URLSearchParams({ sayfa })),
  urunBasvuruFotografiYukle: (id, dosya) => {
    const form = new FormData();
    form.append('foto', dosya);
    return apiFetch('/urun-basvurulari/' + encodeURIComponent(id) + '/fotograf', { method: 'POST', body: form });
  },
  urunBasvuruFotografi: (id) => apiFetch('/urun-basvurulari/' + encodeURIComponent(id) + '/fotograf'),
  urunDetayi: (id, bolgeId)  => apiFetch(`/katalog/urunler/${encodeURIComponent(id)}${bolgeId ? '?' + new URLSearchParams({ region_id: bolgeId }) : ''}`),
  urunFiyatGecmisi: (id, bolgeId) => apiFetch(`/katalog/urunler/${encodeURIComponent(id)}/gecmis?${new URLSearchParams({ region_id: bolgeId })}`),
  urunMagazaFiyatlari: (id, bolgeId) => apiFetch(`/katalog/urunler/${encodeURIComponent(id)}/magazalar?${new URLSearchParams({ region_id: bolgeId })}`),
  bolgeler: ()                => apiFetch('/katalog/bolgeler'),
  magazalar: ()               => apiFetch('/katalog/magazalar'),

  // Anketler
  surveys:       (params = {}) => apiFetch('/surveys?' + new URLSearchParams(params)),
  surveyDetail:  (id)          => apiFetch(`/surveys/${id}`),
  surveyStart:   (id)          => apiFetch(`/surveys/${id}/start`,  { method: 'POST' }),
  surveySubmit:  (id, payload) => apiFetch(`/surveys/${id}/submit`, { method: 'POST', body: JSON.stringify(payload) }),

  // Fiyat girişleri
  prices:        (params = {}) => apiFetch('/prices?' + new URLSearchParams(params)),
  priceCreate:   (payload)     => apiFetch('/prices',       { method: 'POST', body: JSON.stringify(payload) }),
  priceDetail:   (id)          => apiFetch(`/prices/${id}`),
  priceToday:    ()            => apiFetch('/prices/summary/today'),
  fiyatKanitiYukle: (id, tur, dosya) => {
    const veri = new FormData();
    veri.append('foto', dosya);
    return apiFetch(`/prices/${encodeURIComponent(id)}/kanit/${encodeURIComponent(tur)}`,
      { method: 'POST', body: veri });
  },
  fiyatKanitlari: (id) => apiFetch(`/prices/${encodeURIComponent(id)}/kanitlar`),

  // Ödüller
  rewards:        (params = {}) => apiFetch('/rewards?' + new URLSearchParams({
    page: params.page ?? 1, limit: params.limit ?? 20,
  })),
  rewardsSummary: ()           => apiFetch('/rewards/summary'),

  // Görevler
  tasks:         ()            => apiFetch('/tasks'),
  taskClaim:     (id)          => apiFetch(`/tasks/${id}/claim`, { method: 'POST' }),
  taskEvents:    ()            => apiFetch('/tasks/events'),
  bildirimler:   ()            => apiFetch('/bildirimler'),

  // Mağaza
  storeMe:       ()              => apiFetch('/stores/me'),
  magazayiGuncelle: (bilgiler) => apiFetch('/stores/me', { method: 'PATCH', body: JSON.stringify(bilgiler) }),
  magazaUrunleri: ()           => apiFetch('/stores/me/urunler'),
  magazaUrunuEkle: (bilgiler)  => apiFetch('/stores/me/urunler', { method: 'POST', body: JSON.stringify(bilgiler) }),
  magazaUrunuGuncelle: (id, bilgiler) => apiFetch(`/stores/me/urunler/${id}`, { method: 'PATCH', body: JSON.stringify(bilgiler) }),
  magazaSubeleri: ()          => apiFetch('/stores/me/subeler'),
  magazaSubesiEkle: (bilgiler) => apiFetch('/stores/me/subeler', { method: 'POST', body: JSON.stringify(bilgiler) }),
  magazaSubesiGuncelle: (id, bilgiler) => apiFetch(`/stores/me/subeler/${id}`, { method: 'PATCH', body: JSON.stringify(bilgiler) }),
  storeProducts: (params = {})   => apiFetch('/stores/me/products?' + new URLSearchParams(params)),
  storeMarket:   (parametreler = {}) => apiFetch('/stores/me/market?' + new URLSearchParams(parametreler)),
  storeCompetitor: (parametreler) => apiFetch('/stores/me/competitor-analysis?' + new URLSearchParams(parametreler)),
  magazaAnalizleri: ()           => apiFetch('/stores/me/analizler'),
  storeInvoices: ()              => apiFetch('/stores/me/invoices'),
};

// ── Yardımcı: form hata göster ────────────────────────────────
function showFormError(formEl, message) {
  let alert = formEl.querySelector('.form-api-error');
  if (!alert) {
    alert = document.createElement('div');
    alert.className = 'alert alert-danger form-api-error mt-3';
    formEl.prepend(alert);
  }
  alert.textContent = message;
  alert.style.display = 'block';
}

function clearFormError(formEl) {
  const alert = formEl.querySelector('.form-api-error');
  if (alert) alert.style.display = 'none';
}

function guvenliMetin(deger) {
  return String(deger ?? '').replace(/[&<>"']/g, karakter => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[karakter]);
}

// ── Yardımcı: buton yükleme durumu ───────────────────────────
function setButtonLoading(btn, loading, originalText) {
  if (loading) {
    btn.disabled = true;
    btn.dataset.origText = btn.textContent;
    btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Lütfen bekleyin...';
  } else {
    btn.disabled  = false;
    btn.innerHTML = originalText || btn.dataset.origText || btn.textContent;
  }
}
