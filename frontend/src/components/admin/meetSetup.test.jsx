import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import AdminApp from './adminApp'
import { createDemoFetch } from '../../demo/demoApi'

// The preview's in-memory API doubles as the backend here, signed in as the
// demo organizer, so these tests walk the real screens end to end.
function memoryStorage() {
  const values = new Map([['bethere.demo.organizer-signed-in', 'true']])
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key),
  }
}

let demoFetch

beforeEach(() => {
  demoFetch = createDemoFetch(vi.fn(), new Date('2026-12-08T15:00:00Z'), memoryStorage())
  vi.stubGlobal('fetch', demoFetch)
})

function setValue(label, value, container = document.body) {
  fireEvent.change(within(container).getByLabelText(label), { target: { value } })
}

async function createSpringMeet(user) {
  window.history.replaceState({}, '', '/admin')
  render(<AdminApp />)

  await user.click(await screen.findByRole('link', { name: 'Create meet' }))
  expect(await screen.findByRole('heading', { name: 'Create a meet' })).toBeInTheDocument()

  setValue('Meet name', 'Spring Invite')
  setValue('Venue', 'Pine Field')
  setValue('First day', '2027-04-10')
  setValue('Time zone', 'America/Denver')
  await user.click(screen.getByRole('button', { name: 'Create meet' }))

  return screen.findByRole('heading', { name: 'Spring Invite' })
}

describe('building a meet', () => {
  it('creates a draft meet and opens its schedule', async () => {
    const user = userEvent.setup()
    await createSpringMeet(user)

    expect(screen.getByText('Draft · only you can see it')).toBeInTheDocument()
    expect(window.location.pathname).toMatch(/^\/admin\/meet\/[A-Z0-9]{4}\/schedule$/)
    expect(screen.getByRole('link', { name: 'Schedule' })).toHaveAttribute('aria-current', 'page')
  })

  it('adds an event at the meet time and shows its heat', async () => {
    const user = userEvent.setup()
    await createSpringMeet(user)

    const form = screen.getByRole('form', { name: 'Add event' })
    setValue('Event', '100m Dash', form)
    setValue('Starts', '09:30', form)
    setValue('Where', 'Main Track', form)
    setValue('Heat', '2', form)
    await user.click(within(form).getByRole('button', { name: 'Add event' }))

    expect(await screen.findByText('100m Dash', { selector: 'strong' })).toBeInTheDocument()
    expect(screen.getByText('9:30 AM')).toBeInTheDocument()
    expect(screen.getByText('Main Track · Heat 2 · 0 entries')).toBeInTheDocument()

    const code = window.location.pathname.split('/')[3]
    const meet = await (await demoFetch(`/bt/meet/code/${code}`)).json()
    const [event] = await (await demoFetch(`/bt/meet/${meet.id}/events`)).json()
    // April in Denver is daylight time.
    expect(event.startTime).toBe('2027-04-10T09:30:00-06:00')
  })

  it('adds a person, enters them in an event with a lane, and publishes', async () => {
    const user = userEvent.setup()
    await createSpringMeet(user)

    const eventForm = screen.getByRole('form', { name: 'Add event' })
    setValue('Event', '200m Dash', eventForm)
    setValue('Starts', '10:00', eventForm)
    setValue('Where', 'Main Track', eventForm)
    await user.click(within(eventForm).getByRole('button', { name: 'Add event' }))
    await screen.findByText('200m Dash', { selector: 'strong' })

    await user.click(screen.getByRole('link', { name: 'People' }))
    const personForm = await screen.findByRole('form', { name: 'Add person' })
    setValue('Name', 'Maya Lopez', personForm)
    setValue('Team (optional)', 'Aurora TC', personForm)
    await user.click(within(personForm).getByRole('button', { name: 'Add person' }))
    expect(await screen.findByText('Aurora TC · 0 events')).toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: 'Entries' }))
    const entryForm = await screen.findByRole('form', { name: 'Add to event' })
    await user.selectOptions(within(entryForm).getByLabelText('Person'), 'Maya Lopez (Aurora TC)')
    setValue('Lane', '4', entryForm)
    await user.click(within(entryForm).getByRole('button', { name: 'Add to event' }))

    const detailsForm = await screen.findByRole('form', { name: 'Details for Maya Lopez' })
    expect(within(detailsForm).getByLabelText('Lane')).toHaveValue(4)

    await user.click(screen.getByRole('button', { name: 'Publish' }))
    expect(await screen.findByText('Published')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Unpublish' })).toBeInTheDocument()
  })

  it('asks before deleting an event', async () => {
    const user = userEvent.setup()
    await createSpringMeet(user)

    const form = screen.getByRole('form', { name: 'Add event' })
    setValue('Event', 'Long Jump', form)
    setValue('Starts', '11:00', form)
    setValue('Where', 'Pit A', form)
    await user.click(within(form).getByRole('button', { name: 'Add event' }))
    await screen.findByText('Long Jump', { selector: 'strong' })

    await user.click(screen.getByRole('button', { name: 'Delete' }))
    await user.click(screen.getByRole('button', { name: 'Yes' }))

    expect(await screen.findByText('No events yet. Add the first one above.')).toBeInTheDocument()
  })
})
