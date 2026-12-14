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
