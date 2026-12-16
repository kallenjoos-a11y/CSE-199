import { buildDemoMeets, DEMO_SPORTS } from './demoData.js'
import { handleDemoWrite } from './demoAdmin.js'
import { demoReadSchedule } from './demoScheduleReader.js'

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

// The preview's pretend organizer. Same as the Development seeder's demo
// account, so the sign-in hint matches on a developer's machine too.
export const DEMO_ORGANIZER = { email: 'demo@bethere.test', password: 'bethere-demo' }
const SIGNED_IN_KEY = 'bethere.demo.organizer-signed-in'
// Organizer edits, kept for this browser tab so they survive moving between
// the organizer pages and the spectator view (a full page load).
const MEETS_KEY = 'bethere.demo.meets'

function readJsonBody(init) {
  try {
    return JSON.parse(init?.body ?? '{}')
  } catch {
    return {}
  }
}

function readSavedMeets(storage) {
  try {
    const saved = storage.getItem(MEETS_KEY)
    return saved ? JSON.parse(saved) : null
  } catch {
    return null
  }
}

/**
 * Answers the BeThere API's read requests (/bt/...) from built-in demo data,
 * so a preview deployment works without a running .NET backend.
 * Every other request goes to the real network as usual.
 */
export function createDemoFetch(
  realFetch,
  now = new Date(),
  storage = window.sessionStorage,
  { readerDelayMs = 1500 } = {}
) {
  const meets = readSavedMeets(storage) ?? buildDemoMeets(now)
  const isSignedIn = () => storage.getItem(SIGNED_IN_KEY) === 'true'
  // Drafts are hidden from spectators, as on the real server.
  const canSee = (meet) => meet.isPublished !== false || isSignedIn()

  return async function demoFetch(input, init) {
    const url = new URL(
      typeof input === 'string' || input instanceof URL ? input : input.url,
      window.location.origin
    )

    if (url.origin !== window.location.origin || !url.pathname.startsWith('/bt/')) {
      return realFetch(input, init)
    }

    const method = (init?.method ?? 'GET').toUpperCase()

    // Organizer sign-in, remembered for this browser tab only.
    if (url.pathname === '/bt/auth/sign-in' && method === 'POST') {
      const { email = '', password = '' } = readJsonBody(init)
      if (
        email.trim().toLowerCase() === DEMO_ORGANIZER.email &&
        password === DEMO_ORGANIZER.password
      ) {
        storage.setItem(SIGNED_IN_KEY, 'true')
        return jsonResponse({ email: DEMO_ORGANIZER.email })
      }
      return jsonResponse({ title: "That email and password don't match." }, 401)
    }

    if (url.pathname === '/bt/auth/sign-out' && method === 'POST') {
      storage.removeItem(SIGNED_IN_KEY)
      return new Response(null, { status: 204 })
    }

    if (url.pathname === '/bt/auth/me') {
      return isSignedIn()
        ? jsonResponse({ email: DEMO_ORGANIZER.email })
        : new Response(null, { status: 401 })
    }

    // "My meets": the demo organizer runs every demo meet.
    if (url.pathname === '/bt/meet' && method === 'GET') {
      return isSignedIn()
        ? jsonResponse(meets.map((item) => item.meet))
        : new Response(null, { status: 401 })
    }

    if (url.pathname === '/bt/sports') {
      return jsonResponse(DEMO_SPORTS)
    }

    // Reading a paper schedule: a canned answer, after a pause like the real one.
    const readerMatch = url.pathname.match(/^\/bt\/meet\/(\d+)\/import\/(reader|read)$/)
    if (readerMatch) {
      if (!isSignedIn()) return new Response(null, { status: 401 })
      const demo = meets.find((item) => item.meet.id === Number(readerMatch[1]))
      if (!demo) return new Response(null, { status: 404 })
      if (readerMatch[2] === 'reader') {
        return jsonResponse({ available: true, name: 'Demo reader (no AI call)' })
      }
      const file = init?.body instanceof FormData ? init.body.get('file') : null
      if (readerDelayMs > 0) await new Promise((resolve) => setTimeout(resolve, readerDelayMs))
      return jsonResponse(demoReadSchedule(demo.meet, file?.name))
    }

    if (method !== 'GET' && url.pathname.startsWith('/bt/meet')) {
      if (!isSignedIn()) return new Response(null, { status: 401 })
      const response = handleDemoWrite(meets, method, url.pathname, readJsonBody(init))
      if (response) {
        storage.setItem(MEETS_KEY, JSON.stringify(meets))
        return response
      }
    }

    const codeMatch = url.pathname.match(/^\/bt\/meet\/code\/([^/]+)$/)
    if (codeMatch) {
      const code = decodeURIComponent(codeMatch[1]).trim().toUpperCase()
      const demo = meets.find((item) => item.meet.meetCode === code)
      return demo && canSee(demo.meet) ? jsonResponse(demo.meet) : new Response(null, { status: 404 })
    }

    const listMatch = url.pathname.match(
      /^\/bt\/meet\/(\d+)\/(events|participants|registrations)$/
    )
    if (listMatch) {
      const demo = meets.find((item) => item.meet.id === Number(listMatch[1]))
      if (demo && !canSee(demo.meet)) return new Response(null, { status: 404 })
      return demo ? jsonResponse(demo[listMatch[2]]) : jsonResponse([])
    }

    return new Response(null, { status: 404 })
  }
}

export function installDemoApi() {
  window.fetch = createDemoFetch(window.fetch.bind(window))
  console.info(
    'BeThere demo mode: using built-in demo data. Try meet codes FALL, LIVE, or DNCE.'
  )
}
