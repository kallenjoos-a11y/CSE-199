import { DEMO_SPORTS } from './demoData.js'

// Organizer changes in preview deployments. There is no server, so changes
// live in this browser tab (sessionStorage) and vanish when the tab closes.
// The rules are a small copy of the API's: enough to try the admin pages,
// not a second backend.

const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function problem(message, status = 400) {
  return json({ title: 'One or more validation errors occurred.', errors: { '': [message] } }, status)
}

const notFound = () => new Response(null, { status: 404 })
const noContent = () => new Response(null, { status: 204 })

function nextId(items) {
  return items.reduce((max, item) => Math.max(max, item.id), 1000) + 1
}

function allItems(meets, key) {
  return meets.flatMap((demo) => demo[key])
}

function newMeetCode(meets) {
  for (;;) {
    const code = Array.from({ length: 4 }, () =>
      CODE_LETTERS[Math.floor(Math.random() * CODE_LETTERS.length)]).join('')
    if (!meets.some((demo) => demo.meet.meetCode === code)) return code
  }
}

function meetFields(body) {
  const sport = DEMO_SPORTS.find((item) => item.sport === (body.sport ?? 'track')) ?? DEMO_SPORTS[0]
  if (!body.name?.trim() || !body.location?.trim()) return { error: 'Meet name and venue are required.' }
  if (!body.startDate || !body.endDate) return { error: 'Start and end dates are required.' }
  if (body.startDate > body.endDate) return { error: 'Start date cannot be after end date.' }
  return {
    fields: {
      name: body.name.trim(),
      location: body.location.trim(),
      startDate: body.startDate,
      endDate: body.endDate,
      timeZoneId: body.timeZoneId || 'America/Denver',
      sport: sport.sport,
      detailFields: sport.fields,
    },
  }
}

function eventFields(body) {
  if (!body.name?.trim() || !body.location?.trim() || !body.startTime) {
    return { error: 'Event name, start time and location are required.' }
  }
  if (body.endTime && new Date(body.endTime) <= new Date(body.startTime)) {
    return { error: 'Event end time must be after the start time.' }
  }
  return {
    fields: {
      name: body.name.trim(),
      location: body.location.trim(),
      startTime: body.startTime,
      endTime: body.endTime ?? null,
      details: body.details ?? null,
    },
  }
}

const EVENT_STATUSES = ['scheduled', 'live', 'done', 'cancelled']
const MAX_DELAY_MINUTES = 600

// Meet day, like PUT /bt/meet/{id}/events/{id}/status: sets the status and
// delay, and with shiftLaterEvents adds the change in delay to every later
// event that is still scheduled. Returns the events that changed.
function setEventStatus(demo, eventId, body) {
  const event = demo.events.find((item) => item.id === eventId)
  if (!event) return notFound()
  const delayMinutes = Number(body.delayMinutes ?? 0)
  if (!EVENT_STATUSES.includes(body.status)) {
    return problem(`Status must be one of: ${EVENT_STATUSES.join(', ')}.`)
  }
  if (!Number.isInteger(delayMinutes) || delayMinutes < 0 || delayMinutes > MAX_DELAY_MINUTES) {
    return problem(`The delay must be between 0 and ${MAX_DELAY_MINUTES} minutes.`)
  }

  const now = new Date().toISOString()
  const delayChange = delayMinutes - (event.delayMinutes ?? 0)
  const changed = [event]
  Object.assign(event, { status: body.status, delayMinutes, statusUpdatedAt: now })

  if (body.shiftLaterEvents && delayChange !== 0) {
    for (const other of demo.events) {
      if (other === event || (other.status ?? 'scheduled') !== 'scheduled') continue
      if (new Date(other.startTime) <= new Date(event.startTime)) continue
      const shifted = Math.min(MAX_DELAY_MINUTES, Math.max(0, (other.delayMinutes ?? 0) + delayChange))
      if (shifted === (other.delayMinutes ?? 0)) continue
      Object.assign(other, { delayMinutes: shifted, statusUpdatedAt: now })
      changed.push(other)
    }
  }

  return json(changed)
}

