
import { useState } from 'react'
import ParticipantList from './participantList'
import ParticipantPicker from './participantPicker'
import ViewerHeader from './viewerHeader'
import ScheduleCard from './scheduleCard'
import { withEntryDetails } from '../utils/sportDetails'
import './fullSchedule.css'
import './meet.css'

function Meet({
  meet,
  now = null,
  followedParticipantIds,
  // Whose events to show. Defaults to the follow list; a share link passes
  // its own people here while follow buttons keep using the saved list.
  shownParticipantIds = followedParticipantIds,
  isSharedView = false,
  onFollowedParticipantIdsChange,
  onViewDashboard,
  onViewFullSchedule,
  onViewMySchedule,
  onViewParticipant,
  alertsToggle = null,
}) {
  const [isPickerOpen, setIsPickerOpen] = useState(false)

  function handleToggleParticipant(participantId) {
    onFollowedParticipantIdsChange((currentIds) =>
      currentIds.includes(participantId)
        ? currentIds.filter((id) => id !== participantId)
        : [...currentIds, participantId]
    )
  }

  const shownIds = new Set(shownParticipantIds)
  const followedParticipants = meet.participants.filter((participant) =>
    shownIds.has(participant.id)
  )
  const participantsById = new Map(
    meet.participants.map((participant) => [participant.id, participant])
  )
  const upcomingActivities = [...meet.activities]
    .filter((activity) =>
      meet.entries.some((entry) =>
        entry.activityId === activity.id && shownIds.has(entry.participantId)
      )
    )
    .sort(
      (firstActivity, secondActivity) =>
        new Date(firstActivity.startTime) -
        new Date(secondActivity.startTime)
    )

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
            meetName={meet.meet.name}
            subtitle={isSharedView ? 'Shared with you' : undefined}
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
            <div className="dashboard__section-actions">
              {alertsToggle}
              <span>{upcomingActivities.length} events</span>
            </div>
          </div>

          {shownIds.size === 0 ? (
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
            <div className="schedule-list">
              {upcomingActivities.map((activity) => {
                const participantsInActivity = meet.entries
                  .filter((entry) =>
                    entry.activityId === activity.id &&
                    shownIds.has(entry.participantId)
                  )
                  .map((entry) => withEntryDetails(participantsById, entry))
                  .filter(Boolean)

                return (
                  <ScheduleCard
                    key={activity.id}
                    now={now}
                    activity={activity}
                    participants={participantsInActivity}
                    timeZoneId={meet.meet.timeZoneId}
                    detailFields={meet.meet.detailFields}
                    onViewParticipant={onViewParticipant}
                  />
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
