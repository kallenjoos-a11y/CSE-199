using System.ComponentModel.DataAnnotations;

namespace BeThere.Dtos;

public class CreateRegistrationDto
{
    [Required]
    public int ParticipantId { get; set; }

    [Required]
    public int EventId { get; set; }
}
