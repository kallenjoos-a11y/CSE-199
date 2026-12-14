import { useState } from 'react'
import ConfirmButton from './confirmButton'
import { createParticipant, deleteParticipant, updateParticipant } from '../../api/adminApi'

function PersonForm({ initial, submitLabel, onSubmit, onCancel }) {
  const [name, setName] = useState(initial.name)
  const [team, setTeam] = useState(initial.team ?? '')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      await onSubmit({ name: name.trim(), team: team.trim() || null })
      if (!onCancel) {
        setName('')
        setTeam('')
      }
    } catch (submitError) {
      setError(submitError.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="admin-form admin-form--row" onSubmit={handleSubmit} aria-label={submitLabel}>
      <label className="admin-field admin-field--wide">
        <span>Name</span>
        <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={150} placeholder="Maya Lopez" />
      </label>
      <label className="admin-field admin-field--wide">
        <span>Team (optional)</span>
        <input value={team} onChange={(e) => setTeam(e.target.value)} maxLength={150} placeholder="Aurora TC" />
      </label>
      {error && <p className="admin-error admin-field--full" role="alert">{error}</p>}
      <div className="admin-actions admin-field--full">
        <button type="submit" className="admin-button" disabled={saving}>{saving ? 'Saving…' : submitLabel}</button>
        {onCancel && <button type="button" className="admin-text-button" onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  )
}

function PeopleTab({ data, reload }) {
  const { meet, participants, registrations } = data
  const [editingId, setEditingId] = useState(null)
  const [error, setError] = useState('')
  const sorted = [...participants].sort((a, b) => a.name.localeCompare(b.name))

  async function remove(person) {
    setError('')
    try {
      await deleteParticipant(meet.id, person.id)
      await reload()
    } catch (removeError) {
      setError(removeError.message)
    }
  }

  return (
    <section>
      <h2 className="admin-section-heading">Add a person</h2>
      <div className="admin-card admin-card--plain">
        <PersonForm
          initial={{ name: '', team: '' }}
          submitLabel="Add person"
          onSubmit={async (person) => {
            await createParticipant(meet.id, person)
            await reload()
          }}
        />
      </div>

      <h2 className="admin-section-heading">People ({participants.length})</h2>
      {error && <p className="admin-error" role="alert">{error}</p>}
      {sorted.length === 0 && <p className="admin-muted">No one yet. Add athletes or performers above, then put them in events on the Entries tab.</p>}
      <ul className="admin-rows">
        {sorted.map((person) => {
          const entryCount = registrations.filter((entry) => entry.participantId === person.id).length
          if (editingId === person.id) {
            return (
              <li key={person.id} className="admin-row admin-row--editing">
                <PersonForm
                  initial={person}
                  submitLabel="Save person"
                  onCancel={() => setEditingId(null)}
                  onSubmit={async (changes) => {
                    await updateParticipant(meet.id, person.id, changes)
                    setEditingId(null)
                    await reload()
                  }}
                />
              </li>
            )
          }

          return (
            <li key={person.id} className="admin-row">
              <span className="admin-row__main">
                <strong>{person.name}</strong>
                <span className="admin-muted">
                  {[person.team, `${entryCount} ${entryCount === 1 ? 'event' : 'events'}`].filter(Boolean).join(' · ')}
                </span>
              </span>
              <span className="admin-row__actions">
                <button type="button" className="admin-text-button" onClick={() => setEditingId(person.id)}>
                  Edit<span className="sr-only"> {person.name}</span>
                </button>
                <ConfirmButton
                  label="Delete"
                  question={entryCount > 0 ? `Delete and remove from ${entryCount} ${entryCount === 1 ? 'event' : 'events'}?` : 'Delete?'}
                  onConfirm={() => remove(person)}
                />
              </span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export default PeopleTab
