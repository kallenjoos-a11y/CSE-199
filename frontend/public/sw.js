// BeThere service worker.
//
// It shows web push messages from the BeThere server (alerts that arrive even
// when the app is closed) and handles clicks on every BeThere notification.
// The server sends JSON shaped { title, body, tag, url }, the same wording
// the open app uses (see frontend/src/utils/eventAlerts.js).

self.addEventListener('install', () => {
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})

self.addEventListener('push', (event) => {
  let message

  try {
    message = event.data ? event.data.json() : {}
  } catch {
    message = { body: event.data ? event.data.text() : '' }
  }

  // Browsers (iPhone especially) require every push to show a notification,
  // so there is always a title even if the message is unexpected.
  event.waitUntil(
    self.registration.showNotification(message.title || 'BeThere', {
      body: message.body || '',
      tag: message.tag,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      data: { url: message.url || '/' },
    })
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = new URL(event.notification.data?.url ?? '/', self.location.origin).href

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then(async (windowClients) => {
        const existing = windowClients.find((client) => 'focus' in client)

        if (!existing) {
          return self.clients.openWindow(url)
        }

        // Bring BeThere forward on the meet the alert is about.
        if (existing.url !== url && 'navigate' in existing) {
          try {
            const navigated = await existing.navigate(url)
            return (navigated ?? existing).focus()
          } catch {
            // Not controlled by this worker yet; just focus it.
          }
        }

        return existing.focus()
      })
  )
})
