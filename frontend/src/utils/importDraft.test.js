import { describe, expect, it } from 'vitest'
import {
  checkImportFile,
  checkScheduleFile,
  draftFromReader,
  isScheduleFile,
  readingMessage,
  draftForApi,
  draftFromMeetEvents,
  draftFromSpreadsheet,
  findDraftProblems,
  matchHeaders,
  parseDate,
  parseDelimited,
  parseTime,
} from './importDraft'

const trackMeet = {
  id: 1,
  name: 'Spring Invite',
  location: 'Pine Field',
  startDate: '2027-04-10',
  endDate: '2027-04-11',
  timeZoneId: 'America/Denver',
  sport: 'track',
  detailFields: [
    { key: 'heat', label: 'Heat', level: 'Event', type: 'Number' },
    { key: 'lane', label: 'Lane', level: 'Registration', type: 'Number' },
  ],
}

describe('parseDelimited', () => {
  it('reads tabs from a spreadsheet copy', () => {
    expect(parseDelimited('Event\tName\n100m\tMaya\n')).toEqual([['Event', 'Name'], ['100m', 'Maya']])
  })

  it('reads CSV with quoted commas, quotes and blank lines', () => {
    expect(parseDelimited('Event,Name\n"Relay, 4x100","Maya ""M"" Lopez"\n\n')).toEqual([
      ['Event', 'Name'],
      ['Relay, 4x100', 'Maya "M" Lopez'],
    ])
  })

  it('reads semicolon-separated files', () => {
    expect(parseDelimited('Event;Name\r\n100m;Maya')).toEqual([['Event', 'Name'], ['100m', 'Maya']])
  })
})

describe('matchHeaders', () => {
  it('matches loose header names and the sport\'s own fields', () => {
    const columns = matchHeaders(['Event Name', 'Start Time', 'Athlete', 'School', 'Heat #', 'LANE', 'Coach'], trackMeet.detailFields)
    expect(columns).toMatchObject({ event: 0, start: 1, name: 2, team: 3, details: { heat: 4, lane: 5 } })
    expect(columns.ignored).toEqual(['Coach'])
  })
})

describe('parseDate and parseTime', () => {
  it('reads common date styles in the meet year', () => {
    expect(parseDate('2027-04-10', '2027-04-10')).toBe('2027-04-10')
    expect(parseDate('4/11/2027', '2027-04-10')).toBe('2027-04-11')
    expect(parseDate('4/11', '2027-04-10')).toBe('2027-04-11')
    expect(parseDate('Apr 11', '2027-04-10')).toBe('2027-04-11')
    expect(parseDate('Saturday', '2027-04-10')).toBeNull()
    expect(parseDate('2/30/2027', '2027-04-10')).toBeNull()
  })

  it('reads 12- and 24-hour times', () => {
    expect(parseTime('9:00')).toBe('09:00')
    expect(parseTime('9:30 AM')).toBe('09:30')
    expect(parseTime('2pm')).toBe('14:00')
    expect(parseTime('12:15 PM')).toBe('12:15')
    expect(parseTime('12:15 am')).toBe('00:15')
    expect(parseTime('14:30')).toBe('14:30')
    expect(parseTime('0930')).toBe('09:30')
    expect(parseTime('9:00:00 AM')).toBe('09:00')
    expect(parseTime('noonish')).toBeNull()
    expect(parseTime('13pm')).toBeNull()
  })
})

describe('draftFromSpreadsheet', () => {
  const sheet = [
    'Event\tDate\tStart\tLocation\tHeat\tAthlete\tTeam\tLane',
    '100m Dash\t4/10\t9:00 AM\tMain Track\t1\tMaya Lopez\tAurora TC\t5',
    '100m Dash\t4/10\t9:00 AM\tMain Track\t1\tTheo Park\t\t6',
    'Long Jump\t4/11\t10:30\t\t\tMaya Lopez\tAurora TC\t',
    'Mile\t4/10\tlater\tMain Track',
    '\t\t\t\t\tSam Patel\tPine HS',
  ].join('\n')

  it('turns one row per entry into events, people and entries', () => {
    const { draft, error } = draftFromSpreadsheet(sheet, trackMeet)

    expect(error).toBeNull()
    expect(draft.events.map((event) => [event.name, event.date, event.start, event.details])).toEqual([
      ['100m Dash', '2027-04-10', '09:00', { heat: 1 }],
      ['Long Jump', '2027-04-11', '10:30', null],
      ['Mile', '2027-04-10', 'later', null],
    ])
    expect(draft.people.map((person) => [person.name, person.team])).toEqual([
      ['Maya Lopez', 'Aurora TC'],
      ['Theo Park', null],
      ['Sam Patel', 'Pine HS'],
    ])
    expect(draft.entries.map((entry) => [entry.personKey, entry.eventKey, entry.details])).toEqual([
      ['p1', 'e1', { lane: 5 }],
      ['p2', 'e1', { lane: 6 }],
      ['p1', 'e2', null],
    ])
  })

  it('warns about guesses and flags what must be fixed', () => {
    const { draft } = draftFromSpreadsheet(sheet, trackMeet)

    expect(draft.events[1].location).toBe('Pine Field')
    expect(draft.events[1].warnings).toContain('No location, so it is at Pine Field.')
    expect(draft.events[2].warnings).toContain('Row 5: couldn\'t read the start time "later".')
    expect(findDraftProblems(draft)).toEqual({ 'events.e3': ['Start time is required.'] })
  })

  it('warns about an end before the start and a Last, First name', () => {
    const { draft } = draftFromSpreadsheet('Event,Start,End,Location,Name\nMile,3:30 PM,3:00 PM,Track,"Lopez, Maya"', trackMeet)
    expect(draft.events[0].end).toBeNull()
    expect(draft.events[0].warnings).toContain('Row 2: the end time 3:00 PM is not after the start, so it was left out.')
    expect(draft.people[0].warnings).toEqual(['Check the name order: "Lopez, Maya" looks like Last, First.'])
  })

  it('joins first and last name columns', () => {
    const { draft } = draftFromSpreadsheet('First,Last,Event,Time\nAva,Brooks,60m,8am', trackMeet)
    expect(draft.people[0].name).toBe('Ava Brooks')
    expect(draft.entries).toHaveLength(1)
  })

  it('explains when there is nothing it can use', () => {
    expect(draftFromSpreadsheet('just one line', trackMeet).error).toMatch(/header row/)
    expect(draftFromSpreadsheet('Coach,Bus\nA,B', trackMeet).error).toMatch(/No Event or Name column/)
  })

  it('leaves warnings out of what is sent to the API', () => {
    const { draft } = draftFromSpreadsheet(sheet, trackMeet)
    const sent = draftForApi(draft)
    expect(sent.events[0]).not.toHaveProperty('warnings')
    expect(sent.entries[0]).toEqual({ personKey: 'p1', eventKey: 'e1', details: { lane: 5 } })
  })
})

