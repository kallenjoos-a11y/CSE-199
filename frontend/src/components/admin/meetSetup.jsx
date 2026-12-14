import { useCallback, useEffect, useState } from 'react'
import AdminLink from './adminLink'
import MeetForm from './meetForm'
import ScheduleTab from './scheduleTab'
import PeopleTab from './peopleTab'
import EntriesTab from './entriesTab'
import MeetDayTab from './meetDayTab'
import ImportTab from './importTab'
import { setMeetPublished, updateMeet } from '../../api/adminApi'
import {
  getEventsByMeet,
  getMeetByCode,
  getParticipantsByMeet,
  getRegistrationsByMeet,
} from '../../api/meetApi'
import { buildAdminPath } from '../../utils/routes'
import { formatMeetDates } from '../../utils/formatMeetTime'

const TABS = [
  ['schedule', 'Schedule'],
  ['people', 'People'],
  ['entries', 'Entries'],
  ['import', 'Import'],
  ['live', 'Meet day'],
  ['details', 'Details'],
]

async function loadMeet(meetCode) {
  const meet = await getMeetByCode(meetCode)
  if (!meet) return null
  const [events, participants, registrations] = await Promise.all([
    getEventsByMeet(meet.id),
    getParticipantsByMeet(meet.id),
    getRegistrationsByMeet(meet.id),
  ])
  return { meet, events, participants, registrations }
}

// One meet, set up across four tabs, plus the meet-day controls. Every change saves straight away and
// then reloads the meet, so what you see is what spectators will get.
function MeetSetup({ meetCode, tab, navigate }) {
  const [data, setData] = useState(undefined)
  const [error, setError] = useState('')
  const [publishError, setPublishError] = useState('')

  // A quiet reload (the meet-day tab's background refresh) keeps the page
  // as it is when the network blips, instead of showing an error.
  const reload = useCallback(async ({ quiet = false } = {}) => {
    try {
      setData(await loadMeet(meetCode))
    } catch (loadError) {
      if (!quiet) setError(loadError.message)
    }
  }, [meetCode])

  useEffect(() => {
    let cancelled = false
    loadMeet(meetCode)
      .then((loaded) => {
        if (!cancelled) setData(loaded)
      })
      .catch((loadError) => {
        if (!cancelled) setError(loadError.message)
      })
    return () => {
      cancelled = true
    }
  }, [meetCode])

  if (error) return <main className="admin-page"><p className="admin-error" role="alert">{error}</p></main>
  if (data === undefined) return <p className="admin-status" role="status">Loading the meet…</p>
  if (data === null) {
    return (
      <main className="admin-page">
        <AdminLink to="/admin" navigate={navigate} className="admin-back">← My meets</AdminLink>
        <h1>Meet not found</h1>
        <p className="admin-muted">There's no meet {meetCode} that you organize.</p>
      </main>
    )
  }

  const { meet, events, registrations } = data
  const hasDetails = [...events, ...registrations].some((item) => item.details)

  async function togglePublished() {
    setPublishError('')
    try {
      await setMeetPublished(meet.id, !meet.isPublished)
      await reload()
    } catch (toggleError) {
      setPublishError(toggleError.message)
    }
  }

  return (
    <main className="admin-page admin-page--wide">
      <AdminLink to="/admin" navigate={navigate} className="admin-back">← My meets</AdminLink>

      <header className="admin-meet-header">
        <div>
          <p className="admin-eyebrow">
            {meet.isPublished ? 'Published' : 'Draft · only you can see it'}
          </p>
          <h1>{meet.name}</h1>
          <p className="admin-muted">
            {formatMeetDates(meet.startDate, meet.endDate)} · {meet.location}
          </p>
        </div>
        <div className="admin-meet-header__actions">
          <span className="admin-meet__code" aria-label={`Meet code ${meet.meetCode}`}>{meet.meetCode}</span>
          <a className="admin-button admin-button--ghost" href={`/meet/${encodeURIComponent(meet.meetCode)}`}>
            View as spectator
          </a>
          <button
            type="button"
            className={`admin-button ${meet.isPublished ? 'admin-button--ghost' : 'admin-button--publish'}`}
            onClick={togglePublished}
          >
            {meet.isPublished ? 'Unpublish' : 'Publish'}
          </button>
        </div>
      </header>
      {publishError && <p className="admin-error" role="alert">{publishError}</p>}
      {!meet.isPublished && (
        <p className="admin-note">
          Spectators who enter {meet.meetCode} see "meet not found" until you publish.
        </p>
      )}

      <nav className="admin-tabs" aria-label="Set up">
        {TABS.map(([key, label]) => (
          <AdminLink
            key={key}
            to={buildAdminPath({ page: 'meet', meetCode: meet.meetCode, tab: key })}
            navigate={navigate}
            className={`admin-tab ${tab === key ? 'is-active' : ''}`}
            aria-current={tab === key ? 'page' : undefined}
          >
            {label}
          </AdminLink>
        ))}
      </nav>

      {tab === 'schedule' && <ScheduleTab data={data} reload={reload} />}
      {tab === 'people' && <PeopleTab data={data} reload={reload} />}
      {tab === 'entries' && <EntriesTab data={data} reload={reload} />}
      {tab === 'import' && <ImportTab data={data} reload={reload} />}
      {tab === 'live' && <MeetDayTab data={data} reload={reload} />}
      {tab === 'details' && (
        <div className="admin-card admin-card--plain">
          <MeetForm
            key={meet.id}
            initialMeet={meet}
            submitLabel="Save details"
            sportLocked={hasDetails}
            onSubmit={async (changes) => {
              await updateMeet(meet.id, changes)
              await reload()
            }}
          />
        </div>
      )}
    </main>
  )
}

export default MeetSetup
