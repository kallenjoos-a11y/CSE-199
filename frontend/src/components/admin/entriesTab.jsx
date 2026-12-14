import { useState } from 'react'
import ConfirmButton from './confirmButton'
import DetailInputs from './detailInputs'
import { detailsToInputs, fieldsAt, toDetails } from '../../utils/adminForms'
import { createEntry, deleteEntry, updateEntryDetails } from '../../api/adminApi'
import { formatEventTime } from '../../utils/formatMeetTime'

function EntryRow({ meet, entry, person, fields, reload }) {
  const [values, setValues] = useState(() => detailsToInputs(fields, entry.details))
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const dirty = JSON.stringify(toDetails(fields, values)) !== JSON.stringify(entry.details ?? null)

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
    <li className="admin-row">
      <span className="admin-row__main">
        <strong>{person?.name ?? 'Unknown person'}</strong>
        {person?.team && <span className="admin-muted">{person.team}</span>}
      </span>
      {fields.length > 0 && (
        <form
          className="admin-inline-form"
          aria-label={`Details for ${person?.name}`}
          onSubmit={(event) => {
            event.preventDefault()
            run(async () => {
              await updateEntryDetails(meet.id, entry.id, toDetails(fields, values))
              setSaved(true)
            })
          }}
        >
          <DetailInputs
            fields={fields}
            values={values}
            onChange={(next) => {
              setSaved(false)
              setValues(next)
            }}
            idPrefix={`entry-${entry.id}`}
          />
          {dirty && <button type="submit" className="admin-text-button">Save</button>}
          {saved && !dirty && <span className="admin-saved" role="status">Saved</span>}
        </form>
      )}
      <span className="admin-row__actions">
        <ConfirmButton label="Remove" question="Remove?" onConfirm={() => run(() => deleteEntry(meet.id, entry.id))} />
      </span>
      {error && <p className="admin-error admin-field--full" role="alert">{error}</p>}
    </li>
  )
}

function AddEntryForm({ meet, event, available, fields, reload }) {
  const [participantId, setParticipantId] = useState('')
  const [values, setValues] = useState(() => detailsToInputs(fields, null))
  const [error, setError] = useState('')

  async function handleSubmit(submitEvent) {
    submitEvent.preventDefault()
    setError('')
    try {
      await createEntry(meet.id, {
        participantId: Number(participantId),
        eventId: event.id,
        details: toDetails(fields, values),
      })
      setParticipantId('')
      setValues(detailsToInputs(fields, null))
      await reload()
    } catch (submitError) {
      setError(submitError.message)
    }
  }

  if (available.length === 0) {
    return <p className="admin-muted">Everyone is already in this event. Add more people on the People tab.</p>
  }

  return (
    <form className="admin-form admin-form--row" onSubmit={handleSubmit} aria-label="Add to event">
      <label className="admin-field admin-field--wide">
        <span>Person</span>
        <select value={participantId} onChange={(e) => setParticipantId(e.target.value)} required>
          <option value="">Choose someone…</option>
          {available.map((person) => (
            <option key={person.id} value={person.id}>
              {person.team ? `${person.name} (${person.team})` : person.name}
            </option>
          ))}
        </select>
      </label>
      <DetailInputs fields={fields} values={values} onChange={setValues} idPrefix="new-entry" />
      {error && <p className="admin-error admin-field--full" role="alert">{error}</p>}
      <div className="admin-actions admin-field--full">
        <button type="submit" className="admin-button">Add to event</button>
      </div>
    </form>
  )
}

function EntriesTab({ data, reload }) {
  const { meet, events, participants, registrations } = data
  const sortedEvents = [...events].sort((a, b) => new Date(a.startTime) - new Date(b.startTime))
  const [eventId, setEventId] = useState(sortedEvents[0]?.id ?? null)
  const fields = fieldsAt(meet, 'Registration')

  if (events.length === 0 || participants.length === 0) {
    return (
      <p className="admin-muted">
        Add at least one event on the Schedule tab and one person on the People tab, then put people in events here.
      </p>
    )
  }

  const event = events.find((item) => item.id === eventId) ?? sortedEvents[0]
  const peopleById = new Map(participants.map((person) => [person.id, person]))
  const entries = registrations
    .filter((entry) => entry.eventId === event.id)
    .sort((a, b) => (peopleById.get(a.participantId)?.name ?? '').localeCompare(peopleById.get(b.participantId)?.name ?? ''))
  const enteredIds = new Set(entries.map((entry) => entry.participantId))
  const available = participants
    .filter((person) => !enteredIds.has(person.id))
    .sort((a, b) => a.name.localeCompare(b.name))

  return (
    <section>
      <label className="admin-field admin-event-picker">
        <span>Event</span>
        <select value={event.id} onChange={(e) => setEventId(Number(e.target.value))}>
          {sortedEvents.map((item) => (
            <option key={item.id} value={item.id}>
              {formatEventTime(item.startTime, meet.timeZoneId)} · {item.name}
            </option>
          ))}
        </select>
      </label>

      <h2 className="admin-section-heading">Add someone to {event.name}</h2>
      <div className="admin-card admin-card--plain">
        <AddEntryForm key={event.id} meet={meet} event={event} available={available} fields={fields} reload={reload} />
      </div>

      <h2 className="admin-section-heading">In {event.name} ({entries.length})</h2>
      {entries.length === 0 && <p className="admin-muted">No one is in this event yet.</p>}
      <ul className="admin-rows">
        {entries.map((entry) => (
          <EntryRow
            key={`${entry.id}:${JSON.stringify(entry.details)}`}
            meet={meet}
            entry={entry}
            person={peopleById.get(entry.participantId)}
            fields={fields}
            reload={reload}
          />
        ))}
      </ul>
    </section>
  )
}

export default EntriesTab
