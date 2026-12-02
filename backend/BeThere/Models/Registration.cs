namespace MeetM.Models;

public class Registration
{
    public int Id { get; set; }

    public int ParticipantId { get; set; }

    public int EventId { get; set; }

    public Participant Participant { get; set; } = null!;

    public Event Event { get; set; } = null!;
}
