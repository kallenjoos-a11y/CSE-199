import ViewerHeader from './viewerHeader'

function FullSchedule({
  meet,
  followedParticipantIds = [],
  onlyFollowed = false,
  onViewParticipant,
  onViewDashboard,
  onViewMySchedule,
  onViewFullSchedule,
}) {
  const followedIds = new Set(followedParticipantIds)
  const participantsById = new Map(
    meet.participants.map((participant) => [participant.id, participant])
  )

  const activities = [...meet.activities].sort(
    (firstActivity, secondActivity) =>
      new Date(firstActivity.startTime) - new Date(secondActivity.startTime)
  ).filter((activity) => {
    if (!onlyFollowed) {
      return true
    }

    return meet.entries.some((entry) =>
      entry.activityId === activity.id && followedIds.has(entry.participantId)
    )
  })

  function formatActivityTime(startTime) {
    return new Intl.DateTimeFormat('en-US', {
      dateStyle: 'medium',
      timeStyle: 'short'
    }).format(new Date(startTime))
  }

  return (
    <section className="viewer-screen full-schedule">
      <ViewerHeader
        meet={meet}
        activeView={onlyFollowed ? 'mySchedule' : 'fullSchedule'}
        onViewDashboard={onViewDashboard}
        onViewMySchedule={onViewMySchedule}
        onViewFullSchedule={onViewFullSchedule}
      />

      <div className="viewer-screen__content">
        <h2>{onlyFollowed ? 'My Schedule' : 'Full Schedule'}</h2>
        <p>{meet.meet.venue}</p>

      {onlyFollowed && followedIds.size === 0 && (
        <p>Select at least one participant to see their schedule.</p>
      )}

      {onlyFollowed && followedIds.size > 0 && activities.length === 0 && (
        <p>Your followed participants have no scheduled events.</p>
      )}

      <div className="schedule-list">
        {activities.map((activity) => {
          const participantsInActivity = meet.entries
            .filter((entry) =>
              entry.activityId === activity.id &&
              (!onlyFollowed || followedIds.has(entry.participantId))
            )
            .map((entry) => participantsById.get(entry.participantId))
            .filter(Boolean)

          return (
            <article className="activity-card" key={activity.id}>
              <h2>{activity.name}</h2>
              <p><strong>When:</strong> {formatActivityTime(activity.startTime)}</p>
              <p><strong>Location:</strong> {activity.location}</p>

              <h3>Participants</h3>
              <ul>
                {participantsInActivity.map((participant) => (
                  <li key={participant.id}>
                    <button
                      type="button"
                      className="participant-name-button"
                      onClick={() => onViewParticipant(participant.id)}
                    >
                      {participant.name}
                    </button>
                    {' — '}{participant.team || 'Team not listed'}
                  </li>
                ))}
              </ul>
            </article>
          )
        })}
      </div>

      </div>
    </section>
  )
}

export default FullSchedule
