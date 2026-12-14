import { describe, expect, it } from 'vitest'
import { toZonedInputs, toZonedIso } from './zonedTime'

describe('toZonedIso', () => {
  it('uses the meet zone offset in winter and summer', () => {
    expect(toZonedIso('2026-12-12', '09:30', 'America/Denver')).toBe('2026-12-12T09:30:00-07:00')
    expect(toZonedIso('2026-07-04', '18:05', 'America/Denver')).toBe('2026-07-04T18:05:00-06:00')
    expect(toZonedIso('2026-12-12', '09:30', 'Europe/London')).toBe('2026-12-12T09:30:00+00:00')
    expect(toZonedIso('2026-12-12', '09:30', 'Asia/Kolkata')).toBe('2026-12-12T09:30:00+05:30')
  })

  it('handles the morning daylight saving time starts', () => {
    // US clocks jump from 2:00 to 3:00 on March 8, 2026.
    expect(toZonedIso('2026-03-08', '08:00', 'America/New_York')).toBe('2026-03-08T08:00:00-04:00')
    expect(toZonedIso('2026-03-08', '01:00', 'America/New_York')).toBe('2026-03-08T01:00:00-05:00')
  })
})

describe('toZonedInputs', () => {
  it('shows the time on the meet clock, whatever zone the browser is in', () => {
    expect(toZonedInputs('2026-12-12T16:30:00Z', 'America/Denver')).toEqual({ date: '2026-12-12', time: '09:30' })
    expect(toZonedInputs('2026-12-12T09:30:00-07:00', 'America/New_York')).toEqual({ date: '2026-12-12', time: '11:30' })
  })

  it('round-trips with toZonedIso', () => {
    const iso = toZonedIso('2026-12-13', '23:45', 'America/Los_Angeles')
    expect(toZonedInputs(iso, 'America/Los_Angeles')).toEqual({ date: '2026-12-13', time: '23:45' })
  })

  it('returns empty inputs for a missing time', () => {
    expect(toZonedInputs(null, 'America/Denver')).toEqual({ date: '', time: '' })
  })
})
