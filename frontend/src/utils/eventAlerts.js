// Pure timing rules for live event alerts. Nothing here touches the browser,
// so the same rules can be tested directly. The server's push alerts use the
// same rules and wording (backend/BeThere/Services/Push/PushAlertRules.cs):
// change both together.
import { formatEventTimeParts } from './formatMeetTime'

// How long before an event starts it counts as "starting soon".
export const STARTING_SOON_MINUTES = 10

// Events without an end time count as live for this long after they start.
export const DEFAULT_LIVE_MINUTES = 15

// An event an organizer marked live stops counting as live after this long,
// in case nobody marks it done.
export const ORGANIZER_LIVE_HOURS = 3

// Delay alerts are keyed by amount ('delay:15'), so a bigger delay alerts again.
export const DELAY_PREFIX = 'delay:'

const MINUTE = 60_000

function delayOf(activity) {
  return activity.delayMinutes ?? 0
}

// The time the event is now expected to start: the printed time plus any
// delay the organizer set.
export function getExpectedStart(activity) {
  return new Date(activity.startTime).getTime() + delayOf(activity) * MINUTE
}

// Returns 'live', 'soon' or null for one event at the given moment. What the
// organizer set wins; otherwise the clock decides, using the expected start.
export function getEventStatus(activity, now) {
  const time = new Date(now).getTime()
  const status = activity.status ?? 'scheduled'

  if (status === 'done' || status === 'cancelled') return null
  if (status === 'live') {
    const since = activity.statusUpdatedAt
      ? new Date(activity.statusUpdatedAt).getTime()
      : getExpectedStart(activity)
    return time < since + ORGANIZER_LIVE_HOURS * 60 * MINUTE ? 'live' : null
  }

  const start = getExpectedStart(activity)
  const end = (activity.endTime
    ? new Date(activity.endTime).getTime()
    : new Date(activity.startTime).getTime() + DEFAULT_LIVE_MINUTES * MINUTE) +
    delayOf(activity) * MINUTE

  if (Number.isNaN(start)) return null
  if (time >= start && time < end) return 'live'
  if (time < start && start - time <= STARTING_SOON_MINUTES * MINUTE) return 'soon'
  return null
}

// 'delay:N' while a scheduled event is running N minutes late and has not
// started yet, otherwise null.
export function getDelayStatus(activity, now) {
  if ((activity.status ?? 'scheduled') !== 'scheduled') return null
  if (delayOf(activity) <= 0) return null
  if (new Date(now).getTime() >= getExpectedStart(activity)) return null
  return `${DELAY_PREFIX}${delayOf(activity)}`
}

export function isDelayStatus(status) {
  return typeof status === 'string' && status.startsWith(DELAY_PREFIX)
}

// Every alert one event has due now, delay first.
export function getDueStatuses(activity, now) {
  return [getDelayStatus(activity, now), getEventStatus(activity, now)]
    .filter((status) => status !== null)
}

// What a schedule card shows: 'live' or 'soon' (as for alerts), 'done' or
// 'cancelled' (set by the organizer), 'late' (running late, not started yet)
// or null.
export function getDisplayStatus(activity, now) {
  const status = activity.status ?? 'scheduled'
  if (status === 'done' || status === 'cancelled') return status

  const alertStatus = now === null ? null : getEventStatus(activity, now)
  if (alertStatus !== null) return alertStatus

  if (delayOf(activity) > 0 && status === 'scheduled' &&
      (now === null || new Date(now).getTime() < getExpectedStart(activity))) {
    return 'late'
  }

  return null
}

// Whole minutes until the expected start, rounded up so "in 1 min" shows
// until the start time itself.
export function getMinutesUntilStart(activity, now) {
  const difference = getExpectedStart(activity) - new Date(now).getTime()
  return Math.max(0, Math.ceil(difference / MINUTE))
}

// "10:15 AM" in the meet's time zone, the same wording as the server.
export function formatExpectedStart(activity, timeZoneId) {
  const { clock, period } = formatEventTimeParts(
    new Date(getExpectedStart(activity)).toISOString(),
    timeZoneId
  )
  return period ? `${clock} ${period}` : clock
}

// A stable id for one alert, so each event alerts once per kind.
export function getAlertKey(alert) {
  return `${alert.activity.id}:${alert.status}`
}

// Every live, starting-soon or running-late alert for events that have at
// least one followed participant, soonest first, with the followed
// participants attached. One event can have two alerts at once (late and
// starting soon): each notifies once, and the banner shows one line per event.
export function getFollowedEventAlerts(meet, followedParticipantIds, now) {
  const followedIds = new Set(followedParticipantIds)

  if (followedIds.size === 0) return []

  const participantsById = new Map(
    meet.participants.map((participant) => [participant.id, participant])
  )

  return meet.activities
    .flatMap((activity) => getDueStatuses(activity, now)
      .map((status) => ({ activity, status })))
    .map(({ activity, status }) => ({
      activity,
      status,
      participants: meet.entries
        .filter((entry) =>
          entry.activityId === activity.id &&
          followedIds.has(entry.participantId)
        )
        .map((entry) => participantsById.get(entry.participantId))
        .filter(Boolean),
    }))
    .filter((alert) => alert.participants.length > 0)
    .sort((first, second) =>
      getExpectedStart(first.activity) - getExpectedStart(second.activity)
    )
}

function joinNames(participants) {
  const names = participants.map((participant) => participant.name)
  if (names.length <= 2) return names.join(' and ')
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`
}

// The wording used by both the in-app banner and browser notifications.
export function describeAlert(alert, now, timeZoneId) {
  const people = joinNames(alert.participants)
  const { name, location } = alert.activity

  if (isDelayStatus(alert.status)) {
    return {
      title: `Running ${delayOf(alert.activity)} min late: ${name}`,
      body: `Now expected at ${formatExpectedStart(alert.activity, timeZoneId)} for ${people} at ${location}.`,
    }
  }

  if (alert.status === 'live') {
    return {
      title: `Live now: ${name}`,
      body: `${people} ${alert.participants.length === 1 ? 'is' : 'are'} competing at ${location}.`,
    }
  }

  const minutes = getMinutesUntilStart(alert.activity, now)
  return {
    title: `Starting in ${minutes} min: ${name}`,
    body: `${people} ${alert.participants.length === 1 ? 'is' : 'are'} up next at ${location}.`,
  }
}
