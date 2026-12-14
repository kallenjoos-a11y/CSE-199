import { describe, expect, it } from 'vitest'
import {
  describeAlert,
  getDisplayStatus,
  getDueStatuses,
  getEventStatus,
  getFollowedEventAlerts,
  getMinutesUntilStart,
} from './eventAlerts'

const dash = {
  id: 1,
  name: '100m Dash',
  startTime: '2026-12-12T09:00:00-07:00',
  endTime: '2026-12-12T09:45:00-07:00',
  location: 'Main Track',
}

const shotPut = {
  id: 3,
  name: 'Shot Put',
  startTime: '2026-12-12T12:00:00-07:00',
  endTime: null,
  location: 'Field B',
}

const meet = {
  activities: [shotPut, dash],
  participants: [
    { id: 11, name: 'Maya Lopez' },
    { id: 12, name: 'Theo Park' },
    { id: 13, name: 'Ana Ruiz' },
  ],
  entries: [
    { participantId: 11, activityId: 1 },
    { participantId: 13, activityId: 1 },
    { participantId: 12, activityId: 3 },
  ],
}

const at = (time) => new Date(`2026-12-12T${time}-07:00`)

describe('getEventStatus', () => {
  it('is null well before the start', () => {
    expect(getEventStatus(dash, at('08:49:59'))).toBeNull()
  })

  it('is soon within ten minutes of the start', () => {
    expect(getEventStatus(dash, at('08:50:00'))).toBe('soon')
    expect(getEventStatus(dash, at('08:59:59'))).toBe('soon')
  })

  it('is live from the start until the end', () => {
    expect(getEventStatus(dash, at('09:00:00'))).toBe('live')
    expect(getEventStatus(dash, at('09:44:59'))).toBe('live')
    expect(getEventStatus(dash, at('09:45:00'))).toBeNull()
  })

  it('treats an event without an end time as live for 15 minutes', () => {
    expect(getEventStatus(shotPut, at('12:14:59'))).toBe('live')
    expect(getEventStatus(shotPut, at('12:15:00'))).toBeNull()
  })
})

describe('getMinutesUntilStart', () => {
  it('rounds up so the last minute still reads 1 min', () => {
    expect(getMinutesUntilStart(dash, at('08:55:00'))).toBe(5)
    expect(getMinutesUntilStart(dash, at('08:59:30'))).toBe(1)
  })
})

describe('getFollowedEventAlerts', () => {
  it('returns nothing when nobody is followed', () => {
    expect(getFollowedEventAlerts(meet, [], at('09:10:00'))).toEqual([])
  })

  it('only includes events with a followed participant', () => {
    const alerts = getFollowedEventAlerts(meet, [12], at('09:10:00'))
    expect(alerts).toEqual([])
  })

  it('attaches only the followed participants', () => {
    const [alert] = getFollowedEventAlerts(meet, [11], at('09:10:00'))
    expect(alert.status).toBe('live')
    expect(alert.activity.name).toBe('100m Dash')
    expect(alert.participants.map((person) => person.name)).toEqual(['Maya Lopez'])
  })
})

describe('describeAlert', () => {
  it('words a starting-soon alert', () => {
    const [alert] = getFollowedEventAlerts(meet, [11, 13], at('08:52:00'))
    expect(describeAlert(alert, at('08:52:00'))).toEqual({
      title: 'Starting in 8 min: 100m Dash',
      body: 'Maya Lopez and Ana Ruiz are up next at Main Track.',
    })
  })

  it('words a live alert', () => {
    const [alert] = getFollowedEventAlerts(meet, [11], at('09:05:00'))
    expect(describeAlert(alert, at('09:05:00'))).toEqual({
      title: 'Live now: 100m Dash',
      body: 'Maya Lopez is competing at Main Track.',
    })
  })
})

describe('meet-day status', () => {
  it('lets the organizer mark an event live early, and done early', () => {
    expect(getEventStatus({ ...dash, status: 'live', statusUpdatedAt: at('08:30:00') }, at('08:30:00'))).toBe('live')
    expect(getEventStatus({ ...dash, status: 'done' }, at('09:10:00'))).toBeNull()
    expect(getEventStatus({ ...dash, status: 'cancelled' }, at('08:55:00'))).toBeNull()
  })

  it('stops counting an organizer live event after three hours', () => {
    const live = { ...dash, status: 'live', statusUpdatedAt: at('09:00:00') }
    expect(getEventStatus(live, at('11:59:00'))).toBe('live')
    expect(getEventStatus(live, at('12:00:00'))).toBeNull()
  })

  it('moves starting soon and live by the delay', () => {
    const late = { ...dash, status: 'scheduled', delayMinutes: 15 }
    expect(getEventStatus(late, at('08:55:00'))).toBeNull()
    expect(getEventStatus(late, at('09:05:00'))).toBe('soon')
    expect(getMinutesUntilStart(late, at('09:05:00'))).toBe(10)
    expect(getEventStatus(late, at('09:15:00'))).toBe('live')
    expect(getEventStatus(late, at('09:59:00'))).toBe('live')
    expect(getEventStatus(late, at('10:00:00'))).toBeNull()
  })

  it('adds a running-late alert, keyed by the amount, until it starts', () => {
    const late = { ...dash, status: 'scheduled', delayMinutes: 15 }
    expect(getDueStatuses(late, at('08:00:00'))).toEqual(['delay:15'])
    expect(getDueStatuses(late, at('09:05:00'))).toEqual(['delay:15', 'soon'])
    expect(getDueStatuses(late, at('09:15:00'))).toEqual(['live'])
  })

  it('words a running-late alert with the new time in the meet time zone', () => {
    const late = { ...dash, delayMinutes: 15 }
    const alert = {
      activity: late,
      status: 'delay:15',
      participants: [{ name: 'Maya Lopez' }],
    }

    expect(describeAlert(alert, at('08:00:00'), 'America/Denver')).toEqual({
      title: 'Running 15 min late: 100m Dash',
      body: 'Now expected at 9:15 AM for Maya Lopez at Main Track.',
    })
  })

  it('shows done, cancelled and late on schedule cards', () => {
    expect(getDisplayStatus({ ...dash, status: 'done' }, at('08:00:00'))).toBe('done')
    expect(getDisplayStatus({ ...dash, status: 'cancelled' }, null)).toBe('cancelled')
    expect(getDisplayStatus({ ...dash, delayMinutes: 30 }, at('08:00:00'))).toBe('late')
    expect(getDisplayStatus(dash, at('08:00:00'))).toBeNull()
  })
})
