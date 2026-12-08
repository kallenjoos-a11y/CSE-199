import { describe, expect, it } from 'vitest'
import { formatDetails, formatDetailsText } from './sportDetails'

const trackFields = [
  { key: 'heat', label: 'Heat', level: 'Event', type: 'Number' },
  { key: 'lane', label: 'Lane', level: 'Registration', type: 'Number' },
]

const danceFields = [
  { key: 'studio', label: 'Studio', level: 'Event', type: 'Text' },
  { key: 'category', label: 'Category', level: 'Event', type: 'Text' },
  { key: 'order', label: 'Order', level: 'Registration', type: 'Number' },
]

describe('formatDetails', () => {
  it('combines event and registration details in template order', () => {
    expect(formatDetailsText(trackFields, { heat: 3 }, { lane: 5 })).toBe('Heat 3 · Lane 5')
    expect(formatDetailsText(trackFields, { lane: 5 }, { heat: 3 })).toBe('Heat 3 · Lane 5')
  })

  it('shows only fields that have values', () => {
    expect(formatDetails(trackFields, { heat: 1 }, null)).toEqual(['Heat 1'])
    expect(formatDetails(trackFields, { heat: null, lane: '' })).toEqual([])
    expect(formatDetailsText(trackFields, null, undefined)).toBe('')
  })

  it('uses each sport’s own labels', () => {
    expect(formatDetailsText(danceFields, { studio: 'Studio A', category: 'Teen' }, { order: 12 }))
      .toBe('Studio Studio A · Category Teen · Order 12')
  })

  it('still shows a key the template does not list, with a readable label', () => {
    expect(formatDetails([], { flight: 2 })).toEqual(['Flight 2'])
  })
})
