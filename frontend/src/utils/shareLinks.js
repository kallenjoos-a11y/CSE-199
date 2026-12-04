export function getMeetCodeFromUrl() {
  const match = window.location.pathname.match(/^\/meet\/([^/]+)$/)
  return match ? decodeURIComponent(match[1]) : null
}

export function getSharedParticipantIds() {
  const parameters = new URLSearchParams(window.location.search)

  if (!parameters.has('participants')) {
    return null
  }

  const value = parameters.get('participants')

  if (!value) {
    return []
  }

  return value
    .split(',')
    .map((id) => Number.parseInt(id, 10))
    .filter((id) => Number.isInteger(id) && id > 0)
}

export function buildScheduleShareUrl(meetCode, participantIds) {
  const url = new URL(window.location.origin)
  url.pathname = `/meet/${encodeURIComponent(meetCode)}`

  if (participantIds.length > 0) {
    url.searchParams.set('participants', participantIds.join(','))
  }

  return url.toString()
}
