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
