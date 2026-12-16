// Meet import drafts: one shape for everything that fills a meet (see
// docs/meet-import-draft.schema.json). A pasted spreadsheet and a copied meet
// become a draft here; the paper-schedule AI agent will make the same shape.
// The organizer edits the draft in the preview, then the API saves it.

import { toZonedInputs } from './zonedTime'

// ---------------------------------------------------------------------------
// Reading pasted text

// Splits pasted text into rows of cells. Excel and Google Sheets copy with
// tabs; a .csv file uses commas (or semicolons in some countries). Quoted
// cells may hold the delimiter, quotes ("") and line breaks.
export function parseDelimited(text) {
  const firstLine = text.split(/\r?\n/).find((line) => line.trim() !== '') ?? ''
  const delimiter = firstLine.includes('\t')
    ? '\t'
    : (firstLine.split(';').length > firstLine.split(',').length ? ';' : ',')

  const rows = []
  let row = []
  let cell = ''
  let quoted = false

  for (let index = 0; index < text.length; index++) {
    const char = text[index]
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') {
        cell += '"'
        index++
      } else if (char === '"') {
        quoted = false
      } else {
        cell += char
      }
    } else if (char === '"' && cell.trim() === '') {
      quoted = true
      cell = ''
    } else if (char === delimiter) {
      row.push(cell.trim())
      cell = ''
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[index + 1] === '\n') index++
      row.push(cell.trim())
      rows.push(row)
      row = []
      cell = ''
    } else {
      cell += char
    }
  }
  row.push(cell.trim())
  rows.push(row)

  return rows.filter((cells) => cells.some((value) => value !== ''))
}

// ---------------------------------------------------------------------------
// Choosing a file

const MAX_FILE_BYTES = 5_000_000

// Spreadsheet files are read as text in the browser. Excel's own .xlsx is a
// zipped format, so it needs saving as CSV first.
export function checkImportFile(file) {
  const name = file.name.toLowerCase()
  if (/\.(xlsx|xls|numbers|ods)$/.test(name)) {
    return `${file.name} is a spreadsheet file. In Excel, Numbers or Google Sheets, save or download it as CSV, then choose that file.`
  }
  if (!/\.(csv|tsv|txt)$/.test(name)) {
    return `${file.name} isn't a CSV file. Choose a .csv, .tsv or .txt file.`
  }
  if (file.size > MAX_FILE_BYTES) {
    return `${file.name} is too big. Import files can be up to 5 MB.`
  }
  return null
}

// Photos and PDFs of paper schedules go to the schedule reader (Claude) on
// the server instead. iPhones usually send JPEGs from the browser; a HEIC
// file only arrives when it was saved to Files first.
const SCHEDULE_FILE = /\.(jpe?g|png|gif|webp|pdf)$/
const MAX_SCHEDULE_BYTES = 20_000_000

export function isScheduleFile(file) {
  const name = file.name.toLowerCase()
  return SCHEDULE_FILE.test(name) || /\.(heic|heif)$/.test(name) ||
    file.type === 'application/pdf' || file.type.startsWith('image/')
}

export function checkScheduleFile(file) {
  const name = file.name.toLowerCase()
  if (/\.(heic|heif)$/.test(name) || /hei[cf]/.test(file.type)) {
    return `${file.name} is an iPhone HEIC photo. Export it as a JPEG (or set Camera > Formats to Most Compatible) and choose it again.`
  }
  if (!SCHEDULE_FILE.test(name) && file.type !== 'application/pdf' && !/^image\/(jpeg|png|gif|webp)$/.test(file.type)) {
    return `${file.name} isn't a photo or PDF. Choose a JPEG, PNG or PDF of the schedule.`
  }
  if (file.size > MAX_SCHEDULE_BYTES) {
    return `${file.name} is too big. Photos and PDFs can be up to 20 MB.`
  }
  return null
}

// What to tell the organizer while the reader works. People wait more
// patiently when they can see something is happening and roughly how long.
export function readingMessage(seconds) {
  if (seconds < 15) return 'Reading your schedule. Most take 10 to 30 seconds.'
  if (seconds < 45) return 'Still reading. Long schedules and messy photos take a bit longer.'
  return 'Still working. The AI service is busy, so BeThere is trying again automatically.'
}

