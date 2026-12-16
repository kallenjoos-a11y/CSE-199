import { useEffect, useMemo, useState } from 'react'
import { getMyMeets, getScheduleReader, importDraft, readSchedule } from '../../api/adminApi'
import { getEventsByMeet } from '../../api/meetApi'
import {
  countProblems,
  draftForApi,
  draftFromMeetEvents,
  draftFromSpreadsheet,
  checkImportFile,
  checkScheduleFile,
  draftFromReader,
  isScheduleFile,
  readingMessage,
  findDraftProblems,
} from '../../utils/importDraft'
import { fieldsAt } from '../../utils/adminForms'
import { shrinkPhoto } from '../../utils/shrinkPhoto'

function exampleHeaders(meet) {
  const details = (meet.detailFields ?? []).map((field) => field.label)
  return ['Event', 'Date', 'Start', 'End', 'Location', 'Name', 'Team', ...details].join(', ')
}

function plural(count, word) {
  return `${count} ${word}${count === 1 ? '' : 's'}`
}

function Warnings({ items, problems }) {
  const all = [...(problems ?? []), ...(items ?? [])]
  if (all.length === 0) return null
  return (
    <ul className="import-notes">
      {(problems ?? []).map((text) => <li key={`p:${text}`} className="import-notes__problem">{text}</li>)}
      {(items ?? []).map((text) => <li key={`w:${text}`}>{text}</li>)}
    </ul>
  )
}

function DetailCells({ fields, details, onChange, label }) {
  return fields.map((field) => (
    <td key={field.key}>
      <input
        aria-label={`${field.label} for ${label}`}
        value={details?.[field.key] ?? ''}
        inputMode={field.type === 'Number' ? 'numeric' : undefined}
        onChange={(event) => {
          const raw = event.target.value
          const next = { ...(details ?? {}) }
          if (raw.trim() === '') delete next[field.key]
          else next[field.key] = field.type === 'Number' && /^\d+$/.test(raw.trim()) ? Number(raw) : raw
          onChange(Object.keys(next).length > 0 ? next : null)
        }}
      />
    </td>
  ))
}

