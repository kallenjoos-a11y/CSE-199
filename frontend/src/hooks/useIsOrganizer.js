import { useEffect, useState } from 'react'
import { getCurrentOrganizer, mightBeSignedInOrganizer } from '../api/adminApi'

// True when an organizer is signed in on this device, so the spectator view
// can offer a way back to the organizer pages. Spectators who never signed
// in skip the server check entirely.
export default function useIsOrganizer() {
  const [isOrganizer, setIsOrganizer] = useState(false)

  useEffect(() => {
    if (!mightBeSignedInOrganizer()) return undefined
    let cancelled = false

    getCurrentOrganizer()
      .then((organizer) => {
        if (!cancelled) setIsOrganizer(organizer !== null)
      })
      .catch(() => {
        if (!cancelled) setIsOrganizer(false)
      })

    return () => {
      cancelled = true
    }
  }, [])

  return isOrganizer
}
