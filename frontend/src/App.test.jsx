import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { fakeEvents, fakeMeet, installFakeApi } from './test/fakeApi'

const ACTIVE_MEET_KEY = 'event-software.active-meet'
const FOLLOWED_KEY = `event-software.followed-participants.${fakeMeet.meetCode}`

function renderApp() {
  const user = userEvent.setup()
  render(<App />)
  return user
}

async function joinMeet(user, code = 'FALL') {
  await user.type(screen.getByLabelText('Meet code'), code)
  await user.click(screen.getByRole('button', { name: 'Join meet' }))
  await screen.findByRole('heading', { name: fakeMeet.name })
}

async function followFromPicker(user, participantName) {
  await user.click(screen.getAllByRole('button', { name: /Find people|Add people/ })[0])
  const picker = screen.getByRole('region', { name: 'Find people' })
  const row = within(picker).getByText(participantName).closest('li')
  await user.click(within(row).getByRole('button', { name: 'Follow' }))
  await user.click(within(picker).getByRole('button', { name: 'Done' }))
}

function eventNamesOnScreen() {
  return screen
    .getAllByRole('heading', { level: 3 })
    .map((heading) => heading.textContent)
}

describe('joining a meet', () => {
  it('joins with a valid code and shows the dashboard', async () => {
    installFakeApi()
    const user = renderApp()

    await joinMeet(user, '  fall ')

    expect(screen.getByText('You are not following anyone yet.')).toBeInTheDocument()
    expect(window.location.pathname).toBe('/meet/FALL')
    expect(localStorage.getItem(ACTIVE_MEET_KEY)).toBe('FALL')
  })

  it('asks for a code when the field is blank', async () => {
    const fetchMock = installFakeApi()
    const user = renderApp()

    await user.type(screen.getByLabelText('Meet code'), '   ')
    await user.click(screen.getByRole('button', { name: 'Join meet' }))

    expect(screen.getByRole('alert')).toHaveTextContent('Enter a meet code.')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('explains when no meet matches the code', async () => {
    installFakeApi()
    const user = renderApp()

    await user.type(screen.getByLabelText('Meet code'), 'NOPE')
    await user.click(screen.getByRole('button', { name: 'Join meet' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No meet found with that code.'
    )
    expect(localStorage.getItem(ACTIVE_MEET_KEY)).toBeNull()
  })

  it('shows an error when the server cannot be reached', async () => {
    installFakeApi({ failing: true })
    const user = renderApp()

    await user.type(screen.getByLabelText('Meet code'), 'FALL')
    await user.click(screen.getByRole('button', { name: 'Join meet' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The meet service could not be reached.'
    )
  })
})

describe('following participants', () => {
  it('shows only followed participants’ events on the dashboard and My Schedule', async () => {
    installFakeApi()
    const user = renderApp()
    await joinMeet(user)

    await followFromPicker(user, 'Maya Lopez')

    const myPeople = screen.getByRole('region', { name: 'My People' })
    expect(within(myPeople).getByRole('button', { name: 'Maya Lopez' })).toBeInTheDocument()
    expect(within(myPeople).queryByText('Theo Park')).not.toBeInTheDocument()
    expect(screen.getByText('2 events')).toBeInTheDocument()
    expect(eventNamesOnScreen()).toEqual(['100m Dash', 'Long Jump'])
    expect(JSON.parse(localStorage.getItem(FOLLOWED_KEY))).toEqual([11])

    await user.click(
      within(screen.getByRole('navigation', { name: 'Meet views' }))
        .getByRole('button', { name: 'My Schedule' })
    )

    expect(screen.getByRole('heading', { name: 'My Schedule' })).toBeInTheDocument()
    expect(eventNamesOnScreen()).toEqual(['100m Dash', 'Long Jump'])
  })

  it('prompts the spectator to follow someone on an empty My Schedule', async () => {
    installFakeApi()
    const user = renderApp()
    await joinMeet(user)

    await user.click(
      within(screen.getByRole('navigation', { name: 'Meet views' }))
        .getByRole('button', { name: 'My Schedule' })
    )

    expect(
      screen.getByText('Select at least one participant to see their schedule.')
    ).toBeInTheDocument()
  })

  it('unfollows from the participant menu', async () => {
    installFakeApi()
    const user = renderApp()
    await joinMeet(user)
    await followFromPicker(user, 'Maya Lopez')

    await user.click(screen.getByRole('button', { name: 'Options for Maya Lopez' }))
    await user.click(screen.getByRole('button', { name: 'Unfollow' }))

    expect(screen.getByText('You are not following anyone yet.')).toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem(FOLLOWED_KEY))).toEqual([])
  })

  it('searches the participant picker by name or team', async () => {
    installFakeApi()
    const user = renderApp()
    await joinMeet(user)

    await user.click(screen.getAllByRole('button', { name: 'Find people' })[0])
    const picker = screen.getByRole('region', { name: 'Find people' })
    await user.type(within(picker).getByLabelText('Search participants'), 'aurora')

    expect(within(picker).getByText('Maya Lopez')).toBeInTheDocument()
    expect(within(picker).queryByText('Theo Park')).not.toBeInTheDocument()

    await user.clear(within(picker).getByLabelText('Search participants'))
    await user.type(within(picker).getByLabelText('Search participants'), 'zzz')
    expect(within(picker).getByText('No matching participants.')).toBeInTheDocument()
  })
})

describe('browsing schedules', () => {
  it('lists every event in start-time order on the Full Schedule', async () => {
    installFakeApi()
    const user = renderApp()
    await joinMeet(user)

    await user.click(
      within(screen.getByRole('navigation', { name: 'Meet views' }))
        .getByRole('button', { name: 'Full Schedule' })
    )

    expect(screen.getByRole('heading', { name: 'Full Schedule' })).toBeInTheDocument()
    expect(eventNamesOnScreen()).toEqual(['100m Dash', 'Long Jump', 'Shot Put'])
  })

  it('opens a participant’s individual schedule from the Full Schedule', async () => {
    installFakeApi()
    const user = renderApp()
    await joinMeet(user)
    await user.click(
      within(screen.getByRole('navigation', { name: 'Meet views' }))
        .getByRole('button', { name: 'Full Schedule' })
    )

    await user.click(screen.getByRole('button', { name: /Theo Park/ }))

    expect(screen.getByRole('heading', { name: 'Theo Park' })).toBeInTheDocument()
    expect(screen.getByText('Team not listed')).toBeInTheDocument()
    expect(eventNamesOnScreen()).toEqual(['Shot Put'])
  })

  it('returns to the schedule it was opened from with the back link', async () => {
    installFakeApi()
    const user = renderApp()
    await joinMeet(user)
    await user.click(
      within(screen.getByRole('navigation', { name: 'Meet views' }))
        .getByRole('button', { name: 'Full Schedule' })
    )
    await user.click(screen.getByRole('button', { name: /Theo Park/ }))

    await user.click(screen.getByRole('button', { name: /^Back to Full Schedule/ }))

    expect(screen.getByRole('heading', { name: 'Full Schedule' })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/meet/FALL/schedule')
  })

  it('follows a participant from their individual schedule', async () => {
    installFakeApi()
    const user = renderApp()
    await joinMeet(user)
    await user.click(
      within(screen.getByRole('navigation', { name: 'Meet views' }))
        .getByRole('button', { name: 'Full Schedule' })
    )
    await user.click(screen.getByRole('button', { name: /Theo Park/ }))

    await user.click(screen.getByRole('button', { name: 'Options for Theo Park' }))
    await user.click(screen.getByRole('button', { name: 'Follow' }))

    expect(JSON.parse(localStorage.getItem(FOLLOWED_KEY))).toEqual([12])
  })
})

describe('returning to a meet', () => {
  it('restores the last meet and followed participants after a reload', async () => {
    installFakeApi()
    localStorage.setItem(ACTIVE_MEET_KEY, 'FALL')
    localStorage.setItem(FOLLOWED_KEY, JSON.stringify([12]))

    render(<App />)

    expect(screen.getByText('Loading meet...')).toBeInTheDocument()
    await screen.findByRole('heading', { name: fakeMeet.name })
    const myPeople = screen.getByRole('region', { name: 'My People' })
    expect(within(myPeople).getByRole('button', { name: 'Theo Park' })).toBeInTheDocument()
  })

  it('returns to the join screen if the saved meet no longer exists', async () => {
    installFakeApi()
    localStorage.setItem(ACTIVE_MEET_KEY, 'GONE')

    render(<App />)

    expect(await screen.findByRole('button', { name: 'Join meet' })).toBeInTheDocument()
    expect(localStorage.getItem(ACTIVE_MEET_KEY)).toBeNull()
  })

  it('opens My Schedule for the people in a shared link', async () => {
    installFakeApi()
    window.history.replaceState({}, '', '/meet/FALL?participants=12')

    render(<App />)

    expect(await screen.findByRole('heading', { name: 'My Schedule' })).toBeInTheDocument()
    expect(eventNamesOnScreen()).toEqual(['Shot Put'])
  })

  it('ignores shared participant IDs that are not in the meet', async () => {
    installFakeApi()
    window.history.replaceState({}, '', '/meet/FALL?participants=999')

    render(<App />)

    await screen.findByRole('heading', { name: fakeMeet.name })
    expect(screen.getByText('You are not following anyone yet.')).toBeInTheDocument()
  })

  it('leaves the meet from the meet menu', async () => {
    installFakeApi()
    const user = renderApp()
    await joinMeet(user)

    await user.click(screen.getByRole('button', { name: 'Open meet menu' }))
    await user.click(screen.getByRole('button', { name: 'Leave meet' }))

    expect(screen.getByRole('button', { name: 'Join meet' })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/')
    expect(localStorage.getItem(ACTIVE_MEET_KEY)).toBeNull()
  })
})

function viewsNav() {
  return within(screen.getByRole('navigation', { name: 'Meet views' }))
}

async function goBack() {
  await act(async () => {
    window.history.back()
    await new Promise((resolve) => window.addEventListener('popstate', resolve, { once: true }))
  })
}

describe('views in the address bar', () => {
  it('gives each view its own address', async () => {
    installFakeApi()
    const user = renderApp()
    await joinMeet(user)

    await user.click(viewsNav().getByRole('button', { name: 'My Schedule' }))
    expect(window.location.pathname).toBe('/meet/FALL/my-schedule')

    await user.click(viewsNav().getByRole('button', { name: 'Full Schedule' }))
    expect(window.location.pathname).toBe('/meet/FALL/schedule')

    await user.click(screen.getByRole('button', { name: /Theo Park/ }))
    expect(window.location.pathname).toBe('/meet/FALL/people/12')
    expect(document.title).toBe(`Theo Park · ${fakeMeet.name} · BeThere`)

    await user.click(viewsNav().getByRole('button', { name: 'Dashboard' }))
    expect(window.location.pathname).toBe('/meet/FALL')
  })

  it('steps back through visited views with the browser Back button', async () => {
    installFakeApi()
    const user = renderApp()
    await joinMeet(user)
    await user.click(viewsNav().getByRole('button', { name: 'Full Schedule' }))
    await user.click(screen.getByRole('button', { name: /Theo Park/ }))

    await goBack()
    expect(screen.getByRole('heading', { name: 'Full Schedule' })).toBeInTheDocument()

    await goBack()
    expect(screen.getByText('You are not following anyone yet.')).toBeInTheDocument()
    expect(window.location.pathname).toBe('/meet/FALL')
  })

  it('reopens the same view after a reload', async () => {
    installFakeApi()
    window.history.replaceState({ bethere: true }, '', '/meet/FALL/schedule')

    render(<App />)

    expect(await screen.findByRole('heading', { name: 'Full Schedule' })).toBeInTheDocument()
  })

  it('opens a participant directly and goes back to the dashboard', async () => {
    installFakeApi()
    window.history.replaceState({}, '', '/meet/FALL/people/12')
    const user = userEvent.setup()
    render(<App />)

    expect(await screen.findByRole('heading', { name: 'Theo Park' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /^Back to Dashboard/ }))
    expect(screen.getByText('You are not following anyone yet.')).toBeInTheDocument()
    expect(window.location.pathname).toBe('/meet/FALL')
  })

  it('remembers where a participant was opened from after a reload', async () => {
    installFakeApi()
    window.history.replaceState({ bethere: true, from: 'fullSchedule' }, '', '/meet/FALL/people/12')

    render(<App />)

    expect(
      await screen.findByRole('button', { name: /^Back to Full Schedule/ })
    ).toBeInTheDocument()
  })

  it('replaces addresses that do not match a page', async () => {
    installFakeApi()
    window.history.replaceState({}, '', '/meet/FALL/people/999')

    render(<App />)

    await screen.findByText('You are not following anyone yet.')
    expect(window.location.pathname).toBe('/meet/FALL')
  })

  it('shows the join screen with a message for an unknown meet address', async () => {
    installFakeApi()
    window.history.replaceState({}, '', '/meet/GONE/schedule')

    render(<App />)

    expect(await screen.findByRole('alert')).toHaveTextContent('No meet found with that code.')
  })

  it('keeps shared people across views and reloads without saving them', async () => {
    installFakeApi()
    window.history.replaceState({}, '', '/meet/FALL?participants=12')
    const user = userEvent.setup()
    const { unmount } = render(<App />)
    await screen.findByRole('heading', { name: 'My Schedule' })
    expect(window.location.pathname).toBe('/meet/FALL/my-schedule')

    await user.click(viewsNav().getByRole('button', { name: 'Dashboard' }))
    expect(window.location.search).toBe('?participants=12')

    unmount()
    render(<App />)

    const myPeople = await screen.findByRole('region', { name: 'My People' })
    expect(within(myPeople).getByRole('button', { name: 'Theo Park' })).toBeInTheDocument()
    expect(localStorage.getItem(FOLLOWED_KEY)).toBeNull()
  })
})

describe('sharing everyone you follow', () => {
  it('copies one link with every followed person', async () => {
    installFakeApi()
    localStorage.setItem(ACTIVE_MEET_KEY, 'FALL')
    localStorage.setItem(FOLLOWED_KEY, JSON.stringify([11, 12]))
    window.history.replaceState({}, '', '/meet/FALL')
    const user = userEvent.setup()
    const writeText = vi.spyOn(navigator.clipboard, 'writeText')
    render(<App />)

    const myPeople = await screen.findByRole('region', { name: 'My People' })
    await user.click(within(myPeople).getByRole('button', { name: 'Share all' }))

    expect(writeText).toHaveBeenCalledWith(
      `${window.location.origin}/meet/FALL?participants=11%2C12`
    )
    expect(within(myPeople).getByRole('status')).toHaveTextContent('Link copied')
  })

  it('hides Share all when following only one person', async () => {
    installFakeApi()
    localStorage.setItem(ACTIVE_MEET_KEY, 'FALL')
    localStorage.setItem(FOLLOWED_KEY, JSON.stringify([11]))
    window.history.replaceState({}, '', '/meet/FALL')
    render(<App />)

    const myPeople = await screen.findByRole('region', { name: 'My People' })
    expect(within(myPeople).queryByRole('button', { name: 'Share all' })).toBeNull()
  })

  it('shows a shared group and follows all of them in one tap', async () => {
    installFakeApi()
    window.history.replaceState({}, '', '/meet/FALL?participants=11,12')
    const user = userEvent.setup()
    render(<App />)

    await screen.findByRole('heading', { name: 'My Schedule' })
    expect(eventNamesOnScreen()).toEqual(['100m Dash', 'Long Jump', 'Shot Put'])
    const banner = screen.getByRole('region', { name: 'Shared schedule' })
    expect(banner).toHaveTextContent('Maya Lopez and Theo Park')

    await user.click(within(banner).getByRole('button', { name: 'Follow all 2' }))

    expect(JSON.parse(localStorage.getItem(FOLLOWED_KEY))).toEqual([11, 12])
    expect(screen.queryByRole('region', { name: 'Shared schedule' })).toBeNull()
    expect(window.location.pathname).toBe('/meet/FALL/my-schedule')
    expect(window.location.search).toBe('')
    expect(eventNamesOnScreen()).toEqual(['100m Dash', 'Long Jump', 'Shot Put'])
  })

  it('adds shared people to an existing follow list without losing anyone', async () => {
    installFakeApi()
    localStorage.setItem(FOLLOWED_KEY, JSON.stringify([11]))
    window.history.replaceState({}, '', '/meet/FALL?participants=12')
    const user = userEvent.setup()
    render(<App />)

    const banner = await screen.findByRole('region', { name: 'Shared schedule' })
    await user.click(within(banner).getByRole('button', { name: 'Follow' }))

    expect(JSON.parse(localStorage.getItem(FOLLOWED_KEY))).toEqual([11, 12])
  })

  it('goes back to your own people without saving the shared ones', async () => {
    installFakeApi()
    localStorage.setItem(FOLLOWED_KEY, JSON.stringify([11]))
    window.history.replaceState({}, '', '/meet/FALL?participants=12')
    const user = userEvent.setup()
    render(<App />)

    await screen.findByRole('heading', { name: 'My Schedule' })
    expect(eventNamesOnScreen()).toEqual(['Shot Put'])

    await user.click(screen.getByRole('button', { name: 'Show my people' }))

    expect(eventNamesOnScreen()).toEqual(['100m Dash', 'Long Jump'])
    expect(window.location.search).toBe('')
    expect(JSON.parse(localStorage.getItem(FOLLOWED_KEY))).toEqual([11])
  })

  it('keeps your own follow list when you follow someone during a shared visit', async () => {
    installFakeApi()
    localStorage.setItem(FOLLOWED_KEY, JSON.stringify([11]))
    window.history.replaceState({}, '', '/meet/FALL?participants=12')
    const user = userEvent.setup()
    render(<App />)

    await screen.findByRole('heading', { name: 'My Schedule' })
    await user.click(viewsNav().getByRole('button', { name: 'Dashboard' }))
    const theoRow = within(screen.getByRole('region', { name: 'My People' }))
      .getByRole('button', { name: 'Options for Theo Park' })
      .closest('li')
    await user.click(within(theoRow).getByRole('button', { name: 'Options for Theo Park' }))
    await user.click(within(theoRow).getByRole('button', { name: 'Follow' }))

    expect(JSON.parse(localStorage.getItem(FOLLOWED_KEY))).toEqual([11, 12])
    const banner = screen.getByRole('region', { name: 'Shared schedule' })
    expect(banner).toHaveTextContent('You already follow everyone here.')
  })
})

describe('sport-specific details', () => {
  it('shows the heat on the event and each person’s lane on the Full Schedule', async () => {
    installFakeApi()
    const user = renderApp()
    await joinMeet(user)
    await user.click(
      within(screen.getByRole('navigation', { name: 'Meet views' }))
        .getByRole('button', { name: 'Full Schedule' })
    )

    const sprint = screen.getByRole('heading', { name: '100m Dash' }).closest('article')
    expect(within(sprint).getByText('Heat 2')).toBeInTheDocument()
    expect(within(sprint).getByText('Lane 5')).toBeInTheDocument()

    // Events without details show no empty Heat or Lane.
    const longJump = screen.getByRole('heading', { name: 'Long Jump' }).closest('article')
    expect(within(longJump).queryByText(/Heat|Lane/)).not.toBeInTheDocument()
  })

  it('joins heat and lane on one line on an individual schedule', async () => {
    installFakeApi()
    const user = renderApp()
    await joinMeet(user)
    await user.click(
      within(screen.getByRole('navigation', { name: 'Meet views' }))
        .getByRole('button', { name: 'Full Schedule' })
    )

    await user.click(screen.getAllByRole('button', { name: /Maya Lopez/ })[0])

    const sprint = screen.getByRole('heading', { name: '100m Dash' }).closest('article')
    expect(within(sprint).getByText('Heat 2 · Lane 5')).toBeInTheDocument()
  })
})

describe('organizers viewing a meet', () => {
  async function openMeetMenu(user) {
    await user.click(screen.getByRole('button', { name: 'Open meet menu' }))
    return screen.getByRole('complementary', { name: 'Meet menu' })
  }

  it('offers signed-in organizers a way back to the organizer view', async () => {
    localStorage.setItem('bethere.organizer-signed-in', 'true')
    installFakeApi({ organizerEmail: 'coach@example.com' })
    const user = renderApp()
    await joinMeet(user)

    const menu = await openMeetMenu(user)
    const backLink = await within(menu).findByRole('link', { name: 'Back to organizer view' })

    expect(backLink).toHaveAttribute('href', '/admin')
    // It sits right above Leave meet.
    expect(backLink.nextElementSibling).toBe(
      within(menu).getByRole('button', { name: 'Leave meet' })
    )
  })

  it('never asks the server about spectators who have not signed in', async () => {
    const fetchMock = installFakeApi()
    const user = renderApp()
    await joinMeet(user)

    const menu = await openMeetMenu(user)

    expect(within(menu).queryByRole('link', { name: 'Back to organizer view' })).toBeNull()
    expect(fetchMock.mock.calls.map(([url]) => String(url))).not.toContain('/bt/auth/me')
  })

  it('hides the link once the organizer session has ended', async () => {
    localStorage.setItem('bethere.organizer-signed-in', 'true')
    installFakeApi()
    const user = renderApp()
    await joinMeet(user)

    const menu = await openMeetMenu(user)

    await vi.waitFor(() =>
      expect(localStorage.getItem('bethere.organizer-signed-in')).toBeNull()
    )
    expect(within(menu).queryByRole('link', { name: 'Back to organizer view' })).toBeNull()
  })
})

describe('meet day', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('picks up organizer changes when the viewer comes back to the tab', async () => {
    // The morning of the meet, before anything has started.
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-12T08:00:00-07:00'))
    let events = fakeEvents
    installFakeApi({ getEvents: () => events })
    const user = renderApp()
    await joinMeet(user)
    await user.click(
      within(screen.getByRole('navigation', { name: 'Meet views' }))
        .getByRole('button', { name: 'Full Schedule' })
    )
    expect(screen.queryByText('Cancelled')).not.toBeInTheDocument()

    events = fakeEvents.map((event) => event.id === 2
      ? { ...event, status: 'cancelled' }
      : event.id === 3
        ? { ...event, delayMinutes: 15 }
        : event)
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'))
    })

    expect(await screen.findByText('Cancelled')).toBeInTheDocument()
    expect(screen.getByText(/Running 15 min late · now 12:15/)).toBeInTheDocument()
  })
})
