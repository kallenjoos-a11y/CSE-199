import { useEffect, useState } from 'react'
import { getSports } from '../../api/adminApi'
import { timeZoneOptions } from '../../utils/adminForms'

// The meet's name, place, dates, time zone and sport. Used to create a meet
// and on the Details tab.
function MeetForm({ initialMeet, submitLabel, onSubmit, sportLocked = false }) {
  const [meet, setMeet] = useState(initialMeet)
  const [sports, setSports] = useState([])
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    getSports().then(setSports).catch(() => setSports([]))
  }, [])

  function update(field, value) {
    setSaved(false)
    setMeet((current) => {
      const next = { ...current, [field]: value }
      // A one-day meet is the usual case, so the end date follows the start.
      if (field === 'startDate' && (!current.endDate || current.endDate < value)) next.endDate = value
      return next
    })
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      await onSubmit({
        name: meet.name.trim(),
        location: meet.location.trim(),
        startDate: meet.startDate,
        endDate: meet.endDate || meet.startDate,
        timeZoneId: meet.timeZoneId,
        sport: meet.sport,
      })
      setSaved(true)
    } catch (submitError) {
      setError(submitError.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="admin-form admin-form--grid" onSubmit={handleSubmit}>
      <label className="admin-field admin-field--wide">
        <span>Meet name</span>
        <input value={meet.name} onChange={(e) => update('name', e.target.value)} required maxLength={150} placeholder="Front Range Fall Classic" />
      </label>
      <label className="admin-field admin-field--wide">
        <span>Venue</span>
        <input value={meet.location} onChange={(e) => update('location', e.target.value)} required maxLength={150} placeholder="Aurora Sports Complex" />
      </label>
      <label className="admin-field">
        <span>First day</span>
        <input type="date" value={meet.startDate} onChange={(e) => update('startDate', e.target.value)} required />
      </label>
      <label className="admin-field">
        <span>Last day</span>
        <input type="date" value={meet.endDate} min={meet.startDate || undefined} onChange={(e) => update('endDate', e.target.value)} required />
      </label>
      <label className="admin-field">
        <span>Time zone</span>
        <select value={meet.timeZoneId} onChange={(e) => update('timeZoneId', e.target.value)}>
          {timeZoneOptions(meet.timeZoneId).map(([id, label]) => (
            <option key={id} value={id}>{label}</option>
          ))}
        </select>
      </label>
      <label className="admin-field">
        <span>Sport</span>
        <select value={meet.sport} onChange={(e) => update('sport', e.target.value)} disabled={sportLocked}>
          {(sports.length > 0 ? sports : [{ sport: meet.sport, name: meet.sport }]).map((sport) => (
            <option key={sport.sport} value={sport.sport}>{sport.name}</option>
          ))}
        </select>
      </label>
      {sportLocked && (
        <p className="admin-muted admin-field--wide admin-small">
          The sport can't change once events or entries have heats, lanes or other details.
        </p>
      )}

      {error && <p className="admin-error admin-field--wide" role="alert">{error}</p>}
      <div className="admin-actions admin-field--wide">
        <button type="submit" className="admin-button" disabled={saving}>
          {saving ? 'Saving…' : submitLabel}
        </button>
        {saved && !error && <span className="admin-saved" role="status">Saved</span>}
      </div>
    </form>
  )
}

export default MeetForm