// Returns a Response for an organizer change, or null when the request is
// not one (so the read handlers can answer it).
export function handleDemoWrite(meets, method, path, body) {
  if (method === 'POST' && path === '/bt/meet') {
    const { fields, error } = meetFields(body)
    if (error) return problem(error)
    const meet = {
      id: nextId(meets.map((demo) => demo.meet)),
      meetCode: newMeetCode(meets),
      isPublished: false,
      ...fields,
    }
    meets.push({ meet, events: [], participants: [], registrations: [] })
    return json(meet, 201)
  }

  const meetMatch = path.match(/^\/bt\/meet\/(\d+)(\/.*)?$/)
  if (!meetMatch || method === 'GET') return null

  const demo = meets.find((item) => item.meet.id === Number(meetMatch[1]))
  if (!demo) return notFound()
  const rest = meetMatch[2] ?? ''
  const meetId = demo.meet.id

  if (rest === '' && method === 'PUT') {
    const { fields, error } = meetFields(body)
    if (error) return problem(error)
    Object.assign(demo.meet, fields)
    return json(demo.meet)
  }

  if (rest === '/published' && method === 'PUT') {
    demo.meet.isPublished = Boolean(body.isPublished)
    return json(demo.meet)
  }

  const statusMatch = rest.match(/^\/events\/(\d+)\/status$/)
  if (statusMatch && method === 'PUT') {
    return setEventStatus(demo, Number(statusMatch[1]), body)
  }

  const itemMatch = rest.match(/^\/(events|participants|registrations)(?:\/(\d+))?$/)
  if (!itemMatch) return notFound()
  const [, kind, idText] = itemMatch
  const list = demo[kind]
  const index = idText ? list.findIndex((item) => item.id === Number(idText)) : -1
  if (idText && index < 0) return notFound()

  if (method === 'DELETE') {
    const [removed] = list.splice(index, 1)
    // Deleting an event or a person removes their entries too, like the database.
    if (kind === 'events') demo.registrations = demo.registrations.filter((entry) => entry.eventId !== removed.id)
    if (kind === 'participants') demo.registrations = demo.registrations.filter((entry) => entry.participantId !== removed.id)
    return noContent()
  }

  if (kind === 'events') {
    const { fields, error } = eventFields(body)
    if (error) return problem(error)
    if (method === 'POST') {
      const event = {
        id: nextId(allItems(meets, 'events')),
        meetId,
        status: 'scheduled',
        delayMinutes: 0,
        statusUpdatedAt: null,
        ...fields,
      }
      list.push(event)
      return json(event, 201)
    }
    Object.assign(list[index], fields)
    return json(list[index])
  }

  if (kind === 'participants') {
    if (!body.name?.trim()) return problem('Participant name is required.')
    const fields = { name: body.name.trim(), team: body.team?.trim() || null }
    if (method === 'POST') {
      const person = { id: nextId(allItems(meets, 'participants')), meetId, ...fields }
      list.push(person)
      return json(person, 201)
    }
    Object.assign(list[index], fields)
    return json(list[index])
  }

  // Registrations (entries): create, or change details only.
  if (method === 'POST') {
    const inMeet =
      demo.participants.some((person) => person.id === body.participantId) &&
      demo.events.some((event) => event.id === body.eventId)
    if (!inMeet) return notFound()
    if (list.some((entry) => entry.participantId === body.participantId && entry.eventId === body.eventId)) {
      return new Response('"This participant is already registered for this event."', { status: 409 })
    }
    const entry = {
      id: nextId(allItems(meets, 'registrations')),
      participantId: body.participantId,
      eventId: body.eventId,
      details: body.details ?? null,
    }
    list.push(entry)
    return json(entry, 201)
  }

  list[index].details = body.details ?? null
  return json(list[index])
}
