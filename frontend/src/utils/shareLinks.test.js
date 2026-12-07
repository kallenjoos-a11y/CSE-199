import { describe, expect, it } from 'vitest'
import {
  buildScheduleShareUrl,
  getMeetCodeFromUrl,
  getSharedParticipantIds,
} from './shareLinks'

function visit(path) {
  window.history.replaceState({}, '', path)
}

describe('getMeetCodeFromUrl', () => {
  it('reads the code from a /meet/CODE link', () => {
    visit('/meet/FALL')
    expect(getMeetCodeFromUrl()).toBe('FALL')
  })

  it('decodes an encoded code', () => {
    visit('/meet/AB%20CD')
    expect(getMeetCodeFromUrl()).toBe('AB CD')
  })

  it('reads the code from any page inside a meet', () => {
    visit('/meet/FALL/schedule')
    expect(getMeetCodeFromUrl()).toBe('FALL')

    visit('/meet/FALL/people/12')
    expect(getMeetCodeFromUrl()).toBe('FALL')
  })

  it('returns null outside a meet', () => {
    visit('/')
    expect(getMeetCodeFromUrl()).toBeNull()

    visit('/about')
    expect(getMeetCodeFromUrl()).toBeNull()
  })
})

describe('getSharedParticipantIds', () => {
  it('returns null when the link has no participants parameter', () => {
    visit('/meet/FALL')
    expect(getSharedParticipantIds()).toBeNull()
  })

  it('returns an empty list for an empty parameter', () => {
    visit('/meet/FALL?participants=')
    expect(getSharedParticipantIds()).toEqual([])
  })

  it('keeps only positive whole-number IDs', () => {
    visit('/meet/FALL?participants=11,abc,-3,0,12')
    expect(getSharedParticipantIds()).toEqual([11, 12])
  })
})

describe('buildScheduleShareUrl', () => {
  it('builds a meet link with the chosen participants', () => {
    expect(buildScheduleShareUrl('FALL', [11, 12])).toBe(
      `${window.location.origin}/meet/FALL?participants=11%2C12`
    )
  })

  it('leaves out the participants parameter when nobody is chosen', () => {
    expect(buildScheduleShareUrl('FALL', [])).toBe(
      `${window.location.origin}/meet/FALL`
    )
  })

  it('round-trips through the URL readers', () => {
    visit(new URL(buildScheduleShareUrl('FALL', [11, 12])).pathname +
      new URL(buildScheduleShareUrl('FALL', [11, 12])).search)

    expect(getMeetCodeFromUrl()).toBe('FALL')
    expect(getSharedParticipantIds()).toEqual([11, 12])
  })
})
