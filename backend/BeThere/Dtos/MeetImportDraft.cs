using System.Text.Json;

namespace BeThere.Dtos;

/// <summary>
/// One shape for everything that can fill a meet: a pasted spreadsheet today,
/// the AI agent that reads a paper schedule next, a copied meet as a
/// template. Each producer makes a draft, the organizer checks it in the
/// editable preview, and POST /bt/meet/{id}/import saves it in one go.
/// Times are written the way a schedule prints them, on the meet's own clock
/// ("2026-12-12" and "09:00"), so a producer never deals with time zones.
/// The JSON Schema for this shape is docs/meet-import-draft.schema.json.
/// </summary>
public class MeetImportDraft
{
    public List<ImportEvent> Events { get; set; } = new();

    public List<ImportPerson> People { get; set; } = new();

    public List<ImportEntry> Entries { get; set; } = new();
}

public class ImportEvent
{
    /// <summary>Any id unique among the draft's events, used by entries.</summary>
    public string Key { get; set; } = string.Empty;

    public string Name { get; set; } = string.Empty;

    /// <summary>The day, "yyyy-MM-dd", in the meet's time zone.</summary>
    public string Date { get; set; } = string.Empty;

    /// <summary>Start time, "HH:mm" (24-hour), in the meet's time zone.</summary>
    public string Start { get; set; } = string.Empty;

    /// <summary>Optional end time, "HH:mm", on the same day.</summary>
    public string? End { get; set; }

    public string Location { get; set; } = string.Empty;

    /// <summary>Event-level sport details such as { "heat": 3 }.</summary>
    public Dictionary<string, JsonElement>? Details { get; set; }

    /// <summary>Notes for the organizer from the producer. Not saved.</summary>
    public List<string>? Warnings { get; set; }
}

public class ImportPerson
{
    /// <summary>Any id unique among the draft's people, used by entries.</summary>
    public string Key { get; set; } = string.Empty;

    public string Name { get; set; } = string.Empty;

    public string? Team { get; set; }

    public List<string>? Warnings { get; set; }
}

public class ImportEntry
{
    public string PersonKey { get; set; } = string.Empty;

    public string EventKey { get; set; } = string.Empty;

    /// <summary>Per-person sport details such as { "lane": 5 }.</summary>
    public Dictionary<string, JsonElement>? Details { get; set; }

    public List<string>? Warnings { get; set; }
}

/// <summary>What an import did. "Matched" rows were already in the meet and were reused.</summary>
public record MeetImportResult(
    int EventsCreated,
    int EventsMatched,
    int PeopleCreated,
    int PeopleMatched,
    int EntriesCreated,
    int EntriesSkipped);
