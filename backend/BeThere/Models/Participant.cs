using System.ComponentModel.DataAnnotations;

namespace MeetM.Models;

public class Participant
{
    public int Id { get; set; }

    public int MeetId { get; set; }

    [StringLength(150)]
    public string Name { get; set; } = string.Empty;

    [StringLength(150)]
    public string? Team { get; set; }

    public Meet Meet { get; set; } = null!;

    public List<Registration> Registrations { get; set; } = new();
}
