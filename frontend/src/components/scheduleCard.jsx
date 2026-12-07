import Avatar from './avatar'
import { formatEventDate, formatEventTimeParts } from '../utils/formatMeetTime'
import { getEventStatus } from '../utils/eventAlerts'
import { EventStatusBadge } from './liveAlertsBanner'

function formatDuration(startTime, endTime) {
  if (!endTime) return 'Time TBD'

  const durationMinutes = Math.round(
    (new Date(endTime) - new Date(startTime)) / 60000
  )

  if (durationMinutes < 60) return `${durationMinutes} min`

  const hours = Math.floor(durationMinutes / 60)
  const minutes = durationMinutes % 60
  return minutes === 0 ? `${hours} hr` : `${hours} hr ${minutes} min`
}

function ScheduleCard({
  activity,
  participants,
  timeZoneId,
  onViewParticipant,
  showParticipants = true,
  now = null,
}) {
  const { clock, period } = formatEventTimeParts(activity.startTime, timeZoneId)
  const status = now === null ? null : getEventStatus(activity, now)

  return (
    <article
      className={`full-schedule-card${status ? ` full-schedule-card--${status}` : ''}`}
    >
      <time className="full-schedule-card__time" dateTime={activity.startTime}>
        <strong>{clock}</strong>
        <span className="full-schedule-card__period">{period}</span>
        <span>{formatDuration(activity.startTime, activity.endTime)}</span>
      </time>

      <div className="full-schedule-card__body">
        <p className="full-schedule-card__location">{activity.location}</p>
        <h3>{activity.name}</h3>
        <div className="full-schedule-card__meta">
          <EventStatusBadge activity={activity} status={status} now={now} />
          <span>{formatEventDate(activity.startTime, timeZoneId)}</span>
          {showParticipants && (
            <span>{participants.length} participant{participants.length === 1 ? '' : 's'}</span>
          )}
        </div>

        {!showParticipants ? null : participants.length > 0 ? (
          <ul className="full-schedule-card__participants">
            {participants.map((participant) => (
              <li key={participant.id}>
                {onViewParticipant ? (
                  <button
                    type="button"
                    className="full-schedule-card__person"
                    onClick={() => onViewParticipant(participant.id)}
                  >
                    <Avatar participant={participant} small />
                    {participant.name}
                  </button>
                ) : (
                  <span className="full-schedule-card__person">
                    <Avatar participant={participant} small />
                    {participant.name}
                  </span>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="full-schedule-card__empty">No participants listed</p>
        )}
      </div>
    </article>
  )
}

export default ScheduleCard