describe('draftFromMeetEvents', () => {
  it('moves another meet\'s events to this meet\'s days at the same clock times', () => {
    const lastYear = { ...trackMeet, startDate: '2026-04-11', endDate: '2026-04-12' }
    const events = [
      { name: 'Long Jump', startTime: '2026-04-12T10:30:00-06:00', endTime: null, location: 'Field A', details: null },
      { name: '100m Dash', startTime: '2026-04-11T09:00:00-06:00', endTime: '2026-04-11T09:45:00-06:00', location: 'Main Track', details: { heat: 2 } },
    ]

    const draft = draftFromMeetEvents(lastYear, events, trackMeet)

    expect(draft.events.map((event) => [event.name, event.date, event.start, event.end, event.details])).toEqual([
      ['100m Dash', '2027-04-10', '09:00', '09:45', { heat: 2 }],
      ['Long Jump', '2027-04-11', '10:30', null, null],
    ])
    expect(draft.people).toEqual([])
  })
})

describe('checkImportFile', () => {
  const file = (name, size = 100) => ({ name, size })

  it('takes CSV, TSV and text files', () => {
    expect(checkImportFile(file('meet.csv'))).toBeNull()
    expect(checkImportFile(file('Meet.TSV'))).toBeNull()
    expect(checkImportFile(file('meet.txt'))).toBeNull()
  })

  it('explains what to do with other files', () => {
    expect(checkImportFile(file('meet.xlsx'))).toMatch(/save or download it as CSV/)
    expect(checkImportFile(file('photo.jpg'))).toMatch(/Choose a .csv, .tsv or .txt file/)
    expect(checkImportFile(file('huge.csv', 6_000_000))).toMatch(/up to 5 MB/)
  })
})

describe('paper schedule files', () => {
  const file = (name, type = '', size = 1000) => ({ name, type, size })

  it('sends photos and PDFs to the schedule reader, and spreadsheets to the parser', () => {
    expect(isScheduleFile(file('heat-sheet.PDF'))).toBe(true)
    expect(isScheduleFile(file('IMG_0001.jpg', 'image/jpeg'))).toBe(true)
    expect(isScheduleFile(file('IMG_0001.HEIC'))).toBe(true)
    expect(isScheduleFile(file('entries.csv', 'text/csv'))).toBe(false)
  })

  it('explains HEIC photos, other types and big files', () => {
    expect(checkScheduleFile(file('schedule.png', 'image/png'))).toBeNull()
    expect(checkScheduleFile(file('IMG_0001.HEIC'))).toContain('JPEG')
    expect(checkScheduleFile(file('notes.docx'))).toContain("isn't a photo or PDF")
    expect(checkScheduleFile(file('scan.pdf', 'application/pdf', 30_000_000))).toContain('too big')
  })

  it('shapes the reader answer like any other draft', () => {
    const draft = draftFromReader({
      draft: {
        events: [{ key: 'e1', name: 'Mile', date: '2027-04-10', start: '09:00', location: 'Track', warnings: ['Smudged.'] }],
        people: [{ key: 'p1', name: 'Ava Thompson' }],
        entries: [{ personKey: 'p1', eventKey: 'e1', details: { lane: 3 } }],
      },
    })

    expect(draft.events[0]).toMatchObject({ end: null, details: null, warnings: ['Smudged.'] })
    expect(draft.people[0]).toEqual({ key: 'p1', name: 'Ava Thompson', team: null, warnings: [] })
    expect(findDraftProblems(draft)).toEqual({})
    expect(draftForApi(draft).entries[0]).toEqual({ personKey: 'p1', eventKey: 'e1', details: { lane: 3 } })
  })
})

describe('reading status', () => {
  it('reassures the organizer the longer the reader takes', () => {
    expect(readingMessage(3)).toMatch(/10 to 30 seconds/)
    expect(readingMessage(20)).toMatch(/^Still reading/)
    expect(readingMessage(60)).toMatch(/trying again automatically/)
  })
})
