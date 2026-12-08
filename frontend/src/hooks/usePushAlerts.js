import { useEffect, useState } from 'react'
import { syncPushSubscription } from '../utils/webPush'

// Keeps the server's copy of this browser's push subscription in step with
// the followed people, while alerts are on. Returns true once push is active
// for the meet, so the open app can stop showing its own notifications.
export default function usePushAlerts(meetCode, followedParticipantIds, enabled) {
  const [activeKey, setActiveKey] = useState(null)
  const followedKey = followedParticipantIds.join(',')
  const syncKey = enabled && meetCode !== null ? `${meetCode}|${followedKey}` : null

  useEffect(() => {
    if (syncKey === null) return undefined

    const [code, ids] = syncKey.split('|')
    const participantIds = ids ? ids.split(',').map(Number) : []
    let cancelled = false

    syncPushSubscription(code, participantIds).then((active) => {
      if (!cancelled) setActiveKey(active ? code : null)
    })

    return () => {
      cancelled = true
    }
  }, [syncKey])

  return enabled && meetCode !== null && activeKey === meetCode
}
