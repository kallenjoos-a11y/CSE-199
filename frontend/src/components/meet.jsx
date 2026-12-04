
import { useState } from 'react'
import ParticipantList from './participantList'
import ParticipantPicker from './participantPicker'
import ViewerHeader from './viewerHeader'
import './meet.css'

function Meet({
  meet,
  followedParticipantIds,
  onFollowedParticipantIdsChange,
  onViewDashboard,
  onViewFullSchedule,
  onViewMySchedule,
  onViewParticipant,
}) {
  const [isPickerOpen, setIsPickerOpen] = useState(false)

  function handleToggleParticipant(participantId) {
    onFollowedParticipantIdsChange((currentIds) =>
      currentIds.includes(participantId)
        ? currentIds.filter((id) => id !== participantId)
        : [...currentIds, participantId]
    )
  }

  const followedIds = new Set(followedParticipantIds)
  const followedParticipants = meet.participants.filter((participant) =>
    followedIds.has(participant.id)
  )
  const participantsById = new Map(
    meet.participants.map((participant) => [participant.id, participant])
  )
  const upcomingActivities = [...meet.activities]
    .filter((activity) =>
      meet.entries.some((entry) =>
        entry.activityId === activity.id && followedIds.has(entry.participantId)
      )
    )
    .sort(
      (firstActivity, secondActivity) =>
        new Date(firstActivity.startTime) -
        new Date(secondActivity.startTime)
    )

  function formatActivityTime(startTime) {
    const options = { dateStyle: 'medium', timeStyle: 'short' }
    try {
      return new Intl.DateTimeFormat('en-US', {
        ...options,
        timeZone: meet.meet.timeZoneId,
      }).format(new Date(startTime))
    } catch {
      return new Intl.DateTimeFormat('en-US', options).format(new Date(startTime))
    }
  }

  return (
    <section className="dashboard">
      <ViewerHeader
        meet={meet}
        activeView="dashboard"
        onViewDashboard={onViewDashboard}
        onViewMySchedule={onViewMySchedule}
        onViewFullSchedule={onViewFullSchedule}
      />

      <div className="dashboard__content">
        <aside className="dashboard__people">
          <ParticipantList
            participants={followedParticipants}
            meetCode={meet.meet.code}
            followedParticipantIds={followedParticipantIds}
            onToggleParticipant={handleToggleParticipant}
            onViewParticipant={onViewParticipant}
            emptyMessage="You are not following anyone yet."
          />
          <button
            type="button"
            className="dashboard__people-action"
            onClick={() => setIsPickerOpen((isOpen) => !isOpen)}
          >
            {followedParticipants.length > 0 ? 'Add people' : 'Find people'}
          </button>
          {isPickerOpen && (
            <ParticipantPicker
              participants={meet.participants}
              followedParticipantIds={followedParticipantIds}
              onToggleParticipant={handleToggleParticipant}
              onClose={() => setIsPickerOpen(false)}
            />
          )}
        </aside>

        <main className="dashboard__schedule">
          <div className="dashboard__section-heading">
            <div>
              <p className="dashboard__eyebrow">Personalized view</p>
              <h2>Upcoming Schedule</h2>
            </div>
            <span>{upcomingActivities.length} events</span>
          </div>

          {followedIds.size === 0 ? (
            <div className="dashboard__empty">
              <p>Follow someone to see their events here.</p>
              <button
                type="button"
                onClick={() => setIsPickerOpen(true)}
              >
                Find people
              </button>
            </div>
          ) : upcomingActivities.length === 0 ? (
            <p className="dashboard__empty">
              Your followed participants have no scheduled events.
            </p>
          ) : (
            <div className="dashboard__activity-list">
              {upcomingActivities.map((activity) => {
                const participantsInActivity = meet.entries
                  .filter((entry) =>
                    entry.activityId === activity.id &&
                    followedIds.has(entry.participantId)
                  )
                  .map((entry) => participantsById.get(entry.participantId))
                  .filter(Boolean)

                return (
                  <article className="dashboard__activity" key={activity.id}>
                    <div>
                      <h3>{activity.name}</h3>
                      <p>{formatActivityTime(activity.startTime)}</p>
                      <p>{activity.location}</p>
                    </div>
                    <ul>
                      {participantsInActivity.map((participant) => (
                        <li key={participant.id}>{participant.name}</li>
                      ))}
                    </ul>
                  </article>
                )
              })}
            </div>
          )}
        </main>
      </div>

    </section>
  )
}

export default Meet
