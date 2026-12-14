using System.Globalization;
using BeThere.Dtos;
using BeThere.Sports;
using MeetDb.Data;
using MeetM.Models;
using Microsoft.EntityFrameworkCore;

namespace BeThere.Services.Import;

/// <summary>
/// Saves a meet import draft, whoever produced it. Everything is checked
/// first and saved in one transaction, so a draft with any problem saves
/// nothing. Rows already in the meet are reused rather than duplicated, so
/// importing the same sheet twice is harmless: an event matches on name and
/// start time, a person on name and team, an entry on person and event.
/// </summary>
public class MeetImportService
{
    public const int MaxEvents = 1000;
    public const int MaxPeople = 5000;
    public const int MaxEntries = 10000;

    private readonly MeetDbContext _context;

    public MeetImportService(MeetDbContext context)
    {
        _context = context;
    }

    /// <summary>
    /// Returns the result, or the problems keyed like "events[2].start".
    /// Returns (null, null) when the meet does not exist.
    /// </summary>
    public async Task<(MeetImportResult? Result, Dictionary<string, List<string>>? Errors)> ImportAsync(
        int meetId,
        MeetImportDraft draft,
        CancellationToken cancellationToken = default)
    {
        Meet? meet = await _context.Meets.SingleOrDefaultAsync(
            item => item.Id == meetId, cancellationToken);
        if (meet == null) return (null, null);

        var errors = new Dictionary<string, List<string>>();
        void Problem(string key, string message)
        {
            if (!errors.TryGetValue(key, out List<string>? list))
            {
                errors[key] = list = new List<string>();
            }
            list.Add(message);
        }

        if (draft.Events.Count > MaxEvents) Problem("events", $"An import can have at most {MaxEvents} events.");
        if (draft.People.Count > MaxPeople) Problem("people", $"An import can have at most {MaxPeople} people.");
        if (draft.Entries.Count > MaxEntries) Problem("entries", $"An import can have at most {MaxEntries} entries.");
        if (errors.Count > 0) return (null, errors);

        TimeZoneInfo zone = TimeZoneInfo.FindSystemTimeZoneById(meet.TimeZoneId);

        // Check and clean every event.
        var events = new List<(string Key, Event Event)>();
        for (int index = 0; index < draft.Events.Count; index++)
        {
            ImportEvent row = draft.Events[index];
            string at = $"events[{index}]";
            string name = row.Name?.Trim() ?? string.Empty;
            string location = row.Location?.Trim() ?? string.Empty;

            if (string.IsNullOrWhiteSpace(row.Key)) Problem($"{at}.key", "Every event needs a key.");
            else if (events.Any(item => item.Key == row.Key)) Problem($"{at}.key", $"The key \"{row.Key}\" is used twice.");
            if (name.Length == 0) Problem($"{at}.name", "Event name is required.");
            else if (name.Length > 150) Problem($"{at}.name", "Event name can be at most 150 characters.");
            if (location.Length == 0) Problem($"{at}.location", "Location is required.");
            else if (location.Length > 150) Problem($"{at}.location", "Location can be at most 150 characters.");

            DateOnly? date = ParseDate(row.Date);
            TimeOnly? start = ParseTime(row.Start);
            TimeOnly? end = string.IsNullOrWhiteSpace(row.End) ? null : ParseTime(row.End);
            if (date == null) Problem($"{at}.date", "Date must look like 2026-12-12.");
            if (start == null) Problem($"{at}.start", "Start time must look like 09:00.");
            if (!string.IsNullOrWhiteSpace(row.End) && end == null) Problem($"{at}.end", "End time must look like 09:45.");
            if (start != null && end != null && end <= start) Problem($"{at}.end", "End time must be after the start time.");

            (Dictionary<string, System.Text.Json.JsonElement>? details, List<string> detailErrors) =
                SportTemplates.Validate(meet.Sport, DetailLevel.Event, row.Details);
            foreach (string error in detailErrors) Problem($"{at}.details", error);

            if (date == null || start == null) continue;

            events.Add((row.Key ?? string.Empty, new Event
            {
                MeetId = meetId,
                Name = name,
                Location = location,
                StartTime = ToMeetTime(date.Value, start.Value, zone),
                EndTime = end == null ? null : ToMeetTime(date.Value, end.Value, zone),
                Details = details,
            }));
        }

        var people = new List<(string Key, Participant Person)>();
        for (int index = 0; index < draft.People.Count; index++)
        {
            ImportPerson row = draft.People[index];
            string at = $"people[{index}]";
            string name = row.Name?.Trim() ?? string.Empty;
            string? team = string.IsNullOrWhiteSpace(row.Team) ? null : row.Team.Trim();

            if (string.IsNullOrWhiteSpace(row.Key)) Problem($"{at}.key", "Every person needs a key.");
            else if (people.Any(item => item.Key == row.Key)) Problem($"{at}.key", $"The key \"{row.Key}\" is used twice.");
            if (name.Length == 0) Problem($"{at}.name", "Name is required.");
            else if (name.Length > 150) Problem($"{at}.name", "Name can be at most 150 characters.");
            if (team?.Length > 150) Problem($"{at}.team", "Team can be at most 150 characters.");

            people.Add((row.Key ?? string.Empty, new Participant { MeetId = meetId, Name = name, Team = team }));
        }

        var entries = new List<(string PersonKey, string EventKey, Dictionary<string, System.Text.Json.JsonElement>? Details)>();
        for (int index = 0; index < draft.Entries.Count; index++)
        {
            ImportEntry row = draft.Entries[index];
            string at = $"entries[{index}]";
            if (!draft.People.Any(person => person.Key == row.PersonKey)) Problem($"{at}.personKey", "This entry's person is not in the import.");
            if (!draft.Events.Any(item => item.Key == row.EventKey)) Problem($"{at}.eventKey", "This entry's event is not in the import.");

            (Dictionary<string, System.Text.Json.JsonElement>? details, List<string> detailErrors) =
                SportTemplates.Validate(meet.Sport, DetailLevel.Registration, row.Details);
            foreach (string error in detailErrors) Problem($"{at}.details", error);

            entries.Add((row.PersonKey, row.EventKey, details));
        }

        if (errors.Count > 0) return (null, errors);

        // Reuse what the meet already has.
        List<Event> existingEvents = await _context.Events
            .Where(item => item.MeetId == meetId).ToListAsync(cancellationToken);
        List<Participant> existingPeople = await _context.Participants
            .Where(item => item.MeetId == meetId).ToListAsync(cancellationToken);
        List<Registration> existingEntries = await _context.Registrations
            .Where(item => item.Event.MeetId == meetId).ToListAsync(cancellationToken);

        int eventsCreated = 0, eventsMatched = 0, peopleCreated = 0, peopleMatched = 0;
        var eventsByKey = new Dictionary<string, Event>();
        foreach ((string key, Event incoming) in events)
        {
            Event? match = existingEvents.FirstOrDefault(item =>
                SameText(item.Name, incoming.Name) && item.StartTime == incoming.StartTime);
            if (match == null)
            {
                _context.Events.Add(incoming);
                existingEvents.Add(incoming);
                match = incoming;
                eventsCreated++;
            }
            else
            {
                eventsMatched++;
            }
            eventsByKey[key] = match;
        }

        var peopleByKey = new Dictionary<string, Participant>();
        foreach ((string key, Participant incoming) in people)
        {
            Participant? match = existingPeople.FirstOrDefault(item =>
                SameText(item.Name, incoming.Name) && SameText(item.Team, incoming.Team));
            if (match == null)
            {
                _context.Participants.Add(incoming);
                existingPeople.Add(incoming);
                match = incoming;
                peopleCreated++;
            }
            else
            {
                peopleMatched++;
            }
            peopleByKey[key] = match;
        }

        int entriesCreated = 0, entriesSkipped = 0;
        var added = new HashSet<(Participant, Event)>();
        foreach ((string personKey, string eventKey, var details) in entries)
        {
            Participant person = peopleByKey[personKey];
            Event eventItem = eventsByKey[eventKey];
            bool exists = existingEntries.Any(entry =>
                entry.ParticipantId == person.Id && entry.EventId == eventItem.Id &&
                person.Id != 0 && eventItem.Id != 0);
            if (exists || !added.Add((person, eventItem)))
            {
                entriesSkipped++;
                continue;
            }

            _context.Registrations.Add(new Registration
            {
                Participant = person,
                Event = eventItem,
                Details = details,
            });
            entriesCreated++;
        }

        await _context.SaveChangesAsync(cancellationToken);

        return (new MeetImportResult(
            eventsCreated, eventsMatched, peopleCreated, peopleMatched,
            entriesCreated, entriesSkipped), null);
    }

