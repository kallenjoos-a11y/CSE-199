import { describe, expect, it } from 'vitest'
import { buildAdminPath, buildRoutePath, isAdminPath, parseAdminRoute, parseRoute } from './routes'

describe('parseRoute', () => {
  it('reads each view of a meet', () => {
    expect(parseRoute('/meet/FALL')).toEqual({ meetCode: 'FALL', view: 'meet', participantId: null })
    expect(parseRoute('/meet/FALL/my-schedule')).toEqual({ meetCode: 'FALL', view: 'mySchedule', participantId: null })
    expect(parseRoute('/meet/FALL/schedule')).toEqual({ meetCode: 'FALL', view: 'fullSchedule', participantId: null })
    expect(parseRoute('/meet/FALL/people/12')).toEqual({ meetCode: 'FALL', view: 'participantSchedule', participantId: 12 })
  })

  it('ignores a trailing slash and decodes the code', () => {
    expect(parseRoute('/meet/AB%20CD/schedule/')).toEqual({ meetCode: 'AB CD', view: 'fullSchedule', participantId: null })
  })

  it('falls back to the dashboard for unknown pages inside a meet', () => {
    expect(parseRoute('/meet/FALL/nowhere')).toEqual({ meetCode: 'FALL', view: 'meet', participantId: null })
    expect(parseRoute('/meet/FALL/people/abc')).toEqual({ meetCode: 'FALL', view: 'meet', participantId: null })
  })

  it('has no meet outside /meet/', () => {
    expect(parseRoute('/').meetCode).toBeNull()
    expect(parseRoute('/meet').meetCode).toBeNull()
    expect(parseRoute('/about').meetCode).toBeNull()
  })
})

describe('buildRoutePath', () => {
  it('builds each view of a meet', () => {
    expect(buildRoutePath({ meetCode: 'FALL' })).toBe('/meet/FALL')
    expect(buildRoutePath({ meetCode: 'FALL', view: 'mySchedule' })).toBe('/meet/FALL/my-schedule')
    expect(buildRoutePath({ meetCode: 'FALL', view: 'fullSchedule' })).toBe('/meet/FALL/schedule')
    expect(buildRoutePath({ meetCode: 'FALL', view: 'participantSchedule', participantId: 12 })).toBe('/meet/FALL/people/12')
  })

  it('round-trips through parseRoute', () => {
    for (const path of ['/meet/FALL', '/meet/FALL/my-schedule', '/meet/FALL/schedule', '/meet/AB%20CD/people/7']) {
      expect(buildRoutePath(parseRoute(path))).toBe(path)
    }
  })

  it('goes to the join screen without a meet', () => {
    expect(buildRoutePath({ meetCode: null })).toBe('/')
  })
})

describe('isAdminPath', () => {
  it('matches the organizer pages only', () => {
    expect(isAdminPath('/admin')).toBe(true)
    expect(isAdminPath('/admin/')).toBe(true)
    expect(isAdminPath('/admin/meet/FALL')).toBe(true)
    expect(isAdminPath('/administer')).toBe(false)
    expect(isAdminPath('/meet/ADMN')).toBe(false)
    expect(isAdminPath('/')).toBe(false)
  })
})

describe('admin routes', () => {
  it('reads each organizer page', () => {
    expect(parseAdminRoute('/admin')).toEqual({ page: 'meets' })
    expect(parseAdminRoute('/admin/new')).toEqual({ page: 'new' })
    expect(parseAdminRoute('/admin/meet/fall')).toEqual({ page: 'meet', meetCode: 'FALL', tab: 'schedule' })
    expect(parseAdminRoute('/admin/meet/FALL/entries/')).toEqual({ page: 'meet', meetCode: 'FALL', tab: 'entries' })
    expect(parseAdminRoute('/admin/meet/FALL/nope')).toEqual({ page: 'meet', meetCode: 'FALL', tab: 'schedule' })
    expect(parseAdminRoute('/admin/whatever')).toEqual({ page: 'meets' })
  })

  it('builds the same addresses back', () => {
    expect(buildAdminPath()).toBe('/admin')
    expect(buildAdminPath({ page: 'new' })).toBe('/admin/new')
    expect(buildAdminPath({ page: 'meet', meetCode: 'FALL', tab: 'people' })).toBe('/admin/meet/FALL/people')
  })
})
