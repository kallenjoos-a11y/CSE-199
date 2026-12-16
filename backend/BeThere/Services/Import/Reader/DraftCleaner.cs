using System.Globalization;
using System.Text.Json;
using BeThere.Dtos;
using MeetM.Models;

namespace BeThere.Services.Import.Reader;

/// <summary>
/// Checks a model's answer before it reaches the preview. Structured outputs
/// guarantee the shape, not the sense: keys can repeat, entries can point at
/// nothing, a time can be "9:00 AM". Everything fixable is fixed with a
/// warning the organizer will see; nothing is silently dropped.
/// </summary>
public static class DraftCleaner
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    private record Answer(
        List<ImportEvent>? Events,
        List<ImportPerson>? People,
        List<ImportEntry>? Entries,
        List<string>? Notes);

    public static (MeetImportDraft Draft, List<string> Notes) Clean(string answerJson, Meet meet)
    {
        Answer answer;
        try
        {
            answer = JsonSerializer.Deserialize<Answer>(answerJson, Json)
                ?? throw new JsonException("Empty answer.");
        }
        catch (JsonException exception)
        {
            throw new ScheduleReadException(
                "The schedule reader returned something that isn't a meet. Try again, or use a clearer photo.",
                exception);
        }

        var notes = (answer.Notes ?? new()).Where(note => !string.IsNullOrWhiteSpace(note)).ToList();
        var draft = new MeetImportDraft();
        var eventKeys = new Dictionary<string, string>();
        var personKeys = new Dictionary<string, string>();

        foreach (ImportEvent item in answer.Events ?? new())
        {
            var warnings = Tidy(item.Warnings);
            string key = $"e{draft.Events.Count + 1}";
            if (!string.IsNullOrWhiteSpace(item.Key)) eventKeys.TryAdd(item.Key, key);

            string start = NormalizeTime(item.Start, out bool startChanged);
            string? end = string.IsNullOrWhiteSpace(item.End) ? null : NormalizeTime(item.End, out _);
            if (startChanged && start.Length == 0 && !string.IsNullOrWhiteSpace(item.Start))
            {
                warnings.Add($"Couldn't read the start time \"{item.Start}\".");
            }
            if (end?.Length == 0) end = null;

            string location = item.Location?.Trim() ?? string.Empty;
            if (location.Length == 0)
            {
                location = meet.Location;
                warnings.Add($"No location on the schedule, so it is at {meet.Location}.");
            }

            string date = item.Date?.Trim() ?? string.Empty;
            if (date.Length == 0 && meet.StartDate == meet.EndDate)
            {
                date = meet.StartDate.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
            }
            if (DateOnly.TryParseExact(date, "yyyy-MM-dd", CultureInfo.InvariantCulture,
                    DateTimeStyles.None, out DateOnly parsed) &&
                (parsed < meet.StartDate || parsed > meet.EndDate))
            {
                warnings.Add("This date is outside the meet days.");
            }

            draft.Events.Add(new ImportEvent
            {
                Key = key,
                Name = item.Name?.Trim() ?? string.Empty,
                Date = date,
                Start = start,
                End = end,
                Location = location,
                Details = WithoutNulls(item.Details),
                Warnings = warnings,
            });
        }

        foreach (ImportPerson item in answer.People ?? new())
        {
            if (string.IsNullOrWhiteSpace(item.Name)) continue;
            string key = $"p{draft.People.Count + 1}";
            if (!string.IsNullOrWhiteSpace(item.Key)) personKeys.TryAdd(item.Key, key);
            draft.People.Add(new ImportPerson
            {
                Key = key,
                Name = item.Name.Trim(),
                Team = string.IsNullOrWhiteSpace(item.Team) ? null : item.Team.Trim(),
                Warnings = Tidy(item.Warnings),
            });
        }

        int unlinked = 0;
        foreach (ImportEntry item in answer.Entries ?? new())
        {
            if (!personKeys.TryGetValue(item.PersonKey ?? string.Empty, out string? personKey) ||
                !eventKeys.TryGetValue(item.EventKey ?? string.Empty, out string? eventKey))
            {
                unlinked++;
                continue;
            }
            if (draft.Entries.Any(entry => entry.PersonKey == personKey && entry.EventKey == eventKey)) continue;

            draft.Entries.Add(new ImportEntry
            {
                PersonKey = personKey,
                EventKey = eventKey,
                Details = WithoutNulls(item.Details),
                Warnings = Tidy(item.Warnings),
            });
        }

        if (unlinked > 0)
        {
            notes.Add($"{unlinked} {(unlinked == 1 ? "entry" : "entries")} pointed at an event or person that wasn't read, so {(unlinked == 1 ? "it was" : "they were")} left out.");
        }

        return (draft, notes);
    }

    private static List<string> Tidy(List<string>? warnings) =>
        (warnings ?? new()).Where(text => !string.IsNullOrWhiteSpace(text)).Select(text => text.Trim()).ToList();

    private static Dictionary<string, JsonElement>? WithoutNulls(Dictionary<string, JsonElement>? details)
    {
        if (details == null) return null;
        var kept = details
            .Where(pair => pair.Value.ValueKind != JsonValueKind.Null)
            .ToDictionary(pair => pair.Key, pair => pair.Value);
        return kept.Count == 0 ? null : kept;
    }

    /// <summary>"9:00", "09:00", "9:00 AM" or "2 pm" as 24-hour "HH:mm"; empty when unreadable.</summary>
    public static string NormalizeTime(string? text, out bool changed)
    {
        string value = text?.Trim() ?? string.Empty;
        string[] formats = { "HH:mm", "H:mm", "h:mm tt", "h:mmtt", "h tt", "htt", "HH:mm:ss" };
        if (DateTime.TryParseExact(value.ToUpperInvariant(), formats, CultureInfo.InvariantCulture,
                DateTimeStyles.None, out DateTime parsed))
        {
            string result = parsed.ToString("HH:mm", CultureInfo.InvariantCulture);
            changed = result != value;
            return result;
        }
        changed = value.Length > 0;
        return string.Empty;
    }
}