    private static bool SameText(string? first, string? second) =>
        string.Equals(
            first?.Trim() ?? string.Empty,
            second?.Trim() ?? string.Empty,
            StringComparison.OrdinalIgnoreCase);

    private static DateOnly? ParseDate(string? text) =>
        DateOnly.TryParseExact(text?.Trim(), "yyyy-MM-dd", CultureInfo.InvariantCulture,
            DateTimeStyles.None, out DateOnly date) ? date : null;

    private static TimeOnly? ParseTime(string? text) =>
        TimeOnly.TryParseExact(text?.Trim(), new[] { "HH:mm", "H:mm" }, CultureInfo.InvariantCulture,
            DateTimeStyles.None, out TimeOnly time) ? time : null;

    /// <summary>A wall-clock time at the meet, with the offset in force that day.</summary>
    public static DateTimeOffset ToMeetTime(DateOnly date, TimeOnly time, TimeZoneInfo zone)
    {
        DateTime local = date.ToDateTime(time, DateTimeKind.Unspecified);
        // In the spring-forward gap the clock time does not exist; use the
        // time an hour later, as a phone's clock would show it.
        if (zone.IsInvalidTime(local)) local = local.AddHours(1);
        return new DateTimeOffset(local, zone.GetUtcOffset(local));
    }
}
