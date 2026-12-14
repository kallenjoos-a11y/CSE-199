// Demo meets for preview deployments, in the same shape the .NET API returns.
// FALL and DNCE mirror the backend's DevelopmentDataSeeder so previews match
// local dev.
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
    isPublished: true,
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
    isPublished: true,
    name: 'BeThere Live Demo',
    location: 'Demo Stadium',
    startDate: localDateString(now),
    endDate: localDateString(now),
    timeZoneId: Intl.DateTimeFormat().resolvedOptions().timeZone,
    sport: 'track',
    detailFields: TRACK_DETAIL_FIELDS,
  }

  // Minutes from now that each event starts, how long it lasts, where, its
  // heat (field events have none), and its meet-day state: the 60m Dash was
  // marked live and the Pole Vault is running 10 minutes late.
  const schedule = [
    ['60m Dash', -20, 30, 'Main Track', 1, 'live', 0],
    ['Pole Vault', 5, 40, 'Field A', null, 'scheduled', 10],
    ['400m Relay', 25, 20, 'Main Track', 2, 'scheduled', 0],
    ['Triple Jump', 60, 45, 'Field B', null, 'scheduled', 0],
    ['Mile Run', 120, 20, 'Main Track', 1, 'scheduled', 0],
  ]

  // Round to the minute so times look like a real schedule.
  const base = new Date(now)
  base.setSeconds(0, 0)

  const events = schedule.map((
    [name, startOffset, length, location, heat, status, delayMinutes],
    index
  ) => {
    const start = new Date(base.getTime() + startOffset * 60 * 1000)
    const end = new Date(start.getTime() + length * 60 * 1000)
    const changed = status !== 'scheduled' || delayMinutes > 0

    return {
      id: 71 + index,
      meetId: meet.id,
      name,
      startTime: start.toISOString(),
      endTime: end.toISOString(),
      location,
      details: heat ? { heat } : null,
      status,
      delayMinutes,
      statusUpdatedAt: changed ? base.toISOString() : null,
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

// The dance meet: Studio and Category on each event, performance Order per
// dancer, and never a Heat or Lane. Same data as the backend seeder.
function buildDanceMeet() {
  const meet = {
    id: 8,
    meetCode: 'DNCE',
    isPublished: true,
    name: 'Winter Showcase Dance Competition',
    location: 'Denver Performing Arts Center',
    startDate: '2026-12-13',
    endDate: '2026-12-13',
    timeZoneId: 'America/Denver',
    sport: 'dance',
    detailFields: [
      { key: 'studio', label: 'Studio', level: 'Event', type: 'Text' },
      { key: 'category', label: 'Category', level: 'Event', type: 'Text' },
      { key: 'order', label: 'Order', level: 'Registration', type: 'Number' },
    ],
  }

  // [name, start hour, studio, category]; each runs 50 minutes.
  const schedule = [
    ['Junior Jazz Solos', 9, 'A', 'Junior'],
    ['Teen Contemporary Solos', 10, 'B', 'Teen'],
    ['Junior Tap Duets', 11, 'A', 'Junior'],
    ['Teen Hip Hop Groups', 13, 'C', 'Teen'],
  ]

  const events = schedule.map(([name, hour, studio, category], index) => ({
    id: 81 + index,
    meetId: meet.id,
    name,
    startTime: `2026-12-13T${pad(hour)}:00:00-07:00`,
    endTime: `2026-12-13T${pad(hour)}:50:00-07:00`,
    location: 'Denver Performing Arts Center',
    details: { studio, category },
  }))

  const participants = [
    { id: 41, meetId: meet.id, name: 'Ava Patel', team: 'Front Range Movement' },
    { id: 42, meetId: meet.id, name: 'Lucas Brown', team: 'Front Range Movement' },
    { id: 43, meetId: meet.id, name: 'Harper Kim', team: 'Mile High Dance Academy' },
    { id: 44, meetId: meet.id, name: 'Mateo Garcia', team: 'Mile High Dance Academy' },
  ]

  // [participant id, event index, performance order]
  const pairs = [
    [41, 0, 3], [41, 3, 7],
    [42, 1, 5], [42, 3, 7],
    [43, 0, 8], [43, 2, 2],
    [44, 1, 11], [44, 2, 2],
  ]

  const registrations = pairs.map(([participantId, eventIndex, order], index) => ({
    id: 301 + index,
    participantId,
    eventId: events[eventIndex].id,
    details: { order },
  }))

  return { meet, events, participants, registrations }
}

export function buildDemoMeets(now = new Date()) {
  return [buildFallMeet(), buildLiveMeet(now), buildDanceMeet()]
}

// The same sport templates as backend/BeThere/Sports/SportTemplates.cs, for
// the create-meet form in previews (GET /bt/sports).
export const DEMO_SPORTS = [
  { sport: 'track', name: 'Track and field', fields: TRACK_DETAIL_FIELDS },
  { sport: 'swim', name: 'Swimming', fields: TRACK_DETAIL_FIELDS },
  {
    sport: 'gymnastics',
    name: 'Gymnastics',
    fields: [
      { key: 'rotation', label: 'Rotation', level: 'Event', type: 'Number' },
      { key: 'apparatus', label: 'Apparatus', level: 'Event', type: 'Text' },
    ],
  },
  {
    sport: 'dance',
    name: 'Dance',
    fields: [
      { key: 'studio', label: 'Studio', level: 'Event', type: 'Text' },
      { key: 'category', label: 'Category', level: 'Event', type: 'Text' },
      { key: 'order', label: 'Order', level: 'Registration', type: 'Number' },
    ],
  },
]
