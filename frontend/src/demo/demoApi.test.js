import { describe, expect, it, vi } from 'vitest'
import { createDemoFetch } from './demoApi.js'

describe('demo API', () => {
  const realFetch = vi.fn(async () => new Response('real'))
  const demoFetch = createDemoFetch(realFetch, new Date('2026-12-08T15:00:00Z'))

  it('finds the FALL meet by code, ignoring case and spaces', async () => {
    const response = await demoFetch('/bt/meet/code/%20fall%20')
    const meet = await response.json()

    expect(meet.name).toBe('Front Range Fall Classic')
  })

  it('returns 404 for an unknown meet code', async () => {
    const response = await demoFetch('/bt/meet/code/NOPE')
    expect(response.status).toBe(404)
  })

  it('serves events, participants, and registrations for a meet', async () => {
    const meet = await (await demoFetch('/bt/meet/code/FALL')).json()
    const events = await (await demoFetch(`/bt/meet/${meet.id}/events`)).json()
    const participants = await (
      await demoFetch(`/bt/meet/${meet.id}/participants`)
    ).json()
    const registrations = await (
      await demoFetch(`/bt/meet/${meet.id}/registrations`)
    ).json()

    expect(events).toHaveLength(10)
    expect(events[0]).toMatchObject({
      name: '100m Dash',
      startTime: '2026-12-12T09:00:00-07:00',
      endTime: '2026-12-12T09:45:00-07:00',
    })
    expect(events[1]).toMatchObject({
      startTime: '2026-12-12T10:30:00-07:00',
      endTime: '2026-12-12T11:15:00-07:00',
    })
    expect(participants.map((p) => p.name)).toContain('Maya Chen')

    const eventIds = new Set(events.map((e) => e.id))
    const participantIds = new Set(participants.map((p) => p.id))
    expect(registrations).toHaveLength(12)
    for (const registration of registrations) {
      expect(eventIds.has(registration.eventId)).toBe(true)
      expect(participantIds.has(registration.participantId)).toBe(true)
    }
  })

  it('schedules the LIVE meet around the current time', async () => {
    const meet = await (await demoFetch('/bt/meet/code/LIVE')).json()
    const events = await (await demoFetch(`/bt/meet/${meet.id}/events`)).json()

    expect(events[0].startTime).toBe('2026-12-08T14:40:00.000Z')
    expect(events[1].startTime).toBe('2026-12-08T15:05:00.000Z')
  })

  it('passes non-API requests to the real network', async () => {
    await demoFetch('/sw.js')
    expect(realFetch).toHaveBeenCalledWith('/sw.js', undefined)
  })
})

describe('demo organizer sign-in', () => {
  function memoryStorage() {
    const values = new Map()
    return {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, String(value)),
      removeItem: (key) => values.delete(key),
    }
  }

  function post(demoFetch, path, body) {
    return demoFetch(path, { method: 'POST', body: JSON.stringify(body) })
  }

  it('signs in with the demo account and lists the demo meets', async () => {
    const demoFetch = createDemoFetch(vi.fn(), new Date('2026-12-08T15:00:00Z'), memoryStorage())

    expect((await demoFetch('/bt/auth/me')).status).toBe(401)
    expect((await demoFetch('/bt/meet')).status).toBe(401)

    const signIn = await post(demoFetch, '/bt/auth/sign-in', {
      email: ' Demo@BeThere.test ',
      password: 'bethere-demo',
    })
    expect(signIn.status).toBe(200)

    const meets = await (await demoFetch('/bt/meet')).json()
    expect(meets.map((meet) => meet.meetCode)).toEqual(['FALL', 'LIVE', 'DNCE'])
  })

  it('refuses a wrong password and forgets the organizer after sign-out', async () => {
    const demoFetch = createDemoFetch(vi.fn(), new Date(), memoryStorage())

    const wrong = await post(demoFetch, '/bt/auth/sign-in', {
      email: 'demo@bethere.test',
      password: 'nope',
    })
    expect(wrong.status).toBe(401)

    await post(demoFetch, '/bt/auth/sign-in', {
      email: 'demo@bethere.test',
      password: 'bethere-demo',
    })
    await post(demoFetch, '/bt/auth/sign-out', {})
    expect((await demoFetch('/bt/auth/me')).status).toBe(401)
  })
})

