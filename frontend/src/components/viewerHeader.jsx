import { useCallback, useRef, useState } from 'react'
import useDismissable from '../hooks/useDismissable'
import useIsOrganizer from '../hooks/useIsOrganizer'
import { formatMeetDates } from '../utils/formatMeetTime'
import './viewerHeader.css'

export function ViewerNavigation({
  meet,
  activeView,
  onViewDashboard,
  onViewMySchedule,
  onViewFullSchedule,
  onLeave,
}) {
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const menuButtonRef = useRef(null)
  const closeMenu = useCallback(() => setIsMenuOpen(false), [])
  const isOrganizer = useIsOrganizer()

  // The scrim already handles outside clicks; this adds Escape and focus return.
  useDismissable(isMenuOpen, closeMenu, null, menuButtonRef)

  function navigate(action) {
    setIsMenuOpen(false)
    action()
  }

  return (
    <>
      <nav className="viewer-navigation" aria-label="Meet views">
        <button
          type="button"
          className={`viewer-navigation__link ${activeView === 'dashboard' ? 'is-active' : ''}`}
          aria-current={activeView === 'dashboard' ? 'page' : undefined}
          onClick={() => navigate(onViewDashboard)}
        >
          Dashboard
        </button>
        <button
          type="button"
          className={`viewer-navigation__link ${activeView === 'mySchedule' ? 'is-active' : ''}`}
          aria-current={activeView === 'mySchedule' ? 'page' : undefined}
          onClick={() => navigate(onViewMySchedule)}
        >
          My Schedule
        </button>
        <button
          type="button"
          className={`viewer-navigation__link ${activeView === 'fullSchedule' ? 'is-active' : ''}`}
          aria-current={activeView === 'fullSchedule' ? 'page' : undefined}
          onClick={() => navigate(onViewFullSchedule)}
        >
          Full Schedule
        </button>

        <button
          ref={menuButtonRef}
          type="button"
          className="viewer-navigation__menu-button"
          aria-expanded={isMenuOpen}
          aria-controls="viewer-menu-panel"
          onClick={() => setIsMenuOpen((isOpen) => !isOpen)}
        >
          <span aria-hidden="true"><i></i><i></i><i></i></span>
          <span className="sr-only">Open meet menu</span>
        </button>
      </nav>

      {isMenuOpen && (
        <>
          <button
            type="button"
            className="viewer-menu__scrim"
            aria-label="Close meet menu"
            onClick={() => setIsMenuOpen(false)}
          />
          <aside id="viewer-menu-panel" className="viewer-menu" aria-label="Meet menu">
            <div className="viewer-menu__heading">
              <div>
                <h2>Meet menu</h2>
                <p>{meet.meet.name}</p>
              </div>
              <button
                type="button"
                className="viewer-menu__close"
                aria-label="Close meet menu"
                onClick={() => setIsMenuOpen(false)}
              >
                ×
              </button>
            </div>

            <p className="viewer-menu__code">Meet code: {meet.meet.code}</p>

            <nav className="viewer-menu__mobile-links" aria-label="Mobile meet views">
              <button type="button" onClick={() => navigate(onViewDashboard)}>Dashboard</button>
              <button type="button" onClick={() => navigate(onViewMySchedule)}>My Schedule</button>
              <button type="button" onClick={() => navigate(onViewFullSchedule)}>Full Schedule</button>
            </nav>

            {isOrganizer && (
              <a className="viewer-menu__organizer" href="/admin">
                Back to organizer view
              </a>
            )}

            <button type="button" className="viewer-menu__leave" onClick={onLeave}>
              Leave meet
            </button>
          </aside>
        </>
      )}
    </>
  )
}

function ViewerHeader({ meet }) {
  return (
    <section className="meet-banner" aria-label="Meet information">
      <div className="meet-banner__title">
        <p className="meet-banner__eyebrow">Current meet</p>
        <h1>{meet.meet.name}</h1>
      </div>
      {/* On phones the same list collapses to one line plus a code chip. */}
      <dl className="meet-banner__details">
        <div className="meet-banner__detail meet-banner__detail--date">
          <dt>Date</dt><dd>{formatMeetDates(meet.meet.date, meet.meet.endDate)}</dd>
        </div>
        <div className="meet-banner__detail meet-banner__detail--venue">
          <dt>Location</dt><dd>{meet.meet.venue}</dd>
        </div>
        <div className="meet-banner__detail meet-banner__detail--code">
          <dt>Meet code</dt><dd>{meet.meet.code}</dd>
        </div>
      </dl>
    </section>
  )
}

export default ViewerHeader