// The reader's answer, shaped like every other draft for the preview.
export function draftFromReader(answer) {
  const draft = answer?.draft ?? {}
  return {
    events: (draft.events ?? []).map((event) => ({
      key: event.key,
      name: event.name ?? '',
      date: event.date ?? '',
      start: event.start ?? '',
      end: event.end ?? null,
      location: event.location ?? '',
      details: event.details ?? null,
      warnings: event.warnings ?? [],
    })),
    people: (draft.people ?? []).map((person) => ({
      key: person.key,
      name: person.name ?? '',
      team: person.team ?? null,
      warnings: person.warnings ?? [],
    })),
    entries: (draft.entries ?? []).map((entry) => ({
      personKey: entry.personKey,
      eventKey: entry.eventKey,
      details: entry.details ?? null,
      warnings: entry.warnings ?? [],
    })),
  }
}

// ---------------------------------------------------------------------------
// Matching headers

const normalize = (text) => String(text ?? '').toLowerCase().replace(/[^a-z0-9]/g, '')

// Header words for each column, most specific first. A sport's own detail
// fields (Heat, Lane, Studio...) are matched before these.
const HEADER_WORDS = {
  event: ['event', 'eventname', 'race', 'discipline', 'routine', 'session'],
  date: ['date', 'day', 'eventdate'],
  start: ['start', 'starttime', 'time', 'begins', 'begin', 'starts'],
  end: ['end', 'endtime', 'finish', 'ends', 'until'],
  location: ['location', 'venue', 'where', 'area', 'field', 'court', 'pool', 'room', 'site', 'place', 'stage'],
  name: ['name', 'athlete', 'athletename', 'participant', 'person', 'competitor', 'dancer', 'gymnast', 'swimmer', 'runner', 'player', 'fullname', 'entrant'],
  firstName: ['first', 'firstname', 'givenname'],
  lastName: ['last', 'lastname', 'surname', 'familyname'],
  team: ['team', 'school', 'club', 'teamname', 'affiliation', 'org', 'organization'],
}

// Which column holds what: { event: 0, start: 2, details: { heat: 4 } }.
export function matchHeaders(headerCells, detailFields = []) {
  const columns = { details: {} }
  const used = new Set()

  headerCells.forEach((header, index) => {
    const word = normalize(header)
    const field = detailFields.find((item) =>
      normalize(item.label) === word || normalize(item.key) === word)
    if (field && !(field.key in columns.details)) {
      columns.details[field.key] = index
      used.add(index)
    }
  })

  for (const [column, words] of Object.entries(HEADER_WORDS)) {
    for (const word of words) {
      const index = headerCells.findIndex((header, at) => !used.has(at) && normalize(header) === word)
      if (index >= 0) {
        columns[column] = index
        used.add(index)
        break
      }
    }
  }

  columns.ignored = headerCells
    .map((header, index) => ({ header, index }))
    .filter(({ header, index }) => !used.has(index) && header !== '')
    .map(({ header }) => header)

  return columns
}

// ---------------------------------------------------------------------------
// Reading dates and times

const pad = (value) => String(value).padStart(2, '0')

// '2026-12-12', '12/12/2026', '12/12/26', '12/12' (the meet's year), or
// 'Dec 12'. Returns 'yyyy-MM-dd' or null.
export function parseDate(text, meetStartDate) {
  const value = String(text ?? '').trim()
  if (!value) return null
  const year = Number(String(meetStartDate ?? '').slice(0, 4)) || new Date().getFullYear()

  let match = value.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)
  if (match) return checkDate(Number(match[1]), Number(match[2]), Number(match[3]))

  match = value.match(/^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?$/)
  if (match) {
    const fullYear = match[3] ? (match[3].length === 2 ? 2000 + Number(match[3]) : Number(match[3])) : year
    return checkDate(fullYear, Number(match[1]), Number(match[2]))
  }

  const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
  match = value.toLowerCase().match(/([a-z]{3})[a-z]*\.?\s+(\d{1,2})(?:,?\s+(\d{4}))?/)
  if (match && months.includes(match[1])) {
    return checkDate(match[3] ? Number(match[3]) : year, months.indexOf(match[1]) + 1, Number(match[2]))
  }

  return null
}

function checkDate(year, month, day) {
  const date = new Date(Date.UTC(year, month - 1, day))
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null
  return `${year}-${pad(month)}-${pad(day)}`
}

// '9:00', '9:00 AM', '9am', '9.30pm', '14:30', '0930', or a spreadsheet
// time like '9:00:00 AM'. Returns 24-hour 'HH:mm' or null.
export function parseTime(text) {
  const value = String(text ?? '').trim().toLowerCase().replace(/\s+/g, '')
  if (!value) return null

  const match = value.match(/^(\d{1,2})(?:[:.](\d{2}))?(?::\d{2})?(a|am|a\.m\.|p|pm|p\.m\.)?$/) ??
    value.match(/^(\d{2})(\d{2})()$/)
  if (!match) return null

  let hour = Number(match[1])
  const minute = Number(match[2] ?? 0)
  const period = match[3] ?? ''
  if (minute > 59) return null
  if (period.startsWith('p') && hour < 12) hour += 12
  if (period.startsWith('a') && hour === 12) hour = 0
  if (hour > 23 || (period && Number(match[1]) > 12)) return null
  return `${pad(hour)}:${pad(minute)}`
}

