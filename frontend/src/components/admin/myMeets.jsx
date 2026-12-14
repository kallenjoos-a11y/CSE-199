import { useEffect, useState } from 'react'
import { getMyMeets } from '../../api/adminApi'
import { formatMeetDates } from '../../utils/formatMeetTime'
import { buildAdminPath } from '../../utils/routes'
import AdminLink from './adminLink'

// The meets this organizer runs, each opening its set-up pages.
function MyMeets({ navigate }) {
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
      <div className="admin-title-row">
        <div>
          <p className="admin-eyebrow">Organizer</p>
          <h1>My meets</h1>
        </div>
        <AdminLink to="/admin/new" navigate={navigate} className="admin-button">
          Create meet
        </AdminLink>
      </div>

      {error && <p className="admin-error" role="alert">{error}</p>}
      {!error && meets === null && <p className="admin-status" role="status">Loading your meets…</p>}
      {meets?.length === 0 && (
        <p className="admin-muted">You don't run any meets yet. Create one to get started.</p>
      )}

      {meets?.length > 0 && (
        <ul className="admin-meet-list">
          {meets.map((meet) => (
            <li key={meet.id} className="admin-meet">
              <div>
                <h2>
                  <AdminLink
                    to={buildAdminPath({ page: 'meet', meetCode: meet.meetCode })}
                    navigate={navigate}
                    className="admin-meet__link"
                  >
                    {meet.name}
                  </AdminLink>
                  {meet.isPublished === false && <span className="admin-badge">Draft</span>}
                </h2>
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
