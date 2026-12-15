// Organizer (admin) calls. Signing in sets an HttpOnly cookie that the
// browser sends with every later request to the same site, so these calls
// never handle a token themselves.

async function readProblemTitle(response, fallback) {
  try {
    const body = await response.json()
    return body.title ?? fallback
  } catch {
    return fallback
  }
}

// Remembered on this device after an organizer signs in, so the spectator
// view only asks the server "who is signed in?" for organizers and never
// for ordinary spectators. The cookie itself is the real proof.
export const ORGANIZER_HINT_KEY = 'bethere.organizer-signed-in'

function rememberOrganizer(isSignedIn) {
  try {
    if (isSignedIn) window.localStorage.setItem(ORGANIZER_HINT_KEY, 'true')
    else window.localStorage.removeItem(ORGANIZER_HINT_KEY)
  } catch {
    // Storage can be blocked (private browsing); the hint is optional.
  }
}

export function mightBeSignedInOrganizer() {
  try {
    return window.localStorage.getItem(ORGANIZER_HINT_KEY) === 'true'
  } catch {
    return false
  }
}

// Returns { email } on success, or throws an Error whose message can be shown.
export async function signIn(email, password) {
  const response = await fetch('/bt/auth/sign-in', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  })

  if (!response.ok) {
    const message = response.status === 401 || response.status === 429
      ? await readProblemTitle(response, "That email and password don't match.")
      : 'Sign-in is not available right now. Try again in a moment.'
    throw new Error(message)
  }

  rememberOrganizer(true)
  return response.json()
}

export async function signOut() {
  await fetch('/bt/auth/sign-out', { method: 'POST' })
  rememberOrganizer(false)
}

// The signed-in organizer, or null when nobody is signed in.
export async function getCurrentOrganizer() {
  const response = await fetch('/bt/auth/me')

  if (response.status === 401) {
    rememberOrganizer(false)
    return null
  }

  if (!response.ok) {
    throw new Error('The organizer service could not be reached.')
  }

  rememberOrganizer(true)
  return response.json()
}

// The meets the signed-in organizer runs.
export async function getMyMeets() {
  const response = await fetch('/bt/meet')

  if (!response.ok) {
    throw new Error('Your meets could not be loaded.')
  }

  return response.json()
}

// ---- Building a meet (Phase 2) ----

// Turns an API error into one readable sentence. Validation errors come back
// as { errors: { Field: ["message"] } }; others as { title } or plain text.
async function readError(response, fallback) {
  try {
    const text = await response.text()
    try {
      const body = JSON.parse(text)
      const messages = Object.values(body.errors ?? {}).flat()
      if (messages.length > 0) return messages.join(' ')
      if (body.title) return body.title
    } catch {
      if (text && text.length < 200) return text.replace(/^"|"$/g, '')
    }
  } catch {
    // fall through
  }
  return fallback
}

async function send(method, url, body, fallback) {
  const response = await fetch(url, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })

  if (response.status === 401) {
    throw new Error('Your sign-in has ended. Reload the page and sign in again.')
  }

  if (!response.ok) {
    throw new Error(await readError(response, fallback))
  }

  return response.status === 204 ? null : response.json()
}

export const getSports = () => send('GET', '/bt/sports', undefined, 'The list of sports could not be loaded.')

export const createMeet = (meet) => send('POST', '/bt/meet', meet, 'The meet could not be created.')

export const updateMeet = (meetId, meet) =>
  send('PUT', `/bt/meet/${meetId}`, meet, 'The meet could not be saved.')

export const setMeetPublished = (meetId, isPublished) =>
  send('PUT', `/bt/meet/${meetId}/published`, { isPublished }, 'The meet could not be published.')

export const createEvent = (meetId, event) =>
  send('POST', `/bt/meet/${meetId}/events`, event, 'The event could not be added.')

export const updateEvent = (meetId, eventId, event) =>
  send('PUT', `/bt/meet/${meetId}/events/${eventId}`, event, 'The event could not be saved.')

export const deleteEvent = (meetId, eventId) =>
  send('DELETE', `/bt/meet/${meetId}/events/${eventId}`, undefined, 'The event could not be deleted.')

export const createParticipant = (meetId, participant) =>
  send('POST', `/bt/meet/${meetId}/participants`, participant, 'The person could not be added.')

export const updateParticipant = (meetId, participantId, participant) =>
  send('PUT', `/bt/meet/${meetId}/participants/${participantId}`, participant, 'The person could not be saved.')

export const deleteParticipant = (meetId, participantId) =>
  send('DELETE', `/bt/meet/${meetId}/participants/${participantId}`, undefined, 'The person could not be deleted.')

export const createEntry = (meetId, entry) =>
  send('POST', `/bt/meet/${meetId}/registrations`, entry, 'The entry could not be added.')

export const updateEntryDetails = (meetId, entryId, details) =>
  send('PUT', `/bt/meet/${meetId}/registrations/${entryId}`, { details }, 'The entry could not be saved.')

export const deleteEntry = (meetId, entryId) =>
  send('DELETE', `/bt/meet/${meetId}/registrations/${entryId}`, undefined, 'The entry could not be removed.')

// Meet day: { status: 'scheduled' | 'live' | 'done' | 'cancelled', delayMinutes,
// shiftLaterEvents }. Returns every event that changed.
export const setEventStatus = (meetId, eventId, change) =>
  send('PUT', `/bt/meet/${meetId}/events/${eventId}/status`, change, 'The event could not be updated.')

// Saves a meet import draft (docs/meet-import-draft.schema.json) all or
// nothing. Returns what was created and what was already there.
export const importDraft = (meetId, draft) =>
  send('POST', `/bt/meet/${meetId}/import`, draft, 'The import could not be saved.')

// Reading a paper schedule (Phase 5). { available, name }: whether this
// server has an API key for the schedule reader.
export const getScheduleReader = (meetId) =>
  send('GET', `/bt/meet/${meetId}/import/reader`, undefined, 'The schedule reader could not be reached.')

// Sends a photo or PDF to the schedule reader. Returns { draft, notes, readBy };
// nothing is saved until the organizer imports the draft.
export async function readSchedule(meetId, file) {
  const form = new FormData()
  form.append('file', file)
  const response = await fetch(`/bt/meet/${meetId}/import/read`, { method: 'POST', body: form })

  if (response.status === 401) {
    throw new Error('Your sign-in has ended. Reload the page and sign in again.')
  }
  if (!response.ok) {
    throw new Error(await readError(response, 'The schedule could not be read. Try again in a moment.'))
  }
  return response.json()
}
