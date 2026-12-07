import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { fakeMeet, installFakeApi } from './test/fakeApi'

const FOLLOWED_KEY = `event-software.followed-participants.${fakeMeet.meetCode}`
const ENABLED_KEY = `event-software.alerts-enabled.${fakeMeet.meetCode}`

// Maya Lopez (11) runs the 100m Dash at 9:00 AM Denver time.
function openMeetAt(time) {
  vi.setSystemTime(new Date(`2026-12-12T${time}-07:00`))
  localStorage.setItem('event-software.active-meet', fakeMeet.meetCode)
  localStorage.setItem(FOLLOWED_KEY, JSON.stringify([11]))
  installFakeApi()
  const user = userEvent.setup()
  render(<App />)
  return user
}

function stubNotifications(permission) {
  const shown = []
  class FakeNotification {
    static permission = permission
    static requestPermission = vi.fn(async () => {
      FakeNotification.permission = 'granted'
      return 'granted'
    })
    constructor(title, options) {
      shown.push({ title, ...options })
    }
  }
  vi.stubGlobal('Notification', FakeNotification)
  return { FakeNotification, shown }
}

beforeEach(() => {
  // Fake only the clock so user events and fetch promises still run.
  vi.useFakeTimers({ toFake: ['Date'] })
})

afterEach(() => {
  vi.useRealTimers()
})

describe('live event alerts', () => {
  it('shows a starting-soon banner and card badge for followed people', async () => {
    openMeetAt('08:55:00')

    const banner = await screen.findByRole('region', { name: 'Live alerts' })
    expect(within(banner).getByText('Starts in 5 min')).toBeInTheDocument()
    expect(within(banner).getByText('100m Dash')).toBeInTheDocument()
    expect(within(banner).getByText(/Maya Lopez/)).toBeInTheDocument()
    expect(screen.getAllByText('Starts in 5 min')).toHaveLength(2)
  })

  it('shows Live now while the event is running', async () => {
    openMeetAt('09:10:00')

    const banner = await screen.findByRole('region', { name: 'Live alerts' })
    expect(within(banner).getByText('Live now')).toBeInTheDocument()
  })

  it('shows no banner when nothing is live or starting soon', async () => {
    openMeetAt('07:00:00')

    await screen.findByRole('heading', { name: fakeMeet.name })
    expect(screen.queryByRole('region', { name: 'Live alerts' })).not.toBeInTheDocument()
  })

  it('asks for permission and then sends one notification per alert', async () => {
    const { FakeNotification, shown } = stubNotifications('default')
    const user = openMeetAt('08:55:00')

    await user.click(await screen.findByRole('button', { name: 'Turn on alerts' }))

    expect(FakeNotification.requestPermission).toHaveBeenCalledOnce()
    expect(await screen.findByRole('button', { name: 'Alerts on' }))
      .toHaveAttribute('aria-pressed', 'true')
    expect(localStorage.getItem(ENABLED_KEY)).toBe('true')
    expect(shown).toEqual([
      expect.objectContaining({
        title: 'Starting in 5 min: 100m Dash',
        body: 'Maya Lopez is up next at Main Track.',
        tag: 'FALL:1:soon',
      }),
    ])
  })

  it('does not repeat a notification after a reload', async () => {
    const { shown } = stubNotifications('granted')
    localStorage.setItem(ENABLED_KEY, 'true')
    localStorage.setItem('event-software.alerts-sent.FALL', JSON.stringify(['1:soon']))

    openMeetAt('08:55:00')

    await screen.findByRole('button', { name: 'Alerts on' })
    expect(shown).toEqual([])
  })

  it('explains when notifications are blocked', async () => {
    stubNotifications('denied')
    openMeetAt('08:55:00')

    expect(await screen.findByText(/Notifications are blocked/)).toBeInTheDocument()
  })

  it('turns alerts off again', async () => {
    stubNotifications('granted')
    localStorage.setItem(ENABLED_KEY, 'true')
    const user = openMeetAt('07:00:00')

    await user.click(await screen.findByRole('button', { name: 'Alerts on' }))

    expect(screen.getByRole('button', { name: 'Turn on alerts' }))
      .toHaveAttribute('aria-pressed', 'false')
    expect(localStorage.getItem(ENABLED_KEY)).toBeNull()
  })
})
