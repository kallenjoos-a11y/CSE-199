import './participantSchedule.css'
import MeetBreadcrumb from './meetBreadcrumb'
import ScheduleCard from './scheduleCard'
import Avatar from './avatar'
import { getAvatarColor } from '../utils/avatarColor'
import ParticipantActionsMenu from './participantActionsMenu'

function ParticipantSchedule({
  meet,
  now = null,
  participantId,
  returnView,
  onBack,
  followedParticipantIds,
  onToggleParticipant,
}) {
  const participant = meet.participants.find(
    (item) => item.id === participantId
  )

  if (!participant) {
    return (
      <section className="viewer-screen participant-schedule">
        <MeetBreadcrumb meet={meet} returnView={returnView} onBack={onBack} />
        <div className="viewer-screen__content">
          <h2>Participant not found</h2>
          <p>This participant is no longer part of the loaded meet.</p>
        </div>
      </section>
    )
  }

  // This person's entry for each of their events, which may carry a lane.
  const entriesByActivityId = new Map(
    meet.entries
      .filter((entry) => entry.participantId === participant.id)
      .map((entry) => [entry.activityId, entry])
  )
  const activityIds = new Set(entriesByActivityId.keys())

  const activities = meet.activities
    .filter((activity) => activityIds.has(activity.id))
    .sort(
      (firstActivity, secondActivity) =>
        new Date(firstActivity.startTime) -
        new Date(secondActivity.startTime)
    )

  return (
    <section className="viewer-screen participant-schedule">
      <MeetBreadcrumb meet={meet} returnView={returnView} onBack={onBack} />

      <div className="viewer-screen__content">
        <section
          className={`participant-profile-card participant-profile-card--${getAvatarColor(participant)}`}
        >
          <Avatar participant={participant} size="large" />
          <div className="participant-profile-card__identity">
            <p className="participant-schedule__eyebrow">Individual schedule</p>
            <h2>{participant.name}</h2>
            <p className="participant-profile-card__team">
              {participant.team || 'Team not listed'}
            </p>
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
                now={now}
                activity={activity}
                participants={[{
                  ...participant,
                  entryDetails: entriesByActivityId.get(activity.id)?.details ?? null,
                }]}
                timeZoneId={meet.meet.timeZoneId}
                detailFields={meet.meet.detailFields}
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
