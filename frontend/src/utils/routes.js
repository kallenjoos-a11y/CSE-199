// Every screen inside a meet has its own address, so browser Back, Forward
// and reload keep the spectator where they were:
//
//   /meet/FALL               Dashboard
//   /meet/FALL/my-schedule   My Schedule
//   /meet/FALL/schedule      Full Schedule
//   /meet/FALL/people/12     One participant's schedule
//
// Any query string (for example a share link's ?participants=3,4) is kept
// by the caller, not by these helpers.

const VIEW_PATHS = {
  meet: '',
  mySchedule: '/my-schedule',
  fullSchedule: '/schedule',
}

// Turns a pathname into { meetCode, view, participantId }. Paths outside a
// meet give a null meetCode; unknown pages inside a meet fall back to the
// dashboard.
export function parseRoute(pathname) {
  const match = pathname.match(/^\/meet\/([^/]+)(\/.*)?$/)

  if (!match) {
    return { meetCode: null, view: 'meet', participantId: null }
  }

  const meetCode = decodeURIComponent(match[1])
  const rest = (match[2] ?? '').replace(/\/$/, '')
  const personMatch = rest.match(/^\/people\/(\d+)$/)

  if (personMatch) {
    return {
      meetCode,
      view: 'participantSchedule',
      participantId: Number.parseInt(personMatch[1], 10),
    }
  }

  const view = Object.keys(VIEW_PATHS).find((name) => VIEW_PATHS[name] === rest)

  return { meetCode, view: view ?? 'meet', participantId: null }
}

// The reverse of parseRoute.
export function buildRoutePath({ meetCode, view = 'meet', participantId = null }) {
  if (!meetCode) {
    return '/'
  }

  const base = `/meet/${encodeURIComponent(meetCode)}`

  if (view === 'participantSchedule' && participantId !== null) {
    return `${base}/people/${participantId}`
  }

  return base + (VIEW_PATHS[view] ?? '')
}

// Organizer pages live under /admin and are a separate small app; see
// components/admin/adminApp.jsx. Spectator addresses never start with /admin.
export function isAdminPath(pathname) {
  return /^\/admin(\/|$)/.test(pathname)
}

// Organizer addresses:
//   /admin                        My meets
//   /admin/new                    Create a meet
//   /admin/meet/FALL/schedule     Set up a meet, one tab per address
const ADMIN_TABS = ['schedule', 'people', 'entries', 'import', 'live', 'details']

export function parseAdminRoute(pathname) {
  const path = pathname.replace(/\/$/, '')

  if (path === '/admin/new') return { page: 'new' }

  const match = path.match(/^\/admin\/meet\/([^/]+)(?:\/([^/]+))?$/)
  if (match) {
    const tab = ADMIN_TABS.includes(match[2]) ? match[2] : 'schedule'
    return { page: 'meet', meetCode: decodeURIComponent(match[1]).toUpperCase(), tab }
  }

  return { page: 'meets' }
}

export function buildAdminPath({ page = 'meets', meetCode = null, tab = 'schedule' } = {}) {
  if (page === 'new') return '/admin/new'
  if (page === 'meet' && meetCode) return `/admin/meet/${encodeURIComponent(meetCode)}/${tab}`
  return '/admin'
}
