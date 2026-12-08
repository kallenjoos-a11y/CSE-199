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

  const registrations = pairs.map(([participantId, eventIndex], index) => ({
    id: 101 + index,
    participantId,
    eventId: events[eventIndex].id,
  }))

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
  }

  // Minutes from now that each event starts, then how long it lasts.
  const schedule = [
    ['60m Dash', -20, 30, 'Main Track'],
    ['Pole Vault', 5, 40, 'Field A'],
    ['400m Relay', 25, 20, 'Main Track'],
    ['Triple Jump', 60, 45, 'Field B'],
    ['Mile Run', 120, 20, 'Main Track'],
  ]

  // Round to the minute so times look like a real schedule.
  const base = new Date(now)
  base.setSeconds(0, 0)

  const events = schedule.map(([name, startOffset, length, location], index) => {
    const start = new Date(base.getTime() + startOffset * 60 * 1000)
    const end = new Date(start.getTime() + length * 60 * 1000)

    return {
      id: 71 + index,
      meetId: meet.id,
      name,
      startTime: start.toISOString(),
      endTime: end.toISOString(),
      location,
    }
  })

  const participants = [
    { id: 31, meetId: meet.id, name: 'Ava Brooks', team: 'Demo High School' },
    { id: 32, meetId: meet.id, name: 'Jordan Reyes', team: 'Preview Prep' },
    { id: 33, meetId: meet.id, name: 'Sam Patel', team: null },
  ]

  const pairs = [
    [31, 0], [31, 1], [31, 3],
    [32, 1], [32, 2], [32, 4],
    [33, 2], [33, 3],
  ]

  const registrations = pairs.map(([participantId, eventIndex], index) => ({
    id: 201 + index,
    participantId,
    eventId: events[eventIndex].id,
  }))

  return { meet, events, participants, registrations }
}

export function buildDemoMeets(now = new Date()) {
  return [buildFallMeet(), buildLiveMeet(now)]
}
