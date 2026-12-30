// "Người gác cổng" của app: có mạng thì lấy bản mới và cất một bản, mất mạng thì đưa bản đã cất
const CACHE = 'shvn-v1';
const FILES = ['/', 'style.css', 'app.js', 'calc-math.js', 'portfolio-data.js', 'portfolio.js', 'holidays.js', 'calendar.js', 'mail.js', 'tkb.js', 'note.js',
  'calc.js', 'guitar.js', 'portfolio-edit.js', 'qr-crop.js', 'bank.js', 'today.js', 'effects.js', 'sr-logo-neon.jpg', 'ais-avatar.jpg'];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)));
});
self.addEventListener('activate', (event) => event.waitUntil(clients.claim()));

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  // /api chứa dữ liệu riêng tư và phải luôn mới nên không đụng vào
  if (request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  event.respondWith(fetch(request).then((response) => {
    if (response.ok) {
      const copy = response.clone();
      event.waitUntil(caches.open(CACHE).then((cache) => cache.put(request, copy)));
    }
    return response;
  }).catch(async () => (await caches.match(request)) || (request.mode === 'navigate' ? caches.match('/') : Response.error())));
});
