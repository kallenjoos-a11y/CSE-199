import { useEffect, useState } from 'react'
import ConfirmButton from './confirmButton'
import { setEventStatus } from '../../api/adminApi'
import { formatEventDate, formatEventTime } from '../../utils/formatMeetTime'
import {
  formatExpectedStart,
  getDisplayStatus,
  getExpectedStart,
} from '../../utils/eventAlerts'
import { EventStatusBadge } from '../liveAlertsBanner'

// How often the meet-day list re-reads the meet, in case a second organizer
// is making changes too, and moves its clock along.
export const MEET_DAY_REFRESH_MS = 30_000

const DELAY_STEPS = [5, 15]
const MAX_DELAY_MINUTES = 600

function isFinished(event) {
  return event.status === 'done' || event.status === 'cancelled'
}

function byExpectedStart(first, second) {
  return getExpectedStart(first) - getExpectedStart(second)
}

function MeetDayRow({ meet, event, now, shiftLater, onChange }) {
  const status = getDisplayStatus(event, now)
  const current = event.status ?? 'scheduled'
  const delay = event.delayMinutes ?? 0
  const change = (fields) => onChange(event, {
    status: current,
    delayMinutes: delay,
    ...fields,
  })

  return (
    <li className={`admin-row meet-day-row meet-day-row--${status ?? 'scheduled'}`}>
      <div className="admin-row__time">
        <span>{formatEventTime(event.startTime, meet.timeZoneId)}</span>
        {delay > 0 && !isFinished(event) && (
          <span className="meet-day-row__expected">now {formatExpectedStart(event, meet.timeZoneId)}</span>
        )}
      </div>
      <div className="admin-row__main">
        <strong>{event.name}</strong>
        <span className="admin-muted">
          {event.location}
          {meet.startDate !== meet.endDate && ` · ${formatEventDate(event.startTime, meet.timeZoneId)}`}
        </span>
      </div>
      <EventStatusBadge activity={event} status={status} now={now} />

      <div className="meet-day-row__actions" role="group" aria-label={`${event.name} controls`}>
        {current === 'scheduled' && (
          <>
            <button type="button" className="meet-day-button meet-day-button--live" onClick={() => change({ status: 'live' })}>
              Live
            </button>
            {DELAY_STEPS.map((minutes) => (
              <button
                key={minutes}
                type="button"
                className="meet-day-button"
                aria-label={`Running ${minutes} more minutes late`}
                disabled={delay + minutes > MAX_DELAY_MINUTES}
                onClick={() => change({ delayMinutes: delay + minutes, shiftLaterEvents: shiftLater })}
              >
                +{minutes} min
              </button>
            ))}
            {delay > 0 && (
              <button
                type="button"
                className="meet-day-button"
                onClick={() => change({ delayMinutes: 0, shiftLaterEvents: shiftLater })}
              >
                On time
              </button>
            )}
          </>
        )}
        {current === 'live' && (
          <>
            <button type="button" className="meet-day-button meet-day-button--done" onClick={() => change({ status: 'done' })}>
              Done
            </button>
            <button type="button" className="meet-day-button" onClick={() => change({ status: 'scheduled' })}>
              Not live yet
            </button>
          </>
        )}
        {isFinished(event) ? (
          <button type="button" className="meet-day-button" onClick={() => change({ status: 'scheduled' })}>
            Undo
          </button>
        ) : (
          <>
            {current === 'scheduled' && (
              <button type="button" className="meet-day-button meet-day-button--done" onClick={() => change({ status: 'done' })}>
                Done
              </button>
            )}
            <ConfirmButton
              label="Cancel"
              question={`Cancel ${event.name}?`}
              onConfirm={() => change({ status: 'cancelled' })}
            />
          </>
        )}
      </div>
    </li>
  )
}

// Phone-first controls for running the meet: what is live, what is next,
// and how late things are. Every tap saves straight away; spectators see it
// within 30 seconds and following families get a push for Live and delays.
function MeetDayTab({ data, reload }) {
  const { meet, events } = data
  const [now, setNow] = useState(() => Date.now())
  const [shiftLater, setShiftLater] = useState(true)
  const [error, setError] = useState('')
  const [showFinished, setShowFinished] = useState(false)

  useEffect(() => {
    const intervalId = setInterval(() => {
      setNow(Date.now())
      reload({ quiet: true })
    }, MEET_DAY_REFRESH_MS)
    return () => clearInterval(intervalId)
  }, [reload])

  async function handleChange(event, change) {
    setError('')
    try {
      await setEventStatus(meet.id, event.id, change)
      await reload()
      setNow(Date.now())
    } catch (changeError) {
      setError(changeError.message)
    }
  }

  const upcoming = events.filter((event) => !isFinished(event)).sort(byExpectedStart)
  const finished = events.filter(isFinished).sort(byExpectedStart)

  const rowProps = { meet, now, shiftLater, onChange: handleChange }

  return (
    <section aria-labelledby="meet-day-heading" className="meet-day">
      <h2 id="meet-day-heading" className="admin-section-heading">Meet day</h2>
      <p className="admin-muted">
        Spectators see changes within 30 seconds. People following someone in the
        event get an alert when you tap Live or add a delay.
      </p>
      {!meet.isPublished && (
        <p className="admin-note">This meet is a draft, so nobody gets alerts until you publish it.</p>
      )}
      <label className="meet-day__shift">
        <input
          type="checkbox"
          checked={shiftLater}
          onChange={(event) => setShiftLater(event.target.checked)}
        />
        Delays also push back every later event
      </label>
      {error && <p className="admin-error" role="alert">{error}</p>}

      {events.length === 0 && (
        <p className="admin-muted">No events yet. Add them on the Schedule tab.</p>
      )}
      {upcoming.length > 0 && (
        <ul className="admin-rows meet-day__list" aria-label="Live and upcoming events">
          {upcoming.map((event) => <MeetDayRow key={event.id} event={event} {...rowProps} />)}
        </ul>
      )}
      {upcoming.length === 0 && events.length > 0 && (
        <p className="admin-muted">Every event is done or cancelled.</p>
      )}

      {finished.length > 0 && (
        <>
          <button
            type="button"
            className="admin-text-button meet-day__finished-toggle"
            aria-expanded={showFinished}
            onClick={() => setShowFinished(!showFinished)}
          >
            {showFinished ? 'Hide' : 'Show'} done and cancelled ({finished.length})
          </button>
          {showFinished && (
            <ul className="admin-rows meet-day__list" aria-label="Done and cancelled events">
              {finished.map((event) => <MeetDayRow key={event.id} event={event} {...rowProps} />)}
            </ul>
          )}
        </>
      )}
    </section>
  )
}

export default MeetDayTab
