import { useState } from 'react'
import ConfirmButton from './confirmButton'
import DetailInputs from './detailInputs'
import { detailsToInputs, fieldsAt, toDetails } from '../../utils/adminForms'
import { createEvent, deleteEvent, updateEvent } from '../../api/adminApi'
import { toZonedInputs, toZonedIso } from '../../utils/zonedTime'
import { formatEventTime, formatEventDate } from '../../utils/formatMeetTime'
import { formatDetailsText } from '../../utils/sportDetails'

function blankEvent(meet) {
  return { name: '', location: '', date: meet.startDate, start: '', end: '', details: {} }
}

function eventToForm(meet, event) {
  const start = toZonedInputs(event.startTime, meet.timeZoneId)
  return {
    name: event.name,
    location: event.location,
    date: start.date,
    start: start.time,
    end: toZonedInputs(event.endTime, meet.timeZoneId).time,
    details: detailsToInputs(fieldsAt(meet, 'Event'), event.details),
  }
}

function EventForm({ meet, initial, submitLabel, onSubmit, onCancel }) {
  const [form, setForm] = useState(initial)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const fields = fieldsAt(meet, 'Event')
  const multiDay = meet.startDate !== meet.endDate
  const set = (field) => (event) => setForm({ ...form, [field]: event.target.value })

  async function handleSubmit(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      await onSubmit({
        name: form.name.trim(),
        location: form.location.trim(),
        startTime: toZonedIso(form.date, form.start, meet.timeZoneId),
        endTime: form.end ? toZonedIso(form.date, form.end, meet.timeZoneId) : null,
        details: toDetails(fields, form.details),
      })
      if (!onCancel) setForm(blankEvent(meet))
    } catch (submitError) {
      setError(submitError.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="admin-form admin-form--row" onSubmit={handleSubmit} aria-label={submitLabel}>
      <label className="admin-field admin-field--wide">
        <span>Event</span>
        <input value={form.name} onChange={set('name')} required maxLength={150} placeholder="100m Dash" />
      </label>
      {multiDay && (
        <label className="admin-field">
          <span>Day</span>
          <input type="date" value={form.date} min={meet.startDate} max={meet.endDate} onChange={set('date')} required />
        </label>
      )}
      <label className="admin-field admin-field--narrow">
        <span>Starts</span>
        <input type="time" value={form.start} onChange={set('start')} required />
      </label>
      <label className="admin-field admin-field--narrow">
        <span>Ends (optional)</span>
        <input type="time" value={form.end} onChange={set('end')} />
      </label>
      <label className="admin-field">
        <span>Where</span>
        <input value={form.location} onChange={set('location')} required maxLength={150} placeholder="Main Track" />
      </label>
      <DetailInputs
        fields={fields}
        values={form.details}
        onChange={(details) => setForm({ ...form, details })}
        idPrefix={`event-${initial.name || 'new'}`}
      />
      {error && <p className="admin-error admin-field--full" role="alert">{error}</p>}
      <div className="admin-actions admin-field--full">
        <button type="submit" className="admin-button" disabled={saving}>{saving ? 'Saving…' : submitLabel}</button>
        {onCancel && <button type="button" className="admin-text-button" onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  )
}

function ScheduleTab({ data, reload }) {
  const { meet, events, registrations } = data
  const [editingId, setEditingId] = useState(null)
  const [error, setError] = useState('')
  const fields = fieldsAt(meet, 'Event')
  const sorted = [...events].sort((a, b) => new Date(a.startTime) - new Date(b.startTime))
  const multiDay = meet.startDate !== meet.endDate

  async function run(action) {
    setError('')
    try {
      await action()
      await reload()
    } catch (actionError) {
      setError(actionError.message)
    }
  }

  return (
    <section aria-labelledby="schedule-heading">
      <h2 id="schedule-heading" className="admin-section-heading">Add an event</h2>
      <div className="admin-card admin-card--plain">
        <EventForm
          meet={meet}
          initial={blankEvent(meet)}
          submitLabel="Add event"
          onSubmit={async (event) => {
            await createEvent(meet.id, event)
            await reload()
          }}
        />
      </div>

      <h2 className="admin-section-heading">Schedule ({events.length})</h2>
      {error && <p className="admin-error" role="alert">{error}</p>}
      {sorted.length === 0 && <p className="admin-muted">No events yet. Add the first one above.</p>}
      <ul className="admin-rows">
        {sorted.map((event) => {
          const entryCount = registrations.filter((entry) => entry.eventId === event.id).length
          if (editingId === event.id) {
            return (
              <li key={event.id} className="admin-row admin-row--editing">
                <EventForm
                  meet={meet}
                  initial={eventToForm(meet, event)}
                  submitLabel="Save event"
                  onCancel={() => setEditingId(null)}
                  onSubmit={async (changes) => {
                    await updateEvent(meet.id, event.id, changes)
                    setEditingId(null)
                    await reload()
                  }}
                />
              </li>
            )
          }

          const details = formatDetailsText(fields, event.details)
          return (
            <li key={event.id} className="admin-row">
              <span className="admin-row__time">
                {multiDay && <small>{formatEventDate(event.startTime, meet.timeZoneId)}</small>}
                {formatEventTime(event.startTime, meet.timeZoneId)}
              </span>
              <span className="admin-row__main">
                <strong>{event.name}</strong>
                <span className="admin-muted">
                  {[event.location, details, `${entryCount} ${entryCount === 1 ? 'entry' : 'entries'}`].filter(Boolean).join(' · ')}
                </span>
              </span>
              <span className="admin-row__actions">
                <button type="button" className="admin-text-button" onClick={() => setEditingId(event.id)}>
                  Edit<span className="sr-only"> {event.name}</span>
                </button>
                <ConfirmButton
                  label="Delete"
                  question={entryCount > 0 ? `Delete with ${entryCount} ${entryCount === 1 ? 'entry' : 'entries'}?` : 'Delete?'}
                  onConfirm={() => run(() => deleteEvent(meet.id, event.id))}
                />
              </span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export default ScheduleTab
