import { describe, expect, it } from 'vitest'
import {
  EMPTY_FILTERS,
  filterScheduleRows,
  getDayKey,
  getSessionKey,
  hasActiveFilters,
  listDays,
  listSessions,
  listTeams,
  participantMatchesSearch,
} from './scheduleFilters'

const DENVER = 'America/Denver'

const maya = { id: 1, name: 'Maya Chen', team: 'Summit High School' }
const noah = { id: 2, name: 'Noah Williams', team: 'Aurora Central' }
const sam = { id: 3, name: 'Sam Patel', team: null }

const rows = [
  {
    activity: { id: 10, name: '100m Dash', location: 'Main Track', startTime: '2026-12-12T09:00:00-07:00' },
    participants: [maya, noah],
  },
  {
    activity: { id: 11, name: 'Shot Put', location: 'Field B', startTime: '2026-12-12T12:00:00-07:00' },
    participants: [sam],
  },
  {
    activity: { id: 12, name: '1600m Run', location: 'Main Track', startTime: '2026-12-13T17:30:00-07:00' },
    participants: [noah],
  },
]

function names(result) {
  return result.map((row) => row.activity.name)
}

describe('sessions and days', () => {
  it('splits the day at noon and 5 PM on the meet clock', () => {
    expect(getSessionKey('2026-12-12T11:59:00-07:00', DENVER)).toBe('morning')
    expect(getSessionKey('2026-12-12T12:00:00-07:00', DENVER)).toBe('afternoon')
    expect(getSessionKey('2026-12-12T16:59:00-07:00', DENVER)).toBe('afternoon')
    expect(getSessionKey('2026-12-12T17:00:00-07:00', DENVER)).toBe('evening')
  })

  it('uses the meet time zone, not the viewer’s', () => {
    // 9 AM in Denver is 11 AM in New York and 4 PM UTC: still morning.
    expect(getSessionKey('2026-12-12T16:00:00Z', DENVER)).toBe('morning')
    // 10 PM in Denver is already the next day in UTC.
    expect(getDayKey('2026-12-13T05:00:00Z', DENVER)).toBe('2026-12-12')
  })

  it('lists only the sessions and days that have events, in order', () => {
    const activities = rows.map((row) => row.activity)
    expect(listSessions(activities, DENVER).map((session) => session.label))
      .toEqual(['Morning', 'Afternoon', 'Evening'])
    expect(listSessions([activities[1]], DENVER).map((session) => session.key))
      .toEqual(['afternoon'])
    expect(listDays(activities, DENVER)).toEqual(['2026-12-12', '2026-12-13'])
  })
})

describe('teams and athlete search', () => {
  it('lists each team once, alphabetized, skipping blanks', () => {
    expect(listTeams([maya, noah, sam, { ...noah, id: 4 }, { id: 5, team: '  ' }]))
      .toEqual(['Aurora Central', 'Summit High School'])
  })

  it('matches every word against the name and team', () => {
    expect(participantMatchesSearch(maya, 'maya')).toBe(true)
    expect(participantMatchesSearch(maya, 'summit chen')).toBe(true)
    expect(participantMatchesSearch(maya, 'maya aurora')).toBe(false)
    expect(participantMatchesSearch(sam, 'patel')).toBe(true)
    expect(participantMatchesSearch(sam, '')).toBe(true)
  })
})

describe('filterScheduleRows', () => {
  it('keeps everything with no filters', () => {
    expect(hasActiveFilters(EMPTY_FILTERS)).toBe(false)
    expect(filterScheduleRows(rows, EMPTY_FILTERS, DENVER)).toEqual(rows)
  })

  it('filters by session and day', () => {
    expect(names(filterScheduleRows(rows, { ...EMPTY_FILTERS, session: 'afternoon' }, DENVER)))
      .toEqual(['Shot Put'])
    expect(names(filterScheduleRows(rows, { ...EMPTY_FILTERS, day: '2026-12-13' }, DENVER)))
      .toEqual(['1600m Run'])
  })

  it('keeps only a team’s athletes and the events they are in', () => {
    const result = filterScheduleRows(rows, { ...EMPTY_FILTERS, team: 'Aurora Central' }, DENVER)
    expect(names(result)).toEqual(['100m Dash', '1600m Run'])
    expect(result[0].participants).toEqual([noah])
  })

  it('searches athletes, narrowing each card to the matches', () => {
    const result = filterScheduleRows(rows, { ...EMPTY_FILTERS, search: 'maya' }, DENVER)
    expect(names(result)).toEqual(['100m Dash'])
    expect(result[0].participants).toEqual([maya])
  })

  it('keeps every athlete when the search matches the event or location', () => {
    const result = filterScheduleRows(rows, { ...EMPTY_FILTERS, search: 'main track' }, DENVER)
    expect(names(result)).toEqual(['100m Dash', '1600m Run'])
    expect(result[0].participants).toEqual([maya, noah])
  })

  it('combines filters', () => {
    const filters = { ...EMPTY_FILTERS, search: 'noah', session: 'evening' }
    expect(names(filterScheduleRows(rows, filters, DENVER))).toEqual(['1600m Run'])
  })
})
