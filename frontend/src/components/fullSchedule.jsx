import { useState } from 'react'
import ViewerHeader from './viewerHeader'
import ScheduleFilters from './scheduleFilters'
import './fullSchedule.css'
import ScheduleCard from './scheduleCard'
import { withEntryDetails } from '../utils/sportDetails'
import { formatTimeZoneName } from '../utils/formatMeetTime'
import {
  EMPTY_FILTERS,
  filterScheduleRows,
  listDays,
  listSessions,
  listTeams,
} from '../utils/scheduleFilters'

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
  const [filters, setFilters] = useState(EMPTY_FILTERS)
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

  // One row per card: the event and the people shown on it.
  const rows = activities.map((activity) => ({
    activity,
    participants: meet.entries
      .filter((entry) =>
        entry.activityId === activity.id &&
        (!onlyFollowed || followedIds.has(entry.participantId))
      )
      .map((entry) => withEntryDetails(participantsById, entry))
      .filter(Boolean),
  }))
  const shownRows = filterScheduleRows(rows, filters, timeZoneId)
  // The team menu lists the teams of the people this schedule can show.
  const teams = listTeams(
    onlyFollowed
      ? meet.participants.filter((participant) => followedIds.has(participant.id))
      : meet.participants
  )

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

      {rows.length > 0 && (
        <ScheduleFilters
          filters={filters}
          onChange={setFilters}
          days={listDays(activities, timeZoneId)}
          sessions={listSessions(activities, timeZoneId)}
          teams={teams}
          shownCount={shownRows.length}
          totalCount={rows.length}
        />
      )}

      {rows.length > 0 && shownRows.length === 0 && (
        <p className="schedule-filters__empty">No events match these filters.</p>
      )}

      <div className="schedule-list">
        {shownRows.map(({ activity, participants }) => (
          <ScheduleCard
            key={activity.id}
            now={now}
            activity={activity}
            participants={participants}
            timeZoneId={timeZoneId}
            detailFields={meet.meet.detailFields}
            onViewParticipant={onViewParticipant}
          />
        ))}
      </div>

      </div>
    </section>
  )
}

export default FullSchedule
