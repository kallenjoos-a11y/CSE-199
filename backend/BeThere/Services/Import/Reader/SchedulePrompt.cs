using System.Text.Json;
using MeetM.Models;

namespace BeThere.Services.Import.Reader;

/// <summary>
/// The instructions and the answer shape the reader sends with each file.
/// Kept apart from the API call so they are easy to read, test and change.
/// </summary>
public static class SchedulePrompt
{
    /// <summary>
    /// The same for every request, so it can be cached and compared between
    /// runs of the evaluation. Meet-specific facts go in the user message.
    /// </summary>
    public const string System = """
        You read printed or handwritten sports meet schedules (photos, scans or PDFs)
        and turn them into a structured import for BeThere, an app that shows
        families when their athletes compete. An organizer reviews everything you
        return in an editable preview before it is saved, so accuracy matters more
        than completeness: leave a field empty and add a warning rather than guess.

        How to read the schedule:
        - Events: one entry per event or session as printed (for example "Girls 100m
          Dash - Heat 2" is the event "Girls 100m Dash" with heat 2 when the sport has
          a heat field). Keep the printed name, including gender and age group.
        - Times: write 24-hour "HH:mm" on the meet's own clock. Only fill "end" when
          the schedule prints an end time. When an event has no time of its own
          (for example "to follow"), leave "start" empty and add a warning.
        - Dates: "yyyy-MM-dd". Use the meet days given below; when a schedule only
          says "Saturday" or "Day 2", map it to the matching meet day. One-day meets
          use the meet's date.
        - Location: copy the field, track, pool, court, stage or room. If none is
          printed, leave it empty; the app fills in the venue and tells the organizer.
        - People: only people whose names appear. Copy names exactly, in the order
          printed (do not flip "Last, First" yourself; add a warning instead). Team,
          school or club goes in "team" when shown.
        - Entries: one per person per event they are listed in, with their own
          details (lane, order) when printed.
        - Details: only the fields listed for this meet's sport, only when printed,
          and only whole numbers of 1 or more for number fields.
        - Keys: events e1, e2, ... and people p1, p2, ... in reading order. Entries
          refer to these keys. The same person in several events keeps one key.
        - Warnings: short, specific, for the organizer ("Start time is smudged; read
          as 10:30"). Put notes about the whole file (pages missing, a section that
          could not be read) in "notes".
        - Never invent events, people, times or results that are not on the page.
          Ignore scores, results, advertisements and page decoration.
        """;

    /// <summary>The meet facts the model needs to place dates and details.</summary>
    public static string MeetContext(Meet meet)
    {
        string fields = meet.DetailFields.Count == 0
            ? "none"
            : string.Join("; ", meet.DetailFields.Select(field =>
                $"\"{field.Key}\" ({field.Label}, {field.Type.ToString().ToLowerInvariant()}, " +
                (field.Level.ToString() == "Event" ? "on the event" : "per person in an event") + ")"));

        return $"""
            Meet: {meet.Name}
            Venue: {meet.Location}
            Meet days: {meet.StartDate:yyyy-MM-dd} to {meet.EndDate:yyyy-MM-dd} ({meet.StartDate:dddd} to {meet.EndDate:dddd})
            Time zone: {meet.TimeZoneId} (write times as printed on the meet's clock)
            Sport: {meet.Sport}
            Detail fields for this sport: {fields}

            Read the attached schedule and return the import.
            """;
    }

    /// <summary>
    /// The JSON Schema the answer must follow (structured outputs). It is the
    /// import draft from docs/meet-import-draft.schema.json, with "details"
    /// narrowed to this meet's sport fields so the model can't make up keys.
    /// </summary>
    public static Dictionary<string, JsonElement> AnswerSchema(Meet meet)
    {
        object NullableString() => new { anyOf = new object[] { new { type = "string" }, new { type = "null" } } };
        object Warnings() => new { type = "array", items = new { type = "string" } };

        object Details(string level)
        {
            var fields = meet.DetailFields.Where(field => field.Level.ToString() == level).ToList();
            var properties = fields.ToDictionary(
                field => field.Key,
                field => (object)new
                {
                    anyOf = new object[]
                    {
                        new { type = field.Type.ToString() == "Number" ? "integer" : "string" },
                        new { type = "null" },
                    },
                    description = field.Label,
                });
            return new
            {
                type = "object",
                properties,
                required = fields.Select(field => field.Key).ToArray(),
                additionalProperties = false,
            };
        }

        var schema = new
        {
            type = "object",
            additionalProperties = false,
            required = new[] { "events", "people", "entries", "notes" },
            properties = new
            {
                events = new
                {
                    type = "array",
                    items = new
                    {
                        type = "object",
                        additionalProperties = false,
                        required = new[] { "key", "name", "date", "start", "end", "location", "details", "warnings" },
                        properties = new
                        {
                            key = new { type = "string" },
                            name = new { type = "string" },
                            date = new { type = "string", description = "yyyy-MM-dd" },
                            start = new { type = "string", description = "24-hour HH:mm, or empty when not printed" },
                            end = NullableString(),
                            location = new { type = "string", description = "Empty when not printed" },
                            details = Details("Event"),
                            warnings = Warnings(),
                        },
                    },
                },
                people = new
                {
                    type = "array",
                    items = new
                    {
                        type = "object",
                        additionalProperties = false,
                        required = new[] { "key", "name", "team", "warnings" },
                        properties = new
                        {
                            key = new { type = "string" },
                            name = new { type = "string" },
                            team = NullableString(),
                            warnings = Warnings(),
                        },
                    },
                },
                entries = new
                {
                    type = "array",
                    items = new
                    {
                        type = "object",
                        additionalProperties = false,
                        required = new[] { "personKey", "eventKey", "details", "warnings" },
                        properties = new
                        {
                            personKey = new { type = "string" },
                            eventKey = new { type = "string" },
                            details = Details("Registration"),
                            warnings = Warnings(),
                        },
                    },
                },
                notes = Warnings(),
            },
        };

        JsonElement element = JsonSerializer.SerializeToElement(schema);
        return element.EnumerateObject().ToDictionary(property => property.Name, property => property.Value.Clone());
    }
}
