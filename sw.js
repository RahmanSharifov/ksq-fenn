/* KSQ Fənn — oflayn işləmə və avtomatik yeniləmə (v4).
   v4: hər səhifə (index.html, test.html) yaddaşda ÖZ adı ilə saxlanılır — səhifələr bir-birinə qarışmır.
   Zəif internetdə köhnə versiya açılsa belə, yeni versiya arxa fonda yüklənib yaddaşa yazılır
   və növbəti açılışda tətbiq olunur. */
const CACHE = 'ksq-fenn-v1';
const ASSETS = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png', './icon-maskable-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).catch(() => {}).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Səhifənin yaddaş açarı: "/ksq/" və "/ksq/index.html" → index.html, "/ksq/test.html" → test.html
function pageKey(req) {
  const u = new URL(req.url);
  let p = u.pathname.split('/').pop();
  if (!p) p = 'index.html';
  return new URL('./' + p, self.registration.scope).href;
}

function navigate(e) {
  const key = pageKey(e.request);
  const net = fetch(e.request, { cache: 'no-store' }).then(async res => {
    if (res && res.ok && !res.redirected) { const c = await caches.open(CACHE); await c.put(key, res.clone()); }
    return res;
  });
  // Yükləmə vaxtı keçsə də dayandırılmır: arxa fonda bitir və yaddaşı yeniləyir.
  e.waitUntil(net.catch(() => {}));
  const fromCache = async () => {
    const c = await caches.open(CACHE);
    return (await c.match(key)) || (key.endsWith('/index.html') ? await c.match('./') : null);
  };
  return new Promise(resolve => {
    let done = false;
    const give = r => { if (!done && r) { done = true; resolve(r); } };
    // 6 saniyəyə yeni versiya gəlməsə, YALNIZ HƏMİN səhifənin yaddaşdakı nüsxəsi açılır (varsa)
    const t = setTimeout(async () => give(await fromCache()), 6000);
    net.then(r => { clearTimeout(t); give(r); })
       .catch(async () => { clearTimeout(t); give((await fromCache()) || Response.error()); });
  });
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (req.mode === 'navigate' || url.pathname.endsWith('.html') || url.pathname.endsWith('/')) {
    e.respondWith(navigate(e));
    return;
  }
  e.respondWith(caches.match(req).then(r => r || fetch(req).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
    return res;
  })));
});