// ---------------------------------------------------------------------------
// Spreadsheet rows -> draft

function readDetails(fields, columns, cells, warnings) {
  const details = {}
  for (const field of fields) {
    const index = columns.details[field.key]
    if (index === undefined) continue
    const raw = String(cells[index] ?? '').trim()
    if (raw === '') continue
    if (field.type === 'Number') {
      const number = Number(raw.replace(/^#/, ''))
      if (Number.isInteger(number) && number >= 1) details[field.key] = number
      else warnings.push(`${field.label} "${raw}" is not a whole number, so it was left out.`)
    } else {
      details[field.key] = raw.slice(0, 50)
    }
  }
  return Object.keys(details).length > 0 ? details : null
}

function addWarning(item, warning) {
  if (!item.warnings.includes(warning)) item.warnings.push(warning)
}

// One row per entry (person in event). A row with only event columns adds an
// event; a row with only a name adds a person. Returns { draft, columns,
// error }: error is set when the text can't be read at all.
export function draftFromSpreadsheet(text, meet) {
  const rows = parseDelimited(text)
  if (rows.length < 2) {
    return { draft: null, error: 'Paste a header row and at least one row below it.' }
  }

  const fields = meet.detailFields ?? []
  const eventFields = fields.filter((field) => field.level === 'Event')
  const entryFields = fields.filter((field) => field.level === 'Registration')
  const columns = matchHeaders(rows[0], fields)
  const hasName = columns.name !== undefined || columns.firstName !== undefined || columns.lastName !== undefined

  if (columns.event === undefined && !hasName) {
    return {
      draft: null,
      columns,
      error: 'No Event or Name column was found. Check that the first row has the column names.',
    }
  }

  const draft = { events: [], people: [], entries: [] }
  const eventsByKey = new Map()
  const peopleByKey = new Map()
  const cell = (cells, column) => (columns[column] === undefined ? '' : String(cells[columns[column]] ?? '').trim())
  const multiDay = meet.startDate !== meet.endDate

  rows.slice(1).forEach((cells, rowIndex) => {
    const line = rowIndex + 2
    let eventItem = null
    let person = null

    const eventName = cell(cells, 'event')
    if (eventName) {
      const warnings = []
      const dateText = cell(cells, 'date')
      const startText = cell(cells, 'start')
      const endText = cell(cells, 'end')
      let date = parseDate(dateText, meet.startDate)
      const start = parseTime(startText)
      const end = parseTime(endText)

      if (!dateText) {
        date = meet.startDate
        if (multiDay) warnings.push('No date given, so it is on the first day.')
      } else if (!date) {
        warnings.push(`Row ${line}: couldn't read the date "${dateText}".`)
      }
      if (!start) warnings.push(startText ? `Row ${line}: couldn't read the start time "${startText}".` : `Row ${line}: no start time.`)
      if (endText && !end) warnings.push(`Row ${line}: couldn't read the end time "${endText}", so it was left out.`)
      if (start && end && end <= start) warnings.push(`Row ${line}: the end time ${endText} is not after the start, so it was left out.`)
      if (date && (date < meet.startDate || date > meet.endDate)) warnings.push('This date is outside the meet days.')

      const details = readDetails(eventFields, columns, cells, warnings)
      const key = [normalize(eventName), date ?? dateText, start ?? startText].join('|')
      eventItem = eventsByKey.get(key)

      if (!eventItem) {
        let location = cell(cells, 'location')
        if (!location) {
          location = meet.location
          warnings.push(`No location, so it is at ${meet.location}.`)
        }
        eventItem = {
          key: `e${eventsByKey.size + 1}`,
          name: eventName,
          date: date ?? dateText,
          start: start ?? startText,
          end: end && start && end > start ? end : null,
          location,
          details,
          warnings,
        }
        eventsByKey.set(key, eventItem)
        draft.events.push(eventItem)
      } else {
        for (const warning of warnings) addWarning(eventItem, warning)
      }
    }

    const fullName = cell(cells, 'name') ||
      [cell(cells, 'firstName'), cell(cells, 'lastName')].filter(Boolean).join(' ')
    if (fullName) {
      const team = cell(cells, 'team') || null
      const key = `${normalize(fullName)}|${normalize(team)}`
      person = peopleByKey.get(key)
      if (!person) {
        const warnings = fullName.includes(',')
          ? [`Check the name order: "${fullName}" looks like Last, First.`]
          : []
        person = { key: `p${peopleByKey.size + 1}`, name: fullName, team, warnings }
        peopleByKey.set(key, person)
        draft.people.push(person)
      }
    }

    if (eventItem && person) {
      const warnings = []
      const details = readDetails(entryFields, columns, cells, warnings)
      const existing = draft.entries.find((entry) =>
        entry.personKey === person.key && entry.eventKey === eventItem.key)
      if (existing) {
        addWarning(existing, `Row ${line} lists ${person.name} in this event again.`)
      } else {
        draft.entries.push({ personKey: person.key, eventKey: eventItem.key, details, warnings })
      }
    }
  })

  return { draft, columns, error: null }
}

// ---------------------------------------------------------------------------
// Another meet's events -> draft (copy a meet as a template)

function addDays(date, days) {
  const [year, month, day] = date.split('-').map(Number)
  const moved = new Date(Date.UTC(year, month - 1, day + days))
  return `${moved.getUTCFullYear()}-${pad(moved.getUTCMonth() + 1)}-${pad(moved.getUTCDate())}`
}

function daysBetween(fromDate, toDate) {
  const toUtc = (date) => {
    const [year, month, day] = date.split('-').map(Number)
    return Date.UTC(year, month - 1, day)
  }
  return Math.round((toUtc(toDate) - toUtc(fromDate)) / 86_400_000)
}

// The other meet's events, moved so its first day lands on this meet's
// first day, at the same clock times. Details carry over when the sports
// match. People and entries are not copied: a template is the schedule.
export function draftFromMeetEvents(sourceMeet, sourceEvents, meet) {
  const shift = daysBetween(sourceMeet.startDate, meet.startDate)
  const sameSport = (sourceMeet.sport ?? 'track') === (meet.sport ?? 'track')

  const events = [...sourceEvents]
    .sort((first, second) => new Date(first.startTime) - new Date(second.startTime))
    .map((event, index) => {
      const start = toZonedInputs(event.startTime, sourceMeet.timeZoneId)
      const end = event.endTime ? toZonedInputs(event.endTime, sourceMeet.timeZoneId) : null
      const warnings = []
      if (event.details && !sameSport) warnings.push('Details were left out because the sports differ.')
      const date = addDays(start.date, shift)
      if (date > meet.endDate) warnings.push('This date is after the last meet day.')
      return {
        key: `e${index + 1}`,
        name: event.name,
        date,
        start: start.time,
        end: end && end.date === start.date ? end.time : null,
        location: event.location,
        details: sameSport ? event.details ?? null : null,
        warnings,
      }
    })

  return { events, people: [], entries: [] }
}

// ---------------------------------------------------------------------------
// Checking a draft before saving (the same rules as the API)

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const TIME_PATTERN = /^\d{1,2}:\d{2}$/

// Problems that stop the import, keyed like the API: 'events.e2' -> [...].
export function findDraftProblems(draft) {
  const problems = {}
  const add = (key, message) => {
    problems[key] = [...(problems[key] ?? []), message]
  }

  for (const event of draft.events) {
    const at = `events.${event.key}`
    if (!event.name?.trim()) add(at, 'Event name is required.')
    if (!event.location?.trim()) add(at, 'Location is required.')
    if (!DATE_PATTERN.test(event.date ?? '')) add(at, 'Date must look like 2026-12-12.')
    if (!TIME_PATTERN.test(event.start ?? '')) add(at, 'Start time is required.')
    if (event.end && !TIME_PATTERN.test(event.end)) add(at, 'End time must look like 09:45.')
    if (event.end && TIME_PATTERN.test(event.start ?? '') && event.end.padStart(5, '0') <= event.start.padStart(5, '0')) {
      add(at, 'End time must be after the start time.')
    }
  }

  for (const person of draft.people) {
    if (!person.name?.trim()) add(`people.${person.key}`, 'Name is required.')
  }

  return problems
}

export function countProblems(problems) {
  return Object.values(problems).reduce((total, list) => total + list.length, 0)
}

// The draft as the API takes it: warnings stay in the preview.
export function draftForApi(draft) {
  return {
    events: draft.events.map(({ key, name, date, start, end, location, details }) => ({
      key, name: name.trim(), date, start, end: end || null, location: location.trim(), details: details ?? null,
    })),
    people: draft.people.map(({ key, name, team }) => ({ key, name: name.trim(), team: team?.trim() || null })),
    entries: draft.entries.map(({ personKey, eventKey, details }) => ({ personKey, eventKey, details: details ?? null })),
  }
}
