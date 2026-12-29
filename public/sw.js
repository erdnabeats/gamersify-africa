// Shows notifications and opens the right page when one is tapped. It keeps no pages,
// so the site is always the latest one. Messages come from backend/lib/push.ts.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));

const file = name => new URL(name, self.registration.scope).href;

self.addEventListener('push', event => {
  let message = {};
  try { message = event.data.json(); } catch { /* Browsers insist that something is shown. */ }
  event.waitUntil(self.registration.showNotification(message.title || 'Gamersify Africa', {
    body: message.body || '',
    icon: file('icon-192.png'),
    badge: file('badge-96.png'),
    dir: 'auto',
    // News about the same match replaces what was there.
    ...(message.tag && { tag: message.tag, renotify: true }),
    data: { path: message.path || '/' },
  }));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const url = file(`.${event.notification.data?.path || '/'}`);
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window' });
    const open = windows.find(w => w.url === url);
    if (open) return open.focus();
    return self.clients.openWindow(url);
  })());
});
