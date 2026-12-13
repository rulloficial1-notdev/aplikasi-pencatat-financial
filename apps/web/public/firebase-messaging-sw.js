importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js');

const SHELL_CACHE_NAME = 'catatanku-shell-v2';

firebase.initializeApp({
  apiKey: 'AIzaSyBwyVbHpLP8QET_wIsZQzjxxETFuGH-_I0',
  authDomain: 'catatanku-id.firebaseapp.com',
  projectId: 'catatanku-id',
  storageBucket: 'catatanku-id.firebasestorage.app',
  messagingSenderId: '871561476142',
  appId: '1:871561476142:web:9ebc4de972a3d6f758c7bf',
  measurementId: 'G-KFJYK5XTRV',
});

const messaging = firebase.messaging();

const VALID_ROUTES = new Set([
  'home',
  'transactions',
  'budget',
  'recurring',
  'reports',
  'wallets',
  'goals',
  'debts',
  'inbox',
  'security',
  'add_transaction',
]);

function inferSwRoute(payload) {
  const rawTarget = payload && payload.data && payload.data.routeTarget;
  if (typeof rawTarget === 'string' && VALID_ROUTES.has(rawTarget)) {
    return rawTarget;
  }
  const title = (payload && payload.notification && payload.notification.title) || '';
  const body = (payload && payload.notification && payload.notification.body) || '';
  const hay = `${title} ${body}`.toLowerCase();
  if (/(utang|piutang|jatuh tempo|cicil|lunas)/.test(hay)) return 'debts';
  if (/(target tabungan|wishlist|tabungan)/.test(hay)) return 'goals';
  if (/(anggaran|budget)/.test(hay)) return 'budget';
  if (/(dompet|saldo|transfer)/.test(hay)) return 'wallets';
  if (/(transaksi rutin|berulang)/.test(hay)) return 'recurring';
  if (/(ekspor|laporan|pdf|excel|csv|backup)/.test(hay)) return 'reports';
  if (/(pin|keamanan|profil)/.test(hay)) return 'security';
  if (/(kotak masuk|admin|pengumuman|balasan|pesan)/.test(hay)) return 'inbox';
  if (/(catat pengeluaran|catat pemasukan|pengingat)/.test(hay)) return 'add_transaction';
  return 'inbox';
}

messaging.onBackgroundMessage((payload) => {
  const today = new Date().toISOString().slice(0, 10);
  const title = payload.notification?.title || 'Catatanku ID';
  const routeTarget = inferSwRoute(payload);
  const options = {
    body: payload.notification?.body || 'Udah mencatat hari ini, Kak? Yuk catat pengeluaran atau pemasukanmu biar rapi.',
    icon: '/app-icon.svg',
    badge: '/app-icon.svg',
    tag: `daily-reminder-${today}`,
    data: { url: `/?notifRoute=${encodeURIComponent(routeTarget)}`, routeTarget },
  };
  self.registration.showNotification(title, options);
});

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE_NAME).then((cache) =>
      cache.addAll(['/', '/index.html', '/manifest.json', '/app-icon.svg']).catch(() => undefined),
    ),
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== SHELL_CACHE_NAME).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  // Network-First for HTML navigations & root shell so maintenance/QRIS/app updates never get stuck on stale cache
  if (req.mode === 'navigate' || url.pathname === '/' || url.pathname === '/index.html') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(SHELL_CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() =>
          caches.match(req).then((cached) => cached || caches.match('/index.html')),
        ),
    );
    return;
  }

  // Cache-First with background refresh for immutable Vite hashed assets & static media
  if (
    url.pathname.startsWith('/assets/') ||
    url.pathname.startsWith('/sounds/') ||
    /\.(svg|png|jpg|jpeg|webp|mp3|json|css|js)$/i.test(url.pathname)
  ) {
    event.respondWith(
      caches.match(req).then((cached) => {
        const networkFetch = fetch(req)
          .then((res) => {
            if (res && res.ok) {
              const copy = res.clone();
              caches.open(SHELL_CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
            }
            return res;
          })
          .catch(() => cached);
        return cached || networkFetch;
      }),
    );
  }
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const notifData = event.notification && event.notification.data ? event.notification.data : {};
  const routeTarget =
    typeof notifData.routeTarget === 'string' && VALID_ROUTES.has(notifData.routeTarget)
      ? notifData.routeTarget
      : 'home';
  const targetUrl = notifData.url || `/?notifRoute=${encodeURIComponent(routeTarget)}`;

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.postMessage({ type: 'catatanku-notif-route', routeTarget });
          return client.focus();
        }
      }
      if (clients.openWindow) return clients.openWindow(targetUrl);
    }),
  );
});
