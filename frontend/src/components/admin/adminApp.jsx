import { useEffect, useState } from 'react'
import Header from '../eventHeader.jsx'
import AdminSignIn from './adminSignIn.jsx'
import MyMeets from './myMeets.jsx'
import CreateMeet from './createMeet.jsx'
import MeetSetup from './meetSetup.jsx'
import useRoute from '../../hooks/useRoute'
import { parseAdminRoute } from '../../utils/routes'
import { getCurrentOrganizer, signOut } from '../../api/adminApi'
import './admin.css'

// The organizer side, at /admin. It is a separate small app from the
// spectator viewer: organizers sign in, spectators never do.
function AdminApp() {
  // undefined while checking the sign-in cookie, null when signed out.
  const [organizer, setOrganizer] = useState(undefined)
  const [loadError, setLoadError] = useState('')
  const [location, navigate] = useRoute()
  const route = parseAdminRoute(location.pathname)

  useEffect(() => {
    document.title = 'BeThere organizers'
    let cancelled = false

    getCurrentOrganizer()
      .then((current) => {
        if (!cancelled) setOrganizer(current)
      })
      .catch((error) => {
        if (!cancelled) {
          setOrganizer(null)
          setLoadError(error.message)
        }
      })

    return () => {
      cancelled = true
    }
  }, [])

  async function handleSignOut() {
    await signOut()
    setOrganizer(null)
  }

  return (
    <div className="admin-app">
      <Header>
        <div className="admin-header__actions">
          <span className="admin-header__label">Organizers</span>
          {organizer && (
            <>
              <span className="admin-header__email">{organizer.email}</span>
              <button type="button" className="admin-button admin-button--ghost" onClick={handleSignOut}>
                Sign out
              </button>
            </>
          )}
        </div>
      </Header>

      {organizer === undefined && <p className="admin-status" role="status">Loading…</p>}
      {organizer === null && (
        <AdminSignIn onSignedIn={setOrganizer} initialError={loadError} />
      )}
      {organizer && route.page === 'meets' && <MyMeets navigate={navigate} />}
      {organizer && route.page === 'new' && <CreateMeet navigate={navigate} />}
      {organizer && route.page === 'meet' && (
        <MeetSetup key={route.meetCode} meetCode={route.meetCode} tab={route.tab} navigate={navigate} />
      )}
    </div>
  )
}

export default AdminApp
