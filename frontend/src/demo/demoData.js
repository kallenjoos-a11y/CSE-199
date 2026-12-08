// Demo meets for preview deployments, in the same shape the .NET API returns.
// FALL mirrors the backend's DevelopmentDataSeeder so previews match local dev.
// LIVE is built around the current time so the live-event alerts have
// something to show whenever a reviewer opens the preview.

const FALL_EVENT_NAMES = [
  '100m Dash',
  'Long Jump',
  '400m Dash',
  'Shot Put',
  '800m Run',
  'High Jump',
  '200m Dash',
  'Discus',
  '1600m Run',
  '300m Hurdles',
]

const FALL_LOCATIONS = ['Main Track', 'Field A', 'Field B']

// Heat and lane details use the track template the API sends with each meet.
const TRACK_DETAIL_FIELDS = [
  { key: 'heat', label: 'Heat', level: 'Event', type: 'Number' },
  { key: 'lane', label: 'Lane', level: 'Registration', type: 'Number' },
]

// Same heats and lanes as the backend seeder. Field events have none.
const FALL_HEATS = {
  '100m Dash': 2,
  '400m Dash': 1,
  '800m Run': 1,
  '200m Dash': 3,
  '1600m Run': 1,
  '300m Hurdles': 2,
}

// "participantId:event name" -> lane
const FALL_LANES = {
  '21:100m Dash': 4,
  '21:200m Dash': 5,
  '22:100m Dash': 6,
  '22:400m Dash': 3,
  '22:800m Run': 2,
  '24:400m Dash': 7,
  '24:300m Hurdles': 4,
}

function pad(value) {
  return String(value).padStart(2, '0')
}

function buildFallMeet() {
  const meet = {
    id: 6,
    meetCode: 'FALL',
    name: 'Front Range Fall Classic',
    location: 'Aurora Sports Complex',
    startDate: '2026-12-12',
    endDate: '2026-12-12',
    timeZoneId: 'America/Denver',
    sport: 'track',
    detailFields: TRACK_DETAIL_FIELDS,
  }

  const events = FALL_EVENT_NAMES.map((name, index) => {
    const hour = 9 + index
    const minute = index % 2 === 0 ? 0 : 30
    // Each event lasts 45 minutes.
    const endHour = minute === 0 ? hour : hour + 1
    const endMinute = minute === 0 ? 45 : 15

    return {
      id: 51 + index,
      meetId: meet.id,
      name,
      startTime: `2026-12-12T${pad(hour)}:${pad(minute)}:00-07:00`,
      endTime: `2026-12-12T${pad(endHour)}:${pad(endMinute)}:00-07:00`,
      location: FALL_LOCATIONS[index % 3],
      details: FALL_HEATS[name] ? { heat: FALL_HEATS[name] } : null,
    }
  })

  const participants = [
    { id: 21, meetId: meet.id, name: 'Maya Chen', team: 'Summit High School' },
    { id: 22, meetId: meet.id, name: 'Noah Williams', team: 'Aurora Central' },
    { id: 23, meetId: meet.id, name: 'Sofia Martinez', team: 'Cherry Creek West' },
    { id: 24, meetId: meet.id, name: 'Eli Johnson', team: 'Rangeview High School' },
  ]

  // [participant id, event index] pairs, same as the backend seeder.
  const pairs = [
    [21, 0], [21, 1], [21, 6],
    [22, 0], [22, 2], [22, 4],
    [23, 3], [23, 5], [23, 7],
    [24, 2], [24, 8], [24, 9],
  ]

  const registrations = pairs.map(([participantId, eventIndex], index) => {
    const lane = FALL_LANES[`${participantId}:${events[eventIndex].name}`]
    return {
      id: 101 + index,
      participantId,
      eventId: events[eventIndex].id,
      details: lane ? { lane } : null,
    }
  })

  return { meet, events, participants, registrations }
}

function localDateString(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}`
}

function buildLiveMeet(now) {
  const meet = {
    id: 7,
    meetCode: 'LIVE',
    name: 'BeThere Live Demo',
    location: 'Demo Stadium',
    startDate: localDateString(now),
    endDate: localDateString(now),
    timeZoneId: Intl.DateTimeFormat().resolvedOptions().timeZone,
    sport: 'track',
    detailFields: TRACK_DETAIL_FIELDS,
  }

  // Minutes from now that each event starts, how long it lasts, where, and
  // its heat (field events have none).
  const schedule = [
    ['60m Dash', -20, 30, 'Main Track', 1],
    ['Pole Vault', 5, 40, 'Field A', null],
    ['400m Relay', 25, 20, 'Main Track', 2],
    ['Triple Jump', 60, 45, 'Field B', null],
    ['Mile Run', 120, 20, 'Main Track', 1],
  ]

  // Round to the minute so times look like a real schedule.
  const base = new Date(now)
  base.setSeconds(0, 0)

  const events = schedule.map(([name, startOffset, length, location, heat], index) => {
    const start = new Date(base.getTime() + startOffset * 60 * 1000)
    const end = new Date(start.getTime() + length * 60 * 1000)

    return {
      id: 71 + index,
      meetId: meet.id,
      name,
      startTime: start.toISOString(),
      endTime: end.toISOString(),
      location,
      details: heat ? { heat } : null,
    }
  })

  const participants = [
    { id: 31, meetId: meet.id, name: 'Ava Brooks', team: 'Demo High School' },
    { id: 32, meetId: meet.id, name: 'Jordan Reyes', team: 'Preview Prep' },
    { id: 33, meetId: meet.id, name: 'Sam Patel', team: null },
  ]

  // [participant id, event index, lane or null]
  const pairs = [
    [31, 0, 3], [31, 1, null], [31, 3, null],
    [32, 1, null], [32, 2, 5], [32, 4, null],
    [33, 2, 6], [33, 3, null],
  ]

  const registrations = pairs.map(([participantId, eventIndex, lane], index) => ({
    id: 201 + index,
    participantId,
    eventId: events[eventIndex].id,
    details: lane ? { lane } : null,
  }))

  return { meet, events, participants, registrations }
}

export function buildDemoMeets(now = new Date()) {
  return [buildFallMeet(), buildLiveMeet(now)]
}
