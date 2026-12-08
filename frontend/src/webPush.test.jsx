import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { fakeMeet, installFakeApi } from './test/fakeApi'
import { base64UrlToBytes } from './utils/webPush'

const FOLLOWED_KEY = `event-software.followed-participants.${fakeMeet.meetCode}`
const ENABLED_KEY = `event-software.alerts-enabled.${fakeMeet.meetCode}`
// Any base64url text works; the fake browser only compares bytes.
const PUBLIC_KEY = 'BAECAwQFBgcICQ'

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
  return shown
}

// A browser with a service worker and push support.
function stubPushBrowser() {
  const subscription = {
    endpoint: 'https://push.example.com/phone-1',
    options: { applicationServerKey: base64UrlToBytes(PUBLIC_KEY).buffer },
    toJSON: () => ({
      endpoint: 'https://push.example.com/phone-1',
      keys: { p256dh: 'browser-key', auth: 'browser-auth' },
    }),
    unsubscribe: vi.fn(async () => true),
  }
  let current = null
  const shown = []
  const registration = {
    showNotification: vi.fn(async (title, options) => shown.push({ title, ...options })),
    pushManager: {
      getSubscription: vi.fn(async () => current),
      subscribe: vi.fn(async () => {
        current = subscription
        return subscription
      }),
    },
  }

  vi.stubGlobal('PushManager', function PushManager() {})
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: {
      register: vi.fn(async () => registration),
      ready: Promise.resolve(registration),
    },
  })

  return { registration, shown }
}

function openMeetAt(time, { pushPublicKey = PUBLIC_KEY } = {}) {
  vi.setSystemTime(new Date(`2026-12-12T${time}-07:00`))
  localStorage.setItem('event-software.active-meet', fakeMeet.meetCode)
  localStorage.setItem(FOLLOWED_KEY, JSON.stringify([11]))
  const fetchMock = installFakeApi({ pushPublicKey })
  const user = userEvent.setup()
  render(<App />)
  return { user, fetchMock }
}

function pushRequests(fetchMock, path) {
  return fetchMock.mock.calls
    .filter(([url]) => String(url) === path)
    .map(([, options]) => JSON.parse(options.body))
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
})

afterEach(() => {
  vi.useRealTimers()
  delete navigator.serviceWorker
})

describe('web push alerts', () => {
  it('subscribes and sends the followed people to the server', async () => {
    stubNotifications('default')
    const { registration } = stubPushBrowser()
    const { user, fetchMock } = openMeetAt('07:00:00')

    await user.click(await screen.findByRole('button', { name: 'Turn on alerts' }))

    await waitFor(() =>
      expect(pushRequests(fetchMock, '/bt/push/subscriptions')).toContainEqual({
        meetCode: 'FALL',
        endpoint: 'https://push.example.com/phone-1',
        keys: { p256dh: 'browser-key', auth: 'browser-auth' },
        participantIds: [11],
      })
    )
    expect(registration.pushManager.subscribe).toHaveBeenCalledWith(
      expect.objectContaining({ userVisibleOnly: true })
    )
    expect(screen.getByRole('button', { name: 'Alerts on' }))
      .toHaveAttribute('title', expect.stringMatching(/even with BeThere closed/))
  })

  it('leaves due alerts to the server instead of notifying twice', async () => {
    const shownDirectly = stubNotifications('granted')
    const { shown } = stubPushBrowser()
    localStorage.setItem(ENABLED_KEY, 'true')
    const { fetchMock } = openMeetAt('07:00:00')

    await waitFor(() =>
      expect(pushRequests(fetchMock, '/bt/push/subscriptions')).toHaveLength(1)
    )
    expect(shown).toEqual([])
    expect(shownDirectly).toEqual([])
  })

  it('updates the server when the follow list changes', async () => {
    stubNotifications('granted')
    stubPushBrowser()
    localStorage.setItem(ENABLED_KEY, 'true')
    const { user, fetchMock } = openMeetAt('07:00:00')

    await waitFor(() =>
      expect(pushRequests(fetchMock, '/bt/push/subscriptions')).toHaveLength(1)
    )
    await user.click(screen.getAllByRole('button', { name: /Find people|Add people/ })[0])
    const picker = screen.getByRole('region', { name: 'Find people' })
    const row = within(picker).getByText('Theo Park').closest('li')
    await user.click(within(row).getByRole('button', { name: 'Follow' }))

    await waitFor(() =>
      expect(pushRequests(fetchMock, '/bt/push/subscriptions').at(-1).participantIds)
        .toEqual([11, 12])
    )
  })

  it('tells the server to stop when alerts are turned off', async () => {
    stubNotifications('granted')
    stubPushBrowser()
    localStorage.setItem(ENABLED_KEY, 'true')
    const { user, fetchMock } = openMeetAt('07:00:00')

    await user.click(await screen.findByRole('button', { name: 'Alerts on' }))

    await waitFor(() =>
      expect(pushRequests(fetchMock, '/bt/push/subscriptions/remove')).toEqual([
        { meetCode: 'FALL', endpoint: 'https://push.example.com/phone-1' },
      ])
    )
  })

  it('falls back to in-app notifications when the server has no push keys', async () => {
    stubNotifications('granted')
    const { shown, registration } = stubPushBrowser()
    localStorage.setItem(ENABLED_KEY, 'true')
    openMeetAt('08:55:00', { pushPublicKey: null })

    await waitFor(() => expect(shown).toHaveLength(1))
    expect(shown[0]).toMatchObject({ title: 'Starting in 5 min: 100m Dash', tag: 'FALL:1:soon' })
    expect(registration.pushManager.subscribe).not.toHaveBeenCalled()
  })
})

describe('web push timeouts', () => {
  it('turns in-app alerts on even if the browser never finishes subscribing', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], shouldAdvanceTime: true })
    stubNotifications('default')
    const { registration } = stubPushBrowser()
    registration.pushManager.subscribe.mockImplementation(() => new Promise(() => {}))
    const { user } = openMeetAt('07:00:00')

    await user.click(await screen.findByRole('button', { name: 'Turn on alerts' }))
    await vi.advanceTimersByTimeAsync(10_000)

    expect(await screen.findByRole('button', { name: 'Alerts on' }))
      .toHaveAttribute('title', expect.stringMatching(/Keep BeThere open/))
  })
})
