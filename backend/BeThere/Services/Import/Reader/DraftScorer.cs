using System.Text.Json;
using BeThere.Dtos;

namespace BeThere.Services.Import.Reader;

/// <summary>
/// Compares a reader's draft with the draft a person wrote by hand for the
/// same schedule (the "expected" answer). Used by the eval in BeThere.Eval.
///
/// Rows are matched by what an organizer would recognise, not by key:
/// events by name and date, people by name, entries by person and event.
/// Matching ignores case, spaces and punctuation, so "Girls 100m Dash" and
/// "GIRLS 100M DASH" are the same event.
/// </summary>
public static class DraftScorer
{
    /// <summary>How well one draft matched. Every number is from 0 to 1.</summary>
    public record Score(
        Found Events,
        Found People,
        Found Entries,
        double FieldAccuracy,
        List<string> Mistakes)
    {
        /// <summary>One number to compare runs: the mean of the three F1 scores and the field accuracy.</summary>
        public double Overall => (Events.F1 + People.F1 + Entries.F1 + FieldAccuracy) / 4;
    }

    /// <summary>
    /// Precision: of the rows the reader returned, how many are real.
    /// Recall: of the real rows, how many the reader found. F1 balances both.
    /// </summary>
    public record Found(int Expected, int Returned, int Matched)
    {
        public double Precision => Returned == 0 ? (Expected == 0 ? 1 : 0) : (double)Matched / Returned;
        public double Recall => Expected == 0 ? 1 : (double)Matched / Expected;
        public double F1 => Precision + Recall == 0 ? 0 : 2 * Precision * Recall / (Precision + Recall);
    }

    public static Score Compare(MeetImportDraft expected, MeetImportDraft actual)
    {
        var mistakes = new List<string>();
        int fieldsChecked = 0, fieldsRight = 0;

        void CheckField(string what, string? want, string? got)
        {
            fieldsChecked++;
            if (Same(want, got)) fieldsRight++;
            else mistakes.Add($"{what}: expected \"{want}\", got \"{got}\"");
        }

        // Events, by name and date.
        string EventId(ImportEvent item) => $"{Normalize(item.Name)}|{item.Date}";
        var actualEvents = actual.Events.GroupBy(EventId).ToDictionary(group => group.Key, group => group.First());
        int eventsMatched = 0;
        foreach (ImportEvent want in expected.Events)
        {
            if (!actualEvents.TryGetValue(EventId(want), out ImportEvent? got))
            {
                mistakes.Add($"Missing event: {want.Name} on {want.Date}");
                continue;
            }
            eventsMatched++;
            CheckField($"{want.Name} start", want.Start, got.Start);
            CheckField($"{want.Name} end", want.End, got.End);
            CheckField($"{want.Name} location", want.Location, got.Location);
            CheckDetails($"{want.Name}", want.Details, got.Details);
        }
        var expectedEventIds = expected.Events.Select(EventId).ToHashSet();
        foreach (ImportEvent extra in actual.Events.Where(item => !expectedEventIds.Contains(EventId(item))))
        {
            mistakes.Add($"Extra event: {extra.Name} on {extra.Date}");
        }

        // People, by name.
        var actualPeople = actual.People.GroupBy(person => Normalize(person.Name))
            .ToDictionary(group => group.Key, group => group.First());
        int peopleMatched = 0;
        foreach (ImportPerson want in expected.People)
        {
            if (!actualPeople.TryGetValue(Normalize(want.Name), out ImportPerson? got))
            {
                mistakes.Add($"Missing person: {want.Name}");
                continue;
            }
            peopleMatched++;
            CheckField($"{want.Name} team", want.Team, got.Team);
        }
        var expectedNames = expected.People.Select(person => Normalize(person.Name)).ToHashSet();
        foreach (ImportPerson extra in actual.People.Where(person => !expectedNames.Contains(Normalize(person.Name))))
        {
            mistakes.Add($"Extra person: {extra.Name}");
        }

        // Entries, by the person's name and the event's name and date.
        List<(string Id, string Label, ImportEntry Entry)> Entries(MeetImportDraft draft)
        {
            var events = draft.Events.GroupBy(item => item.Key).ToDictionary(group => group.Key, group => group.First());
            var people = draft.People.GroupBy(item => item.Key).ToDictionary(group => group.Key, group => group.First());
            var list = new List<(string, string, ImportEntry)>();
            foreach (ImportEntry entry in draft.Entries)
            {
                if (!events.TryGetValue(entry.EventKey, out ImportEvent? item) ||
                    !people.TryGetValue(entry.PersonKey, out ImportPerson? person)) continue;
                list.Add(($"{Normalize(person.Name)}|{EventId(item)}", $"{person.Name} in {item.Name}", entry));
            }
            return list;
        }

        var wantEntries = Entries(expected);
        var gotEntries = Entries(actual).GroupBy(entry => entry.Id).ToDictionary(group => group.Key, group => group.First());
        int entriesMatched = 0;
        foreach (var want in wantEntries)
        {
            if (!gotEntries.TryGetValue(want.Id, out var got))
            {
                mistakes.Add($"Missing entry: {want.Label}");
                continue;
            }
            entriesMatched++;
            CheckDetails(want.Label, want.Entry.Details, got.Entry.Details);
        }
        var wantIds = wantEntries.Select(entry => entry.Id).ToHashSet();
        foreach (var extra in gotEntries.Values.Where(entry => !wantIds.Contains(entry.Id)))
        {
            mistakes.Add($"Extra entry: {extra.Label}");
        }

        return new Score(
            new Found(expected.Events.Count, actual.Events.Count, eventsMatched),
            new Found(expected.People.Count, actual.People.Count, peopleMatched),
            new Found(wantEntries.Count, actual.Entries.Count, entriesMatched),
            fieldsChecked == 0 ? 1 : (double)fieldsRight / fieldsChecked,
            mistakes);

        void CheckDetails(string what, Dictionary<string, JsonElement>? want, Dictionary<string, JsonElement>? got)
        {
            foreach ((string key, JsonElement value) in want ?? new())
            {
                string? gotValue = got != null && got.TryGetValue(key, out JsonElement found) ? Text(found) : null;
                CheckField($"{what} {key}", Text(value), gotValue);
            }
        }
    }

    private static string? Text(JsonElement value) => value.ValueKind switch
    {
        JsonValueKind.Null or JsonValueKind.Undefined => null,
        JsonValueKind.String => value.GetString(),
        _ => value.GetRawText(),
    };

    private static bool Same(string? want, string? got) =>
        Normalize(want) == Normalize(got);

    /// <summary>Lowercase letters and digits only: "Girls 100m Dash!" becomes "girls100mdash".</summary>
    public static string Normalize(string? text) =>
        new((text ?? string.Empty).ToLowerInvariant().Where(char.IsLetterOrDigit).ToArray());
}
