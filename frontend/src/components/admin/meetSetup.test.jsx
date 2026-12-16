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
  demoFetch = createDemoFetch(vi.fn(), new Date('2026-12-08T15:00:00Z'), memoryStorage(), { readerDelayMs: 0 })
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

describe('running the meet', () => {
  async function openMeetDay() {
    window.history.replaceState({}, '', '/admin/meet/FALL/live')
    render(<AdminApp />)
    return screen.findByRole('list', { name: 'Live and upcoming events' })
  }

  function rowFor(list, name) {
    return within(list).getByText(name, { selector: 'strong' }).closest('li')
  }

  it('opens the Meet day tab', async () => {
    await openMeetDay()
    expect(screen.getByRole('link', { name: 'Meet day' })).toHaveAttribute('aria-current', 'page')
  })

  it('marks an event live, then done, then undoes it', async () => {
    const user = userEvent.setup()
    const list = await openMeetDay()
    const first = within(list).getAllByRole('listitem')[0]
    const name = within(first).getByText(/./, { selector: 'strong' }).textContent

    await user.click(within(first).getByRole('button', { name: 'Live' }))
    await within(rowFor(list, name)).findByText('Live now')

    await user.click(within(rowFor(list, name)).getByRole('button', { name: 'Done' }))
    await user.click(await screen.findByRole('button', { name: /Show done and cancelled/ }))
    const finished = screen.getByRole('list', { name: 'Done and cancelled events' })
    expect(within(rowFor(finished, name)).getByText('Done')).toBeInTheDocument()

    await user.click(within(rowFor(finished, name)).getByRole('button', { name: 'Undo' }))
    await within(rowFor(await screen.findByRole('list', { name: 'Live and upcoming events' }), name))
      .findByRole('button', { name: 'Live' })
  })

  it('adds a delay that pushes back the later events too', async () => {
    const user = userEvent.setup()
    const list = await openMeetDay()
    const rows = within(list).getAllByRole('listitem')
    const [first, second] = rows.map((row) =>
      within(row).getByText(/./, { selector: 'strong' }).textContent)

    await user.click(within(rows[0]).getByRole('button', { name: 'Running 15 more minutes late' }))

    await within(rowFor(list, first)).findByText(/^now /)
    expect(within(rowFor(list, second)).getByText(/^now /)).toBeInTheDocument()

    await user.click(within(rowFor(list, first)).getByRole('button', { name: 'On time' }))
    await within(rowFor(list, first)).findByRole('button', { name: 'Live' })
    expect(within(rowFor(list, second)).queryByText(/^now /)).not.toBeInTheDocument()
  })

  it('only delays one event when asked', async () => {
    const user = userEvent.setup()
    const list = await openMeetDay()
    const rows = within(list).getAllByRole('listitem')
    const second = within(rows[1]).getByText(/./, { selector: 'strong' }).textContent

    await user.click(screen.getByLabelText('Delays also push back every later event'))
    await user.click(within(rows[0]).getByRole('button', { name: 'Running 5 more minutes late' }))

    await within(list).findByText(/^now /)
    expect(within(rowFor(list, second)).queryByText(/^now /)).not.toBeInTheDocument()
  })

  it('asks before cancelling an event', async () => {
    const user = userEvent.setup()
    const list = await openMeetDay()
    const first = within(list).getAllByRole('listitem')[0]
    const name = within(first).getByText(/./, { selector: 'strong' }).textContent

    await user.click(within(first).getByRole('button', { name: 'Cancel' }))
    await user.click(within(first).getByRole('button', { name: 'Yes' }))

    await user.click(await screen.findByRole('button', { name: /Show done and cancelled/ }))
    const finished = screen.getByRole('list', { name: 'Done and cancelled events' })
    expect(within(rowFor(finished, name)).getByText('Cancelled')).toBeInTheDocument()
  })
})

