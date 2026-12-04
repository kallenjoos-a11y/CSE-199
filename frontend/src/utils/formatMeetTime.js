// Event times are shown in the meet's own timezone, not the viewer's, so a
// spectator traveling from another state sees the same times as the venue.

function isValidTimeZone(timeZoneId) {
  if (!timeZoneId) return false

  try {
    new Intl.DateTimeFormat('en-US', { timeZone: timeZoneId })
    return true
  } catch {
    return false
  }
}

function withTimeZone(options, timeZoneId) {
  return isValidTimeZone(timeZoneId)
    ? { ...options, timeZone: timeZoneId }
    : options
}

export function formatEventTime(startTime, timeZoneId) {
  return new Intl.DateTimeFormat(
    'en-US',
    withTimeZone({ hour: 'numeric', minute: '2-digit' }, timeZoneId)
  ).format(new Date(startTime))
}

// Splits "11:00 AM" into { clock: '11:00', period: 'AM' } so cards can style
// the two parts separately instead of letting the browser wrap them.
export function formatEventTimeParts(startTime, timeZoneId) {
  const parts = new Intl.DateTimeFormat(
    'en-US',
    withTimeZone({ hour: 'numeric', minute: '2-digit' }, timeZoneId)
  ).formatToParts(new Date(startTime))

  const period = parts.find((part) => part.type === 'dayPeriod')?.value ?? ''
  const clock = parts
    .filter((part) => part.type !== 'dayPeriod')
    .map((part) => part.value)
    .join('')
    .trim()

  return { clock, period }
}

export function formatEventDate(startTime, timeZoneId) {
  return new Intl.DateTimeFormat(
    'en-US',
    withTimeZone({ weekday: 'short', month: 'short', day: 'numeric' }, timeZoneId)
  ).format(new Date(startTime))
}

export function formatTimeZoneName(timeZoneId, referenceTime = new Date()) {
  if (!isValidTimeZone(timeZoneId)) return ''

  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timeZoneId,
    timeZoneName: 'long',
  }).formatToParts(new Date(referenceTime))

  const name = parts.find((part) => part.type === 'timeZoneName')?.value ?? ''
  // "Mountain Standard Time" -> "Mountain Time"
  return name.replace(/ (Standard|Daylight) Time$/, ' Time')
}

// Meet dates are calendar dates ("2026-12-12") with no time or zone, so they
// are formatted in UTC to avoid shifting to the previous day.
function formatCalendarDate(isoDate, options) {
  return new Intl.DateTimeFormat('en-US', { ...options, timeZone: 'UTC' })
    .format(new Date(`${isoDate}T00:00:00Z`))
}

export function formatMeetDates(startDate, endDate) {
  if (!startDate) return ''

  const full = { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }

  if (!endDate || endDate === startDate) {
    return formatCalendarDate(startDate, full)
  }

  const sameYear = startDate.slice(0, 4) === endDate.slice(0, 4)
  const start = formatCalendarDate(
    startDate,
    sameYear ? { month: 'short', day: 'numeric' } : { month: 'short', day: 'numeric', year: 'numeric' }
  )
  const end = formatCalendarDate(endDate, { month: 'short', day: 'numeric', year: 'numeric' })
  return `${start} – ${end}`
}
