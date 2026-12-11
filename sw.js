// عامل الخدمة لتطبيق غراوس: تحميل أسرع، يعمل عند ضعف الشبكة، وإشعارات الكاشير
const VERSION = 'graos-v13';
const SHELL = [
  './', 'index.html', 'menu.html', 'login.html', 'cashier.html', 'admin.html',
  'css/style.css', 'js/common.js', 'js/menu.js', 'js/cashier.js', 'js/admin.js', 'js/supabase-config.js',
  'js/vendor/supabase.js', 'js/vendor/qrcode.js',
  'manifest.json', 'manifest-staff.json', 'manifest-cashier.json',
  'assets/img/logo.png', 'assets/img/logo-light.png', 'assets/img/mark.png', 'assets/img/favicon.png',
  'assets/img/beans.svg', 'assets/img/coaster.svg',
  'assets/img/icon-192.png', 'assets/img/icon-512.png', 'assets/img/staff-192.png', 'assets/img/staff-512.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; // Supabase والخطوط تمر مباشرة دون تخزين
  const isImage = /\.(png|jpe?g|svg|webp|gif)$/i.test(url.pathname);
  if (isImage) {
    // الصور: من الذاكرة أولاً
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
      return res;
    })));
    return;
  }
  // الصفحات والسكربتات: من الشبكة أولاً لضمان أحدث نسخة، ومن الذاكرة عند انقطاع الإنترنت
  e.respondWith(fetch(req).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match(req, { ignoreSearch: true })
    .then(hit => hit || (req.mode === 'navigate' ? caches.match('menu.html') : Response.error()))));
});

// الضغط على الإشعار يفتح شاشة الكاشير (أو يرجع لها إن كانت مفتوحة)
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const target = new URL((e.notification.data && e.notification.data.url) || 'cashier.html', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const open = list.find(c => c.url.split('?')[0] === target.split('?')[0]);
    if (open) return open.focus();
    return self.clients.openWindow(target);
  }));
});

// إشعار دفع من الخادم: طلب جديد لم يُستلم (يتكرر كل 20 ثانية حتى الاستلام)
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) {}
  e.waitUntil(self.registration.showNotification(d.title || '🔔 طلب جديد', {
    body: d.body || '', tag: 'graos-new', renotify: true, requireInteraction: true,
    vibrate: [400, 150, 400, 150, 400], icon: 'assets/img/staff-192.png', badge: 'assets/img/favicon.png',
    data: { url: d.url || 'cashier.html' },
  }));
});
