import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import App from '../App'
import ParticipantPicker from './participantPicker'
import { installFakeApi } from '../test/fakeApi'

// The fake meet has 100m Dash (9 AM, Maya), Long Jump (10:30 AM, Maya),
// and Shot Put (noon, Theo), all in Denver time.

async function openFullSchedule() {
  installFakeApi()
  const user = userEvent.setup()
  window.history.replaceState(null, '', '/meet/FALL/schedule')
  render(<App />)
  await screen.findByRole('heading', { name: 'Full Schedule' })
  return user
}

function eventNamesOnScreen() {
  return screen
    .queryAllByRole('heading', { level: 3 })
    .map((heading) => heading.textContent)
}

describe('schedule search and filters', () => {
  it('filters the Full Schedule by session', async () => {
    const user = await openFullSchedule()
    const sessions = screen.getByRole('group', { name: 'Session' })

    await user.click(within(sessions).getByRole('button', { name: 'Afternoon' }))
    expect(eventNamesOnScreen()).toEqual(['Shot Put'])
    expect(screen.getByText(/Showing 1 of 3 events/)).toBeInTheDocument()

    await user.click(within(sessions).getByRole('button', { name: 'Morning' }))
    expect(eventNamesOnScreen()).toEqual(['100m Dash', 'Long Jump'])
    // Only sessions with events get a chip.
    expect(within(sessions).queryByRole('button', { name: 'Evening' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(eventNamesOnScreen()).toEqual(['100m Dash', 'Long Jump', 'Shot Put'])
  })

  it('finds an athlete’s events by name', async () => {
    const user = await openFullSchedule()

    await user.type(screen.getByLabelText('Search the schedule'), 'theo')
    expect(eventNamesOnScreen()).toEqual(['Shot Put'])

    await user.clear(screen.getByLabelText('Search the schedule'))
    await user.type(screen.getByLabelText('Search the schedule'), 'nobody here')
    expect(eventNamesOnScreen()).toEqual([])
    expect(screen.getByText('No events match these filters.')).toBeInTheDocument()
  })

  it('hides the team menu when the meet has one team', async () => {
    await openFullSchedule()
    expect(screen.queryByLabelText('Team')).not.toBeInTheDocument()
  })
})

describe('participant picker teams', () => {
  const participants = [
    { id: 1, name: 'Noah Williams', team: 'Aurora Central' },
    { id: 2, name: 'Maya Chen', team: 'Summit High School' },
    { id: 3, name: 'Ella Ruiz', team: 'Summit High School' },
  ]

  it('browses one team at a time, alphabetized', async () => {
    const user = userEvent.setup()
    render(
      <ParticipantPicker
        participants={participants}
        followedParticipantIds={[]}
        onToggleParticipant={vi.fn()}
        onClose={vi.fn()}
      />
    )

    const teams = screen.getByRole('group', { name: 'Team' })
    await user.click(within(teams).getByRole('button', { name: 'Summit High School' }))

    const names = screen.getAllByRole('listitem').map((item) =>
      within(item).getByRole('strong', { hidden: true }).textContent
    )
    expect(names).toEqual(['Ella Ruiz', 'Maya Chen'])
    expect(within(teams).getByRole('button', { name: 'Summit High School' }))
      .toHaveAttribute('aria-pressed', 'true')
  })
})
