import { describe, expect, it, vi } from 'vitest'
import {
  readFollowedParticipantIds,
  writeFollowedParticipantIds,
} from './followedParticipants'

describe('followed participant storage', () => {
  it('returns an empty list when nothing is saved', () => {
    expect(readFollowedParticipantIds('FALL')).toEqual([])
  })

  it('saves and reads IDs for each meet separately', () => {
    writeFollowedParticipantIds('FALL', [11, 12])
    writeFollowedParticipantIds('SPRG', [5])

    expect(readFollowedParticipantIds('FALL')).toEqual([11, 12])
    expect(readFollowedParticipantIds('SPRG')).toEqual([5])
  })

  it('ignores invalid saved values', () => {
    localStorage.setItem(
      'event-software.followed-participants.FALL',
      JSON.stringify([11, 'twelve', -1, 1.5, 13])
    )
    expect(readFollowedParticipantIds('FALL')).toEqual([11, 13])

    localStorage.setItem('event-software.followed-participants.FALL', '{not json')
    expect(readFollowedParticipantIds('FALL')).toEqual([])

    localStorage.setItem('event-software.followed-participants.FALL', '{"a":1}')
    expect(readFollowedParticipantIds('FALL')).toEqual([])
  })

  it('does not throw when storage is unavailable', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError')
    })
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError')
    })

    expect(() => writeFollowedParticipantIds('FALL', [11])).not.toThrow()
    expect(readFollowedParticipantIds('FALL')).toEqual([])
  })
})
