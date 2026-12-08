// Sport-specific details such as Heat and Lane.
//
// The API sends:
// - meet.detailFields: the fields the meet's sport uses, in display order,
//   for example [{ key: 'heat', label: 'Heat', level: 'Event' }, ...]
// - event.details: event-level values, for example { heat: 3 }
// - registration.details: one athlete's values, for example { lane: 5 }
//
// Only fields that have a value are shown, so a dance schedule never shows
// an empty "Lane".

function hasValue(value) {
  return value !== null && value !== undefined && String(value).trim() !== ''
}

// A readable label for a key the template does not list, such as 'flight'.
function fallbackLabel(key) {
  return key.charAt(0).toUpperCase() + key.slice(1)
}

// Turns one or more details objects into labels such as ['Heat 3', 'Lane 5'],
// in the template's order. Keys missing from the template come last.
export function formatDetails(fields = [], ...detailsList) {
  const merged = Object.assign({}, ...detailsList.filter(Boolean))
  const knownKeys = new Set(fields.map((field) => field.key))

  const ordered = [
    ...fields.map((field) => [field.label, merged[field.key]]),
    ...Object.keys(merged)
      .filter((key) => !knownKeys.has(key))
      .map((key) => [fallbackLabel(key), merged[key]]),
  ]

  return ordered
    .filter(([, value]) => hasValue(value))
    .map(([label, value]) => `${label} ${value}`)
}

// The same labels joined for display, such as "Heat 3 · Lane 5", or ''.
export function formatDetailsText(fields, ...detailsList) {
  return formatDetails(fields, ...detailsList).join(' · ')
}

// The participant for an entry, carrying that entry's own details (such as a
// lane) as entryDetails so the card can show them next to the person.
export function withEntryDetails(participantsById, entry) {
  const participant = participantsById.get(entry.participantId)
  return participant ? { ...participant, entryDetails: entry.details ?? null } : null
}
