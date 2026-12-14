import { buildDemoMeets } from './demoData.js'

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

/**
 * Answers the BeThere API's read requests (/bt/...) from built-in demo data,
 * so a preview deployment works without a running .NET backend.
 * Every other request goes to the real network as usual.
 */
export function createDemoFetch(realFetch, now = new Date()) {
  const meets = buildDemoMeets(now)

  return async function demoFetch(input, init) {
    const url = new URL(
      typeof input === 'string' || input instanceof URL ? input : input.url,
      window.location.origin
    )

    if (url.origin !== window.location.origin || !url.pathname.startsWith('/bt/')) {
      return realFetch(input, init)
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
