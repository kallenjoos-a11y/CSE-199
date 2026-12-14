import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import AdminApp from './adminApp'

const fallMeet = {
  id: 7,
  meetCode: 'FALL',
  name: 'Front Range Fall Classic',
  location: 'Aurora Sports Complex',
  startDate: '2026-12-12',
  endDate: '2026-12-12',
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

// A tiny pretend API: one organizer who runs the FALL meet.
function installFakeOrganizerApi({ signedIn = false } = {}) {
  let current = signedIn
  const fetchMock = vi.fn(async (url, init = {}) => {
    if (url === '/bt/auth/me') return current ? json({ email: 'coach@example.com' }) : new Response(null, { status: 401 })
    if (url === '/bt/auth/sign-in') {
      const { password } = JSON.parse(init.body)
      if (password !== 'right-password') {
        return json({ title: "That email and password don't match." }, 401)
      }
      current = true
      return json({ email: 'coach@example.com' })
    }
    if (url === '/bt/auth/sign-out') {
      current = false
      return new Response(null, { status: 204 })
    }
    if (url === '/bt/meet') return current ? json([fallMeet]) : new Response(null, { status: 401 })
    return new Response(null, { status: 404 })
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('organizer admin page', () => {
  it('asks a signed-out organizer to sign in', async () => {
    installFakeOrganizerApi()
    render(<AdminApp />)

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Join a meet instead' })).toHaveAttribute('href', '/')
  })

  it('shows the error for a wrong password', async () => {
    installFakeOrganizerApi()
    const user = userEvent.setup()
    render(<AdminApp />)

    await user.type(await screen.findByLabelText('Email'), 'coach@example.com')
    await user.type(screen.getByLabelText('Password'), 'wrong-password')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByRole('alert')).toHaveTextContent("That email and password don't match.")
  })

  it('signs in and lists the meets this organizer runs', async () => {
    installFakeOrganizerApi()
    const user = userEvent.setup()
    render(<AdminApp />)

    await user.type(await screen.findByLabelText('Email'), 'coach@example.com')
    await user.type(screen.getByLabelText('Password'), 'right-password')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByRole('heading', { name: 'Front Range Fall Classic' })).toBeInTheDocument()
    expect(screen.getByLabelText('Meet code FALL')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'View as spectator' })).toHaveAttribute('href', '/meet/FALL')
    expect(screen.getByText('coach@example.com')).toBeInTheDocument()
  })

  it('remembers a signed-in organizer and signs out', async () => {
    installFakeOrganizerApi({ signedIn: true })
    const user = userEvent.setup()
    render(<AdminApp />)

    expect(await screen.findByRole('heading', { name: 'My meets' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Sign out' }))

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
  })
})