// The editable preview of an import draft: every cell can be fixed, rows can
// be removed, and nothing is saved until Import.
function DraftPreview({ meet, draft, setDraft, onImport, onDiscard, saving }) {
  const eventFields = fieldsAt(meet, 'Event')
  const entryFields = fieldsAt(meet, 'Registration')
  const problems = findDraftProblems(draft)
  const problemCount = countProblems(problems)
  const eventsByKey = new Map(draft.events.map((event) => [event.key, event]))
  const peopleByKey = new Map(draft.people.map((person) => [person.key, person]))

  const updateEvent = (key, fields) => setDraft({
    ...draft,
    events: draft.events.map((event) => (event.key === key ? { ...event, ...fields } : event)),
  })
  const updatePerson = (key, fields) => setDraft({
    ...draft,
    people: draft.people.map((person) => (person.key === key ? { ...person, ...fields } : person)),
  })
  const updateEntry = (index, fields) => setDraft({
    ...draft,
    entries: draft.entries.map((entry, at) => (at === index ? { ...entry, ...fields } : entry)),
  })
  const removeEvent = (key) => setDraft({
    ...draft,
    events: draft.events.filter((event) => event.key !== key),
    entries: draft.entries.filter((entry) => entry.eventKey !== key),
  })
  const removePerson = (key) => setDraft({
    ...draft,
    people: draft.people.filter((person) => person.key !== key),
    entries: draft.entries.filter((entry) => entry.personKey !== key),
  })
  const removeEntry = (index) => setDraft({
    ...draft,
    entries: draft.entries.filter((_, at) => at !== index),
  })

  return (
    <section className="import-preview" aria-label="Import preview">
      <div className="import-summary">
        <p>
          <strong>
            {plural(draft.events.length, 'event')}, {plural(draft.people.length, 'person').replace('persons', 'people')},{' '}
            {plural(draft.entries.length, 'entry').replace('entrys', 'entries')}
          </strong>
          {' '}ready to check. Anything already in the meet is skipped.
        </p>
        {problemCount > 0 && (
          <p className="admin-error" role="alert">
            Fix {plural(problemCount, 'problem')} marked in red before importing.
          </p>
        )}
        <div className="admin-actions">
          <button
            type="button"
            className="admin-button"
            disabled={saving || problemCount > 0 || (draft.events.length + draft.people.length) === 0}
            onClick={onImport}
          >
            {saving ? 'Importing…' : 'Import'}
          </button>
          <button type="button" className="admin-text-button" onClick={onDiscard}>Start over</button>
        </div>
      </div>

      {draft.events.length > 0 && (
        <>
          <h3 className="admin-section-heading">Events ({draft.events.length})</h3>
          <div className="import-table-wrap">
            <table className="import-table">
              <thead>
                <tr>
                  <th>Event</th><th>Date</th><th>Start</th><th>End</th><th>Location</th>
                  {eventFields.map((field) => <th key={field.key}>{field.label}</th>)}
                  <th><span className="sr-only">Remove</span></th>
                </tr>
              </thead>
              <tbody>
                {draft.events.map((event) => {
                  const rowProblems = problems[`events.${event.key}`]
                  const label = event.name || 'new event'
                  return [
                    <tr key={event.key} className={rowProblems ? 'has-problem' : undefined}>
                      <td><input aria-label="Event name" value={event.name} onChange={(e) => updateEvent(event.key, { name: e.target.value })} /></td>
                      <td><input aria-label={`Date for ${label}`} type="date" value={event.date} onChange={(e) => updateEvent(event.key, { date: e.target.value })} /></td>
                      <td><input aria-label={`Start for ${label}`} type="time" value={event.start} onChange={(e) => updateEvent(event.key, { start: e.target.value })} /></td>
                      <td><input aria-label={`End for ${label}`} type="time" value={event.end ?? ''} onChange={(e) => updateEvent(event.key, { end: e.target.value || null })} /></td>
                      <td><input aria-label={`Location for ${label}`} value={event.location} onChange={(e) => updateEvent(event.key, { location: e.target.value })} /></td>
                      <DetailCells fields={eventFields} details={event.details} label={label} onChange={(details) => updateEvent(event.key, { details })} />
                      <td>
                        <button type="button" className="admin-text-button admin-text-button--danger" onClick={() => removeEvent(event.key)}>
                          Remove<span className="sr-only"> {label}</span>
                        </button>
                      </td>
                    </tr>,
                    (rowProblems || event.warnings?.length > 0) && (
                      <tr key={`${event.key}:notes`} className="import-table__notes">
                        <td colSpan={6 + eventFields.length}><Warnings items={event.warnings} problems={rowProblems} /></td>
                      </tr>
                    ),
                  ]
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {draft.people.length > 0 && (
        <>
          <h3 className="admin-section-heading">People ({draft.people.length})</h3>
          <div className="import-table-wrap">
            <table className="import-table">
              <thead><tr><th>Name</th><th>Team</th><th><span className="sr-only">Remove</span></th></tr></thead>
              <tbody>
                {draft.people.map((person) => {
                  const rowProblems = problems[`people.${person.key}`]
                  return (
                    <tr key={person.key} className={rowProblems ? 'has-problem' : undefined}>
                      <td>
                        <input aria-label="Person name" value={person.name} onChange={(e) => updatePerson(person.key, { name: e.target.value })} />
                        <Warnings items={person.warnings} problems={rowProblems} />
                      </td>
                      <td><input aria-label={`Team for ${person.name || 'new person'}`} value={person.team ?? ''} onChange={(e) => updatePerson(person.key, { team: e.target.value || null })} /></td>
                      <td>
                        <button type="button" className="admin-text-button admin-text-button--danger" onClick={() => removePerson(person.key)}>
                          Remove<span className="sr-only"> {person.name}</span>
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {draft.entries.length > 0 && (
        <>
          <h3 className="admin-section-heading">Entries ({draft.entries.length})</h3>
          <div className="import-table-wrap">
            <table className="import-table">
              <thead>
                <tr>
                  <th>Person</th><th>Event</th>
                  {entryFields.map((field) => <th key={field.key}>{field.label}</th>)}
                  <th><span className="sr-only">Remove</span></th>
                </tr>
              </thead>
              <tbody>
                {draft.entries.map((entry, index) => {
                  const person = peopleByKey.get(entry.personKey)
                  const event = eventsByKey.get(entry.eventKey)
                  const label = `${person?.name} in ${event?.name}`
                  return (
                    <tr key={`${entry.personKey}:${entry.eventKey}`}>
                      <td>{person?.name}<Warnings items={entry.warnings} /></td>
                      <td>{event?.name} <span className="admin-muted">{event?.start}</span></td>
                      <DetailCells fields={entryFields} details={entry.details} label={label} onChange={(details) => updateEntry(index, { details })} />
                      <td>
                        <button type="button" className="admin-text-button admin-text-button--danger" onClick={() => removeEntry(index)}>
                          Remove<span className="sr-only"> {label}</span>
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  )
}

// Phase 5: a photo or PDF of a paper schedule, read by Claude on the server.
// The answer is only a draft; it goes to the same preview as a spreadsheet.
function ReadingStatus() {
  const [seconds, setSeconds] = useState(0)

  useEffect(() => {
    const started = Date.now()
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 1000)
    return () => clearInterval(timer)
  }, [])

  return (
    <div className="import-reading" role="status">
      <span className="import-reading__spinner" aria-hidden="true" />
      <span>{readingMessage(seconds)}</span>
      <span className="import-reading__time" aria-hidden="true">
        {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
      </span>
    </div>
  )
}

function ReadPaperSchedule({ meet, reader, reading, error, onFile }) {
  if (reader === null) return null

  return (
    <div className="admin-card admin-card--plain import-paper" aria-label="Read a paper schedule">
      <h3 className="admin-section-heading">Read a paper schedule</h3>
      {reader.available ? (
        <>
          <p className="admin-muted">
            Upload a photo or PDF of the printed schedule or heat sheet. {reader.name} reads it into
            a preview for {meet.name}; check every row before you import.
          </p>
          <div className="import-file">
            <label className={`admin-button import-file__button${reading ? ' is-disabled' : ''}`}>
              {reading ? 'Reading the schedule…' : 'Choose a photo or PDF'}
              <input
                type="file"
                accept="image/jpeg,image/png,image/gif,image/webp,application/pdf,.heic,.heif"
                className="sr-only"
                disabled={reading}
                onChange={(event) => {
                  onFile(event.target.files?.[0])
                  event.target.value = ''
                }}
              />
            </label>
            {!reading && <span className="admin-muted">or drop it on the box below</span>}
          </div>
          {reading && <ReadingStatus />}
        </>
      ) : (
        <p className="admin-muted">
          Reading paper schedules isn't set up on this server yet. The server needs a Claude or Gemini API
          key; see docs/ai-schedule-reader.md. Spreadsheets and copying a meet still work.
        </p>
      )}
      {error && <p className="admin-error" role="alert">{error}</p>}
    </div>
  )
}

function CopyFromMeet({ meet, onDraft }) {
  const [meets, setMeets] = useState(null)
  const [sourceId, setSourceId] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    getMyMeets()
      .then((list) => {
        if (!cancelled) setMeets(list.filter((item) => item.id !== meet.id))
      })
      .catch(() => {
        if (!cancelled) setMeets([])
      })
    return () => {
      cancelled = true
    }
  }, [meet.id])

  if (!meets || meets.length === 0) return null

  async function handleCopy(event) {
    event.preventDefault()
    setError('')
    const source = meets.find((item) => item.id === Number(sourceId))
    if (!source) return
    try {
      const events = await getEventsByMeet(source.id)
      if (events.length === 0) {
        setError(`${source.name} has no events to copy.`)
        return
      }
      onDraft(draftFromMeetEvents(source, events, meet))
    } catch (copyError) {
      setError(copyError.message)
    }
  }

  return (
    <form className="admin-card admin-card--plain admin-form admin-form--row import-copy" onSubmit={handleCopy} aria-label="Copy events from another meet">
      <label className="admin-field admin-field--wide">
        <span>Copy the events from another meet</span>
        <select value={sourceId} onChange={(event) => setSourceId(event.target.value)} required>
          <option value="">Choose a meet</option>
          {meets.map((item) => <option key={item.id} value={item.id}>{item.name} ({item.meetCode})</option>)}
        </select>
      </label>
      <div className="admin-actions">
        <button type="submit" className="admin-button admin-button--ghost">Preview copy</button>
      </div>
      <p className="admin-muted admin-field--full">
        Events move to this meet's first day at the same times. People and entries are not copied.
      </p>
      {error && <p className="admin-error admin-field--full" role="alert">{error}</p>}
    </form>
  )
}

// Fill a meet from a spreadsheet or another meet. Every source becomes an
// import draft, which the organizer checks here before anything is saved.
function ImportTab({ data, reload }) {
  const { meet } = data
  const [text, setText] = useState('')
  const [draft, setDraft] = useState(null)
  const [readError, setReadError] = useState('')
  const [ignored, setIgnored] = useState([])
  const [saveError, setSaveError] = useState('')
  const [saving, setSaving] = useState(false)
  const [result, setResult] = useState(null)
  const [dragging, setDragging] = useState(false)
  const [reader, setReader] = useState(null)
  const [reading, setReading] = useState(false)
  const [paperError, setPaperError] = useState('')
  const [notes, setNotes] = useState([])
  const headers = useMemo(() => exampleHeaders(meet), [meet])

  useEffect(() => {
    let cancelled = false
    getScheduleReader(meet.id)
      .then((status) => {
        if (!cancelled) setReader(status)
      })
      .catch(() => {
        if (!cancelled) setReader({ available: false, name: '' })
      })
    return () => {
      cancelled = true
    }
  }, [meet.id])

  function showDraft(next, ignoredColumns = [], readerNotes = []) {
    setDraft(next)
    setIgnored(ignoredColumns)
    setNotes(readerNotes)
    setResult(null)
    setSaveError('')
  }

  function readText(sheetText) {
    const read = draftFromSpreadsheet(sheetText, meet)
    setReadError(read.error ?? '')
    if (read.draft) showDraft(read.draft, read.columns?.ignored ?? [])
  }

  function handleRead(event) {
    event.preventDefault()
    readText(text)
  }

  // A chosen or dropped file goes through the same reader as pasted text.
  async function handlePaper(file) {
    if (!file) return
    setPaperError('')
    if (!isScheduleFile(file)) {
      setPaperError(checkScheduleFile(file))
      return
    }
    setReading(true)
    try {
      // Big phone photos are shrunk (and HEIC converted, where the browser
      // can) before the checks, so they upload fast and pass the size limit.
      const photo = await shrinkPhoto(file).catch(() => file)
      const problem = checkScheduleFile(photo)
      if (problem) {
        setPaperError(problem)
        return
      }
      const answer = await readSchedule(meet.id, photo)
      showDraft(draftFromReader(answer), [], [`Read by ${answer.readBy}. Check every row against the paper before importing.`, ...answer.notes])
    } catch (paperProblem) {
      setPaperError(paperProblem.message)
    } finally {
      setReading(false)
    }
  }

  async function handleFile(file) {
    if (!file) return
    setReadError('')
    if (reader?.available && isScheduleFile(file)) {
      handlePaper(file)
      return
    }
    const problem = checkImportFile(file)
    if (problem) {
      setReadError(problem)
      return
    }
    try {
      const fileText = (await file.text()).replace(/^\uFEFF/, '')
      setText(fileText)
      readText(fileText)
    } catch {
      setReadError(`${file.name} could not be read.`)
    }
  }

  async function handleImport() {
    setSaving(true)
    setSaveError('')
    try {
      const saved = await importDraft(meet.id, draftForApi(draft))
      setResult(saved)
      setDraft(null)
      setText('')
      await reload()
    } catch (importError) {
      setSaveError(importError.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <section aria-labelledby="import-heading" className="import">
      <h2 id="import-heading" className="admin-section-heading">Import</h2>

      {result && (
        <p className="admin-note" role="status">
          Imported {plural(result.eventsCreated, 'event')}, {plural(result.peopleCreated, 'person').replace('persons', 'people')} and{' '}
          {plural(result.entriesCreated, 'entry').replace('entrys', 'entries')}.
          {(result.eventsMatched + result.peopleMatched + result.entriesSkipped) > 0 &&
            ` ${result.eventsMatched + result.peopleMatched + result.entriesSkipped} were already in the meet and were skipped.`}
        </p>
      )}

      {draft === null ? (
        <>
          <ReadPaperSchedule
            meet={meet}
            reader={reader}
            reading={reading}
            error={paperError}
            onFile={handlePaper}
          />
          <form
            className={`admin-card admin-card--plain admin-form import-drop${dragging ? ' is-dragging' : ''}`}
            onSubmit={handleRead}
            aria-label="Paste a spreadsheet"
            onDragOver={(event) => {
              event.preventDefault()
              setDragging(true)
            }}
            onDragLeave={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false)
            }}
            onDrop={(event) => {
              event.preventDefault()
              setDragging(false)
              handleFile(event.dataTransfer.files?.[0])
            }}
          >
            <div className="import-file">
              <label className="admin-button admin-button--ghost import-file__button">
                Choose a CSV file
                <input
                  type="file"
                  accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain"
                  className="sr-only"
                  onChange={(event) => {
                    handleFile(event.target.files?.[0])
                    event.target.value = ''
                  }}
                />
              </label>
              <span className="admin-muted">or drop it here, or paste below</span>
            </div>
            <label className="admin-field admin-field--full">
              <span>Paste from a spreadsheet or CSV file</span>
              <textarea
                className="import-paste"
                rows={8}
                value={text}
                onChange={(event) => setText(event.target.value)}
                placeholder={headers}
                spellCheck={false}
              />
            </label>
            <p className="admin-muted">
              Select the cells in Excel or Google Sheets, header row included, and paste them here.
              One row per person in an event. Columns that work: {headers}. Rows without a name add
              just the event; rows without an event add just the person.
            </p>
            {readError && <p className="admin-error" role="alert">{readError}</p>}
            <div className="admin-actions">
              <button type="submit" className="admin-button" disabled={!text.trim()}>Preview import</button>
            </div>
          </form>
          <CopyFromMeet meet={meet} onDraft={(next) => showDraft(next)} />
        </>
      ) : (
        <>
          {notes.length > 0 && (
            <ul className="admin-note import-reader-notes" aria-label="Notes from the schedule reader">
              {notes.map((note) => <li key={note}>{note}</li>)}
            </ul>
          )}
          {ignored.length > 0 && (
            <p className="admin-muted">Columns not used: {ignored.join(', ')}.</p>
          )}
          {saveError && <p className="admin-error" role="alert">{saveError}</p>}
          <DraftPreview
            meet={meet}
            draft={draft}
            setDraft={setDraft}
            saving={saving}
            onImport={handleImport}
            onDiscard={() => showDraft(null)}
          />
        </>
      )}
    </section>
  )
}

export default ImportTab
