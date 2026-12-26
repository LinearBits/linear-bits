/* Minimal service worker for Linear ERP Web Push notifications (scope: /erp-push/). */
self.addEventListener('push', (event) => {
  let payload = {
    title: 'New online order',
    body: 'Open the till to review it.',
    url: '/erp/pos/sell',
  };
  try {
    if (event.data) {
      const parsed = event.data.json();
      if (parsed && typeof parsed === 'object') {
        payload = {
          title: typeof parsed.title === 'string' && parsed.title ? parsed.title : payload.title,
          body: typeof parsed.body === 'string' ? parsed.body : payload.body,
          url:
            typeof parsed.url === 'string' &&
            parsed.url.startsWith('/') &&
            !parsed.url.startsWith('//')
              ? parsed.url
              : payload.url,
          tag: typeof parsed.tag === 'string' ? parsed.tag : undefined,
        };
      }
    }
  } catch {
    // Fallback to default notification text.
  }
  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      tag: payload.tag,
      data: { url: payload.url },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl =
    event.notification.data &&
    typeof event.notification.data.url === 'string' &&
    event.notification.data.url.startsWith('/') &&
    !event.notification.data.url.startsWith('//')
      ? event.notification.data.url
      : '/erp/pos/sell';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      for (const win of windows) {
        if ('focus' in win && win.url.includes('/erp/pos')) {
          return win.focus();
        }
      }
      return self.clients.openWindow(targetUrl);
    }),
  );
});
