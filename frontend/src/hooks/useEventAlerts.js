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
import { ensurePushSubscription, stopPushForMeet } from '../utils/webPush'
import usePushAlerts from './usePushAlerts'

// How often the open app re-checks the clock for live and starting-soon events.
export const ALERT_CHECK_INTERVAL_MS = 30_000

// Keeps a ticking clock, works out which followed events are live or starting
// soon, and (when the viewer opted in) alerts them. With web push the server
// sends the alerts, even when BeThere is closed; without it (no server keys,
// or an iPhone Safari tab) the open app shows one browser notification per
// event and status itself.
// `pushParticipantIds` is who the server should alert about with the app
// closed: the viewer's own follows, even while a share link shows others.
export default function useEventAlerts(
  meet,
  followedParticipantIds,
  pushParticipantIds = followedParticipantIds
) {
  const meetCode = meet?.meet.code ?? null
  const timeZoneId = meet?.meet.timeZoneId ?? null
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

  const pushActive = usePushAlerts(
    meetCode,
    pushParticipantIds,
    alertsEnabled && permission === 'granted'
  )

  useEffect(() => {
    if (!alertsEnabled || permission !== 'granted' || meetCode === null) return
    // The server is sending these as push messages; don't show them twice.
    if (pushActive) return

    const sentKeys = new Set(readSentAlertKeys(meetCode))
    const currentKeys = alerts.map(getAlertKey)

    for (const alert of alerts) {
      const key = getAlertKey(alert)
      if (sentKeys.has(key)) continue

      sentKeys.add(key)
      showBrowserNotification({
        ...describeAlert(alert, now, timeZoneId),
        tag: `${meetCode}:${key}`,
        url: `/meet/${encodeURIComponent(meetCode)}`,
      })
    }

    // Only remember keys that can still fire, so storage stays small.
    writeSentAlertKeys(meetCode, currentKeys.filter((key) => sentKeys.has(key)))
  }, [alerts, alertsEnabled, permission, meetCode, now, pushActive, timeZoneId])

  const setEnabled = useCallback((enabled) => {
    if (meetCode === null) return
    writeAlertsEnabled(meetCode, enabled)
    setEnabledByMeet((current) => ({ ...current, [meetCode]: enabled }))
  }, [meetCode])

  const enableAlerts = useCallback(async () => {
    const result = getNotificationPermission() === 'default'
      ? await requestNotificationPermission()
      : getNotificationPermission()

    // Subscribe straight away, while the tap still counts as the user's
    // action (Safari is strict about this). usePushAlerts then saves it.
    if (result === 'granted') await ensurePushSubscription()

    setPermission(result)
    setEnabled(result === 'granted')
  }, [setEnabled])

  const disableAlerts = useCallback(() => {
    setEnabled(false)
    if (meetCode !== null) stopPushForMeet(meetCode)
  }, [setEnabled, meetCode])

  return {
    now,
    alerts,
    alertsEnabled,
    permission,
    pushActive,
    enableAlerts,
    disableAlerts,
  }
}
