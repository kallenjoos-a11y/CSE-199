using System.Text.Json;

namespace MeetM.Models;

public class Registration
{
    public int Id { get; set; }

    public int ParticipantId { get; set; }

    public int EventId { get; set; }

    /// <summary>
    /// Optional sport-specific details for this one athlete in the event,
    /// such as { "lane": 5 } or { "order": 12 }. Null when there are none.
    /// </summary>
    public Dictionary<string, JsonElement>? Details { get; set; }

    public Participant Participant { get; set; } = null!;

    public Event Event { get; set; } = null!;
}
