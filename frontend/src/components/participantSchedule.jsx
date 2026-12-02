import './participantSchedule.css'
import ViewerHeader from './viewerHeader'

function ParticipantSchedule({
  meet,
  participantId,
  onViewDashboard,
  onViewMySchedule,
  onViewFullSchedule,
}) {
  const participant = meet.participants.find(
    (item) => item.id === participantId
  )

  if (!participant) {
    return (
      <section className="viewer-screen participant-schedule">
        <ViewerHeader
          meet={meet}
          activeView="participantSchedule"
          onViewDashboard={onViewDashboard}
          onViewMySchedule={onViewMySchedule}
          onViewFullSchedule={onViewFullSchedule}
        />
        <div className="viewer-screen__content">
          <h2>Participant not found</h2>
          <p>This participant is no longer part of the loaded meet.</p>
        </div>
      </section>
    )
  }

  const activityIds = new Set(
    meet.entries
      .filter((entry) => entry.participantId === participant.id)
      .map((entry) => entry.activityId)
  )

  const activities = meet.activities
    .filter((activity) => activityIds.has(activity.id))
    .sort(
      (firstActivity, secondActivity) =>
        new Date(firstActivity.startTime) -
        new Date(secondActivity.startTime)
    )

  function formatActivityTime(startTime) {
    return new Intl.DateTimeFormat('en-US', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(startTime))
  }

  return (
    <section className="viewer-screen participant-schedule">
      <ViewerHeader
        meet={meet}
        activeView="participantSchedule"
        onViewDashboard={onViewDashboard}
        onViewMySchedule={onViewMySchedule}
        onViewFullSchedule={onViewFullSchedule}
      />
      <div className="viewer-screen__content">
        <p className="participant-schedule__eyebrow">Individual schedule</p>
        <h2>{participant.name}</h2>
        <p>{participant.team || 'Team not listed'}</p>

      {activities.length === 0 ? (
        <p>This participant has no scheduled events.</p>
      ) : (
        <div className="schedule-list">
          {activities.map((activity) => (
            <article className="activity-card" key={activity.id}>
              <h2>{activity.name}</h2>
              <p><strong>When:</strong> {formatActivityTime(activity.startTime)}</p>
              <p><strong>Location:</strong> {activity.location}</p>
            </article>
          ))}
        </div>
      )}

      </div>
    </section>
  )
}

export default ParticipantSchedule
