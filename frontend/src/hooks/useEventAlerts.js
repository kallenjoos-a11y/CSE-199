import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  describeAlert,
  getAlertKey,
  getFollowedEventAlerts,
} from '../utils/eventAlerts'
import {
  readAlertsEnabled,
  readSentAlertKeys,
  writeAlertsEnabled,
  writeSentAlertKeys,
} from '../utils/alertPreferences'
import {
  getNotificationPermission,
  requestNotificationPermission,
  showBrowserNotification,
} from '../utils/browserNotifications'

// How often the open app re-checks the clock for live and starting-soon events.
export const ALERT_CHECK_INTERVAL_MS = 30_000

// Keeps a ticking clock, works out which followed events are live or starting
// soon, and (when the viewer opted in) shows one browser notification per
// event and status.
export default function useEventAlerts(meet, followedParticipantIds) {
  const meetCode = meet?.meet.code ?? null
  const [now, setNow] = useState(() => Date.now())
  const [permission, setPermission] = useState(getNotificationPermission)
  const [enabledByMeet, setEnabledByMeet] = useState({})

  const alertsEnabled = meetCode !== null &&
    (enabledByMeet[meetCode] ?? readAlertsEnabled(meetCode))

  useEffect(() => {
    if (meetCode === null) return undefined

    const intervalId = setInterval(() => setNow(Date.now()), ALERT_CHECK_INTERVAL_MS)
    return () => clearInterval(intervalId)
  }, [meetCode])

  const alerts = useMemo(
    () => meet === null
      ? []
      : getFollowedEventAlerts(meet, followedParticipantIds, now),
    [meet, followedParticipantIds, now]
  )

  useEffect(() => {
    if (!alertsEnabled || permission !== 'granted' || meetCode === null) return

    const sentKeys = new Set(readSentAlertKeys(meetCode))
    const currentKeys = alerts.map(getAlertKey)

    for (const alert of alerts) {
      const key = getAlertKey(alert)
      if (sentKeys.has(key)) continue

      sentKeys.add(key)
      showBrowserNotification({
        ...describeAlert(alert, now),
        tag: `${meetCode}:${key}`,
        url: `/meet/${encodeURIComponent(meetCode)}`,
      })
    }

    // Only remember keys that can still fire, so storage stays small.
    writeSentAlertKeys(meetCode, currentKeys.filter((key) => sentKeys.has(key)))
  }, [alerts, alertsEnabled, permission, meetCode, now])

  const setEnabled = useCallback((enabled) => {
    if (meetCode === null) return
    writeAlertsEnabled(meetCode, enabled)
    setEnabledByMeet((current) => ({ ...current, [meetCode]: enabled }))
  }, [meetCode])

  const enableAlerts = useCallback(async () => {
    const result = getNotificationPermission() === 'default'
      ? await requestNotificationPermission()
      : getNotificationPermission()

    setPermission(result)
    setEnabled(result === 'granted')
  }, [setEnabled])

  const disableAlerts = useCallback(() => setEnabled(false), [setEnabled])

  return { now, alerts, alertsEnabled, permission, enableAlerts, disableAlerts }
}
