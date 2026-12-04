import './participantSchedule.css'
import ViewerHeader from './viewerHeader'
import ScheduleCard from './scheduleCard'
import Avatar from './avatar'
import ParticipantActionsMenu from './participantActionsMenu'

function ParticipantSchedule({
  meet,
  participantId,
  onViewDashboard,
  onViewMySchedule,
  onViewFullSchedule,
  followedParticipantIds,
  onToggleParticipant,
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
        <section className="participant-profile-card">
          <Avatar participant={participant} size="large" />
          <div className="participant-profile-card__identity">
            <p className="participant-schedule__eyebrow">Individual schedule</p>
            <h2>{participant.name}</h2>
            <p>{participant.team || 'Team not listed'}</p>
          </div>
          <div className="participant-profile-card__menu">
            <ParticipantActionsMenu
              meetCode={meet.meet.code}
              participantId={participant.id}
              participantName={participant.name}
              isFollowed={followedParticipantIds.includes(participant.id)}
              onToggleParticipant={onToggleParticipant}
            />
          </div>
        </section>

        {activities.length === 0 ? (
          <p>This participant has no scheduled events.</p>
        ) : (
          <div className="schedule-list">
            {activities.map((activity) => (
              <ScheduleCard
                key={activity.id}
                activity={activity}
                participants={[participant]}
                timeZoneId={meet.meet.timeZoneId}
                showParticipants={false}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  )
}

export default ParticipantSchedule
