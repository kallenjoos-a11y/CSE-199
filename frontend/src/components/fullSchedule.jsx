import ViewerHeader from './viewerHeader'
import './fullSchedule.css'
import ScheduleCard from './scheduleCard'
import { withEntryDetails } from '../utils/sportDetails'
import { formatTimeZoneName } from '../utils/formatMeetTime'

function FullSchedule({
  meet,
  now = null,
  followedParticipantIds = [],
  onlyFollowed = false,
  onViewParticipant,
  onViewDashboard,
  onViewMySchedule,
  onViewFullSchedule,
}) {
  const followedIds = new Set(followedParticipantIds)
  const timeZoneId = meet.meet.timeZoneId
  const timeZoneName = formatTimeZoneName(
    timeZoneId,
    meet.activities[0]?.startTime
  )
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
        {timeZoneName && <p>Times shown in {timeZoneName}</p>}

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
            .map((entry) => withEntryDetails(participantsById, entry))
            .filter(Boolean)

          return (
            <ScheduleCard
              key={activity.id}
              now={now}
              activity={activity}
              participants={participantsInActivity}
              timeZoneId={timeZoneId}
              detailFields={meet.meet.detailFields}
              onViewParticipant={onViewParticipant}
            />
          )
        })}
      </div>

      </div>
    </section>
  )
}

export default FullSchedule
