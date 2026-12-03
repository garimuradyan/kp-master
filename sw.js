/* КП Мастер — фоновый помощник браузера (service worker).
   Только push-уведомления: показать уведомление и по нажатию открыть программу на нужном звонке / заявке / задаче.
   Ничего не кэширует — программа всегда грузится свежая с сайта. */
self.addEventListener('install', function(){ self.skipWaiting(); });
self.addEventListener('activate', function(e){ e.waitUntil(self.clients.claim()); });

self.addEventListener('push', function(e){
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = {title: 'КП Мастер', body: e.data ? e.data.text() : ''}; }
  e.waitUntil(self.registration.showNotification(d.title || 'КП Мастер', {
    body: d.body || '',
    tag: d.tag || undefined,
    renotify: !!d.tag,
    icon: '/icon-192.png',
    badge: '/icon-badge.png',
    data: {url: d.url || ''}
  }));
});

self.addEventListener('notificationclick', function(e){
  e.notification.close();
  var hash = (e.notification.data && e.notification.data.url) || '';
  var target = self.registration.scope + (/^#[a-z]+-\d+$/.test(hash) ? hash : '');
  e.waitUntil(self.clients.matchAll({type: 'window', includeUncontrolled: true}).then(function(list){
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (c.url.indexOf(self.registration.scope) === 0) {
        c.postMessage({kpOpen: hash});
        return c.focus();
      }
    }
    return self.clients.openWindow(target);
  }));
});
