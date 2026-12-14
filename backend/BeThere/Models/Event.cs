using System.ComponentModel.DataAnnotations;
using System.Text.Json;

namespace MeetM.Models;

public class Event
{
    public int Id { get; set; }

    public int MeetId { get; set; }

    [StringLength(150)]
    public string Name { get; set; } = string.Empty;

    public DateTimeOffset StartTime { get; set; }

    public DateTimeOffset? EndTime { get; set; }

    [StringLength(150)]
    public string Location { get; set; } = string.Empty;

    /// <summary>
    /// Optional sport-specific details shared by everyone in the event, such
    /// as { "heat": 3 }. Which keys are allowed comes from the meet's sport
    /// template (see Sports/SportTemplates.cs). Null when there are none.
    /// </summary>
    public Dictionary<string, JsonElement>? Details { get; set; }

    /// <summary>
    /// What the organizer says is happening on meet day: "scheduled" (follow
    /// the clock), "live", "done" or "cancelled". See EventStatuses.
    /// </summary>
    [StringLength(10)]
    public string Status { get; set; } = EventStatuses.Scheduled;

    /// <summary>
    /// How many minutes late the event is running. The expected start is
    /// StartTime plus this; StartTime itself stays the printed schedule time.
    /// </summary>
    public int DelayMinutes { get; set; }

    /// <summary>When the organizer last changed Status or DelayMinutes.</summary>
    public DateTimeOffset? StatusUpdatedAt { get; set; }

    public Meet Meet { get; set; } = null!;

    public List<Registration> Registrations { get; set; } = new();
}
