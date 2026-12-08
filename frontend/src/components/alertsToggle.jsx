import './eventAlerts.css'

// Lets a viewer opt in to browser notifications for followed people's events.
function AlertsToggle({ permission, alertsEnabled, pushActive = false, onEnable, onDisable }) {
  if (permission === 'unsupported') return null

  if (permission === 'denied') {
    return (
      <p className="alerts-toggle__hint">
        Notifications are blocked. Allow them in your browser settings to get alerts.
      </p>
    )
  }

  const isOn = alertsEnabled && permission === 'granted'

  return (
    <button
      type="button"
      className={`alerts-toggle${isOn ? ' alerts-toggle--on' : ''}`}
      aria-pressed={isOn}
      onClick={isOn ? onDisable : onEnable}
      title={isOn
        ? pushActive
          ? 'You get a notification when someone you follow is about to compete, even with BeThere closed.'
          : 'You get a notification when someone you follow is about to compete. Keep BeThere open.'
        : 'Get a notification when someone you follow is about to compete.'}
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16">
        <path
          fill="currentColor"
          d="M12 22a2.5 2.5 0 0 0 2.45-2h-4.9A2.5 2.5 0 0 0 12 22Zm7-6V11a7 7 0 0 0-5.5-6.84V3.5a1.5 1.5 0 0 0-3 0v.66A7 7 0 0 0 5 11v5l-2 2v1h18v-1l-2-2Z"
        />
      </svg>
      {isOn ? 'Alerts on' : 'Turn on alerts'}
    </button>
  )
}

export default AlertsToggle
