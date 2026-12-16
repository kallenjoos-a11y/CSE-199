// The schedule reader on preview deployments. No API key and no AI call:
// every upload gets the same small schedule, fitted to the meet's sport,
// first day and detail fields, so reviewers can try the whole flow
// (upload, check the preview, fix a warning, import) for free.

const EVENT_NAMES = {
  track: ['Girls 1600m Run', 'Boys 110m Hurdles', 'Girls Long Jump'],
  swim: ['Girls 50 Free', 'Boys 100 Back', 'Mixed 200 Medley Relay'],
  dance: ['Mini Jazz Solos', 'Teen Lyrical Duets', 'Senior Hip Hop Groups'],
}

const LOCATIONS = { track: 'Main Track', swim: 'Competition Pool', dance: 'Main Stage' }

const PEOPLE = [
  ['Ava Thompson', 'Ridgeview'],
  ['Jonah Ellis', 'Ridgeview'],
  ['Priya Natarajan', 'Lakeside'],
  ['Marcus Bell', null],
]

function demoDetails(fields, level, number) {
  const details = {}
  for (const field of fields.filter((item) => item.level === level)) {
    details[field.key] = field.type === 'Number' ? number : String.fromCharCode(64 + number)
  }
  return Object.keys(details).length > 0 ? details : null
}

export function demoReadSchedule(meet, fileName) {
  const fields = meet.detailFields ?? []
  const names = EVENT_NAMES[meet.sport] ?? ['Opening Session', 'Morning Round', 'Afternoon Round']

  const events = names.map((name, index) => ({
    key: `e${index + 1}`,
    name,
    date: meet.startDate,
    start: ['09:00', '10:15', '11:30'][index],
    end: null,
    location: index === 2 ? meet.location : LOCATIONS[meet.sport] ?? 'Main Hall',
    details: demoDetails(fields, 'Event', index + 1),
    warnings: [
      ...(index === 1 ? ['Start time is smudged; read as 10:15.'] : []),
      ...(index === 2 ? [`No location on the schedule, so it is at ${meet.location}.`] : []),
    ],
  }))

  const people = PEOPLE.map(([name, team], index) => ({
    key: `p${index + 1}`,
    name,
    team,
    warnings: index === 3 ? ['No team printed next to this name.'] : [],
  }))

  const pairs = [[0, 0], [1, 0], [2, 1], [3, 1], [0, 2], [2, 2]]
  const entries = pairs.map(([person, event], index) => ({
    personKey: `p${person + 1}`,
    eventKey: `e${event + 1}`,
    details: demoDetails(fields, 'Registration', (index % 2) + 3),
    warnings: [],
  }))

  return {
    draft: { events, people, entries },
    notes: [
      `This is a demo: ${fileName || 'your file'} was not read. Every upload shows this sample schedule.`,
    ],
    readBy: 'Demo reader (no AI call)',
  }
}
