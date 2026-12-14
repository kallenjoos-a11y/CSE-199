import Avatar from './avatar'
import { formatEventDate, formatEventTimeParts } from '../utils/formatMeetTime'
import { formatExpectedStart, getDisplayStatus } from '../utils/eventAlerts'
import { EventStatusBadge } from './liveAlertsBanner'
import { formatDetailsText } from '../utils/sportDetails'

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

function PersonDetails({ fields, details }) {
  const text = formatDetailsText(fields, details)
  return text ? (
    <span className="full-schedule-card__person-details">{text}</span>
  ) : null
}

function ScheduleCard({
  activity,
  participants,
  timeZoneId,
  onViewParticipant,
  showParticipants = true,
  now = null,
  detailFields = [],
}) {
  const { clock, period } = formatEventTimeParts(activity.startTime, timeZoneId)
  const status = getDisplayStatus(activity, now)
  const isLate = (activity.delayMinutes ?? 0) > 0 &&
    (status === 'late' || status === 'soon')
  // On an individual schedule the card is about one person, so their lane
  // joins the heat on one line ("Heat 3 · Lane 5"). With several people, the
  // event line shows the heat and each person shows their own lane.
  const detailsText = showParticipants
    ? formatDetailsText(detailFields, activity.details)
    : formatDetailsText(detailFields, activity.details, participants[0]?.entryDetails)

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
        {detailsText && (
          <p className="full-schedule-card__details">{detailsText}</p>
        )}
        {isLate && (
          <p className="full-schedule-card__late">
            Running {activity.delayMinutes} min late · now{' '}
            {formatExpectedStart(activity, timeZoneId)}
          </p>
        )}
        <div className="full-schedule-card__meta">
          {/* The running-late line above already says it. */}
          <EventStatusBadge activity={activity} status={status === 'late' ? null : status} now={now} />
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
                    <PersonDetails
                      fields={detailFields}
                      details={participant.entryDetails}
                    />
                  </button>
                ) : (
                  <span className="full-schedule-card__person">
                    <Avatar participant={participant} small />
                    {participant.name}
                    <PersonDetails
                      fields={detailFields}
                      details={participant.entryDetails}
                    />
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
