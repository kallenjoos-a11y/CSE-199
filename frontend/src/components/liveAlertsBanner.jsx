import {
  formatExpectedStart,
  getMinutesUntilStart,
  isDelayStatus,
} from '../utils/eventAlerts'
import './eventAlerts.css'

// One line per event: a live or starting-soon alert says more than the
// running-late one for the same event, which shows as an extra note.
function onePerEvent(alerts) {
  const byEvent = new Map()

  for (const alert of alerts) {
    const current = byEvent.get(alert.activity.id)
    if (!current || isDelayStatus(current.status)) {
      byEvent.set(alert.activity.id, alert)
    }
  }

  return [...byEvent.values()]
}

// In-app alert strip for followed people's live, starting-soon and running
// late events. It works without notification permission, so every viewer
// sees it.
function LiveAlertsBanner({ alerts, now, timeZoneId }) {
  if (alerts.length === 0) return null

  return (
    <section className="live-alerts" aria-label="Live alerts">
      <ul>
        {onePerEvent(alerts).map((alert) => (
          <li key={`${alert.activity.id}:${alert.status}`} className="live-alerts__item">
            <EventStatusBadge activity={alert.activity} status={alert.status} now={now} />
            <span className="live-alerts__event">{alert.activity.name}</span>
            <span className="live-alerts__detail">
              {alert.participants.map((participant) => participant.name).join(', ')}
              {' · '}
              {alert.activity.location}
              {(alert.activity.delayMinutes ?? 0) > 0 && alert.status !== 'live' && (
                <>
                  {' · '}
                  Now {formatExpectedStart(alert.activity, timeZoneId)}
                </>
              )}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function EventStatusBadge({ activity, status, now }) {
  if (status === 'live') {
    return (
      <span className="event-status event-status--live">
        <span className="event-status__dot" aria-hidden="true" />
        Live now
      </span>
    )
  }

  if (status === 'soon') {
    return (
      <span className="event-status event-status--soon">
        Starts in {getMinutesUntilStart(activity, now)} min
      </span>
    )
  }

  if (isDelayStatus(status) || status === 'late') {
    return (
      <span className="event-status event-status--late">
        {activity.delayMinutes} min late
      </span>
    )
  }

  if (status === 'done') {
    return <span className="event-status event-status--done">Done</span>
  }

  if (status === 'cancelled') {
    return <span className="event-status event-status--cancelled">Cancelled</span>
  }

  return null
}

export default LiveAlertsBanner
