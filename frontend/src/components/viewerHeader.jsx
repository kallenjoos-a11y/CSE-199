import './viewerHeader.css'

function ViewerHeader({
  meet,
  activeView,
  onViewDashboard,
  onViewMySchedule,
  onViewFullSchedule,
}) {
  return (
    <header className="viewer-header">
      <div>
        <p className="viewer-header__eyebrow">Meet {meet.meet.code}</p>
        <h1>{meet.meet.name}</h1>
        <p>{meet.meet.date} · {meet.meet.venue}</p>
      </div>

      <nav className="viewer-header__navigation" aria-label="Meet views">
        <button
          type="button"
          className={activeView === 'dashboard' ? 'is-active' : ''}
          aria-current={activeView === 'dashboard' ? 'page' : undefined}
          onClick={onViewDashboard}
        >
          Dashboard
        </button>
        <button
          type="button"
          className={activeView === 'mySchedule' ? 'is-active' : ''}
          aria-current={activeView === 'mySchedule' ? 'page' : undefined}
          onClick={onViewMySchedule}
        >
          My Schedule
        </button>
        <button
          type="button"
          className={activeView === 'fullSchedule' ? 'is-active' : ''}
          aria-current={activeView === 'fullSchedule' ? 'page' : undefined}
          onClick={onViewFullSchedule}
        >
          Full Schedule
        </button>
      </nav>
    </header>
  )
}

export default ViewerHeader
