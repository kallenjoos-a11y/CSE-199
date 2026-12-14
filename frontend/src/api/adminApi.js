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

  return response.json()
}

export async function signOut() {
  await fetch('/bt/auth/sign-out', { method: 'POST' })
}

// The signed-in organizer, or null when nobody is signed in.
export async function getCurrentOrganizer() {
  const response = await fetch('/bt/auth/me')

  if (response.status === 401) {
    return null
  }

  if (!response.ok) {
    throw new Error('The organizer service could not be reached.')
  }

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
