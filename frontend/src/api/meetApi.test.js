import { describe, expect, it, vi } from 'vitest'
import {
  getEventsByMeet,
  getMeetByCode,
  getParticipantsByMeet,
  getRegistrationsByMeet,
} from './meetApi'

function stubFetch(response) {
  const fetchMock = vi.fn(async () => response)
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

describe('getMeetByCode', () => {
  it('requests the meet by its encoded code', async () => {
    const fetchMock = stubFetch(Response.json({ id: 7, meetCode: 'FALL' }))

    const meet = await getMeetByCode('FA L')

    expect(fetchMock).toHaveBeenCalledWith('/bt/meet/code/FA%20L')
    expect(meet).toEqual({ id: 7, meetCode: 'FALL' })
  })

  it('returns null when the meet does not exist', async () => {
    stubFetch(new Response(null, { status: 404 }))

    await expect(getMeetByCode('NOPE')).resolves.toBeNull()
  })

  it('throws a friendly error when the server fails', async () => {
    stubFetch(new Response(null, { status: 500 }))

    await expect(getMeetByCode('FALL')).rejects.toThrow(
      'The meet service could not be reached.'
    )
  })
})

describe.each([
  ['events', getEventsByMeet, 'The event service could not be reached.'],
  ['participants', getParticipantsByMeet, 'The participant service could not be reached.'],
  ['registrations', getRegistrationsByMeet, 'The registration service could not be reached.'],
])('%s requests', (resource, request, errorMessage) => {
  it(`loads ${resource} for a meet`, async () => {
    const fetchMock = stubFetch(Response.json([{ id: 1 }]))

    await expect(request(7)).resolves.toEqual([{ id: 1 }])
    expect(fetchMock).toHaveBeenCalledWith(`/bt/meet/7/${resource}`)
  })

  it('throws a friendly error on any failure, including 404', async () => {
    stubFetch(new Response(null, { status: 404 }))

    await expect(request(7)).rejects.toThrow(errorMessage)
  })
})
