namespace MeetM.Models;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using BeThere.Sports;

public class Meet : IValidatableObject
{
    public int Id { get; set; }

    [StringLength(150)]
    public string Name { get; set; } = string.Empty;

    [StringLength(150)]
    public string Location { get; set; } = string.Empty;

    public DateOnly StartDate { get; set; }
    public DateOnly EndDate { get; set; }

    [StringLength(100)]
    public string TimeZoneId { get; set; } = string.Empty;
    public string MeetCode { get; set; } = string.Empty;

    /// <summary>
    /// The sport this meet is for, such as "track", "swim", or "dance".
    /// It picks which detail fields (Heat, Lane, Order...) apply.
    /// </summary>
    [StringLength(30)]
    public string Sport { get; set; } = SportTemplates.DefaultSport;

    /// <summary>
    /// The detail fields this meet's sport uses, with their labels, so the
    /// frontend (and later the admin page) can show them in a fixed order.
    /// Computed from the template in code; not stored in the database.
    /// </summary>
    [NotMapped]
    public IReadOnlyList<SportDetailField> DetailFields =>
        SportTemplates.Find(Sport)?.Fields ?? Array.Empty<SportDetailField>();

    /// <summary>
    /// Whether spectators can open the meet. New meets start as drafts so
    /// organizers can build them first; meets from before this existed are
    /// published. Organizers always see their own meets.
    /// </summary>
    public bool IsPublished { get; set; } = true;

    public List<Event> Events { get; set; } = new();

    public List<Participant> Participants { get; set; } = new();

    public IEnumerable<ValidationResult> Validate(
        ValidationContext validationContext)
    {
        if (string.IsNullOrWhiteSpace(Name))
        {
            yield return new ValidationResult(
                "Meet name is required.",
                new[] { nameof(Name) });
        }

        if (string.IsNullOrWhiteSpace(Location))
        {
            yield return new ValidationResult(
                "Meet location is required.",
                new[] { nameof(Location) });
        }

        if (StartDate == default)
        {
            yield return new ValidationResult(
                "Start date is required.",
                new[] { nameof(StartDate) });
        }

        if (EndDate == default)
        {
            yield return new ValidationResult(
                "End date is required.",
                new[] { nameof(EndDate) });
        }

        if (StartDate != default &&
            EndDate != default &&
            StartDate > EndDate)
        {
            yield return new ValidationResult(
                "Start date cannot be after end date.",
                new[] { nameof(StartDate), nameof(EndDate) });
        }

        string? timeZoneError = null;

        if (string.IsNullOrWhiteSpace(TimeZoneId))
        {
            timeZoneError = "Time zone is required.";
        }
        else
        {
            try
            {
                TimeZoneInfo.FindSystemTimeZoneById(TimeZoneId);
            }
            catch (TimeZoneNotFoundException)
            {
                timeZoneError = "The specified time zone was not found.";
            }
            catch (InvalidTimeZoneException)
            {
                timeZoneError = "The specified time zone is invalid.";
            }
        }

        if (timeZoneError is not null)
        {
            yield return new ValidationResult(
                timeZoneError,
                new[] { nameof(TimeZoneId) });
        }
    }
}
