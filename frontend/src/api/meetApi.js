export async function getMeetByCode(meetCode) {
  const response = await fetch(
    `/bt/meet/code/${encodeURIComponent(meetCode)}`
  )

  if (response.status === 404) {
    return null
  }

  if (!response.ok) {
    throw new Error('The meet service could not be reached.')
  }

  return response.json()
}

export async function getEventsByMeet(meetId) {
  const response = await fetch(`/bt/meet/${meetId}/events`)

  if (!response.ok) {
    throw new Error('The event service could not be reached.')
  }

  return response.json()
}

export async function getParticipantsByMeet(meetId) {
  const response = await fetch(`/bt/meet/${meetId}/participants`)

  if (!response.ok) {
    throw new Error('The participant service could not be reached.')
  }

  return response.json()
}

export async function getRegistrationsByMeet(meetId) {
  const response = await fetch(`/bt/meet/${meetId}/registrations`)

  if (!response.ok) {
    throw new Error('The registration service could not be reached.')
  }

  return response.json()
}

