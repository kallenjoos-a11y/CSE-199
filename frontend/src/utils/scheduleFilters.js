// Search and filters for the schedule screens.
//
// Events do not store a "session" yet, so the session comes from the event's
// start time in the meet's own time zone (the same clock the cards show):
// Morning before noon, Afternoon from noon until 5 PM, Evening from 5 PM.
// When organizers can set sessions on the admin page, only getSessionKey
// needs to change.

export const SESSIONS = [
  { key: 'morning', label: 'Morning' },
  { key: 'afternoon', label: 'Afternoon' },
  { key: 'evening', label: 'Evening' },
]

const AFTERNOON_STARTS_AT = 12
const EVENING_STARTS_AT = 17

// The hour and calendar day of a time, read on the meet's clock.
function meetClockParts(startTime, timeZoneId) {
  const options = {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: 'numeric',
    hourCycle: 'h23',
  }

  let formatter
  try {
    formatter = new Intl.DateTimeFormat('en-US', { ...options, timeZone: timeZoneId })
  } catch {
    formatter = new Intl.DateTimeFormat('en-US', options)
  }

  const parts = Object.fromEntries(
    formatter
      .formatToParts(new Date(startTime))
      .map((part) => [part.type, part.value])
  )

  return {
    hour: Number(parts.hour),
    day: `${parts.year}-${parts.month}-${parts.day}`,
  }
}

export function getSessionKey(startTime, timeZoneId) {
  const { hour } = meetClockParts(startTime, timeZoneId)
  if (hour < AFTERNOON_STARTS_AT) return 'morning'
  if (hour < EVENING_STARTS_AT) return 'afternoon'
  return 'evening'
}

// "2026-12-12" on the meet's clock, so multi-day meets can be split by day.
export function getDayKey(startTime, timeZoneId) {
  return meetClockParts(startTime, timeZoneId).day
}

// The sessions that have at least one event, in time-of-day order.
export function listSessions(activities, timeZoneId) {
  const present = new Set(
    activities.map((activity) => getSessionKey(activity.startTime, timeZoneId))
  )
  return SESSIONS.filter((session) => present.has(session.key))
}

// The days that have at least one event, in date order.
export function listDays(activities, timeZoneId) {
  return [
    ...new Set(
      activities.map((activity) => getDayKey(activity.startTime, timeZoneId))
    ),
  ].sort()
}

// Every team name in the meet, alphabetized, without blanks or repeats.
export function listTeams(participants) {
  return [
    ...new Set(
      participants
        .map((participant) => participant.team?.trim())
        .filter(Boolean)
    ),
  ].sort((first, second) => first.localeCompare(second))
}

function normalize(text) {
  return (text ?? '').toString().trim().toLowerCase()
}

// True when every word of the search appears in the name or team, so
// "maya summit" finds Maya Chen of Summit High School.
export function participantMatchesSearch(participant, searchTerm) {
  const words = normalize(searchTerm).split(/\s+/).filter(Boolean)
  if (words.length === 0) return true

  const haystack = normalize(`${participant.name} ${participant.team ?? ''}`)
  return words.every((word) => haystack.includes(word))
}

export function participantMatchesTeam(participant, team) {
  return !team || normalize(participant.team) === normalize(team)
}

function activityMatchesSearch(activity, searchTerm) {
  const words = normalize(searchTerm).split(/\s+/).filter(Boolean)
  const haystack = normalize(`${activity.name} ${activity.location}`)
  return words.every((word) => haystack.includes(word))
}

export const EMPTY_FILTERS = { search: '', session: '', day: '', team: '' }

export function hasActiveFilters(filters) {
  return Boolean(filters.search.trim() || filters.session || filters.day || filters.team)
}

/**
 * Applies the filters to a list of schedule rows.
 *
 * rows: [{ activity, participants }] where participants are the people
 * already chosen for that card (everyone, or only followed people).
 *
 * Returns the rows that match, each with the people to show on its card:
 * - Day and session keep or drop the whole event.
 * - A team keeps only that team's athletes, and drops events without any.
 * - A search that matches the event's name or location keeps the event with
 *   its people; otherwise it keeps only the athletes whose name or team
 *   matches, and drops events without any.
 */
export function filterScheduleRows(rows, filters, timeZoneId) {
  const search = filters.search.trim()

  return rows.flatMap(({ activity, participants }) => {
    if (filters.day && getDayKey(activity.startTime, timeZoneId) !== filters.day) {
      return []
    }

    if (
      filters.session &&
      getSessionKey(activity.startTime, timeZoneId) !== filters.session
    ) {
      return []
    }

    let shown = participants

    if (filters.team) {
      shown = shown.filter((participant) =>
        participantMatchesTeam(participant, filters.team)
      )
      if (shown.length === 0) return []
    }

    if (search && !activityMatchesSearch(activity, search)) {
      shown = shown.filter((participant) =>
        participantMatchesSearch(participant, search)
      )
      if (shown.length === 0) return []
    }

    return [{ activity, participants: shown }]
  })
}
