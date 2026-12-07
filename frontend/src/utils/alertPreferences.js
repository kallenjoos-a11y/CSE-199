// Browser storage for alert settings, kept per meet like followed people.

const ENABLED_PREFIX = 'event-software.alerts-enabled.'
const SENT_PREFIX = 'event-software.alerts-sent.'

export function readAlertsEnabled(meetCode) {
  try {
    return localStorage.getItem(`${ENABLED_PREFIX}${meetCode}`) === 'true'
  } catch {
    return false
  }
}

export function writeAlertsEnabled(meetCode, enabled) {
  try {
    if (enabled) {
      localStorage.setItem(`${ENABLED_PREFIX}${meetCode}`, 'true')
    } else {
      localStorage.removeItem(`${ENABLED_PREFIX}${meetCode}`)
    }
  } catch {
    // Storage can be unavailable in private browsing or restricted environments.
  }
}

// Alert keys that already produced a browser notification, so a reload does
// not repeat them.
export function readSentAlertKeys(meetCode) {
  try {
    const parsed = JSON.parse(localStorage.getItem(`${SENT_PREFIX}${meetCode}`) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter((key) => typeof key === 'string') : []
  } catch {
    return []
  }
}

export function writeSentAlertKeys(meetCode, keys) {
  try {
    localStorage.setItem(`${SENT_PREFIX}${meetCode}`, JSON.stringify(keys))
  } catch {
    // Ignore storage failures; the worst case is a repeated notification.
  }
}
