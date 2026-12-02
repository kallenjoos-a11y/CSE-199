using System.ComponentModel.DataAnnotations;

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

    public Meet Meet { get; set; } = null!;

    public List<Registration> Registrations { get; set; } = new();
}
