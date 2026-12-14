import { useEffect, useState } from 'react'
import { getMyMeets } from '../../api/adminApi'
import { formatMeetDates } from '../../utils/formatMeetTime'

// The meets this organizer runs. Creating and editing meets comes in the
// next step of the admin plan, so for now each meet links to its spectator view.
function MyMeets() {
  const [meets, setMeets] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false

    getMyMeets()
      .then((list) => {
        if (!cancelled) setMeets(list)
      })
      .catch((loadError) => {
        if (!cancelled) setError(loadError.message)
      })

    return () => {
      cancelled = true
    }
  }, [])

  return (
    <main className="admin-page">
      <p className="admin-eyebrow">Organizer</p>
      <h1>My meets</h1>

      {error && <p className="admin-error" role="alert">{error}</p>}
      {!error && meets === null && <p className="admin-status" role="status">Loading your meets…</p>}
      {meets?.length === 0 && (
        <p className="admin-muted">You don't run any meets yet.</p>
      )}

      {meets?.length > 0 && (
        <ul className="admin-meet-list">
          {meets.map((meet) => (
            <li key={meet.id} className="admin-meet">
              <div>
                <h2>{meet.name}</h2>
                <p className="admin-muted">
                  {formatMeetDates(meet.startDate, meet.endDate)} · {meet.location}
                </p>
              </div>
              <span className="admin-meet__code" aria-label={`Meet code ${meet.meetCode}`}>
                {meet.meetCode}
              </span>
              <a className="admin-button admin-button--ghost" href={`/meet/${encodeURIComponent(meet.meetCode)}`}>
                View as spectator
              </a>
            </li>
          ))}
        </ul>
      )}
    </main>
  )
}

export default MyMeets
