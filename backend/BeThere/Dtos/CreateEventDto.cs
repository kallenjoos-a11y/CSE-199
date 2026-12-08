using System.ComponentModel.DataAnnotations;
using System.Text.Json;

namespace BeThere.Dtos;

public class CreateEventDto : IValidatableObject
{
    [Required]
    [StringLength(150)]
    public string Name { get; set; } = string.Empty;

    public DateTimeOffset StartTime { get; set; }

    public DateTimeOffset? EndTime { get; set; }

    [Required]
    [StringLength(150)]
    public string Location { get; set; } = string.Empty;

    /// <summary>
    /// Optional event-level details such as { "heat": 3 }. The API checks
    /// them against the meet's sport template before saving.
    /// </summary>
    public Dictionary<string, JsonElement>? Details { get; set; }

    public IEnumerable<ValidationResult> Validate(
        ValidationContext validationContext)
    {
        if (string.IsNullOrWhiteSpace(Name))
        {
            yield return new ValidationResult(
                "Event name is required.",
                new[] { nameof(Name) });
        }

        if (StartTime == default)
        {
            yield return new ValidationResult(
                "Event start time is required.",
                new[] { nameof(StartTime) });
        }

        if (string.IsNullOrWhiteSpace(Location))
        {
            yield return new ValidationResult(
                "Event location is required.",
                new[] { nameof(Location) });
        }

        if (EndTime.HasValue &&
            StartTime != default &&
            EndTime.Value <= StartTime)
        {
            yield return new ValidationResult(
                "Event end time must be after the start time.",
                new[] { nameof(StartTime), nameof(EndTime) });
        }
    }
}
