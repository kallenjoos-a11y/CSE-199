// Thin wrapper around the browser Notification and service worker APIs.
// Notifications are shown through the service worker registration when one
// is available, because that is what Android Chrome requires and what web
// push messages use too (see webPush.js).

const SERVICE_WORKER_URL = '/sw.js'

export function notificationsSupported() {
  return typeof window !== 'undefined' && 'Notification' in window
}

// 'granted', 'denied', 'default', or 'unsupported'.
export function getNotificationPermission() {
  return notificationsSupported() ? window.Notification.permission : 'unsupported'
}

export async function requestNotificationPermission() {
  if (!notificationsSupported()) return 'unsupported'
  return window.Notification.requestPermission()
}

export function registerServiceWorker() {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return Promise.resolve(null)
  }

  return navigator.serviceWorker
    .register(SERVICE_WORKER_URL)
    .catch(() => null)
}

export async function showBrowserNotification({ title, body, tag, url }) {
  if (getNotificationPermission() !== 'granted') return false

  const options = { body, tag, data: { url }, icon: '/icons/icon-192.png' }

  try {
    const registration = await registerServiceWorker()
    if (registration?.showNotification) {
      await registration.showNotification(title, options)
      return true
    }

    new window.Notification(title, options)
    return true
  } catch {
    return false
  }
}
