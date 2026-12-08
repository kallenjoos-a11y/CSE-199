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


// Web push. The public key is null when the server has no push keys set up,
// in which case the app keeps using in-app notifications only.
export async function getPushPublicKey() {
  const response = await fetch('/bt/push/public-key')

  if (!response.ok) {
    return null
  }

  const body = await response.json()
  return body.publicKey ?? null
}

// Saves this browser's push subscription and the people it follows in a meet,
// so the server knows whose events to alert about. Calling it again updates it.
export async function savePushSubscription(meetCode, subscription, participantIds) {
  const { endpoint, keys } = subscription.toJSON()
  const response = await fetch('/bt/push/subscriptions', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ meetCode, endpoint, keys, participantIds }),
  })

  if (!response.ok) {
    throw new Error('Push alerts could not be saved.')
  }
}

export async function removePushSubscription(meetCode, endpoint) {
  await fetch('/bt/push/subscriptions/remove', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ meetCode, endpoint }),
  })
}
