import { buildDemoMeets } from './demoData.js'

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

function readJsonBody(init) {
  try {
    return JSON.parse(init?.body ?? '{}')
  } catch {
    return {}
  }
}

/**
 * Answers the BeThere API's read requests (/bt/...) from built-in demo data,
 * so a preview deployment works without a running .NET backend.
 * Every other request goes to the real network as usual.
 */
export function createDemoFetch(realFetch, now = new Date(), storage = window.sessionStorage) {
  const meets = buildDemoMeets(now)
  const isSignedIn = () => storage.getItem(SIGNED_IN_KEY) === 'true'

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

    const codeMatch = url.pathname.match(/^\/bt\/meet\/code\/([^/]+)$/)
    if (codeMatch) {
      const code = decodeURIComponent(codeMatch[1]).trim().toUpperCase()
      const demo = meets.find((item) => item.meet.meetCode === code)
      return demo ? jsonResponse(demo.meet) : new Response(null, { status: 404 })
    }

    const listMatch = url.pathname.match(
      /^\/bt\/meet\/(\d+)\/(events|participants|registrations)$/
    )
    if (listMatch) {
      const demo = meets.find((item) => item.meet.id === Number(listMatch[1]))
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
