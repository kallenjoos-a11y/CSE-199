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

    public Meet Meet { get; set; } = null!;

    public List<Registration> Registrations { get; set; } = new();
}
