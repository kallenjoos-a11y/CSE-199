using System.ComponentModel.DataAnnotations;

namespace BeThere.Dtos;

public class CreateParticipantDto : IValidatableObject
{
    [Required]
    [StringLength(150)]
    public string Name { get; set; } = string.Empty;

    [StringLength(150)]
    public string? Team { get; set; }

    public IEnumerable<ValidationResult> Validate(
        ValidationContext validationContext)
    {
        if (string.IsNullOrWhiteSpace(Name))
        {
            yield return new ValidationResult(
                "Participant name is required.",
                new[] { nameof(Name) });
        }
    }
}
