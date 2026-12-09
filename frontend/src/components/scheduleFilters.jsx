import { formatEventDate } from '../utils/formatMeetTime'
import { EMPTY_FILTERS, hasActiveFilters } from '../utils/scheduleFilters'
import './scheduleFilters.css'

// "2026-12-12" -> "Sat, Dec 12". Noon keeps the date from shifting in any zone.
function formatDayLabel(dayKey) {
  return formatEventDate(`${dayKey}T12:00:00Z`, 'UTC')
}

export function ChipGroup({ label, allLabel, options, value, onChange }) {
  return (
    <div className="schedule-filters__chips" role="group" aria-label={label}>
      {[{ key: '', label: allLabel }, ...options].map((option) => (
        <button
          key={option.key || 'all'}
          type="button"
          className="schedule-filters__chip"
          aria-pressed={value === option.key}
          onClick={() => onChange(option.key)}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

/**
 * The search box and filters above a schedule. It only shows controls that
 * can change something: no day chips for a one-day meet, no session chips
 * when every event is in one session, no team menu with one team.
 */
function ScheduleFilters({
  filters,
  onChange,
  days = [],
  sessions = [],
  teams = [],
  shownCount,
  totalCount,
}) {
  function update(key, value) {
    onChange({ ...filters, [key]: value })
  }

  const isFiltered = hasActiveFilters(filters)

  return (
    <div className="schedule-filters">
      <div className="schedule-filters__row">
        <label className="schedule-filters__search">
          <span className="sr-only">Search the schedule</span>
          <input
            type="search"
            value={filters.search}
            onChange={(event) => update('search', event.target.value)}
            placeholder="Search events, athletes, or teams"
          />
        </label>

        {teams.length > 1 && (
          <label className="schedule-filters__team">
            <span className="sr-only">Team</span>
            <select
              value={filters.team}
              onChange={(event) => update('team', event.target.value)}
            >
              <option value="">All teams</option>
              {teams.map((team) => (
                <option key={team} value={team}>
                  {team}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {days.length > 1 && (
        <ChipGroup
          label="Day"
          allLabel="All days"
          options={days.map((day) => ({ key: day, label: formatDayLabel(day) }))}
          value={filters.day}
          onChange={(day) => update('day', day)}
        />
      )}

      {sessions.length > 1 && (
        <ChipGroup
          label="Session"
          allLabel="All day"
          options={sessions}
          value={filters.session}
          onChange={(session) => update('session', session)}
        />
      )}

      {isFiltered && (
        <p className="schedule-filters__summary" aria-live="polite">
          Showing {shownCount} of {totalCount} event{totalCount === 1 ? '' : 's'}
          <button type="button" onClick={() => onChange(EMPTY_FILTERS)}>
            Clear filters
          </button>
        </p>
      )}
    </div>
  )
}

export default ScheduleFilters
