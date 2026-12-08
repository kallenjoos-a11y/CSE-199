using System.ComponentModel.DataAnnotations;
using System.Text.Json;

namespace BeThere.Dtos;

public class CreateRegistrationDto
{
    [Required]
    public int ParticipantId { get; set; }

    [Required]
    public int EventId { get; set; }

    /// <summary>
    /// Optional details for this athlete in the event, such as { "lane": 5 }.
    /// The API checks them against the meet's sport template before saving.
    /// </summary>
    public Dictionary<string, JsonElement>? Details { get; set; }
}
