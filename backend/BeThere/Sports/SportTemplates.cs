using System.Text.Json;
using System.Text.Json.Serialization;

namespace BeThere.Sports;

/// <summary>Where a detail value is stored.</summary>
[JsonConverter(typeof(JsonStringEnumConverter<DetailLevel>))]
public enum DetailLevel
{
    /// <summary>Shared by everyone in the event, such as a heat.</summary>
    Event,

    /// <summary>Belongs to one athlete in the event, such as a lane.</summary>
    Registration
}

/// <summary>What kind of value a detail field holds.</summary>
[JsonConverter(typeof(JsonStringEnumConverter<DetailValueType>))]
public enum DetailValueType
{
    /// <summary>A whole number of 1 or more, such as 3 for Heat 3.</summary>
    Number,

    /// <summary>A short piece of text, such as "Vault".</summary>
    Text
}

/// <summary>One detail a sport can show, such as Heat or Lane.</summary>
public record SportDetailField(
    string Key,
    string Label,
    DetailLevel Level,
    DetailValueType Type);

/// <summary>The detail fields that apply to one sport.</summary>
public record SportTemplate(
    string Sport,
    string Name,
    IReadOnlyList<SportDetailField> Fields);

/// <summary>
/// The list of sports BeThere knows and the detail fields each one uses.
/// Adding a sport means adding a template here; no database change is needed,
/// because details are stored as small JSON objects on Event and Registration.
/// </summary>
public static class SportTemplates
{
    public const string DefaultSport = "track";
    public const int MaxTextLength = 50;

    private static readonly SportDetailField Heat =
        new("heat", "Heat", DetailLevel.Event, DetailValueType.Number);

    private static readonly SportDetailField Lane =
        new("lane", "Lane", DetailLevel.Registration, DetailValueType.Number);

    public static IReadOnlyList<SportTemplate> All { get; } = new List<SportTemplate>
    {
        new("track", "Track and field", new[] { Heat, Lane }),
        new("swim", "Swimming", new[] { Heat, Lane }),
        new("gymnastics", "Gymnastics", new[]
        {
            new SportDetailField("rotation", "Rotation", DetailLevel.Event, DetailValueType.Number),
            new SportDetailField("apparatus", "Apparatus", DetailLevel.Event, DetailValueType.Text)
        }),
        new("dance", "Dance", new[]
        {
            new SportDetailField("studio", "Studio", DetailLevel.Event, DetailValueType.Text),
            new SportDetailField("category", "Category", DetailLevel.Event, DetailValueType.Text),
            new SportDetailField("order", "Order", DetailLevel.Registration, DetailValueType.Number)
        })
    };

    public static SportTemplate? Find(string? sport)
    {
        return All.FirstOrDefault(template =>
            string.Equals(template.Sport, sport, StringComparison.OrdinalIgnoreCase));
    }

    /// <summary>The known sport keys, for error messages.</summary>
    public static string KnownSportList =>
        string.Join(", ", All.Select(template => template.Sport));

    /// <summary>
    /// Checks details against the sport's template and returns a clean copy.
    /// Unknown fields, fields that belong on the other level, and values of the
    /// wrong type are errors. Null values are dropped, and an empty result
    /// becomes null, so "no details" is always stored the same way.
    /// </summary>
    public static (Dictionary<string, JsonElement>? Details, List<string> Errors) Validate(
        string sport,
        DetailLevel level,
        Dictionary<string, JsonElement>? details)
    {
        List<string> errors = new();

        if (details == null || details.Count == 0)
        {
            return (null, errors);
        }

        SportTemplate? template = Find(sport);
        if (template == null)
        {
            errors.Add($"The meet's sport \"{sport}\" has no detail template.");
            return (null, errors);
        }

        Dictionary<string, JsonElement> cleaned = new();
        string levelName = level == DetailLevel.Event ? "an event" : "a registration";

        foreach ((string key, JsonElement value) in details)
        {
            SportDetailField? field = template.Fields.FirstOrDefault(candidate =>
                candidate.Key == key);

            if (field == null)
            {
                errors.Add($"\"{key}\" is not a detail used in {template.Name}.");
                continue;
            }

            if (field.Level != level)
            {
                string otherLevel = field.Level == DetailLevel.Event
                    ? "the event"
                    : "each registration";
                errors.Add($"{field.Label} belongs on {otherLevel}, not on {levelName}.");
                continue;
            }

            if (value.ValueKind == JsonValueKind.Null)
            {
                continue;
            }

            if (field.Type == DetailValueType.Number)
            {
                if (value.ValueKind != JsonValueKind.Number ||
                    !value.TryGetInt32(out int number) ||
                    number < 1)
                {
                    errors.Add($"{field.Label} must be a whole number of 1 or more.");
                    continue;
                }

                cleaned[key] = JsonSerializer.SerializeToElement(number);
            }
            else
            {
                string? text = value.ValueKind == JsonValueKind.String
                    ? value.GetString()?.Trim()
                    : null;

                if (string.IsNullOrEmpty(text) || text.Length > MaxTextLength)
                {
                    errors.Add($"{field.Label} must be text of 1 to {MaxTextLength} characters.");
                    continue;
                }

                cleaned[key] = JsonSerializer.SerializeToElement(text);
            }
        }

        return (cleaned.Count == 0 ? null : cleaned, errors);
    }
}