describe('importing', () => {
  const sheet = [
    'Event\tStart\tLocation\tHeat\tAthlete\tTeam\tLane',
    '100m Dash\t9:00 AM\tMain Track\t1\tMaya Lopez\tAurora TC\t5',
    '100m Dash\t9:00 AM\tMain Track\t1\tTheo Park\t\t6',
    'Mile\tlater\tMain Track\t\t\t\t',
  ].join('\n')

  async function openImport(user) {
    await createSpringMeet(user)
    await user.click(screen.getByRole('link', { name: 'Import' }))
    return screen.findByRole('form', { name: 'Paste a spreadsheet' })
  }

  it('pastes a sheet, fixes a problem in the preview and imports it', async () => {
    const user = userEvent.setup()
    const form = await openImport(user)

    setValue('Paste from a spreadsheet or CSV file', sheet, form)
    await user.click(within(form).getByRole('button', { name: 'Preview import' }))

    const preview = await screen.findByRole('region', { name: 'Import preview' })
    expect(within(preview).getByText(/2 events, 2 people, 2 entries/)).toBeInTheDocument()
    expect(within(preview).getByText('Fix 1 problem marked in red before importing.')).toBeInTheDocument()
    expect(within(preview).getByRole('button', { name: 'Import' })).toBeDisabled()

    setValue('Start for Mile', '15:00', preview)
    await user.click(within(preview).getByRole('button', { name: 'Import' }))

    expect(await screen.findByText(/Imported 2 events, 2 people and 2 entries\./)).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Entries' }))
    expect(await screen.findAllByText('Maya Lopez')).not.toHaveLength(0)
  })

  it('skips what is already in the meet when the same sheet is imported again', async () => {
    const user = userEvent.setup()
    let form = await openImport(user)
    const fixed = sheet.replace('later', '3:00 PM')

    setValue('Paste from a spreadsheet or CSV file', fixed, form)
    await user.click(within(form).getByRole('button', { name: 'Preview import' }))
    await user.click(await screen.findByRole('button', { name: 'Import' }))
    await screen.findByText(/Imported 2 events/)

    form = screen.getByRole('form', { name: 'Paste a spreadsheet' })
    setValue('Paste from a spreadsheet or CSV file', fixed, form)
    await user.click(within(form).getByRole('button', { name: 'Preview import' }))
    await user.click(await screen.findByRole('button', { name: 'Import' }))

    expect(await screen.findByText(/Imported 0 events, 0 people and 0 entries\. 6 were already in the meet/)).toBeInTheDocument()
  })

  it('copies another meet\'s events as a starting point', async () => {
    const user = userEvent.setup()
    await openImport(user)

    const copyForm = await screen.findByRole('form', { name: 'Copy events from another meet' })
    const source = within(copyForm).getAllByRole('option').find((option) => option.textContent.includes('(FALL)'))
    await user.selectOptions(within(copyForm).getByRole('combobox'), source.value)
    await user.click(within(copyForm).getByRole('button', { name: 'Preview copy' }))

    const preview = await screen.findByRole('region', { name: 'Import preview' })
    expect(within(preview).getByText(/events, 0 people, 0 entries/)).toBeInTheDocument()
    const dates = within(preview).getAllByLabelText(/^Date for /).map((input) => input.value)
    expect(dates[0]).toBe('2027-04-10')
  })
})

describe('importing a file', () => {
  it('reads a photo of a paper schedule into the preview, with the reader notes', async () => {
    const user = userEvent.setup()
    await createSpringMeet(user)
    await user.click(screen.getByRole('link', { name: 'Import' }))

    const photo = new File(['fake'], 'heat-sheet.jpg', { type: 'image/jpeg' })
    await user.upload(await screen.findByLabelText('Choose a photo or PDF'), photo)

    const preview = await screen.findByRole('region', { name: 'Import preview' })
    expect(within(preview).getByText(/3 events, 4 people, 6 entries/)).toBeInTheDocument()
    expect(within(preview).getByText('Start time is smudged; read as 10:15.')).toBeInTheDocument()
    const notes = screen.getByRole('list', { name: 'Notes from the schedule reader' })
    expect(within(notes).getByText(/Read by Demo reader/)).toBeInTheDocument()

    await user.click(within(preview).getByRole('button', { name: 'Import' }))
    expect(await screen.findByText(/Imported 3 events, 4 people and 6 entries\./)).toBeInTheDocument()
  })


  it('reads a chosen CSV file straight into the preview', async () => {
    const user = userEvent.setup()
    await createSpringMeet(user)
    await user.click(screen.getByRole('link', { name: 'Import' }))
    await screen.findByRole('form', { name: 'Paste a spreadsheet' })

    const csv = new File(
      ['﻿Event,Start,Location,Athlete\n100m Dash,9:00 AM,Main Track,Maya Lopez\n'],
      'invite.csv',
      { type: 'text/csv' }
    )
    await user.upload(screen.getByLabelText('Choose a CSV file'), csv)

    const preview = await screen.findByRole('region', { name: 'Import preview' })
    expect(within(preview).getByText(/1 event, 1 person, 1 entry/)).toBeInTheDocument()
    expect(within(preview).getByLabelText('Event name')).toHaveValue('100m Dash')
  })

  it('explains that an Excel file needs saving as CSV', async () => {
    const user = userEvent.setup({ applyAccept: false })
    await createSpringMeet(user)
    await user.click(screen.getByRole('link', { name: 'Import' }))
    await screen.findByRole('form', { name: 'Paste a spreadsheet' })

    await user.upload(screen.getByLabelText('Choose a CSV file'), new File(['x'], 'invite.xlsx'))

    expect(await screen.findByRole('alert')).toHaveTextContent(/save or download it as CSV/)
  })
})
