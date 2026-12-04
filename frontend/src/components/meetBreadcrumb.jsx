import { formatMeetDates } from '../utils/formatMeetTime'
import './meetBreadcrumb.css'

const VIEW_NAMES = {
  meet: 'Dashboard',
  mySchedule: 'My Schedule',
  fullSchedule: 'Full Schedule',
}

// Compact meet context for detail pages: a back link that carries the meet
// name, followed by the date and venue. Keeps the page's own card as the
// headline instead of repeating the full meet banner.
function MeetBreadcrumb({ meet, returnView = 'meet', onBack }) {
  const returnName = VIEW_NAMES[returnView] ?? VIEW_NAMES.meet

  return (
    <nav className="meet-breadcrumb" aria-label="Meet">
      <button
        type="button"
        className="meet-breadcrumb__back"
        onClick={onBack}
        aria-label={`Back to ${returnName}, ${meet.meet.name}`}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path
            d="M15 5l-7 7 7 7"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <span>{meet.meet.name}</span>
      </button>
      <ul className="meet-breadcrumb__details">
        <li>{formatMeetDates(meet.meet.date, meet.meet.endDate)}</li>
        {meet.meet.venue && <li>{meet.meet.venue}</li>}
      </ul>
    </nav>
  )
}

export default MeetBreadcrumb