describe('demo organizer changes', () => {
  function memoryStorage() {
    const values = new Map()
    return {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, String(value)),
      removeItem: (key) => values.delete(key),
    }
  }

  async function signedInFetch(storage = memoryStorage()) {
    const demoFetch = createDemoFetch(vi.fn(), new Date('2026-12-08T15:00:00Z'), storage)
    await send(demoFetch, 'POST', '/bt/auth/sign-in', { email: 'demo@bethere.test', password: 'bethere-demo' })
    return demoFetch
  }

  function send(demoFetch, method, path, body) {
    return demoFetch(path, { method, body: body === undefined ? undefined : JSON.stringify(body) })
  }

  const newMeet = {
    name: 'Spring Invite',
    location: 'Pine Field',
    startDate: '2027-04-10',
    endDate: '2027-04-10',
    timeZoneId: 'America/Denver',
    sport: 'swim',
  }

  it('refuses changes when signed out', async () => {
    const demoFetch = createDemoFetch(vi.fn(), new Date(), memoryStorage())
    expect((await send(demoFetch, 'POST', '/bt/meet', newMeet)).status).toBe(401)
  })

  it('creates a draft meet that spectators cannot open until it is published', async () => {
    const storage = memoryStorage()
    const demoFetch = await signedInFetch(storage)

    const created = await (await send(demoFetch, 'POST', '/bt/meet', newMeet)).json()
    expect(created.isPublished).toBe(false)
    expect(created.detailFields.map((field) => field.key)).toEqual(['heat', 'lane'])

    // A spectator in another tab (signed out) cannot see the draft.
    storage.removeItem('bethere.demo.organizer-signed-in')
    const spectatorFetch = createDemoFetch(vi.fn(), new Date(), storage)
    expect((await spectatorFetch(`/bt/meet/code/${created.meetCode}`)).status).toBe(404)

    storage.setItem('bethere.demo.organizer-signed-in', 'true')
    await send(spectatorFetch, 'PUT', `/bt/meet/${created.id}/published`, { isPublished: true })
    storage.removeItem('bethere.demo.organizer-signed-in')
    expect((await spectatorFetch(`/bt/meet/code/${created.meetCode}`)).status).toBe(200)
  })

  it('adds events, people and entries, and keeps them for the tab', async () => {
    const storage = memoryStorage()
    const demoFetch = await signedInFetch(storage)
    const meet = await (await send(demoFetch, 'POST', '/bt/meet', newMeet)).json()

    const event = await (await send(demoFetch, 'POST', `/bt/meet/${meet.id}/events`, {
      name: '50 Free', location: 'Pool', startTime: '2027-04-10T09:00:00-06:00', details: { heat: 1 },
    })).json()
    const person = await (await send(demoFetch, 'POST', `/bt/meet/${meet.id}/participants`, { name: 'Ana Ruiz', team: '' })).json()
    const entry = await (await send(demoFetch, 'POST', `/bt/meet/${meet.id}/registrations`, {
      participantId: person.id, eventId: event.id, details: { lane: 4 },
    })).json()

    expect((await send(demoFetch, 'POST', `/bt/meet/${meet.id}/registrations`, {
      participantId: person.id, eventId: event.id,
    })).status).toBe(409)

    await send(demoFetch, 'PUT', `/bt/meet/${meet.id}/registrations/${entry.id}`, { details: { lane: 6 } })

    // A fresh page load in the same tab still has the changes.
    const reloaded = createDemoFetch(vi.fn(), new Date(), storage)
    const entries = await (await reloaded(`/bt/meet/${meet.id}/registrations`)).json()
    expect(entries).toEqual([{ id: entry.id, participantId: person.id, eventId: event.id, details: { lane: 6 } }])

    await send(reloaded, 'DELETE', `/bt/meet/${meet.id}/events/${event.id}`)
    expect(await (await reloaded(`/bt/meet/${meet.id}/registrations`)).json()).toEqual([])
  })

  it('rejects an event that ends before it starts', async () => {
    const demoFetch = await signedInFetch()
    const response = await send(demoFetch, 'POST', '/bt/meet/6/events', {
      name: 'Relay', location: 'Track', startTime: '2026-12-12T10:00:00-07:00', endTime: '2026-12-12T09:00:00-07:00',
    })
    expect(response.status).toBe(400)
  })
})

describe('demo schedule reader', () => {
  function memoryStorage() {
    const values = new Map()
    return {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, String(value)),
      removeItem: (key) => values.delete(key),
    }
  }

  it('answers every upload with a sample draft that can be imported', async () => {
    const demoFetch = createDemoFetch(vi.fn(), new Date('2026-12-08T15:00:00Z'), memoryStorage(), { readerDelayMs: 0 })
    const meet = await (await demoFetch('/bt/meet/code/FALL')).json()

    expect((await demoFetch(`/bt/meet/${meet.id}/import/reader`)).status).toBe(401)

    await demoFetch('/bt/auth/sign-in', {
      method: 'POST',
      body: JSON.stringify({ email: 'demo@bethere.test', password: 'bethere-demo' }),
    })
    const status = await (await demoFetch(`/bt/meet/${meet.id}/import/reader`)).json()
    expect(status.available).toBe(true)

    const form = new FormData()
    form.append('file', new File(['%PDF'], 'heat-sheet.pdf', { type: 'application/pdf' }))
    const answer = await (await demoFetch(`/bt/meet/${meet.id}/import/read`, { method: 'POST', body: form })).json()

    expect(answer.draft.events[0]).toMatchObject({ name: 'Girls 1600m Run', date: meet.startDate, details: { heat: 1 } })
    expect(answer.draft.entries[0].details).toEqual({ lane: 3 })
    expect(answer.notes[0]).toContain('heat-sheet.pdf')

    const { draft } = answer
    const saved = await demoFetch(`/bt/meet/${meet.id}/import`, { method: 'POST', body: JSON.stringify(draft) })
    expect(saved.status).toBe(200)
    expect((await saved.json()).eventsCreated).toBe(3)
  })
})
