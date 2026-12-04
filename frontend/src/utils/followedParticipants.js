const FOLLOWED_PARTICIPANTS_PREFIX = 'event-software.followed-participants.'

function getStorageKey(meetCode) {
  return `${FOLLOWED_PARTICIPANTS_PREFIX}${meetCode}`
}

export function readFollowedParticipantIds(meetCode) {
  try {
    const storedValue = localStorage.getItem(getStorageKey(meetCode))
    const parsedValue = storedValue ? JSON.parse(storedValue) : []

    return Array.isArray(parsedValue)
      ? parsedValue.filter((id) => Number.isInteger(id) && id > 0)
      : []
  } catch {
    return []
  }
}

export function writeFollowedParticipantIds(meetCode, participantIds) {
  try {
    localStorage.setItem(
      getStorageKey(meetCode),
      JSON.stringify(participantIds)
    )
  } catch {
    // Storage can be unavailable in private browsing or restricted environments.
  }
}
