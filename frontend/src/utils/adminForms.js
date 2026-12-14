// Small helpers shared by the organizer forms.

// Inputs for a sport's detail fields at one level ("Event" for heat,
// "Registration" for lane). Values stay as typed text until toDetails().
export function fieldsAt(meet, level) {
  return (meet.detailFields ?? []).filter((field) => field.level === level)
}

export function detailsToInputs(fields, details) {
  return Object.fromEntries(fields.map((field) => [field.key, details?.[field.key] ?? '']))
}

// Typed text -> { heat: 3 }. Empty boxes are left out; the API stores "no
// details" as null.
export function toDetails(fields, inputs) {
  const details = {}
  for (const field of fields) {
    const raw = String(inputs[field.key] ?? '').trim()
    if (raw === '') continue
    details[field.key] = field.type === 'Number' ? Number(raw) : raw
  }
  return Object.keys(details).length > 0 ? details : null
}


// Common zones first; the browser's own zone is added if it is not listed.
const TIME_ZONES = [
  ['America/New_York', 'Eastern'],
  ['America/Chicago', 'Central'],
  ['America/Denver', 'Mountain'],
  ['America/Phoenix', 'Arizona'],
  ['America/Los_Angeles', 'Pacific'],
  ['America/Anchorage', 'Alaska'],
  ['Pacific/Honolulu', 'Hawaii'],
]

export function timeZoneOptions(current) {
  const browserZone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const options = [...TIME_ZONES]
  for (const zone of [browserZone, current]) {
    if (zone && !options.some(([id]) => id === zone)) options.push([zone, zone.replace(/_/g, ' ')])
  }
  return options
}

export function emptyMeet() {
  const browserZone = Intl.DateTimeFormat().resolvedOptions().timeZone
  return {
    name: '',
    location: '',
    startDate: '',
    endDate: '',
    timeZoneId: TIME_ZONES.some(([id]) => id === browserZone) ? browserZone : 'America/Denver',
    sport: 'track',
  }
}

