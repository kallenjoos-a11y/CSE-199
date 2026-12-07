// BeThere service worker.
//
// Today it only handles clicks on notifications the open app shows. A future
// web push version adds a 'push' listener here that calls
// self.registration.showNotification with the same title/body/url shape.

self.addEventListener('install', () => {
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = event.notification.data?.url ?? '/'

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((windowClients) => {
        const existing = windowClients.find((client) => 'focus' in client)
        return existing ? existing.focus() : self.clients.openWindow(url)
      })
  )
})
