import { vi } from 'vitest'

// A small meet in the same shape the .NET API returns.
export const fakeMeet = {
  id: 7,
  meetCode: 'FALL',
  name: 'Front Range Fall Classic',
  location: 'Aurora Sports Complex',
  startDate: '2026-12-12',
  endDate: '2026-12-12',
  timeZoneId: 'America/Denver',
  sport: 'track',
  detailFields: [
    { key: 'heat', label: 'Heat', level: 'Event', type: 'Number' },
    { key: 'lane', label: 'Lane', level: 'Registration', type: 'Number' },
  ],
}

export const fakeEvents = [
  {
    id: 2,
    meetId: 7,
    name: 'Long Jump',
    startTime: '2026-12-12T10:30:00-07:00',
    endTime: '2026-12-12T11:15:00-07:00',
    location: 'Field A',
  },
  {
    id: 1,
    meetId: 7,
    name: '100m Dash',
    startTime: '2026-12-12T09:00:00-07:00',
    endTime: '2026-12-12T09:45:00-07:00',
    location: 'Main Track',
    details: { heat: 2 },
  },
  {
    id: 3,
    meetId: 7,
    name: 'Shot Put',
    startTime: '2026-12-12T12:00:00-07:00',
    endTime: null,
    location: 'Field B',
  },
]

export const fakeParticipants = [
  { id: 11, meetId: 7, name: 'Maya Lopez', team: 'Aurora TC' },
  { id: 12, meetId: 7, name: 'Theo Park', team: null },
]

// Maya runs the 100m (heat 2, lane 5) and long jump; Theo throws shot put.
export const fakeRegistrations = [
  { id: 101, participantId: 11, eventId: 1, details: { lane: 5 } },
  { id: 102, participantId: 11, eventId: 2 },
  { id: 103, participantId: 12, eventId: 3 },
]

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

/**
 * Replaces window.fetch with a fake BeThere API that knows one meet.
 * Pass `failing: true` to make every request return a 500, and
 * `pushPublicKey` to act like a server with web push keys configured, and
 * `organizerEmail` to act like an organizer is signed in, and `getEvents` to
 * change the events between requests (as an organizer would on meet day).
 */
export function installFakeApi({
  failing = false,
  pushPublicKey = null,
  organizerEmail = null,
  getEvents = () => fakeEvents,
} = {}) {
  const fetchMock = vi.fn(async (url) => {
    if (failing) {
      return new Response('Server error', { status: 500 })
    }

    const path = String(url)

    if (path === '/bt/auth/me') {
      return organizerEmail
        ? jsonResponse({ email: organizerEmail })
        : new Response(null, { status: 401 })
    }

    if (path === '/bt/push/public-key') {
      return pushPublicKey
        ? jsonResponse({ publicKey: pushPublicKey })
        : new Response(null, { status: 404 })
    }

    if (path === '/bt/push/subscriptions') {
      return jsonResponse({})
    }

    if (path === '/bt/push/subscriptions/remove') {
      return new Response(null, { status: 204 })
    }
    const codeMatch = path.match(/^\/bt\/meet\/code\/(.+)$/)

    if (codeMatch) {
      const code = decodeURIComponent(codeMatch[1]).trim().toUpperCase()
      return code === fakeMeet.meetCode
        ? jsonResponse(fakeMeet)
        : new Response(null, { status: 404 })
    }

    const routes = {
      [`/bt/meet/${fakeMeet.id}/events`]: getEvents(),
      [`/bt/meet/${fakeMeet.id}/participants`]: fakeParticipants,
      [`/bt/meet/${fakeMeet.id}/registrations`]: fakeRegistrations,
    }

    return path in routes
      ? jsonResponse(routes[path])
      : new Response(null, { status: 404 })
  })

  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}
