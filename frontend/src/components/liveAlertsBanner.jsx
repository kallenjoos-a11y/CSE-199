import { getMinutesUntilStart } from '../utils/eventAlerts'
import './eventAlerts.css'

// In-app alert strip for followed people's live and starting-soon events.
// It works without notification permission, so every viewer sees it.
function LiveAlertsBanner({ alerts, now }) {
  if (alerts.length === 0) return null

  return (
    <section className="live-alerts" aria-label="Live alerts">
      <ul>
        {alerts.map((alert) => (
          <li key={`${alert.activity.id}:${alert.status}`} className="live-alerts__item">
            <EventStatusBadge activity={alert.activity} status={alert.status} now={now} />
            <span className="live-alerts__event">{alert.activity.name}</span>
            <span className="live-alerts__detail">
              {alert.participants.map((participant) => participant.name).join(', ')}
              {' · '}
              {alert.activity.location}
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

  return null
}

export default LiveAlertsBanner
