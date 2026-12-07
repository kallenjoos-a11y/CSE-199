import { describe, expect, it } from 'vitest'
import {
  describeAlert,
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
