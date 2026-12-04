import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import App from './App'
import { fakeMeet, installFakeApi } from './test/fakeApi'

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
