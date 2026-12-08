// Web push: lets the BeThere server send alerts that arrive even when the app
// is closed. The browser gives us a "subscription" (an address at Apple's,
// Google's or Mozilla's push service plus encryption keys); we hand it to our
// API together with the followed people, and the server's scheduler does the
// rest. public/sw.js shows each push as a notification.

import {
  getPushPublicKey,
  removePushSubscription,
  savePushSubscription,
} from '../api/meetApi'
import { registerServiceWorker } from './browserNotifications'

// True when this browser can receive web push. iPhone Safari only offers it
// to BeThere once it is added to the home screen and opened from there.
export function pushSupported() {
  return typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window
}

// The VAPID public key arrives as base64url text; the browser wants bytes.
export function base64UrlToBytes(base64Url) {
  const base64 = (base64Url + '='.repeat((4 - (base64Url.length % 4)) % 4))
    .replace(/-/g, '+')
    .replace(/_/g, '/')
  const binary = window.atob(base64)
  return Uint8Array.from(binary, (character) => character.charCodeAt(0))
}

function sameKey(existingKey, expectedBytes) {
  if (!existingKey) return true
  const existingBytes = new Uint8Array(existingKey)
  return existingBytes.length === expectedBytes.length &&
    existingBytes.every((byte, index) => byte === expectedBytes[index])
}

// A browser without a working push service (for example a Chromium build
// with no Google keys) can leave subscribe() pending forever. Give up after
// a while so the alerts button never gets stuck; in-app alerts still work.
const SUBSCRIBE_TIMEOUT_MS = 10_000

function withTimeout(promise, milliseconds) {
  let timeoutId
  const timeout = new Promise((_, reject) => {
    timeoutId = setTimeout(() => reject(new Error('Timed out')), milliseconds)
  })
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timeoutId))
}

async function getRegistration() {
  await registerServiceWorker()
  return navigator.serviceWorker.ready
}

// Returns this browser's push subscription, creating it if needed. Returns
// null when push is unavailable (unsupported, no server keys, or refused).
export async function ensurePushSubscription() {
  if (!pushSupported()) return null

  try {
    const publicKey = await getPushPublicKey()
    if (!publicKey) return null

    const applicationServerKey = base64UrlToBytes(publicKey)
    const registration = await getRegistration()
    const existing = await registration.pushManager.getSubscription()

    // New server keys make old subscriptions useless, so start over.
    if (existing && sameKey(existing.options?.applicationServerKey, applicationServerKey)) {
      return existing
    }
    if (existing) await existing.unsubscribe()

    return await withTimeout(
      registration.pushManager.subscribe({
        // Every push must show a notification; browsers require this promise.
        userVisibleOnly: true,
        applicationServerKey,
      }),
      SUBSCRIBE_TIMEOUT_MS
    )
  } catch {
    return null
  }
}

// Makes sure the server has this browser's subscription with the current
// follow list for the meet. Resolves true when push alerts are active.
export async function syncPushSubscription(meetCode, participantIds) {
  const subscription = await ensurePushSubscription()
  if (!subscription) return false

  try {
    await savePushSubscription(meetCode, subscription, participantIds)
    return true
  } catch {
    return false
  }
}

// Stops push alerts for one meet. The browser subscription itself is kept,
// because other meets may still use it.
export async function stopPushForMeet(meetCode) {
  if (!pushSupported()) return

  try {
    const registration = await getRegistration()
    const subscription = await registration.pushManager.getSubscription()
    if (subscription) {
      await removePushSubscription(meetCode, subscription.endpoint)
    }
  } catch {
    // Nothing to clean up, or the server is unreachable. The server also
    // forgets subscriptions the phone has turned off.
  }
}
