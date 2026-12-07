// Pure timing rules for live event alerts. Nothing here touches the browser,
// so the same rules can be tested directly and later mirrored by a backend
// job that sends web push notifications.

// How long before an event starts it counts as "starting soon".
export const STARTING_SOON_MINUTES = 10

// Events without an end time count as live for this long after they start.
export const DEFAULT_LIVE_MINUTES = 15

const MINUTE = 60_000

// Returns 'live', 'soon' or null for one event at the given moment.
export function getEventStatus(activity, now) {
  const start = new Date(activity.startTime).getTime()
  const end = activity.endTime
    ? new Date(activity.endTime).getTime()
    : start + DEFAULT_LIVE_MINUTES * MINUTE
  const time = new Date(now).getTime()

  if (Number.isNaN(start)) return null
  if (time >= start && time < end) return 'live'
  if (time < start && start - time <= STARTING_SOON_MINUTES * MINUTE) return 'soon'
  return null
}

// Whole minutes until the event starts, rounded up so "in 1 min" shows until
// the start time itself.
export function getMinutesUntilStart(activity, now) {
  const difference = new Date(activity.startTime).getTime() - new Date(now).getTime()
  return Math.max(0, Math.ceil(difference / MINUTE))
}

// A stable id for one alert, so each event alerts once per kind.
export function getAlertKey(alert) {
  return `${alert.activity.id}:${alert.status}`
}

// Every live or starting-soon event that has at least one followed
// participant, soonest first, with the followed participants attached.
export function getFollowedEventAlerts(meet, followedParticipantIds, now) {
  const followedIds = new Set(followedParticipantIds)

  if (followedIds.size === 0) return []

  const participantsById = new Map(
    meet.participants.map((participant) => [participant.id, participant])
  )

  return meet.activities
    .map((activity) => ({ activity, status: getEventStatus(activity, now) }))
    .filter(({ status }) => status !== null)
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
      new Date(first.activity.startTime) - new Date(second.activity.startTime)
    )
}

function joinNames(participants) {
  const names = participants.map((participant) => participant.name)
  if (names.length <= 2) return names.join(' and ')
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`
}

// The wording used by both the in-app banner and browser notifications.
export function describeAlert(alert, now) {
  const people = joinNames(alert.participants)
  const { name, location } = alert.activity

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
