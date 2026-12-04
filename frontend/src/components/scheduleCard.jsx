import Avatar from './avatar'

function formatActivityTime(startTime) {
  return new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(startTime))
}

function formatActivityDate(startTime) {
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(new Date(startTime))
}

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

function ScheduleCard({ activity, participants, onViewParticipant }) {
  return (
    <article className="full-schedule-card">
      <time className="full-schedule-card__time" dateTime={activity.startTime}>
        <strong>{formatActivityTime(activity.startTime)}</strong>
        <span>{formatDuration(activity.startTime, activity.endTime)}</span>
      </time>

      <div className="full-schedule-card__body">
        <p className="full-schedule-card__location">{activity.location}</p>
        <h3>{activity.name}</h3>
        <div className="full-schedule-card__meta">
          <span>{formatActivityDate(activity.startTime)}</span>
          <span>{participants.length} participant{participants.length === 1 ? '' : 's'}</span>
        </div>

        {participants.length > 0 ? (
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
