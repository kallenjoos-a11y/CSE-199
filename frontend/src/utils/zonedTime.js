// Converting between "9:30 on Dec 12 in the meet's time zone" (what an
// organizer types) and an ISO time with an offset (what the API stores).
// The browser may be in a different zone from the meet, so every conversion
// names the meet's zone explicitly.

function wallClockParts(utcMs, timeZone) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(utcMs))

  const value = (type) => Number(parts.find((part) => part.type === type).value)
  return {
    year: value('year'),
    month: value('month'),
    day: value('day'),
    hour: value('hour'),
    minute: value('minute'),
    second: value('second'),
  }
}

// Minutes the zone is ahead of UTC at that moment (Denver in winter: -420).
function zoneOffsetMinutes(utcMs, timeZone) {
  const wall = wallClockParts(utcMs, timeZone)
  const wallAsUtc = Date.UTC(wall.year, wall.month - 1, wall.day, wall.hour, wall.minute, wall.second)
  return Math.round((wallAsUtc - Math.floor(utcMs / 1000) * 1000) / 60_000)
}

function formatOffset(minutes) {
  const sign = minutes < 0 ? '-' : '+'
  const absolute = Math.abs(minutes)
  const hours = String(Math.floor(absolute / 60)).padStart(2, '0')
  const rest = String(absolute % 60).padStart(2, '0')
  return `${sign}${hours}:${rest}`
}

// ('2026-12-12', '09:30', 'America/Denver') -> '2026-12-12T09:30:00-07:00'
export function toZonedIso(date, time, timeZone) {
  const [year, month, day] = date.split('-').map(Number)
  const [hour, minute] = time.split(':').map(Number)
  const wallAsUtc = Date.UTC(year, month - 1, day, hour, minute)

  // Guess with the offset at the wall time, then correct once for a
  // daylight-saving change between the guess and the real moment.
  let offset = zoneOffsetMinutes(wallAsUtc, timeZone)
  offset = zoneOffsetMinutes(wallAsUtc - offset * 60_000, timeZone)

  return `${date}T${time}:00${formatOffset(offset)}`
}

// '2026-12-12T16:30:00Z' in 'America/Denver' -> { date: '2026-12-12', time: '09:30' }
export function toZonedInputs(isoTime, timeZone) {
  if (!isoTime) return { date: '', time: '' }

  const wall = wallClockParts(new Date(isoTime).getTime(), timeZone)
  const pad = (value) => String(value).padStart(2, '0')
  return {
    date: `${wall.year}-${pad(wall.month)}-${pad(wall.day)}`,
    time: `${pad(wall.hour)}:${pad(wall.minute)}`,
  }
}
